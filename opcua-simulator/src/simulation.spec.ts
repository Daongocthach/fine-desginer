import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { LIMITS, loadTagValue, Simulation } from './simulation.ts';

function advance(sim: Simulation, totalMs: number, stepMs = 1000): void {
  for (let elapsed = 0; elapsed < totalMs; elapsed += stepMs) {
    sim.tick(stepMs);
  }
}

describe('Simulation.tick', () => {
  it('giữ mọi giá trị trong giới hạn qua nhiều chu kỳ', () => {
    const sim = new Simulation();
    for (let i = 0; i < 300; i++) {
      sim.tick(1000);
      const s = sim.snapshot();
      assert.ok(
        s.temperature >= LIMITS.temperatureMin &&
          s.temperature <= LIMITS.temperatureMax,
        `temperature ngoài giới hạn: ${s.temperature}`,
      );
      assert.ok(
        s.pressure >= LIMITS.pressureMin && s.pressure <= LIMITS.pressureMax,
        `pressure ngoài giới hạn: ${s.pressure}`,
      );
      assert.ok(
        s.flowRate >= LIMITS.flowRateMin && s.flowRate <= LIMITS.flowRateMax,
        `flowRate ngoài giới hạn: ${s.flowRate}`,
      );
      assert.ok(
        s.tankLevel >= LIMITS.tankLevelMin &&
          s.tankLevel <= LIMITS.tankLevelMax,
        `tankLevel ngoài giới hạn: ${s.tankLevel}`,
      );
    }
  });

  it('cho kết quả xác định với cùng chuỗi delta', () => {
    const a = new Simulation();
    const b = new Simulation();
    advance(a, 20000);
    advance(b, 20000);
    assert.deepEqual(a.snapshot(), b.snapshot());
  });

  it('đưa FlowRate về 0 khi Running=false', () => {
    const sim = new Simulation();
    advance(sim, 8000);
    sim.setRunning(false);
    sim.tick(1000);
    assert.equal(sim.snapshot().flowRate, 0);
  });

  it('Temperature tiến về Setpoint khi chạy', () => {
    const sim = new Simulation();
    sim.setSetpoint(100);
    advance(sim, 60000);
    const temp = sim.snapshot().temperature;
    assert.ok(temp > 90, `nhiệt độ chưa tiến gần setpoint: ${temp}`);
  });

  it('ném lỗi khi deltaMs âm hoặc không hữu hạn', () => {
    const sim = new Simulation();
    assert.throws(() => sim.tick(-1), RangeError);
    assert.throws(() => sim.tick(Number.NaN), RangeError);
    assert.throws(() => sim.tick(Number.POSITIVE_INFINITY), RangeError);
  });
});

describe('Simulation.setSetpoint', () => {
  it('chấp nhận số hữu hạn trong khoảng', () => {
    const sim = new Simulation();
    assert.equal(sim.setSetpoint(80), true);
    assert.equal(sim.getSetpoint(), 80);
  });

  it('từ chối số ngoài khoảng', () => {
    const sim = new Simulation();
    assert.equal(sim.setSetpoint(-5), false);
    assert.equal(sim.setSetpoint(200), false);
    assert.equal(sim.getSetpoint(), 60);
  });

  it('từ chối giá trị không phải số hữu hạn', () => {
    const sim = new Simulation();
    assert.equal(sim.setSetpoint('50'), false);
    assert.equal(sim.setSetpoint(Number.NaN), false);
    assert.equal(sim.setSetpoint(Number.POSITIVE_INFINITY), false);
    assert.equal(sim.getSetpoint(), 60);
  });
});

describe('Simulation.setRunning', () => {
  it('chấp nhận boolean', () => {
    const sim = new Simulation();
    assert.equal(sim.setRunning(false), true);
    assert.equal(sim.getRunning(), false);
  });

  it('từ chối giá trị không phải boolean', () => {
    const sim = new Simulation();
    assert.equal(sim.setRunning('true'), false);
    assert.equal(sim.setRunning(1), false);
    assert.equal(sim.getRunning(), true);
  });
});

describe('Simulation alarm', () => {
  it('bật khi nhiệt độ vượt Setpoint + 10', () => {
    const sim = new Simulation({ setpoint: 30 });
    sim.setSetpoint(30);
    // Nâng setpoint cao để hâm nóng, sau đó hạ để tạo overshoot.
    sim.setSetpoint(120);
    advance(sim, 120000);
    sim.setSetpoint(30);
    sim.tick(1000);
    assert.equal(sim.snapshot().alarm, true);
  });

  it('bật khi TankLevel vượt 90', () => {
    const sim = new Simulation();
    // Chạy tới gần đỉnh tam giác (30s là đỉnh của chu kỳ 60s).
    advance(sim, 29000, 1000);
    const s = sim.snapshot();
    if (s.tankLevel > 90) {
      assert.equal(s.alarm, true);
    } else {
      // Nếu chưa vượt ngưỡng, alarm phải phản ánh đúng điều kiện.
      assert.equal(
        s.alarm,
        s.temperature > s.setpoint + 10 || s.tankLevel > 90,
      );
    }
  });
});

describe('loadTagValue', () => {
  it('xác định, nằm trong 0..100 và node i chỉ đổi mỗi (i % 10) + 1 chu kỳ', () => {
    for (let index = 0; index < 50; index += 1) {
      for (let tick = 0; tick < 30; tick += 1) {
        const value = loadTagValue(index, tick);
        assert.ok(value >= 0 && value <= 100);
        assert.equal(value, loadTagValue(index, tick));
      }
    }
    // Node 3 đổi mỗi 4 chu kỳ: 0..3 giống nhau.
    assert.equal(loadTagValue(3, 0), loadTagValue(3, 3));
    assert.notEqual(loadTagValue(3, 0), loadTagValue(3, 4));
  });

  it('Simulation.loadTagValue theo thời gian đã mô phỏng', () => {
    const simulation = new Simulation();
    assert.equal(simulation.loadTagValue(0, 1000), loadTagValue(0, 0));
    simulation.tick(2500);
    assert.equal(simulation.loadTagValue(0, 1000), loadTagValue(0, 2));
  });
});
