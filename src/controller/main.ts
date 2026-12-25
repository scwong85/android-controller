import '../shared/style.css';
import { Quaternion } from 'three';
import { config } from '../shared/config';
import { quaternionToAngles } from '../shared/pose';
import { RateMeter } from '../shared/rate-meter';
import { detectGyroscope, startOrientation, type GyroState, type SensorFailure } from './sensors';

const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;

const startButton = el<HTMLButtonElement>('start');
const message = el('message');

const BLOCKED =
  'Access to the motion sensors is blocked. In Chrome, open the menu, then Settings, ' +
  'Site settings, Motion sensors, and allow them. Then reload this page.';

const FAILURE_TEXT: Record<SensorFailure, string> = {
  blocked: BLOCKED,
  missing: 'This device has no orientation sensor that the browser can use.',
  silent:
    'No orientation data arrived. The sensor may be missing, or this browser may not ' +
    'support it. Check that you are using Chrome on the phone, then reload.',
};

const GYRO_TEXT: Record<GyroState, string> = {
  present: 'Yes',
  missing: 'No',
  blocked: 'Access blocked',
  silent: 'Not detected',
};

type Verdict = 'good' | 'bad' | 'none';

function show(id: string, text: string, verdict: Verdict = 'none'): void {
  const node = el(id);
  node.textContent = text;
  node.dataset.verdict = verdict;
}

/** Adding 0 turns -0 into 0. */
const degrees = (value: number) => `${Math.round(value) + 0}°`;

function showMessage(text: string): void {
  message.textContent = text;
  message.hidden = text === '';
}

function start(): void {
  startButton.hidden = true;
  el('readings').hidden = false;

  const { rateWindowMs, gapWindowMs, refreshMs } = config.stats;
  const meter = new RateMeter(rateWindowMs, gapWindowMs);
  const pose = new Quaternion();
  let hasPose = false;

  startOrientation({
    onPose: (q) => {
      meter.add(performance.now());
      pose.copy(q);
      hasPose = true;
    },
    onSource: (source) =>
      show(
        'source',
        source === 'deviceorientation' ? 'deviceorientation event (fallback)' : source,
      ),
    onFail: (reason) => {
      show('source', 'None', 'bad');
      showMessage(FAILURE_TEXT[reason]);
    },
  });

  void detectGyroscope().then((state) =>
    show('gyro', GYRO_TEXT[state], state === 'present' ? 'good' : 'bad'),
  );

  // Sensors pause in the background. Do not count that as a gap.
  document.addEventListener('visibilitychange', () => meter.reset());

  setInterval(() => {
    if (!hasPose) return;
    const now = performance.now();
    const rate = meter.perSecond(now);
    const gap = meter.longestGapMs(now);
    if (rate === null) show('rate', 'Measuring…');
    else {
      const enough = Math.round(rate) >= config.sensor.targetUpdatesPerSecond;
      show('rate', rate.toFixed(0), enough ? 'good' : 'bad');
    }
    show('gap', gap === null ? '–' : `${gap.toFixed(0)} ms`);

    const { alpha, beta, gamma } = quaternionToAngles(pose);
    show('alpha', degrees(alpha));
    show('beta', degrees(beta));
    show('gamma', degrees(gamma));
    show('quaternion', pose.toArray().map((v) => v.toFixed(2)).join(', '));
  }, refreshMs);
}

if (!window.isSecureContext) {
  startButton.disabled = true;
  showMessage(
    'This page is not on HTTPS, so Chrome will not share motion data with it. ' +
      'Open the https:// address, or use localhost over USB.',
  );
} else {
  startButton.addEventListener('click', start, { once: true });
}
