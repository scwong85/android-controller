import { Euler, MathUtils, Quaternion } from 'three';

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
