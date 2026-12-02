// Opens a local copy of factory.html (patched to expose `window.__plant`, see README
// "Nhà máy 3D"), waits for the plant to build and exports the three.js scene to GLB.
// Lights and CSS2D labels are dropped; each label becomes a tiny invisible marker mesh
// named LBL_<text> (LBL_LINE_5, LBL_CNC47OP4...) that MODEL_3D labels can follow.
//   node scripts/agent-eval/export-factory-glb.cjs <out.glb> [url]
const fs = require('fs');
const { chromium } = require('playwright-core');
const URL = process.argv[3] || 'http://127.0.0.1:8765/factory.html';
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 200)); });
  await p.goto(URL);
  await p.waitForFunction('window.__plant', null, { timeout: 120000 });
  await p.waitForTimeout(4000);
  const info = await p.evaluate(() => {
    const { scene, camera, controls } = window.__plant;
    const stats = { meshes: 0, instanced: 0, instances: 0, lights: 0, css: 0, hidden: 0 };
    scene.traverse((o) => {
      if (o.isInstancedMesh) { stats.instanced++; stats.instances += o.count; }
      else if (o.isMesh) stats.meshes++;
      if (o.isLight) stats.lights++;
      if (o.isCSS2DObject) stats.css++;
      if (!o.visible) stats.hidden++;
    });
    return { stats, cam: camera.position.toArray(), target: controls.target.toArray(), fov: camera.fov, top: scene.children.map((c) => `${c.type}:${c.name}:${c.visible}`).slice(0, 60) };
  });
  console.log(JSON.stringify(info.stats), info.cam, info.target);
  const out = process.argv[2];
  if (out) {
    const data = await p.evaluate(async () => {
      const { scene, GLTFExporter } = window.__plant;
      // Drop lights and labels; FINE lights the scene itself.
      const { THREE } = window.__plant;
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
    const [b64, marks] = data.split('|||'); console.log(JSON.parse(marks).join('\n'));
    fs.writeFileSync(out, Buffer.from(b64, 'base64'));
    console.log('wrote', out, fs.statSync(out).size);
  }
  await b.close();
})();
