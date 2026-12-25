import { MathUtils } from 'three';
import { config } from '../shared/config';
import { smoothingFactor } from '../shared/pose';

export type GateResult = 'clean' | 'hit' | 'missed';

export interface Gate {
  /** Along the road. */
  distance: number;
  /** Centre, positive to the right. */
  x: number;
  result: GateResult | null;
}

/** One drive through the cones. No rendering here. */
export class SteeringRun {
  readonly gates: Gate[] = [];
  distance = 0;
  x = 0;
  /** Radians, positive to the right. */
  heading = 0;
  private next = 0;

  constructor(random: () => number = Math.random) {
    const c = config.course;
    const limit = c.roadHalfWidth - c.gateHalfWidth;
    let x = 0;
    for (let i = 0; i < c.gates; i++) {
      x = MathUtils.clamp(x + (random() * 2 - 1) * c.gateShift, -limit, limit);
      this.gates.push({ distance: c.firstGate + i * c.gateSpacing, x, result: null });
    }
  }

  get done(): boolean {
    return this.next >= this.gates.length;
  }

  count(result: GateResult): number {
    return this.gates.filter((g) => g.result === result).length;
  }

  /** `steer` is -1 (left) to 1 (right). */
  step(dtMs: number, steer: number): void {
    if (this.done) return;
    const c = config.course;
    const target = steer * MathUtils.degToRad(c.maxHeadingDeg);
    this.heading += (target - this.heading) * smoothingFactor(dtMs, c.headingTauMs);
    const travel = (c.speed * dtMs) / 1000;
    this.distance += travel * Math.cos(this.heading);
    this.x += travel * Math.sin(this.heading);
    this.x = MathUtils.clamp(this.x, -c.roadHalfWidth, c.roadHalfWidth);

    while (!this.done && this.distance >= this.gates[this.next].distance) {
      const gate = this.gates[this.next++];
      const fromCentre = Math.abs(this.x - gate.x);
      if (Math.abs(fromCentre - c.gateHalfWidth) < c.coneHitDistance) gate.result = 'hit';
      else gate.result = fromCentre < c.gateHalfWidth ? 'clean' : 'missed';
    }
  }
}
