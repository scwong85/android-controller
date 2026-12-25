import '../../src/shared/style.css';
import './style.css';
import { Quaternion, Vector3 } from 'three';
import { FlickDetector, startMotion } from '../../src/controller/flick';
import { ControllerLink, LINK_FAILURE_TEXT, type LinkState } from '../../src/controller/link';
import { startOrientation } from '../../src/controller/sensors';
import { keepScreenOn } from '../../src/controller/wake-lock';
import { config } from '../../src/shared/config';
import { el, showMessage } from '../../src/shared/dom';
import type { HostEvent } from '../../src/shared/protocol';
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

function onEvent(event: HostEvent): void {
  if (event.type === 'buzz') navigator.vibrate?.(config.gamepad.buzzMs);
  if (event.type !== 'layout') return;
  detector = event.layout.flick && new FlickDetector(event.layout.flick);
  pad.setLayout(event.layout);
  el('setup').hidden = true;
  el('pad').hidden = false;
  el('neutral').hidden = false;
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

const setNeutral = () => link.sendEvent({ type: 'recenter' });
el('recenter').addEventListener('click', setNeutral);
el('neutral').addEventListener('click', () => {
  setNeutral();
  el('neutral').hidden = true;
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
