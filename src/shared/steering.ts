import { MathUtils, Quaternion, Vector3 } from 'three';
import { config } from './config';

/** Steering wheel angle in degrees, clockwise as the user sees it. Null when nearly flat. */
export function wheelAngle(yUp: Quaternion): number | null {
  // Gravity gives this angle, so it does not drift.
  const up = new Vector3(0, 1, 0).applyQuaternion(yUp.clone().invert());
  if (Math.hypot(up.x, up.y) < config.steering.minUpright) return null;
  return MathUtils.radToDeg(Math.atan2(-up.x, up.y));
}

/** Steering from -1 (left) to 1 (right), relative to a neutral angle. */
export class SteeringInput {
  sensitivity: number = config.steering.defaultSensitivity;
  /** Degrees from neutral. Holds its last value while the phone is nearly flat. */
  angle = 0;
  /** False while the phone is too flat to measure. */
  reliable = true;
  private neutral: number | null = null;

  /** Takes any Y-up orientation. Its heading does not matter. */
  update(yUp: Quaternion): void {
    const wheel = wheelAngle(yUp);
    this.reliable = wheel !== null;
    if (wheel === null || this.neutral === null) return;
    this.angle = MathUtils.euclideanModulo(wheel - this.neutral + 180, 360) - 180;
  }

  /** Makes the current angle straight ahead. False if the phone is too flat. */
  setNeutral(yUp: Quaternion): boolean {
    const wheel = wheelAngle(yUp);
    if (wheel === null) return false;
    this.neutral = wheel;
    this.angle = 0;
    return true;
  }

  get value(): number {
    const { deadZoneDeg, fullTurnDeg } = config.steering;
    const turn = Math.max(0, Math.abs(this.angle) - deadZoneDeg) / (fullTurnDeg - deadZoneDeg);
    return Math.sign(this.angle) * Math.min(1, turn * this.sensitivity);
  }
}
