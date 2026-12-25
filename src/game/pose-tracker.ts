import { Quaternion } from 'three';
import { config } from '../shared/config';
import { headingOf, removeHeading, smoothingFactor, toYUp } from '../shared/pose';

/** Turns received poses into the orientation to display. */
export class PoseTracker {
  tauMs: number = config.smoothing.defaultTauMs;
  private latest: Quaternion | null = null;
  private yaw0: number | null = null;
  private snap = true;
  private readonly shown = new Quaternion();

  /** For a new connection. The first usable pose then sets the heading. */
  reset(): void {
    this.latest = null;
    this.yaw0 = null;
    this.snap = true;
  }

  /** Takes a device-to-world rotation with Z up. */
  push(q: readonly [number, number, number, number]): void {
    this.latest = toYUp(new Quaternion(...q).normalize());
    if (this.yaw0 === null) this.recenter();
  }

  /** Makes the current heading the forward direction, and keeps the tilt. */
  recenter(): void {
    const heading = this.latest && headingOf(this.latest);
    if (heading === null) return;
    this.yaw0 = heading;
    this.snap = true;
  }

  /** Advances the smoothing. The result is reused between calls. */
  update(dtMs: number): Quaternion {
    if (this.latest) {
      const target = removeHeading(this.latest, this.yaw0 ?? 0);
      if (this.snap) this.shown.copy(target);
      else this.shown.slerp(target, smoothingFactor(dtMs, this.tauMs));
      this.snap = false;
    }
    return this.shown;
  }
}
