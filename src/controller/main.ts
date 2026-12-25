import '../shared/style.css';
import { Quaternion } from 'three';
import { config } from '../shared/config';
import { el, show, showMessage } from '../shared/dom';
import { quaternionToAngles } from '../shared/pose';
import { RateMeter } from '../shared/rate-meter';
import type { ControllerEvent, Mode } from '../shared/protocol';
import { FlickDetector, startMotion, type MotionSample } from './flick';
import { ControllerLink, type LinkFailure, type LinkState } from './link';
import { startMockMotion, startMockOrientation } from './mock';
import { detectGyroscope, startOrientation, type GyroState, type SensorFailure } from './sensors';
import { keepScreenOn } from './wake-lock';

const startButton = el<HTMLButtonElement>('start');
const reconnectButton = el<HTMLButtonElement>('reconnect');
const actionButton = el<HTMLButtonElement>('action');

const hostId = location.hash.slice(1);
const mock = new URLSearchParams(location.search).get('mock') === '1';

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

const LINK_FAILURE_TEXT: Record<LinkFailure, string> = {
  broker:
    'Cannot reach the public pairing service (PeerJS). It may be down, or the phone may be ' +
    'offline. This is not a problem with your Wi-Fi between the devices.',
  'not-found':
    'The PC page was not found. Check that it is still open. If it was reloaded, scan its new QR code.',
  network:
    'The phone and the PC could not reach each other. Guest networks and some routers block ' +
    'this. Put both on the same normal Wi-Fi network and turn off mobile data and any VPN.',
  busy: 'The PC is already using another controller. Close that one first.',
  lost: 'The connection to the PC was lost.',
};

/** Adding 0 turns -0 into 0. */
const degrees = (value: number) => `${Math.round(value) + 0}°`;

const ACTIONS: Record<Mode, { label: string; event: ControllerEvent }> = {
  rotation: { label: 'Recenter', event: { type: 'recenter' } },
  steering: { label: 'Set straight ahead and start', event: { type: 'action' } },
  toss: { label: 'Start flick test', event: { type: 'action' } },
};

/** Watches for flicks and sends them. Returns a function that stops it. */
function startFlicks(link: ControllerLink): () => void {
  const detector = new FlickDetector();
  let peak = { rotation: 0, acceleration: 0 };
  let reportedAt = 0;
  const onSample = (sample: MotionSample) => {
    if (detector.push(sample)) {
      link.sendEvent({ type: 'flick' });
      navigator.vibrate?.(config.flick.vibrateMs);
    }
    peak = {
      rotation: Math.max(peak.rotation, sample.rotation),
      acceleration: Math.max(peak.acceleration, sample.acceleration),
    };
    if (sample.time - reportedAt >= config.flick.reportMs) {
      link.sendEvent({ type: 'motion', ...peak });
      peak = { rotation: 0, acceleration: 0 };
      reportedAt = sample.time;
    }
  };
  if (mock) return startMockMotion(onSample);
  return startMotion(onSample, () =>
    showMessage(
      'message',
      'Flicks cannot be detected: no rotation speed or acceleration data arrived from this phone.',
    ),
  );
}

function startLink(): ControllerLink | null {
  if (!hostId) return null;
  let action = ACTIONS.rotation;
  let stopFlicks = () => {};
  const setMode = (mode: Mode) => {
    action = ACTIONS[mode];
    actionButton.textContent = action.label;
    el('strap').hidden = mode !== 'toss';
    stopFlicks();
    stopFlicks = mode === 'toss' ? startFlicks(link) : () => {};
  };
  const onState = (state: LinkState) => {
    const failed = state.name === 'failed';
    const text = { connecting: 'Connecting…', connected: 'Connected', failed: 'Not connected' };
    const verdict = failed ? 'bad' : state.name === 'connected' ? 'good' : 'none';
    show('link', text[state.name], verdict);
    showMessage('link-message', state.name === 'failed' ? LINK_FAILURE_TEXT[state.reason] : '');
    reconnectButton.hidden = !failed;
    actionButton.hidden = false;
    actionButton.disabled = state.name !== 'connected';
  };
  const link = new ControllerLink(hostId, mock, onState, setMode);
  reconnectButton.addEventListener('click', () => link.connect());
  actionButton.addEventListener('click', () => link.sendEvent(action.event));
  link.connect();
  return link;
}

function start(): void {
  startButton.hidden = true;
  el('readings').hidden = false;

  const { rateWindowMs, gapWindowMs, refreshMs } = config.stats;
  const meter = new RateMeter(rateWindowMs, gapWindowMs);
  const pose = new Quaternion();
  let hasPose = false;

  const link = startLink();
  keepScreenOn((on) => show('wake', on ? 'Yes' : 'No', on ? 'good' : 'bad'));

  const onPose = (q: Quaternion) => {
    link?.sendPose(q);
    meter.add(performance.now());
    pose.copy(q);
    hasPose = true;
  };

  if (mock) {
    show('source', 'Mock');
    show('gyro', 'Mock');
    startMockOrientation(onPose);
  } else {
    startOrientation({
      onPose,
      onSource: (source) =>
        show(
          'source',
          source === 'deviceorientation' ? 'deviceorientation event (fallback)' : source,
        ),
      onFail: (reason) => {
        show('source', 'None', 'bad');
        showMessage('message', FAILURE_TEXT[reason]);
      },
    });
    void detectGyroscope().then((state) =>
      show('gyro', GYRO_TEXT[state], state === 'present' ? 'good' : 'bad'),
    );
  }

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

el('mock').hidden = !mock;
el('build').textContent = __BUILD__;
// A newly scanned code may only change the hash, which does not load the page again.
window.addEventListener('hashchange', () => location.reload());

if (!window.isSecureContext) {
  startButton.disabled = true;
  showMessage(
    'message',
    'This page is not on HTTPS, so Chrome will not share motion data with it. ' +
      'Open the https:// address, or use localhost over USB.',
  );
} else {
  startButton.addEventListener('click', start, { once: true });
}
