import { simulateTagValue, simulationFrozen } from './tag-simulation';

describe('simulateTagValue keyframes', () => {
  const config = {
    simulation: {
      mode: 'keyframes',
      periodMs: 1000,
      points: [
        [0, 0],
        [400, 40],
        [800, -40],
      ],
    },
  };

  it('interpolates between points', () => {
    expect(simulateTagValue('FLOAT', config, 0)).toBe(0);
    expect(simulateTagValue('FLOAT', config, 200)).toBeCloseTo(20);
    expect(simulateTagValue('FLOAT', config, 600)).toBeCloseTo(0);
  });

  it('runs from the last point back to the first across the period', () => {
    expect(simulateTagValue('FLOAT', config, 900)).toBeCloseTo(-20);
    expect(simulateTagValue('FLOAT', config, 2200)).toBeCloseTo(20);
  });

  it('shifts the cycle by offsetMs', () => {
    const shifted = {
      simulation: { ...config.simulation, offsetMs: 200 },
    };
    expect(simulateTagValue('FLOAT', shifted, 0)).toBeCloseTo(20);
  });

  it('falls back to min without usable points', () => {
    const empty = { simulation: { mode: 'keyframes', points: 'x', min: 5 } };
    expect(simulateTagValue('FLOAT', empty, 0)).toBe(5);
  });
});

describe('frozen simulation (runtime without simulation)', () => {
  it('freezes only on the runtime of a project without runtime simulation', () => {
    expect(simulationFrozen('runtime', false)).toBe(true);
    expect(simulationFrozen('runtime', true)).toBe(false);
    expect(simulationFrozen('designer', false)).toBe(false);
  });
  it('rests at the initial value whatever the mode and time', () => {
    const sine = { simulation: { mode: 'sine', min: 10, max: 90 } };
    expect(simulateTagValue('FLOAT', sine, 1234, true)).toBe(10);
    expect(simulateTagValue('FLOAT', sine, 9876, true)).toBe(10);
    const toggle = { simulation: { mode: 'toggle', periodMs: 100 } };
    expect(simulateTagValue('BOOL', toggle, 0, true)).toBe(false);
    expect(simulateTagValue('BOOL', toggle, 150, true)).toBe(false);
    const constant = { simulation: { mode: 'sawtooth', value: 42 } };
    expect(simulateTagValue('INT', constant, 500, true)).toBe(42);
  });
});
