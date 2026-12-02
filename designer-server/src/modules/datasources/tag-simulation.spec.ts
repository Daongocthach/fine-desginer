import { simulateTagValue } from './tag-simulation';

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
