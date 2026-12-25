import { Euler, MathUtils, Quaternion, Vector3 } from 'three';

/** Angles in degrees, named as in the `deviceorientation` event. */
export interface DeviceAngles {
  alpha: number;
  beta: number;
  gamma: number;
}

/** Device-to-world rotation (Z up) from `deviceorientation` angles. */
export function anglesToQuaternion({ alpha, beta, gamma }: DeviceAngles): Quaternion {
  const { degToRad } = MathUtils;
  return new Quaternion().setFromEuler(
    new Euler(degToRad(beta), degToRad(gamma), degToRad(alpha), 'ZXY'),
  );
}

/**
 * Readable angles for display. Beta stays within ±90, and alpha and gamma are
 * ambiguous when the phone is upright, so do not use this for control.
 */
export function quaternionToAngles(q: Quaternion): DeviceAngles {
  const { radToDeg } = MathUtils;
  const e = new Euler().setFromQuaternion(q, 'ZXY');
  return { alpha: radToDeg(e.z), beta: radToDeg(e.x), gamma: radToDeg(e.y) };
}

const Y_AXIS = new Vector3(0, 1, 0);
const Z_UP_TO_Y_UP = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

/** From the sensors' Z-up world to three.js's Y-up world. */
export function toYUp(q: Quaternion): Quaternion {
  return Z_UP_TO_Y_UP.clone().multiply(q);
}

/**
 * Heading of a Y-up orientation, in radians. Works with the phone flat or upright
 * in portrait. Null when the phone points in no clear horizontal direction.
 */
export function headingOf(yUp: Quaternion): number | null {
  const f = new Vector3(0, 1, -1).applyQuaternion(yUp);
  return Math.hypot(f.x, f.z) < 0.1 ? null : Math.atan2(-f.x, -f.z);
}

/** Turns a Y-up orientation so that `yaw0` faces forward. Tilt is untouched. */
export function removeHeading(yUp: Quaternion, yaw0: number): Quaternion {
  return new Quaternion().setFromAxisAngle(Y_AXIS, -yaw0).multiply(yUp);
}

/** Slerp factor that smooths equally at any frame rate. */
export function smoothingFactor(dtMs: number, tauMs: number): number {
  return tauMs <= 0 ? 1 : 1 - Math.exp(-dtMs / tauMs);
}
