import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  addNamedMesh,
  boxToJson,
  collectMachineInstances,
  deduplicateStaticMaterial,
  optimizeGeometry,
  prepareScene,
  roundVec3,
  setLocalFromWorld,
  splitVertexColorMesh,
} from '/__helpers.mjs';

/**
 * Build the clean named THREE.Group (`Plant`) from the loaded factory scene.
 */
export function buildNamedPlant(options = {}) {
  const lod = options.lod === 'lo' ? 'lo' : 'hi';
  const includeWalls = options.includeWalls !== false;
  const { THREE, machines, cells, scene, LINE, ROBOT_TPL } = window.scada;

  prepareScene();

  const lineGeoSet = new Set();
  for (const src of [LINE.parts, LINE.partsLo]) {
    for (const parts of Object.values(src)) {
      for (const p of parts) {
        lineGeoSet.add(p.geo);
        lineGeoSet.add(p.mir);
      }
    }
  }

  const { byMachineId, lightMaterials, poleGeo, poleMaterial, lightGeo } =
    collectMachineInstances(lineGeoSet);
  const lineSource = lod === 'lo' ? LINE.partsLo : LINE.parts;
  const optGeoCache = new Map();
  const splitCache = new Map();
  const solidWvtMats = new Map();

  const plant = new THREE.Group();
  plant.name = 'Plant';
  const identity = new THREE.Matrix4();

  const sortedCells = [...cells].sort(
    (a, b) => Number(a.name.slice(1)) - Number(b.name.slice(1)),
  );

  const expectedMachines = {};
  const expectedRobots = {};

  // ---- 1. Production lines L1..L8 ----
  for (const cell of sortedCells) {
    const lineId = `L${cell.name.slice(1)}`;
    const lineGroup = new THREE.Group();
    lineGroup.name = lineId;
    lineGroup.position.copy(cell.line.center);
    lineGroup.updateMatrix();
    const lineWorldInv = lineGroup.matrix.clone().invert();
    plant.add(lineGroup);

    // 1a. Machines in this line (4 machines: 2 CNC + 2 MC)
    for (const id of cell.ids) {
      const m = machines.get(id);
      const bxCenter = m.box.getCenter(new THREE.Vector3());
      const machineWorld = new THREE.Matrix4().makeTranslation(
        bxCenter.x,
        0,
        bxCenter.z,
      );
      const machineWorldInv = machineWorld.clone().invert();

      const mGroup = new THREE.Group();
      mGroup.name = id;
      setLocalFromWorld(mGroup, machineWorld, lineWorldInv);
      lineGroup.add(mGroup);

      let partIdx = 0;

      if (m.slot.startsWith('NWS')) {
        for (const { mat, geo } of lineSource[m.slot]) {
          for (const sub of splitVertexColorMesh(
            geo,
            mat,
            splitCache,
            solidWvtMats,
          )) {
            addNamedMesh(
              mGroup,
              machineWorldInv,
              `${id}_body_${partIdx++}`,
              optimizeGeometry(sub.geo, optGeoCache),
              sub.mat,
              m.line.full,
            );
          }
        }
      }

      const instances = byMachineId.get(id) ?? [];
      for (const inst of instances) {
        addNamedMesh(
          mGroup,
          machineWorldInv,
          `${id}_part_${partIdx++}`,
          optimizeGeometry(inst.geo, optGeoCache),
          inst.mat,
          inst.worldMatrix,
        );
      }

      addNamedMesh(
        mGroup,
        machineWorldInv,
        `${id}_pole`,
        poleGeo,
        poleMaterial,
        new THREE.Matrix4().makeTranslation(
          bxCenter.x,
          m.box.max.y + 0.17,
          bxCenter.z,
        ),
      );
      ['run', 'idle', 'alarm'].forEach((k, i) => {
        addNamedMesh(
          mGroup,
          machineWorldInv,
          `${id}_light_${k}`,
          lightGeo,
          lightMaterials[k],
          new THREE.Matrix4().makeTranslation(
            bxCenter.x,
            m.box.max.y + 0.4 + i * 0.115,
            bxCenter.z,
          ),
        );
      });

      plant.updateMatrixWorld(true);
      const bbox = new THREE.Box3().setFromObject(mGroup);
      expectedMachines[id] = {
        line: lineId,
        type: m.type,
        model:
          m.model ?? (m.type === 'CNC' ? 'WSI WVT-500' : 'Tongtai TMV-850'),
        op: m.op,
        ...boxToJson(bbox),
        sourceBox: boxToJson(m.box),
      };
    }

    // 1b. Robots in this line (2 robots: L{n}_Robot_1, L{n}_Robot_2)
    cell.robots.forEach((r, ri) => {
      const robotName = `${lineId}_Robot_${ri + 1}`;
      const robotGroup = new THREE.Group();
      robotGroup.name = robotName;
      const robotWorld = new THREE.Matrix4().compose(
        r.rig.position.clone(),
        r.rig.quaternion.clone(),
        new THREE.Vector3(1, 1, 1),
      );
      const robotWorldInv = robotWorld.clone().invert();
      setLocalFromWorld(robotGroup, robotWorld, lineWorldInv);
      lineGroup.add(robotGroup);

      const tplParts = ROBOT_TPL[r.brand].parts;
      tplParts.forEach(({ li, mat, geo }, pi) => {
        addNamedMesh(
          robotGroup,
          robotWorldInv,
          `${robotName}_L${li}_${pi}`,
          optimizeGeometry(geo, optGeoCache),
          mat,
          r.links[li].matrixWorld,
        );
      });

      plant.updateMatrixWorld(true);
      const bbox = new THREE.Box3().setFromObject(robotGroup);
      expectedRobots[robotName] = {
        line: lineId,
        brand: r.brand,
        ...boxToJson(bbox),
      };
    });

    // 1c. Static line conveyors, tables, fences, pedestals
    const convGroup = new THREE.Group();
    convGroup.name = `${lineId}_Conveyor`;
    lineGroup.add(convGroup);
    lineSource.STATIC.forEach(({ mat, geo }, si) => {
      addNamedMesh(
        convGroup,
        lineWorldInv,
        `${lineId}_Conveyor_${si}`,
        optimizeGeometry(geo, optGeoCache),
        mat,
        cell.line.full,
      );
    });
  }

  // ---- 2. Standalone OP1 area ----
  const op1Group = new THREE.Group();
  op1Group.name = 'OP1';
  plant.add(op1Group);

  for (const m of machines.values()) {
    if (m.cell !== 'OP1') continue;
    m.group.updateMatrixWorld(true);
    const machineWorld = m.group.matrixWorld.clone();
    const machineWorldInv = machineWorld.clone().invert();

    const mGroup = new THREE.Group();
    mGroup.name = m.id;
    setLocalFromWorld(mGroup, machineWorld, identity);
    op1Group.add(mGroup);

    const instances = byMachineId.get(m.id) ?? [];
    instances.forEach((inst, pi) => {
      addNamedMesh(
        mGroup,
        machineWorldInv,
        inst.tag ? `${m.id}_${inst.tag}` : `${m.id}_part_${pi}`,
        optimizeGeometry(inst.geo, optGeoCache),
        inst.mat,
        inst.worldMatrix,
      );
    });

    plant.updateMatrixWorld(true);
    const bbox = new THREE.Box3().setFromObject(mGroup);
    expectedMachines[m.id] = {
      line: 'OP1',
      type: m.type,
      model: m.model ?? 'Machining center',
      op: m.op,
      ...boxToJson(bbox),
      sourcePos: roundVec3(m.group.position),
    };
  }

  // ---- 3. Static scene meshes (Floor, OP1 Equipment, Walls) ----
  const floorGroup = new THREE.Group();
  floorGroup.name = 'Floor';
  plant.add(floorGroup);

  const op1EquipGroup = new THREE.Group();
  op1EquipGroup.name = 'OP1_Equipment';
  op1Group.add(op1EquipGroup);

  const wallsGroup = includeWalls ? new THREE.Group() : null;
  if (wallsGroup) {
    wallsGroup.name = 'Walls';
    plant.add(wallsGroup);
  }

  const labelTexCache = new Map();
  const wallMatCache = new Map();
  let labelGeo = null;
  let floorLabelIdx = 0;
  let floorStaticIdx = 0;
  let op1EquipIdx = 0;
  const wallNames = ['Wall_North', 'Wall_East', 'Wall_South', 'Wall_West'];
  let wallIdx = 0;

  scene.updateMatrixWorld(true);
  for (const obj of scene.children) {
    if (!obj.isMesh || obj.isInstancedMesh) continue;

    if (
      obj.userData?.dynamic &&
      obj.geometry.type === 'PlaneGeometry' &&
      obj.material?.map
    ) {
      if (!wallsGroup) continue;
      const wLen = obj.geometry.parameters?.width ?? 0;
      const cacheKey = `${wLen.toFixed(2)}`;
      let mat = wallMatCache.get(cacheKey);
      if (!mat) {
        mat = obj.material.clone();
        mat.side = THREE.FrontSide;
        wallMatCache.set(cacheKey, mat);
      }
      const wallName = wallNames[wallIdx++] ?? `Wall_${wallIdx}`;
      addNamedMesh(
        wallsGroup,
        identity,
        wallName,
        obj.geometry,
        mat,
        obj.matrixWorld,
      );
      continue;
    }

    if (obj.userData?.dynamic) continue;

    if (
      obj.material?.map &&
      obj.geometry.type === 'PlaneGeometry' &&
      (obj.geometry.parameters?.width ?? 0) > 20
    ) {
      addNamedMesh(
        floorGroup,
        identity,
        'Floor_Base',
        obj.geometry,
        obj.material,
        obj.matrixWorld,
      );
      continue;
    }

    if (obj.material?.map && obj.geometry.type === 'PlaneGeometry') {
      if (!labelGeo) labelGeo = obj.geometry;
      const sharedMat = deduplicateStaticMaterial(obj, labelTexCache);
      addNamedMesh(
        floorGroup,
        identity,
        `Floor_Label_${++floorLabelIdx}`,
        labelGeo,
        sharedMat,
        obj.matrixWorld,
      );
      continue;
    }

    const box = new THREE.Box3().setFromObject(obj);
    if (box.max.y < 0.05) {
      addNamedMesh(
        floorGroup,
        identity,
        `Floor_Marking_${++floorStaticIdx}`,
        obj.geometry,
        obj.material,
        obj.matrixWorld,
      );
    } else {
      addNamedMesh(
        op1EquipGroup,
        identity,
        `OP1_Equipment_${++op1EquipIdx}`,
        obj.geometry,
        obj.material,
        obj.matrixWorld,
      );
    }
  }

  plant.updateMatrixWorld(true);

  return {
    plant,
    lod,
    machineCount: Object.keys(expectedMachines).length,
    sourceMachineCount: machines.size,
    robotCount: Object.keys(expectedRobots).length,
    expectedMachines,
    expectedRobots,
    groups: [
      'Plant',
      ...sortedCells.map((c) => `L${c.name.slice(1)}`),
      'OP1',
      'Floor',
      ...(wallsGroup ? ['Walls'] : []),
    ],
  };
}

/**
 * Export the named plant to binary GLB and upload it to the local runner server.
 */
export async function exportPlantToServer(options = {}) {
  const built = buildNamedPlant(options);
  const exporter = new GLTFExporter();
  const glbBuffer = await new Promise((resolve, reject) => {
    exporter.parse(
      built.plant,
      (result) => {
        if (result instanceof ArrayBuffer) resolve(result);
        else
          reject(new Error('GLTFExporter did not return binary ArrayBuffer'));
      },
      reject,
      { binary: true, onlyVisible: false },
    );
  });

  const resp = await fetch('/__export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: glbBuffer,
  });
  if (!resp.ok) {
    throw new Error(`Upload to local runner failed: HTTP ${resp.status}`);
  }

  return {
    byteLength: glbBuffer.byteLength,
    lod: built.lod,
    machineCount: built.machineCount,
    sourceMachineCount: built.sourceMachineCount,
    robotCount: built.robotCount,
    expectedMachines: built.expectedMachines,
    expectedRobots: built.expectedRobots,
    groups: built.groups,
  };
}

/**
 * Reload the exported GLB via GLTFLoader (three@0.169.0) and verify names and bounding boxes.
 */
export async function verifyExportedGlb(expected) {
  const { THREE } = window.scada;
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync('/__verify.glb');
  gltf.scene.updateMatrixWorld(true);

  const seenNames = new Map();
  const duplicates = [];
  const unnamed = [];
  const nodeByName = new Map();
  let totalNodes = 0;
  let meshNodes = 0;
  let totalTriangles = 0;

  gltf.scene.traverse((obj) => {
    if (obj === gltf.scene) return;
    totalNodes++;
    if (obj.isMesh) {
      meshNodes++;
      const idx = obj.geometry.index;
      const pos = obj.geometry.attributes.position;
      totalTriangles += idx ? idx.count / 3 : pos ? pos.count / 3 : 0;
    }
    if (!obj.name) {
      unnamed.push(obj.type);
    } else {
      const prev = seenNames.get(obj.name) ?? 0;
      seenNames.set(obj.name, prev + 1);
      if (prev >= 1) duplicates.push(obj.name);
      nodeByName.set(obj.name, obj);
    }
  });

  const compareBoxes = (expectedMap) => {
    const missing = [];
    const diffs = [];
    let maxDelta = 0;
    let found = 0;

    for (const [id, info] of Object.entries(expectedMap)) {
      const node = nodeByName.get(id);
      if (!node) {
        missing.push(id);
        continue;
      }
      found++;
      const box = new THREE.Box3().setFromObject(node);
      const actual = boxToJson(box);
      let delta = 0;
      for (let i = 0; i < 3; i++) {
        delta = Math.max(
          delta,
          Math.abs(actual.min[i] - info.min[i]),
          Math.abs(actual.max[i] - info.max[i]),
          Math.abs(actual.center[i] - info.center[i]),
        );
      }
      maxDelta = Math.max(maxDelta, delta);
      if (delta > 0.002) {
        diffs.push({ id, delta, expected: info.center, actual: actual.center });
      }
    }

    return { missing, diffs, maxDelta, found };
  };

  const machinesCheck = compareBoxes(expected.expectedMachines);
  const robotsCheck = compareBoxes(expected.expectedRobots);

  let maxSourcePosOffsetXZ = 0;
  const sourcePosOutliers = [];
  for (const [id, m] of window.scada.machines.entries()) {
    const node = nodeByName.get(id);
    if (!node) continue;
    const loadedCenter = new THREE.Box3()
      .setFromObject(node)
      .getCenter(new THREE.Vector3());
    const srcPos = m.group.position;
    const dxz = Math.hypot(
      loadedCenter.x - srcPos.x,
      loadedCenter.z - srcPos.z,
    );
    maxSourcePosOffsetXZ = Math.max(maxSourcePosOffsetXZ, dxz);
    if (dxz > 1.0) {
      sourcePosOutliers.push({ id, dxz: Math.round(dxz * 1000) / 1000 });
    }
  }

  return {
    totalNodes,
    meshNodes,
    totalTriangles: Math.round(totalTriangles),
    unnamedCount: unnamed.length,
    duplicateNames: [...new Set(duplicates)],
    foundMachines: machinesCheck.found,
    expectedMachineCount: expected.sourceMachineCount,
    missingMachines: machinesCheck.missing,
    machineBboxDiffs: machinesCheck.diffs,
    maxMachineDeltaMeters: Math.round(machinesCheck.maxDelta * 1e6) / 1e6,
    maxSourcePosOffsetXZ: Math.round(maxSourcePosOffsetXZ * 1e4) / 1e4,
    sourcePosOutliers,
    foundRobots: robotsCheck.found,
    missingRobots: robotsCheck.missing,
    robotBboxDiffs: robotsCheck.diffs,
    maxRobotDeltaMeters: Math.round(robotsCheck.maxDelta * 1e6) / 1e6,
  };
}
