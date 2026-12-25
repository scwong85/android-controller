import '../../src/shared/style.css';
import './style.css';
import { Quaternion, Vector3 } from 'three';
import { FlickDetector, startMotion } from '../../src/controller/flick';
import { ControllerLink, LINK_FAILURE_TEXT, type LinkState } from '../../src/controller/link';
import { startOrientation } from '../../src/controller/sensors';
import { keepScreenOn } from '../../src/controller/wake-lock';
import { config } from '../../src/shared/config';
import { el, showMessage } from '../../src/shared/dom';
import { TEACH_STEPS, type HostEvent, type TeachStep, type TouchLayout } from '../../src/shared/protocol';
import { TouchPad } from './touch-pad';

const Z_AXIS = new Vector3(0, 0, 1);

const startButton = el<HTMLButtonElement>('start');
const hostId = location.hash.slice(1);

/** Turned by the screen angle, so that X is right and Y is up as the user sees the screen. */
const pose = new Quaternion();
let flicks = 0;
let sentAt = 0;

/** Null while the layout does not use flicks. */
let detector: FlickDetector | null = null;

const pad = new TouchPad(() => sendInput());

const link = new ControllerLink(hostId, false, onState, onEvent);

function sendInput(): void {
  sentAt = performance.now();
  link.sendInput({
    q: [pose.x, pose.y, pose.z, pose.w],
    stick: pad.stick,
    buttons: pad.buttons,
    flicks,
    layoutId: pad.layoutId,
  });
}

function onState(state: LinkState): void {
  const failed = state.name === 'failed';
  showMessage('link-message', state.name === 'failed' ? LINK_FAILURE_TEXT[state.reason] : '');
  el('status').textContent = failed ? '' : 'Connecting to the PC app…';
  startButton.hidden = !failed;
  startButton.textContent = 'Reconnect';
  if (state.name === 'connected') return; // The layout shows the pad.
  pad.releaseAll();
  el('pad').hidden = true;
  el('setup').hidden = false;
}

/** Shows a full-screen prompt. A tap anywhere answers it. */
function ask(text: string, note: string, onTap: () => void): void {
  pad.releaseAll();
  el('prompt').textContent = text;
  el('prompt-note').textContent = note;
  const prompt = el('neutral');
  prompt.hidden = false;
  prompt.onclick = () => {
    prompt.hidden = true;
    navigator.vibrate?.(config.gamepad.buzzMs);
    onTap();
  };
}

const GRIP = 'Hold on firmly or use a strap. A flicked phone can fly out of your hand.';
let teach: TouchLayout['teach'] = 'no';

function askNeutral(): void {
  ask('Hold the phone the way you will play, then tap here', GRIP, () => {
    link.sendEvent({ type: 'recenter' });
    if (teach === 'now') askDirection('up');
  });
}

/** Goes through the directions one by one. The PC answers after the last one. */
function askDirection(step: TeachStep): void {
  if (step === 'up') link.sendEvent({ type: 'teach', step: 'start' });
  ask(
    `Tilt the phone to move ${step.toUpperCase()}. Hold it there and tap.`,
    'Use whatever tilt feels right for this direction, as far as is comfortable. Tilt it, do not just turn it flat.',
    () => {
      link.sendEvent({ type: 'teach', step });
      const next = TEACH_STEPS[TEACH_STEPS.indexOf(step) + 1];
      if (next) askDirection(next);
    },
  );
}

function onEvent(event: HostEvent): void {
  if (event.type === 'buzz') navigator.vibrate?.(config.gamepad.buzzMs);
  if (event.type === 'taught') {
    if (event.ok) {
      teach = 'offer';
      ask('Directions saved. Go back to your normal hold, then tap to play', '', () => {
        link.sendEvent({ type: 'recenter' });
      });
    } else {
      teach = 'now';
      ask(
        'Some tilts were too small or too alike. Tap to try again',
        'Tilt a little further, and make each direction clearly different.',
        askNeutral,
      );
    }
  }
  if (event.type !== 'layout') return;
  detector = event.layout.flick && new FlickDetector(event.layout.flick);
  pad.setLayout(event.layout);
  el('setup').hidden = true;
  el('pad').hidden = false;
  teach = event.layout.teach;
  el('teach').hidden = teach === 'no';
  askNeutral();
  // Needs full screen. Where it is refused, the user can still turn the phone.
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (to: string) => Promise<void>;
  };
  orientation.lock?.(event.layout.orientation).catch(() => {});
}

function startSensors(): void {
  startOrientation({
    onPose: (q) => {
      const angle = (screen.orientation.angle * Math.PI) / 180;
      pose.copy(q).multiply(new Quaternion().setFromAxisAngle(Z_AXIS, -angle));
      sendInput();
    },
    onSource: () => {},
    onFail: () => showMessage('message', 'No motion sensor. The stick and buttons still work.'),
  });
  startMotion(
    (sample) => {
      if (!detector?.push(sample)) return;
      flicks = (flicks + 1) % 256;
      sendInput();
      navigator.vibrate?.(config.flick.vibrateMs);
    },
    () => showMessage('message', 'No rotation speed data, so flicks will not work.'),
  );
  setInterval(() => {
    if (!document.hidden && performance.now() - sentAt >= config.gamepad.heartbeatMs) sendInput();
  }, config.gamepad.heartbeatMs);
  keepScreenOn(() => {});
}

let sensorsStarted = false;
startButton.addEventListener('click', () => {
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
  if (!sensorsStarted) startSensors();
  sensorsStarted = true;
  link.connect();
});

el('recenter').addEventListener('click', () => link.sendEvent({ type: 'recenter' }));
el('teach').addEventListener('click', () => {
  teach = 'now';
  askNeutral();
});

document.addEventListener('visibilitychange', () => pad.releaseAll());
window.addEventListener('hashchange', () => location.reload());
el('build').textContent = __BUILD__;

if (!window.isSecureContext) {
  startButton.disabled = true;
  showMessage('message', 'This page is not on HTTPS, so Chrome will not share motion data with it.');
} else if (!hostId) {
  startButton.disabled = true;
  showMessage('message', 'Scan the QR code in the PC app to open this page.');
}
