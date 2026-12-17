export const LIGHT_COLORS = {
  run: 0x45e08a,
  idle: 0x4f4018,
  alarm: 0x4a1a1e,
};

export function roundVec3(v) {
  return [
    Math.round(v.x * 10000) / 10000,
    Math.round(v.y * 10000) / 10000,
    Math.round(v.z * 10000) / 10000,
  ];
}

export function boxToJson(box) {
  const center = box.getCenter(new window.scada.THREE.Vector3());
  return {
    center: roundVec3(center),
    min: roundVec3(box.min),
    max: roundVec3(box.max),
  };
}

export function setLocalFromWorld(obj, worldMatrix, parentWorldInverse) {
  const local = parentWorldInverse.clone().multiply(worldMatrix);
  local.decompose(obj.position, obj.quaternion, obj.scale);
  obj.updateMatrix();
}

export function addNamedMesh(
  parent,
  parentWorldInverse,
  name,
  geometry,
  material,
  worldMatrix,
) {
  const { THREE } = window.scada;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  setLocalFromWorld(mesh, worldMatrix, parentWorldInverse);
  parent.add(mesh);
  return mesh;
}

/**
 * Strip redundant identity index buffers ([0, 1, 2, ..., count-1]) added by
 * cleanGeo/paintWVT for mergeGeometries — glTF draws non-indexed arrays in order.
 */
export function optimizeGeometry(geo, cache) {
  if (cache.has(geo.uuid)) return cache.get(geo.uuid);
  const idx = geo.index;
  const pos = geo.attributes.position;
  let result = geo;
  if (idx && pos && idx.count === pos.count) {
    let isIdentity = true;
    const arr = idx.array;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] !== i) {
        isIdentity = false;
        break;
      }
    }
    if (isIdentity) {
      result = geo.clone();
      result.setIndex(null);
    }
  }
  cache.set(geo.uuid, result);
  return result;
}

/**
 * WVT-500 shell uses per-triangle vertexColors (cyan base vs white top).
 * Splitting by solid color removes the 12-byte/vertex COLOR_0 buffer losslessly.
 */
export function splitVertexColorMesh(geo, mat, splitCache, sharedMats) {
  if (!mat?.vertexColors || !geo.attributes.color) {
    return [{ geo, mat }];
  }
  if (splitCache.has(geo.uuid)) return splitCache.get(geo.uuid);

  const { THREE } = window.scada;
  const src = geo.index ? geo.toNonIndexed() : geo;
  const pos = src.attributes.position;
  const norm = src.attributes.normal;
  const col = src.attributes.color;

  const buckets = new Map();
  for (let i = 0; i < pos.count; i += 3) {
    const r = Math.round(col.getX(i) * 255);
    const g = Math.round(col.getY(i) * 255);
    const b = Math.round(col.getZ(i) * 255);
    const hex = (r << 16) | (g << 8) | b;
    let bucket = buckets.get(hex);
    if (!bucket) {
      bucket = { pos: [], norm: [] };
      buckets.set(hex, bucket);
    }
    for (let j = 0; j < 3; j++) {
      const k = i + j;
      bucket.pos.push(pos.getX(k), pos.getY(k), pos.getZ(k));
      if (norm) bucket.norm.push(norm.getX(k), norm.getY(k), norm.getZ(k));
    }
  }

  const parts = [];
  for (const [hex, bucket] of buckets) {
    let solidMat = sharedMats.get(hex);
    if (!solidMat) {
      solidMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color().setRGB(
          ((hex >> 16) & 255) / 255,
          ((hex >> 8) & 255) / 255,
          (hex & 255) / 255,
        ),
        roughness: mat.roughness ?? 0.42,
        metalness: mat.metalness ?? 0.1,
      });
      sharedMats.set(hex, solidMat);
    }
    const gOut = new THREE.BufferGeometry();
    gOut.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(bucket.pos, 3),
    );
    if (norm) {
      gOut.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute(bucket.norm, 3),
      );
    }
    parts.push({ geo: gOut, mat: solidMat });
  }

  splitCache.set(geo.uuid, parts);
  return parts;
}

/**
 * Freeze animation loop and reset robots/selection to deterministic initial pose
 * so the exported GLB has clean physical colors and reproducible transforms.
 */
export function prepareScene() {
  const { THREE, cells, renderer, select } = window.scada;
  renderer.setAnimationLoop(null);
  select(null);

  const q = new THREE.Quaternion();
  for (const cell of cells) {
    for (const r of cell.robots) {
      r.angles = [...r.rest];
      r.angles[0] = r.tpl.s1 * (r.targets[0].yaw - r.yawDeg);
      r.pivots.forEach((pv, i) => {
        q.setFromAxisAngle(
          r.tpl.axes[i],
          THREE.MathUtils.degToRad(r.angles[i]),
        );
        pv.quaternion.copy(r.tpl.rests[i]).multiply(q);
      });
      r.rig.updateMatrixWorld(true);
    }
  }
}

/**
 * Collect every InstancedMesh in `scene` that carries `userData.ids` (excluding
 * `LINE.parts`/`LINE.partsLo` LOD meshes which we read directly from `LINE`).
 */
export function collectMachineInstances(lineGeoSet) {
  const { THREE, scene } = window.scada;
  const byMachineId = new Map();
  const op1ShellMaterials = new Map();
  const lightMaterials = {
    run: new THREE.MeshBasicMaterial({ color: LIGHT_COLORS.run }),
    idle: new THREE.MeshBasicMaterial({ color: LIGHT_COLORS.idle }),
    alarm: new THREE.MeshBasicMaterial({ color: LIGHT_COLORS.alarm }),
  };

  let poleMaterial = null;
  let poleGeo = null;
  let lightGeo = null;

  const op1LightIms = [];
  const otherMachineIms = [];

  for (const obj of scene.children) {
    if (!obj.isInstancedMesh) continue;
    if (lineGeoSet.has(obj.geometry)) continue;

    const ids = obj.userData?.ids;
    if (!Array.isArray(ids) || !ids.length) {
      if (obj.geometry.type === 'CylinderGeometry') {
        const p = obj.geometry.parameters;
        if (p && Math.abs(p.radiusTop - 0.02) < 0.005) {
          poleGeo = obj.geometry;
          poleMaterial = obj.material;
        } else if (p && Math.abs(p.radiusTop - 0.06) < 0.005 && !lightGeo) {
          lightGeo = obj.geometry;
        }
      }
      continue;
    }

    if (obj.instanceColor && obj.material?.isMeshBasicMaterial) {
      op1LightIms.push(obj);
    } else {
      otherMachineIms.push(obj);
    }
  }

  op1LightIms.sort((a, b) => {
    a.geometry.computeBoundingBox();
    b.geometry.computeBoundingBox();
    return a.geometry.boundingBox.min.y - b.geometry.boundingBox.min.y;
  });
  const lightOrder = ['run', 'idle', 'alarm'];

  const record = (id, entry) => {
    if (!byMachineId.has(id)) byMachineId.set(id, []);
    byMachineId.get(id).push(entry);
  };

  const mx = new THREE.Matrix4();
  for (const im of otherMachineIms) {
    let mat = im.material;
    if (
      im.instanceColor &&
      mat.isMeshStandardMaterial &&
      mat.color.getHex() === 0xffffff
    ) {
      if (!op1ShellMaterials.has(mat.uuid)) {
        const fixed = mat.clone();
        fixed.color.setHex(0xeef0f2);
        op1ShellMaterials.set(mat.uuid, fixed);
      }
      mat = op1ShellMaterials.get(mat.uuid);
    }

    const ids = im.userData.ids;
    for (let i = 0; i < ids.length; i++) {
      im.getMatrixAt(i, mx);
      record(ids[i], { geo: im.geometry, mat, worldMatrix: mx.clone() });
    }
  }

  op1LightIms.forEach((im, idx) => {
    const key = lightOrder[idx] ?? 'run';
    const mat = lightMaterials[key];
    const ids = im.userData.ids;
    for (let i = 0; i < ids.length; i++) {
      im.getMatrixAt(i, mx);
      record(ids[i], {
        geo: im.geometry,
        mat,
        worldMatrix: mx.clone(),
        tag: `light_${key}`,
      });
    }
  });

  if (!poleGeo) poleGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.35, 8);
  if (!poleMaterial) {
    poleMaterial = new THREE.MeshStandardMaterial({
      color: 0x9aa3ad,
      metalness: 0.6,
      roughness: 0.4,
    });
  }
  if (!lightGeo) lightGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.11, 16);

  return { byMachineId, lightMaterials, poleGeo, poleMaterial, lightGeo };
}

/**
 * Deduplicate identical canvas textures (e.g. 8x "LINE IN" + 8x "LINE OUT", 2x wall sizes)
 * so GLTFExporter only embeds unique images once.
 */
export function deduplicateStaticMaterial(mesh, cache) {
  const mat = mesh.material;
  const tex = mat?.map;
  if (!tex?.image || typeof tex.image.toDataURL !== 'function') return mat;
  const key = [
    tex.image.toDataURL(),
    tex.repeat.x.toFixed(4),
    tex.repeat.y.toFixed(4),
    mat.type,
    mat.side,
    mat.transparent ? '1' : '0',
  ].join('|');
  if (!cache.has(key)) cache.set(key, mat);
  return cache.get(key);
}
