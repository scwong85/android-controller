import { config } from '../shared/config';
import type { MotionPeak } from '../shared/protocol';

/** Counts prompted flicks, and false throws between the prompts. */
export class FlickTest {
  phase: 'gap' | 'prompt' | 'done' = 'gap';
  /** Prompts shown so far. */
  prompts = 0;
  detected = 0;
  falseThrows = 0;
  /** Strongest movement during each missed prompt, to help choose thresholds. */
  readonly misses: MotionPeak[] = [];
  private phaseEnds: number;
  private peak: MotionPeak = { rotation: 0, acceleration: 0 };

  constructor(
    now: number,
    private readonly random: () => number = Math.random,
  ) {
    this.phaseEnds = now + config.flickTest.startDelayMs;
  }

  get passed(): boolean {
    const { minDetected, maxFalse } = config.flickTest;
    return this.detected >= minDetected && this.falseThrows <= maxFalse;
  }

  update(now: number): void {
    if (this.phase === 'done' || now < this.phaseEnds) return;
    if (this.phase === 'gap') {
      this.phase = 'prompt';
      this.prompts++;
      this.peak = { rotation: 0, acceleration: 0 };
      this.phaseEnds = now + config.flickTest.promptMs;
    } else {
      this.misses.push(this.peak);
      this.endPrompt(now);
    }
  }

  flick(now: number): void {
    if (this.phase === 'gap') this.falseThrows++;
    if (this.phase !== 'prompt') return;
    this.detected++;
    this.endPrompt(now);
  }

  motion({ rotation, acceleration }: MotionPeak): void {
    this.peak = {
      rotation: Math.max(this.peak.rotation, rotation),
      acceleration: Math.max(this.peak.acceleration, acceleration),
    };
  }

  private endPrompt(now: number): void {
    const { prompts, minGapMs, maxGapMs } = config.flickTest;
    this.phase = this.prompts >= prompts ? 'done' : 'gap';
    this.phaseEnds = now + minGapMs + this.random() * (maxGapMs - minGapMs);
  }
}
