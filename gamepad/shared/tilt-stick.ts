import { MathUtils, Quaternion, Vector3 } from 'three';
import { config } from '../../src/shared/config';
import type { TeachStep } from '../../src/shared/protocol';

/** How far the phone tilted from neutral, in degrees: to its right, and forward. */
export type TiltPoint = [right: number, forward: number];

/** The tilt that stands for each stick direction. */
export type Directions = Record<Exclude<TeachStep, 'start'>, TiltPoint>;

/** Around the stick, with where each one points it. */
const AROUND: [keyof Directions, [number, number]][] = [
  ['up', [0, 1]],
  ['right', [1, 0]],
  ['down', [0, -1]],
  ['left', [-1, 0]],
];

/** Which way is up, seen from the phone. From gravity, so it does not drift. */
export function upVector(q: readonly [number, number, number, number]): Vector3 {
  return new Vector3(0, 0, 1).applyQuaternion(new Quaternion(...q).normalize().invert());
}

/** The shortest tilt that leads from `neutral` to `up`. */
export function tiltBetween(neutral: Vector3, up: Vector3): TiltPoint {
  // Tilting to the right moves `up` towards the phone's left edge.
  const right = new Vector3(-1, 0, 0).projectOnPlane(neutral);
  if (right.length() < 0.1) right.set(0, 1, 0).projectOnPlane(neutral);
  right.normalize();
  const forward = new Vector3().crossVectors(neutral, right);
  const along = up.clone().projectOnPlane(neutral);
  if (along.length() < 1e-6) return [0, 0];
  along.setLength(MathUtils.radToDeg(neutral.angleTo(up)));
  return [along.dot(right), along.dot(forward)];
}

/** Used until the user has shown their own. `angle` is the tilt for full speed. */
export function defaultDirections(neutral: Vector3, angle: number): Directions {
  const far = angle / config.gamepad.tiltFullShare;
  // Gravity shows less of a wrist roll the further the phone leans back, so make up for it.
  const side = far * Math.max(0.5, Math.abs(neutral.z));
  return { up: [0, far], right: [side, 0], down: [0, -far], left: [-side, 0] };
}

/** False if a tilt was too small, or two directions were too alike or in a mixed-up order. */
export function areUsable(directions: Directions): boolean {
  const points = AROUND.map(([name]) => directions[name]);
  if (points.some((p) => !(Math.hypot(...p) >= config.gamepad.minTaughtTilt))) return false;
  const turns = points.map((a, i) => {
    const b = points[(i + 1) % points.length];
    return MathUtils.radToDeg(Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]));
  });
  // All the same way round. Mirrored is fine, for example with up and down swapped.
  const sign = Math.sign(turns[0]);
  return turns.every((t) => t * sign >= 30 && t * sign <= 150);
}

/** Stick position for a tilt, blending the two nearest directions. */
export function tiltToStick(tilt: TiltPoint, directions: Directions): [number, number] {
  for (let i = 0; i < AROUND.length; i++) {
    const [nameA, stickA] = AROUND[i];
    const [nameB, stickB] = AROUND[(i + 1) % AROUND.length];
    const a = directions[nameA];
    const b = directions[nameB];
    const det = a[0] * b[1] - a[1] * b[0];
    const partA = (tilt[0] * b[1] - tilt[1] * b[0]) / det;
    const partB = (a[0] * tilt[1] - a[1] * tilt[0]) / det;
    if (!(partA >= -1e-9 && partB >= -1e-9)) continue;
    const x = partA * stickA[0] + partB * stickB[0];
    const y = partA * stickA[1] + partB * stickB[1];
    const length = Math.hypot(x, y);
    const { tiltDeadShare, tiltFullShare } = config.gamepad;
    if (length <= tiltDeadShare) return [0, 0];
    const amount = Math.min(1, (length - tiltDeadShare) / (tiltFullShare - tiltDeadShare));
    return [(x / length) * amount, (y / length) * amount];
  }
  return [0, 0];
}
