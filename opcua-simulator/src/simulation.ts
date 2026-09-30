/**
 * Lõi mô phỏng SCADA, thuần logic và có tính xác định.
 *
 * KHÔNG dùng timer, Date.now() hoặc Math.random() bên trong domain logic:
 * caller truyền deltaMs vào tick() để test có thể tái lập kết quả.
 */

export interface SimulationSnapshot {
  temperature: number;
  pressure: number;
  flowRate: number;
  tankLevel: number;
  running: boolean;
  alarm: boolean;
  setpoint: number;
}

export const LIMITS = {
  temperatureMin: 0,
  temperatureMax: 120,
  pressureMin: 1,
  pressureMax: 6,
  flowRateMin: 0,
  flowRateMax: 100,
  tankLevelMin: 0,
  tankLevelMax: 100,
  setpointMin: 0,
  setpointMax: 120,
} as const;

/** Ngưỡng cảnh báo. */
const ALARM_TEMP_OVERSHOOT = 10;
const ALARM_TANK_LEVEL = 90;

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Giá trị của node tải thứ `index` tại chu kỳ `tick`. Node i chỉ đổi mỗi
 * (i % 10) + 1 chu kỳ, nên mỗi chu kỳ chỉ một phần node thay đổi, giống PLC thật.
 */
export function loadTagValue(index: number, tick: number): number {
  const step = Math.floor(tick / ((index % 10) + 1));
  return Math.round((50 + 50 * Math.sin(step / 5 + index)) * 100) / 100;
}

export class Simulation {
  private temperature = 25;
  private pressure = 3.5;
  private flowRate = 0;
  private tankLevel = 50;
  private running = true;
  private setpoint = 60;

  /** Tổng thời gian đã mô phỏng (ms), dùng cho các dạng sóng xác định. */
  private elapsedMs = 0;

  constructor(
    initial?: Partial<Pick<SimulationSnapshot, 'running' | 'setpoint'>>,
  ) {
    if (initial?.running !== undefined) {
      this.running = initial.running;
    }
    if (initial?.setpoint !== undefined) {
      this.setpoint = clamp(
        initial.setpoint,
        LIMITS.setpointMin,
        LIMITS.setpointMax,
      );
    }
  }

  /**
   * Tiến mô phỏng lên deltaMs mili giây.
   * deltaMs phải là số hữu hạn không âm.
   */
  tick(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs < 0) {
      throw new RangeError(
        `deltaMs phải là số hữu hạn không âm, nhận ${deltaMs}.`,
      );
    }

    this.elapsedMs += deltaMs;
    const seconds = deltaMs / 1000;
    const t = this.elapsedMs / 1000;

    if (this.running) {
      // Temperature tiến dần về Setpoint theo hệ số bậc nhất, kèm dao động nhỏ.
      const approach = 0.5 * seconds; // hằng số thời gian ~2s
      const oscillation = 0.8 * Math.sin(2 * Math.PI * (t / 5));
      this.temperature +=
        (this.setpoint - this.temperature) * Math.min(approach, 1);
      this.temperature = clamp(
        this.temperature + oscillation * seconds,
        LIMITS.temperatureMin,
        LIMITS.temperatureMax,
      );

      // FlowRate dao động 20..90 khi chạy.
      this.flowRate = clamp(
        55 + 35 * Math.sin(2 * Math.PI * (t / 8)),
        LIMITS.flowRateMin,
        LIMITS.flowRateMax,
      );

      // TankLevel dạng tam giác 0..100 theo thời gian.
      const period = 60; // giây cho một chu kỳ đầy
      const phase = (t % period) / period; // 0..1
      const triangle = phase < 0.5 ? phase * 2 : (1 - phase) * 2; // 0..1..0
      this.tankLevel = clamp(
        triangle * 100,
        LIMITS.tankLevelMin,
        LIMITS.tankLevelMax,
      );
    } else {
      // Khi dừng: FlowRate về 0; TankLevel rò rỉ giảm nhẹ; nhiệt độ nguội dần về môi trường.
      this.flowRate = 0;
      this.tankLevel = clamp(
        this.tankLevel - 0.5 * seconds,
        LIMITS.tankLevelMin,
        LIMITS.tankLevelMax,
      );
      const ambient = 25;
      this.temperature = clamp(
        this.temperature +
          (ambient - this.temperature) * Math.min(0.2 * seconds, 1),
        LIMITS.temperatureMin,
        LIMITS.temperatureMax,
      );
    }

    // Pressure luôn dao động dạng sin 1..6 bar.
    this.pressure = clamp(
      3.5 + 2.5 * Math.sin(2 * Math.PI * (t / 10)),
      LIMITS.pressureMin,
      LIMITS.pressureMax,
    );
  }

  /** Trạng thái Alarm dẫn xuất từ nhiệt độ và mức bồn. */
  private computeAlarm(): boolean {
    return (
      this.temperature > this.setpoint + ALARM_TEMP_OVERSHOOT ||
      this.tankLevel > ALARM_TANK_LEVEL
    );
  }

  /** Ghi Running. Chỉ chấp nhận boolean. Trả về true nếu ghi thành công. */
  setRunning(value: unknown): boolean {
    if (typeof value !== 'boolean') {
      return false;
    }
    this.running = value;
    return true;
  }

  /** Ghi Setpoint. Chỉ chấp nhận số hữu hạn trong khoảng cho phép. */
  setSetpoint(value: unknown): boolean {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return false;
    }
    if (value < LIMITS.setpointMin || value > LIMITS.setpointMax) {
      return false;
    }
    this.setpoint = value;
    return true;
  }

  getRunning(): boolean {
    return this.running;
  }

  getSetpoint(): number {
    return this.setpoint;
  }

  /** Ảnh chụp toàn bộ giá trị hiện tại. */
  /** Giá trị node tải thứ `index`, theo số chu kỳ `intervalMs` đã mô phỏng. */
  loadTagValue(index: number, intervalMs: number): number {
    return loadTagValue(index, Math.floor(this.elapsedMs / intervalMs));
  }

  snapshot(): SimulationSnapshot {
    return {
      temperature: this.temperature,
      pressure: this.pressure,
      flowRate: this.flowRate,
      tankLevel: this.tankLevel,
      running: this.running,
      alarm: this.computeAlarm(),
      setpoint: this.setpoint,
    };
  }
}
