import { BadRequestException } from '@nestjs/common';
import { isValidMeshFile } from '../model-files';
import { GlbGeometry } from '../model-geometry';
import { modelPartTree, type ModelPart } from '../model-parts';
import { EQUIPMENT_KINDS, generateEquipment } from '.';
import { SIGNAL_KEY_RE, signalKey } from './signals';
import { readEquipmentTag } from './store-generated';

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

  it.each(EQUIPMENT_KINDS.map((kind) => kind.kind))(
    '%s has a category and valid, unique signal keys',
    (kind) => {
      expect(
        EQUIPMENT_KINDS.find((item) => item.kind === kind)!.category,
      ).toMatch(
        /^(process|piping|valves|drives|conveying|motion|electrical|structure)$/,
      );
      const model = generateEquipment(kind);
      expect(model.signals).toHaveLength(
        model.motions.length +
          model.signals.filter((signal) =>
            ['level', 'light'].includes(signal.kind),
          ).length,
      );
      const keys = model.signals.map((signal) => signal.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const signal of model.signals) {
        expect(signal.key).toMatch(SIGNAL_KEY_RE);
        expect(['color', 'visible', 'blink', 'speed']).not.toContain(
          signal.key,
        );
        expect(model.parts).toContain(signal.part);
        expect(signal.pivot.every(Number.isFinite)).toBe(true);
      }
      for (const port of model.ports) {
        expect(Math.hypot(...port.dir)).toBeCloseTo(1, 3);
        expect(port.at.every(Number.isFinite)).toBe(true);
      }
      expect(readEquipmentTag(model.glb)).toEqual({
        kind,
        params: model.params,
      });
    },
  );

  it('gives tanks and silos a level body growing from their bottom', () => {
    for (const kind of ['tank', 'silo', 'mixer']) {
      const model = generateEquipment(kind);
      const level = model.signals.find((signal) => signal.kind === 'level')!;
      expect(level).toMatchObject({ key: 'level', part: 'Liquid' });
      const geometry = GlbGeometry.parse(Buffer.from(model.glb));
      const tree = flat(modelPartTree('glb', model.glb, kind));
      expect(tree.map((part) => part.name)).toContain('Liquid');
      // The fill starts at its node origin and stays inside the model.
      expect(level.pivot[1]).toBeGreaterThan(0);
      expect(level.pivot[1]).toBeLessThan(geometry.bounds()!.max[1]);
    }
    const mixer = generateEquipment('mixer');
    expect(mixer.signals.map((signal) => signal.key)).toEqual([
      'agitator',
      'level',
    ]);
    expect(mixer.signals[0]).toMatchObject({ kind: 'spin', axis: 'y' });
  });

  it('puts ports at the open ends of piping and on process equipment', () => {
    const pipe = generateEquipment('pipe', { length: 3, diameter: 0.2 });
    expect(pipe.ports).toEqual([
      { name: 'a', at: [-1.5, 0.16, 0], dir: [-1, 0, 0] },
      { name: 'b', at: [1.5, 0.16, 0], dir: [1, 0, 0] },
    ]);
    const elbow = generateEquipment('elbow', {
      diameter: 0.1,
      bendRadius: 0.2,
    });
    expect(elbow.ports.map((port) => port.dir)).toEqual([
      [0, 0, -1],
      [-1, 0, 0],
    ]);
    // Both ends of the bend lie on the model box faces they point out of.
    const [a, b] = elbow.ports;
    expect(a.at[2]).toBeCloseTo(-elbow.size[2] / 2, 3);
    expect(b.at[0]).toBeCloseTo(-elbow.size[0] / 2, 3);
    expect(elbow.size[0]).toBeCloseTo(0.25, 3);
    const tee = generateEquipment('tee');
    expect(tee.ports.map((port) => port.name)).toEqual(['a', 'b', 'branch']);
    expect(tee.size[2]).toBeCloseTo(0.15 + 0.05, 3);
    expect(tee.ports[2].at[2]).toBeCloseTo(tee.size[2] / 2, 3);
    for (const kind of ['pump', 'valve', 'tank', 'heat_exchanger', 'conveyor'])
      expect(generateEquipment(kind).ports.length).toBeGreaterThanOrEqual(1);
    const valve = generateEquipment('valve');
    expect(valve.ports[1].at[0]).toBeCloseTo(-valve.ports[0].at[0], 4);
  });

  it('lights a stack light per lamp, top-down red/amber/green/blue/white', () => {
    const three = generateEquipment('stack_light');
    expect(three.signals.map((signal) => signal.key)).toEqual([
      'red',
      'amber',
      'green',
    ]);
    expect(three.signals[0]).toMatchObject({
      kind: 'light',
      part: 'RedLamp',
      color: '#ef4444',
    });
    const pivot = (name: string) =>
      three.signals.find((signal) => signal.part === name)!.pivot[1];
    expect(pivot('RedLamp')).toBeGreaterThan(pivot('AmberLamp'));
    const five = generateEquipment('stack_light', { lamps: 5 });
    expect(five.signals.map((signal) => signal.key)).toEqual([
      'red',
      'amber',
      'green',
      'blue',
      'white',
    ]);
  });

  it('keeps motions and adds one signal per motion with limits', () => {
    const robot = generateEquipment('robot_arm');
    expect(robot.signals.map((signal) => signal.key)).toEqual([
      'turret',
      'lowerarm',
      'upperarm',
      'wrist',
      'tool',
    ]);
    expect(robot.signals[0]).toMatchObject({ limits: [-170, 170] });
    const cylinder = generateEquipment('cylinder', { stroke: 0.3 });
    expect(cylinder.signals[0]).toMatchObject({
      key: 'rod',
      kind: 'move',
      axis: 'x',
      limits: [0, 0.3],
    });
    const rollers = generateEquipment('conveyor', { type: 'roller' });
    expect(rollers.signals[0].key).toBe('roller1');
  });

  it('derives keys that avoid object properties and repeats', () => {
    const used = new Set<string>();
    expect(signalKey('Speed', used)).toBe('speed2');
    expect(signalKey('Arm', used)).toBe('arm');
    expect(signalKey('ARM', used)).toBe('arm2');
    expect(signalKey('9 Color', used)).toBe('color2');
    expect(signalKey('VeryLongPartNameIndeed', used)).toBe('verylongpartname');
    expect(signalKey('VeryLongPartNameIndeed2', used)).toBe('verylongpartnam2');
    expect(signalKey('___', used)).toBe('part');
  });
});
