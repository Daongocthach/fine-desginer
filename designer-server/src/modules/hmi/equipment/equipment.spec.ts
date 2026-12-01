import { BadRequestException } from '@nestjs/common';
import { isValidMeshFile } from '../model-files';
import { GlbGeometry } from '../model-geometry';
import { modelPartTree, type ModelPart } from '../model-parts';
import { EQUIPMENT_KINDS, generateEquipment } from '.';

function flat(parts: ModelPart[]): ModelPart[] {
  return parts.flatMap((part) => [part, ...flat(part.children)]);
}

describe('equipment generator', () => {
  it.each(EQUIPMENT_KINDS.map((kind) => kind.kind))(
    '%s builds a GLB the viewer reads, standing on the floor',
    (kind) => {
      const model = generateEquipment(kind);
      expect(isValidMeshFile('glb', model.glb)).toBe(true);
      const geometry = GlbGeometry.parse(Buffer.from(model.glb));
      const bounds = geometry.bounds()!;
      expect(bounds).toBeDefined();
      // Same box as reported, standing on y = 0 (fans on a stand too).
      const size = [0, 1, 2].map((axis) => bounds.max[axis] - bounds.min[axis]);
      size.forEach((side, axis) =>
        expect(side).toBeCloseTo(model.size[axis], 2),
      );
      expect(bounds.min[1]).toBeGreaterThanOrEqual(-1e-3);
      expect(bounds.min[1]).toBeLessThan(0.05);
      // Every part the motions name is in the viewer's tree, under its name.
      const tree = flat(modelPartTree('glb', model.glb, kind));
      const names = new Set(tree.map((part) => part.name));
      for (const part of model.parts) expect(names).toContain(part);
      for (const motion of model.motions) {
        expect(names).toContain(motion.part);
        expect(motion.pivot.every(Number.isFinite)).toBe(true);
      }
    },
  );

  it('fills defaults and rejects wrong params with the allowed ones', () => {
    expect(generateEquipment('tank').params).toMatchObject({
      diameter: 1.6,
      head: 'dished',
    });
    expect(() => generateEquipment('tank', { diametre: 2 })).toThrow(
      /Có: diameter/,
    );
    expect(() => generateEquipment('tank', { diameter: 999 })).toThrow(
      BadRequestException,
    );
    expect(() => generateEquipment('boiler')).toThrow(/Có: tank/);
  });

  it('follows the sizes it is given', () => {
    const small = generateEquipment('tank', {
      diameter: 1,
      height: 1,
      legs: 0,
    });
    const tall = generateEquipment('tank', { diameter: 1, height: 3, legs: 0 });
    expect(tall.size[1] - small.size[1]).toBeCloseTo(2, 3);
    expect(small.size[0]).toBeCloseTo(1, 2);
  });

  it('nests robot links so each joint pivots where the previous link ends', () => {
    const robot = generateEquipment('robot_arm', { reach: 1.4 });
    const tree = modelPartTree('glb', robot.glb, 'robot');
    const keys = new Map(flat(tree).map((part) => [part.name, part.key]));
    expect(keys.get('UpperArm')!.startsWith(`${keys.get('LowerArm')}/`)).toBe(
      true,
    );
    const pivot = (name: string) =>
      robot.motions.find((motion) => motion.part === name)!.pivot;
    expect(pivot('UpperArm')[1]).toBeGreaterThan(pivot('LowerArm')[1]);
    expect(pivot('Wrist')[0]).toBeGreaterThan(pivot('UpperArm')[0]);
  });

  it('gives move travel as % of the largest side', () => {
    const cylinder = generateEquipment('cylinder', { stroke: 0.3, bore: 0.08 });
    const rod = cylinder.motions.find((motion) => motion.part === 'Rod')!;
    const largest = Math.max(...cylinder.size);
    expect(rod.percentRange![1]).toBeCloseTo((0.3 / largest) * 100, 1);
  });

  it('builds custom models from primitives with parents and joints', () => {
    const model = generateEquipment(
      'custom',
      {},
      [
        { name: 'Post', shape: 'box', size: [0.2, 2, 0.2], at: [0, 1, 0] },
        {
          name: 'Boom',
          shape: 'cylinder',
          size: [0.1, 1.5],
          parent: 'Post',
          at: [0, 1, 0],
          offset: [0.75, 0, 0],
          rotate: [0, 0, 90],
          motion: 'angle',
          axis: 'y',
          limits: [-90, 90],
        },
      ],
      'Crane',
    );
    const tree = modelPartTree('glb', model.glb, 'Crane');
    expect(tree[0].name).toBe('Crane');
    expect(flat(tree).find((part) => part.name === 'Boom')!.key).toBe('0/0/0');
    expect(model.motions[0]).toMatchObject({ part: 'Boom', pivot: [0, 2, 0] });
    expect(model.size[0]).toBeCloseTo(1.6, 3);
    expect(() =>
      generateEquipment('custom', {}, [
        { name: 'A', shape: 'box', size: [1, 1, 1], parent: 'B' },
        { name: 'B', shape: 'box', size: [1, 1, 1], parent: 'A' },
      ]),
    ).toThrow(/vòng parent/);
    expect(() =>
      generateEquipment('custom', {}, [
        { name: 'A', shape: 'blob', size: [1] },
      ]),
    ).toThrow(/shape/);
  });
});
