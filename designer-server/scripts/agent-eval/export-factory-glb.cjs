// Opens a local copy of factory.html (patched to expose `window.__plant` and the
// `window.__lod` switch, see README "Nhà máy 3D"), waits for the plant to build and
// exports the three.js scene to GLB.
// - Lines are exported at full detail (`line.glb`, not the far LOD `line_lo.glb`).
// - Robots become real joint chains instead of shared InstancedMeshes: one group per
//   robot ROBOT_L<n>_<k> with pivots ROBOT_L<n>_<k>_J1..J6 (each link hangs under the
//   previous joint), at the CAD pose (all joints 0°). Next to the GLB a JSON file
//   gives each moving joint's pivot and axis (model coordinates) and its keyframes:
//   the pick/place cycle of factory.html (animateRobot) sampled over one period.
// - Lights and CSS2D labels are dropped; each label becomes a tiny invisible marker
//   mesh named LBL_<text> (LBL_LINE_5, LBL_CNC47OP4...) that MODEL_3D labels can follow.
//   node scripts/agent-eval/export-factory-glb.cjs <out.glb> [robots.json] [url]
const fs = require('fs');
const { chromium } = require('playwright-core');
const URL = process.argv[4] || 'http://127.0.0.1:8765/factory.html';

/** Runs in the page: robots as joint chains + their motion; returns the motion. */
function rigRobots() {
  const { scene, THREE } = window.__plant;
  const { cells, renderer } = window.scada;
  renderer.setAnimationLoop(null);
  // Shared robot InstancedMeshes (finalizeRobots) go; each robot gets its own meshes.
  const robotIMs = [];
  scene.traverse((o) => { if (o.isInstancedMesh && o.userData.li !== undefined) robotIMs.push(o); });
  robotIMs.forEach((o) => o.removeFromParent());

  const smooth = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  const SEG = 2.8, STEPS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
  const robots = [];
  let stray = 0;
  for (const c of cells) {
    c.robots.forEach((r, ri) => {
      const base = `ROBOT_L${c.name.slice(1)}_${ri + 1}`;
      const tpl = r.tpl;
      // CAD pose: every joint at its rest quaternion (angle 0).
      r.pivots.forEach((pv, i) => pv.quaternion.copy(tpl.rests[i]));
      r.rig.name = base;
      scene.add(r.rig);
      // Meshes left in the template outside the links are not part of the robot.
      const leftovers = [];
      r.rig.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) leftovers.push(o); });
      stray += leftovers.length;
      leftovers.forEach((o) => o.removeFromParent());
      // A link that was itself a mesh (emptied geometry) becomes a plain group.
      r.links = r.links.map((L) => {
        if (!L.isMesh) return L;
        const g = new THREE.Group();
        g.position.copy(L.position); g.quaternion.copy(L.quaternion); g.scale.copy(L.scale);
        L.parent.add(g);
        [...L.children].forEach((ch) => g.add(ch));
        L.removeFromParent();
        return g;
      });
      r.pivots = r.pivots.map((_, i) => r.rig.getObjectByName(`J${i + 1}`));
      r.links.forEach((L, li) => (L.name = `${base}_L${li}`));
      for (const { li, mat, geo } of tpl.parts) r.links[li].add(new THREE.Mesh(geo, mat));
      r.rig.updateMatrixWorld(true);
      const joints = r.pivots.map((pv, i) => {
        pv.name = `${base}_J${i + 1}`;
        const p = pv.getWorldPosition(new THREE.Vector3());
        const axis = tpl.axes[i].clone().applyQuaternion(pv.getWorldQuaternion(new THREE.Quaternion())).normalize();
        return { node: pv.name, pivot: p.toArray().map((v) => +v.toFixed(5)), axis: axis.toArray().map((v) => +v.toFixed(6)), points: [] };
      });

      // One cycle of animateRobot (active): turn J1 to the next target, reach in, back out.
      const T = r.targets;
      const turns = T.map((target, i) => ((target.yaw - T[(i + T.length - 1) % T.length].yaw + 540) % 360) - 180);
      // Shortest turns that add up to a full revolution would make the looping tag jump
      // 360° once a cycle; like a real robot (J1 limits) one turn unwinds the long way:
      // the largest turn in the winding direction, which makes the shortest swing.
      const total = turns.reduce((s, d) => s + d, 0);
      if (Math.abs(total) > 180) {
        const sign = Math.sign(total);
        let k = -1;
        turns.forEach((d, i) => { if (Math.sign(d) === sign && (k < 0 || Math.abs(d) > Math.abs(turns[k]))) k = i; });
        turns[k] -= 360 * sign;
      }
      let prev;
      T.forEach((target, i) => {
        const from = T[(i + T.length - 1) % T.length].yaw;
        const d = turns[i];
        for (const f of STEPS) {
          let a0 = tpl.s1 * (from + d * smooth(Math.min(1, f / 0.4)) - r.yawDeg);
          if (prev !== undefined) a0 += 360 * Math.round((prev - a0) / 360); // keep J1 continuous
          prev = a0;
          const reach = f < 0.4 ? 0 : f < 0.7 ? smooth((f - 0.4) / 0.3) : smooth(1 - (f - 0.7) / 0.3);
          const at = Math.round((i + f) * SEG * 1000);
          joints.forEach((j, k) => j.points.push([at, +(k === 0 ? a0 : lerp(r.rest[k], target.pose[k], reach)).toFixed(2)]));
        }
      });
      const close = joints[0].points[0][1] - prev;
      // Whole turns do not change the pose: centre J1 near 0.
      const j1 = joints[0].points, mid = (Math.max(...j1.map((q) => q[1])) + Math.min(...j1.map((q) => q[1]))) / 2;
      const shift = -360 * Math.round(mid / 360);
      j1.forEach((q) => (q[1] = +(q[1] + shift).toFixed(2)));
      robots.push({
        name: base,
        line: `L${c.name.slice(1)}`,
        brand: r.brand,
        periodMs: Math.round(T.length * SEG * 1000),
        // factory.html runs robot ri of a line at t + ri * 1.4 + charCode(name[1]) seconds.
        offsetMs: Math.round((ri * 1.4 + c.name.charCodeAt(1)) * 1000),
        j1Wrap: Math.round(close),
        joints: joints.filter((j) => {
          const v = j.points.map((p) => p[1]);
          return Math.max(...v) - Math.min(...v) > 0.05;
        }),
      });
    });
  }
  return { robots, stray, removedIMs: robotIMs.length };
}

(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 200)); });
  await p.goto(URL);
  await p.waitForFunction('window.__plant && window.scada', null, { timeout: 180000 });
  // Full-detail lines: assignLOD() runs every frame and picks up the switch.
  await p.evaluate(() => { window.__lod = 'hi'; });
  await p.waitForTimeout(4000);
  const rig = await p.evaluate(rigRobots);
  console.log(`robots ${rig.robots.length}, shared robot meshes removed ${rig.removedIMs}, stray meshes dropped ${rig.stray}`);
  for (const r of rig.robots) console.log(`  ${r.name} ${r.brand} joints ${r.joints.map((j) => j.node.split('_').pop()).join(',')}${r.j1Wrap ? ` J1 wrap ${r.j1Wrap}°` : ''}`);
  const stats = await p.evaluate(() => {
    const s = { meshes: 0, instanced: 0, instances: 0, lights: 0, css: 0 };
    window.__plant.scene.traverse((o) => {
      if (o.isInstancedMesh) { s.instanced++; s.instances += o.count; } else if (o.isMesh) s.meshes++;
      if (o.isLight) s.lights++;
      if (o.isCSS2DObject) s.css++;
    });
    return s;
  });
  console.log(JSON.stringify(stats));
  const out = process.argv[2];
  if (out) {
    const data = await p.evaluate(async () => {
      const { scene, GLTFExporter, THREE } = window.__plant;
      // Drop lights and labels; FINE lights the scene itself.
      const drop = [], marks = [];
      scene.updateMatrixWorld(true);
      scene.traverse((o) => { if (o.isLight) drop.push(o); if (o.isCSS2DObject) { drop.push(o); marks.push(o); } });
      const used = new Map();
      const markMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
      const names = [];
      for (const o of marks) {
        const el = o.element;
        let base = (el.querySelector('b,strong')?.textContent || el.childNodes[0]?.textContent || el.textContent || '').trim().replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
        if (!base) base = el.className || 'mark';
        base = 'LBL_' + base; const n = (used.get(base) || 0) + 1; used.set(base, n);
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02), markMat);
        m.name = n > 1 ? `${base}_${n}` : base;
        o.getWorldPosition(m.position);
        names.push(`${m.name}@${m.position.toArray().map((v) => v.toFixed(2)).join(',')}|${el.className}|${el.textContent.slice(0, 30)}`);
        scene.add(m);
      }
      drop.forEach((o) => o.parent.remove(o));
      window.__marks = names;
      const buf = await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: true });
      const bytes = new Uint8Array(buf); let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(s) + '|||' + JSON.stringify(window.__marks);
    });
    const [b64, marks] = data.split('|||');
    console.log(`${JSON.parse(marks).length} label markers`);
    fs.writeFileSync(out, Buffer.from(b64, 'base64'));
    console.log('wrote', out, fs.statSync(out).size);
  }
  const motionOut = process.argv[3];
  if (motionOut) {
    fs.writeFileSync(motionOut, JSON.stringify({ robots: rig.robots }) + '\n');
    console.log('wrote', motionOut, fs.statSync(motionOut).size);
  }
  await b.close();
})();
