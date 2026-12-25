import { config } from '../shared/config';
import type { MotionPeak } from '../shared/protocol';

/** Magnitudes: rotation in degrees per second, acceleration in m/s² without gravity. */
export interface MotionSample {
  time: number;
  rotation: number;
  acceleration: number;
}

/** Detects a fast, sharp wrist movement. */
export class FlickDetector {
  private rotatedAt = -Infinity;
  private acceleratedAt = -Infinity;
  private flickedAt = -Infinity;

  constructor(
    private readonly minimum: MotionPeak = {
      rotation: config.flick.minRotation,
      acceleration: config.flick.minAcceleration,
    },
  ) {}

  /** True once per flick. */
  push({ time, rotation, acceleration }: MotionSample): boolean {
    const c = config.flick;
    if (time - this.flickedAt < c.cooldownMs) return false;
    if (rotation > this.minimum.rotation) this.rotatedAt = time;
    if (acceleration > this.minimum.acceleration) this.acceleratedAt = time;
    if (time - this.rotatedAt > c.coincidenceMs) return false;
    if (time - this.acceleratedAt > c.coincidenceMs) return false;
    this.flickedAt = time;
    this.rotatedAt = this.acceleratedAt = -Infinity;
    return true;
  }
}

/** Streams `devicemotion`. `onMissing` fires if no complete reading arrives in time. */
export function startMotion(
  onSample: (sample: MotionSample) => void,
  onMissing: () => void,
): () => void {
  const timer = setTimeout(onMissing, config.sensor.firstReadingTimeoutMs);
  const listener = (e: DeviceMotionEvent) => {
    const r = e.rotationRate;
    const a = e.acceleration;
    if (typeof r?.alpha !== 'number' || typeof a?.x !== 'number') return;
    clearTimeout(timer);
    onSample({
      time: performance.now(),
      rotation: Math.hypot(r.alpha, r.beta ?? 0, r.gamma ?? 0),
      acceleration: Math.hypot(a.x, a.y ?? 0, a.z ?? 0),
    });
  };
  window.addEventListener('devicemotion', listener);
  return () => {
    clearTimeout(timer);
    window.removeEventListener('devicemotion', listener);
  };
}
