import '../../../src/shared/style.css';
import './style.css';
import QRCode from 'qrcode';
import { ControllerHost, type HostState } from '../../../src/game/host';
import { describeRoute, ERROR_TEXT, STATE_TEXT } from '../../../src/game/host-text';
import { config } from '../../../src/shared/config';
import { el, show, showMessage } from '../../../src/shared/dom';
import { Mapper, type PadState } from '../../shared/mapping';
import { PROFILES } from '../../shared/profiles';
import { areUsable, type Directions } from '../../shared/tilt-stick';
import type { PadBridge, PadStatus } from '../main/ipc';

declare global {
  interface Window {
    pad: PadBridge;
  }
}

function stored(key: string, create: () => string): string {
  const value = localStorage.getItem(key) ?? create();
  localStorage.setItem(key, value);
  return value;
}

let state: HostState = 'starting';
let padStatus: PadStatus = { name: 'connecting' };
let mapper = new Mapper(PROFILES[0]);
let flicks = 0;
let lastFlicks: number | null = null;
let testUntil = 0;

const host = new ControllerHost(
  {
    onState: (next) => {
      state = next;
      mapper.reset();
      lastFlicks = null;
      showMessage('message', ERROR_TEXT[next] ?? '');
      el('pairing').hidden = next === 'connected';
      el('metrics').hidden = next !== 'connected';
    },
    onPacket: (packet) => {
      if (packet.type !== 'input') return;
      if (lastFlicks !== null) flicks += (packet.flicks - lastFlicks + 256) % 256;
      lastFlicks = packet.flicks;
      mapper.push(performance.now(), packet);
      refreshPad();
    },
    onEvent: (event) => {
      if (event.type === 'hello') sendLayout();
      else if (event.type === 'recenter') mapper.setNeutral();
      else if (event.type === 'teach') {
        const ok = mapper.teach(event.step);
        if (ok === null) return;
        if (ok) localStorage.setItem(directionsKey(), JSON.stringify(mapper.directions));
        host.send({ type: 'taught', ok });
      }
    },
  },
  // Kept, so that the phone can reconnect after a restart of this app.
  stored('peer-id', () => crypto.randomUUID()),
);

function sendLayout(): void {
  const { layout, tiltStick } = mapper.profile;
  const teach = !tiltStick ? 'no' : mapper.directions ? 'offer' : 'now';
  host.send({ type: 'layout', layout: { ...layout, teach } });
}

const directionsKey = () => `directions-${mapper.profile.id}`;

function loadDirections(): Directions | null {
  try {
    const saved = JSON.parse(localStorage.getItem(directionsKey()) ?? 'null') as Directions | null;
    return saved && areUsable(saved) ? saved : null;
  } catch {
    return null;
  }
}

let shown: PadState | null = null;

function refreshPad(): void {
  const now = performance.now();
  const tilts = mapper.tiltCount;
  shown = mapper.update(now);
  if (mapper.tiltCount !== tilts) host.send({ type: 'buzz' });
  if (now < testUntil) shown = { ...shown, pressed: ['A'] };
  window.pad.send(shown);
}
// Also between packets, to end flick presses and to let go when the phone goes quiet.
setInterval(refreshPad, config.gamepad.refreshMs);

window.pad.onStatus((status) => {
  padStatus = status;
  let text = '';
  if (status.name === 'no-server') {
    text = `VIIPER is not running, so there is no virtual pad. Install or start it, then wait a moment. (${status.reason})`;
  } else if (status.name === 'refused') {
    text = `VIIPER is running but could not plug in the virtual pad. The USB driver (usbip-win2) is probably missing, or the PC needs a restart after installing it. (${status.reason})`;
  }
  showMessage('pad-message', text);
});

// Profiles
const select = el<HTMLSelectElement>('profile');
select.append(...PROFILES.map((p) => new Option(p.name, p.id)));
select.value = stored('profile', () => PROFILES[0].id);

const tiltScale = el<HTMLInputElement>('tilt-scale');
const applyTiltScale = () => {
  mapper.tiltScale = Number(tiltScale.value) / 100;
  const { tilts, tiltStick } = mapper.profile;
  const angle = (value: number) => `${Math.round(value * mapper.tiltScale)}°`;
  el('tilt-scale-value').textContent = [
    ...(tiltStick ? [`${Math.round(mapper.tiltScale * 100)}% for full speed`] : []),
    ...tilts.map((t) => `${t.direction} ${angle(t.angle)}`),
  ].join(', ');
};
const applyProfile = () => {
  const profile = PROFILES.find((p) => p.id === select.value) ?? PROFILES[0];
  select.value = profile.id;
  localStorage.setItem('profile', profile.id);
  mapper = new Mapper(profile);
  mapper.directions = loadDirections();
  el('notes').textContent = profile.notes;
  applyTiltScale();
  sendLayout();
};
select.addEventListener('change', applyProfile);
tiltScale.addEventListener('input', applyTiltScale);
applyProfile();

/** The browser's own view of connected pads shows whether Windows has the virtual one. */
function windowsSeesA(): boolean {
  return navigator.getGamepads().some((p) => p?.mapping === 'standard' && p.buttons[0].pressed);
}

el('test').addEventListener('click', () => {
  const result = el('test-result');
  if (padStatus.name !== 'ready') {
    result.textContent = 'VIIPER is not ready yet.';
    return;
  }
  result.textContent = 'Testing…';
  testUntil = performance.now() + 1500;
  const timer = setInterval(() => {
    const seen = windowsSeesA();
    if (!seen && performance.now() < testUntil) return;
    clearInterval(timer);
    testUntil = 0;
    result.textContent = seen
      ? 'Passed: Windows sees the virtual pad.'
      : 'Failed: Windows does not see the pad. Check that the USB driver (usbip-win2) is installed and that you restarted the PC.';
  }, 50);
});

// Pairing code
const url = new URL(config.gamepad.phoneUrl);
url.searchParams.set('v', __BUILD__);
url.hash = host.id;
const qr = el<HTMLCanvasElement>('qr');
qr.dataset.url = url.href;
void QRCode.toCanvas(qr, url.href, { width: 260, margin: 2 });
el('build').textContent = __BUILD__;

// Numbers
const ms = (value: number | null) => (value === null ? 'Measuring…' : `${value.toFixed(1)} ms`);
const degrees = (value: number | null) => (value === null ? '–' : `${Math.round(value) + 0}°`);

setInterval(() => {
  const silent = host.isSilent;
  show(
    'state',
    silent ? 'Connected, but the phone has gone quiet' : STATE_TEXT[state],
    silent || ERROR_TEXT[state] ? 'bad' : state === 'connected' ? 'good' : 'none',
  );
  show(
    'pad-state',
    { connecting: 'Connecting…', ready: 'Ready', 'no-server': 'Not available', refused: 'Not available' }[
      padStatus.name
    ],
    padStatus.name === 'ready' ? 'good' : padStatus.name === 'connecting' ? 'none' : 'bad',
  );

  show('pressed', shown?.pressed.join(' + ') || '–');
  show('left', shown ? shown.left.map((v) => v.toFixed(2)).join(', ') : '–');
  const [x, y] = shown?.left ?? [0, 0];
  el('stick-dot').style.transform = `translate(${x * 36}px, ${-y * 36}px)`;
  const { tilt } = mapper;
  show(
    'tilt',
    tilt ? `right ${degrees(tilt.right)}, forward ${degrees(tilt.forward)}` : 'Set neutral on the phone',
  );
  show('flicks', String(flicks));

  const m = host.metrics?.read(performance.now());
  if (!m) return;
  show('median', ms(m.medianMs));
  show('p95', ms(m.p95Ms));
  show('rate', m.posesPerSecond === null ? 'Measuring…' : m.posesPerSecond.toFixed(0));
  show('gap', m.longestGapMs === null ? '–' : `${m.longestGapMs.toFixed(0)} ms`);
  show('lost', `${m.lost} of ${m.expected}`);
  show('route', describeRoute(host.metrics?.route ?? null));
}, 50);
