import type { Quaternion } from 'three';
import { config } from '../shared/config';
import { el, show } from '../shared/dom';
import type { MotionPeak } from '../shared/protocol';
import { SteeringInput } from '../shared/steering';
import { FlickTest } from './flick-test';
import type { Results } from './report';
import { SteeringRun } from './steering-run';
import { SteeringView } from './steering-view';
import { TossView } from './toss-view';

/** Large text over the scene. */
function overlay(text: string, highlight = false): void {
  const node = el('overlay');
  if (node.textContent !== text) node.textContent = text;
  node.classList.toggle('highlight', highlight);
}

export class SteeringMode {
  readonly view = new SteeringView();
  readonly input = new SteeringInput();
  private run: SteeringRun | null = null;
  private hint = '';
  /** The finished run with the most clean gates. */
  best: Results['steering'] = null;

  /** Takes the current hold as straight ahead and starts a new run. */
  start(orientation: Quaternion): void {
    if (!this.input.setNeutral(orientation)) {
      this.hint = 'Raise the phone to start. It is lying too flat.';
      return;
    }
    this.hint = '';
    this.run = new SteeringRun();
    this.view.start(this.run);
  }

  update(dtMs: number, orientation: Quaternion, connected: boolean): void {
    const { input, run } = this;
    input.update(orientation);
    if (connected && run && !run.done) {
      run.step(dtMs, input.value);
      if (run.done && run.count('clean') >= (this.best?.clean ?? 0)) {
        this.best = {
          gates: run.gates.length,
          clean: run.count('clean'),
          hit: run.count('hit'),
          missed: run.count('missed'),
          sensitivity: input.sensitivity,
        };
      }
    }
    this.view.update();

    if (input.reliable && this.hint) this.hint = '';
    if (!connected) overlay('');
    else if (this.hint) overlay(this.hint);
    else if (!run) overlay('Hold the phone sideways like a steering wheel, then tap its button');
    else if (run.done) overlay(`Finished: ${run.count('clean')} of ${run.gates.length} gates clean`);
    else overlay(input.reliable ? '' : 'Raise the phone. It is too flat to steer.');

    const degrees = Math.round(Math.abs(input.angle));
    const side = degrees === 0 ? '' : input.angle > 0 ? ' right' : ' left';
    show('steer-angle', `${degrees}°${side}${input.reliable ? '' : ' (held)'}`);
    show('steer-clean', run ? `${run.count('clean')} of ${run.gates.length}` : '–');
    show('steer-hit', run ? String(run.count('hit')) : '–');
    show('steer-missed', run ? String(run.count('missed')) : '–');
  }
}

export class TossMode {
  readonly view = new TossView();
  private test: FlickTest | null = null;
  private throws = 0;
  /** The latest finished test. */
  result: Results['flicks'] = null;
  private peaks: ({ at: number } & MotionPeak)[] = [];

  /** Ignored during a test, because the button is easily touched while flicking. */
  startTest(now: number): void {
    if (this.test && this.test.phase !== 'done') return;
    this.test = new FlickTest(now);
  }

  /** Drops an unfinished test. A finished one stays on screen. */
  abort(): void {
    if (this.test?.phase !== 'done') this.test = null;
  }

  flick(now: number): void {
    this.throws++;
    this.view.throwParcel();
    this.test?.flick(now);
  }

  motion(now: number, peak: MotionPeak): void {
    this.peaks.push({ at: now, ...peak });
    this.test?.motion(peak);
  }

  update(now: number, dtMs: number, connected: boolean): void {
    const { test } = this;
    test?.update(now);
    if (test?.phase === 'done') {
      const { prompts, detected, falseThrows, misses } = test;
      this.result = { prompts, detected, falseThrows, misses };
    }
    this.view.update(dtMs);

    if (!connected || !test) overlay('');
    else if (test.phase === 'prompt') overlay('FLICK!', true);
    else if (test.phase === 'gap') overlay('Wait. Move the phone gently.');
    else overlay(test.passed ? 'Flick test passed' : 'Flick test finished: below target');

    this.peaks = this.peaks.filter((p) => p.at > now - 2000);
    const strongest = (key: keyof MotionPeak) => Math.max(0, ...this.peaks.map((p) => p[key]));
    show('toss-throws', String(this.throws));
    show(
      'toss-peak',
      `${strongest('rotation').toFixed(0)}°/s, ${strongest('acceleration').toFixed(0)} m/s²`,
    );
    if (!test) {
      for (const id of ['toss-prompts', 'toss-detected', 'toss-false', 'toss-misses']) show(id, '–');
      return;
    }
    const { prompts, minDetected, maxFalse } = config.flickTest;
    const done = test.phase === 'done';
    const verdict = (ok: boolean) => (done ? (ok ? 'good' : 'bad') : 'none');
    show('toss-prompts', `${test.prompts} of ${prompts}`);
    show('toss-detected', String(test.detected), verdict(test.detected >= minDetected));
    show('toss-false', String(test.falseThrows), verdict(test.falseThrows <= maxFalse));
    show(
      'toss-misses',
      test.misses
        .map((m) => `${m.rotation.toFixed(0)}°/s, ${m.acceleration.toFixed(0)} m/s²`)
        .join('; ') || 'None',
    );
  }

  clearOverlay(): void {
    overlay('');
  }
}
