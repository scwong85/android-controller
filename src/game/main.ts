import '../shared/style.css';
import QRCode from 'qrcode';
import { config } from '../shared/config';
import { el, show, showMessage } from '../shared/dom';
import type { Mode } from '../shared/protocol';
import { ControllerHost, type HostState } from './host';
import { SteeringMode, TossMode } from './modes';
import { PhoneView } from './phone-view';
import { PoseTracker } from './pose-tracker';
import { buildReport, delayMs, type Results } from './report';
import { Stage } from './stage';

const STATE_TEXT: Record<HostState, string> = {
  starting: 'Contacting the pairing service…',
  waiting: 'Waiting for the phone',
  connecting: 'Phone found, connecting…',
  connected: 'Connected',
  'broker-error': 'Pairing service unavailable',
  'network-error': 'Could not reach the phone',
};

const ERROR_TEXT: Partial<Record<HostState, string>> = {
  'broker-error':
    'Cannot reach the public pairing service (PeerJS). It may be down, or this PC may be ' +
    'offline. This is not a problem with your Wi-Fi between the devices. Reload to try again.',
  'network-error':
    'The phone and this PC could not reach each other. Guest networks and some routers block ' +
    'this. Put both on the same normal Wi-Fi network, turn off any VPN, then try again on the phone.',
};

const results: Pick<Results, 'link' | 'route' | 'mock' | 'drift'> = {
  link: null,
  route: null,
  mock: false,
  drift: null,
};

let state: HostState = 'starting';
const tracker = new PoseTracker();
const stage = new Stage(el<HTMLCanvasElement>('scene'));
const phoneView = new PhoneView();
const steering = new SteeringMode();
const toss = new TossMode();
let mode: Mode = 'rotation';

const host = new ControllerHost({
  onState: (next) => {
    state = next;
    if (next === 'connected') tracker.reset();
    else toss.abort();
    showMessage('message', ERROR_TEXT[next] ?? '');
    el('pairing').hidden = next !== 'waiting' && next !== 'network-error';
    el('metrics').hidden = next !== 'connected';
  },
  onPose: (packet) => tracker.push(packet.q),
  onEvent: (event) => {
    const now = performance.now();
    switch (event.type) {
      case 'hello':
        host.send({ type: 'mode', mode });
        break;
      case 'recenter':
        tracker.recenter();
        break;
      case 'action':
        startMode();
        break;
      case 'flick':
        if (mode === 'toss') toss.flick(now);
        break;
      case 'motion':
        if (mode === 'toss') toss.motion(now, event);
        break;
    }
  },
});

function setMode(next: Mode): void {
  mode = next;
  toss.abort();
  toss.clearOverlay();
  for (const button of document.querySelectorAll<HTMLElement>('[data-mode]')) {
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  }
  for (const section of document.querySelectorAll<HTMLElement>('[data-for]')) {
    section.hidden = section.dataset.for !== mode;
  }
  host.send({ type: 'mode', mode });
}

/** The main action of the current mode, from the phone's button or the PC's. */
function startMode(): void {
  if (state !== 'connected') return;
  if (mode === 'steering') steering.start(tracker.update(0));
  else if (mode === 'toss') toss.startTest(performance.now());
}

for (const button of document.querySelectorAll<HTMLElement>('[data-mode]')) {
  button.addEventListener('click', () => setMode(button.dataset.mode as Mode));
}
for (const button of document.querySelectorAll<HTMLElement>('[data-start]')) {
  button.addEventListener('click', startMode);
}
setMode(mode);

const url = new URL('controller.html', location.href);
// GitHub Pages lets browsers keep a page for 10 minutes. This makes the phone fetch this version.
url.searchParams.set('v', __BUILD__);
url.hash = host.id;
const link = el<HTMLAnchorElement>('controller-link');
link.href = link.textContent = url.href;
void QRCode.toCanvas(el<HTMLCanvasElement>('qr'), url.href, { width: 280, margin: 2 });

const ms = (value: number | null) => (value === null ? 'Measuring…' : `${value.toFixed(1)} ms`);

function describeRoute(route: { local: string; remote: string } | null): string {
  if (!route) return 'Checking…';
  const types = [route.local, route.remote];
  const meaning = types.includes('relay')
    ? 'through a relay server'
    : types.includes('srflx')
      ? 'direct, but using a public address'
      : 'direct, local network';
  return `${route.local} / ${route.remote} (${meaning})`;
}

setInterval(() => {
  const silent = host.isSilent;
  show(
    'state',
    silent ? 'Connected, but the phone has gone quiet' : STATE_TEXT[state],
    silent ? 'bad' : state === 'connected' ? 'good' : ERROR_TEXT[state] ? 'bad' : 'none',
  );
  el('mock').hidden = !host.isMock;

  const { metrics } = host;
  if (!metrics) return;
  const m = metrics.read(performance.now());
  // Kept after a disconnect, for the report.
  results.link = m;
  results.route = metrics.route && describeRoute(metrics.route);
  results.mock = host.isMock;
  const fast = m.medianMs !== null && m.medianMs < config.link.targetRoundTripMs;
  show('median', ms(m.medianMs), m.medianMs === null ? 'none' : fast ? 'good' : 'bad');
  show('p95', ms(m.p95Ms));
  show('rate', m.posesPerSecond === null ? 'Measuring…' : m.posesPerSecond.toFixed(0));
  show('gap', m.longestGapMs === null ? '–' : `${m.longestGapMs.toFixed(0)} ms`);
  const percent = m.expected ? (100 * m.lost) / m.expected : 0;
  show('lost', `${m.lost} of ${m.expected} (${percent.toFixed(1)}%)`);
  show('route', describeRoute(metrics.route));
}, config.stats.refreshMs);

el('build').textContent = __BUILD__;
el('recenter').addEventListener('click', () => tracker.recenter());

const slider = el<HTMLInputElement>('smoothing');
slider.max = String(config.smoothing.maxTauMs);
slider.step = String(config.smoothing.stepMs);
slider.value = String(config.smoothing.defaultTauMs);
const applySmoothing = () => {
  tracker.tauMs = Number(slider.value);
  show('smoothing-value', tracker.tauMs === 0 ? 'Off' : `${tracker.tauMs} ms`);
};
slider.addEventListener('input', applySmoothing);
applySmoothing();

const sensitivity = el<HTMLInputElement>('sensitivity');
sensitivity.value = String(config.steering.defaultSensitivity);
const applySensitivity = () => {
  steering.input.sensitivity = Number(sensitivity.value);
  show('sensitivity-value', steering.input.sensitivity.toFixed(1));
};
sensitivity.addEventListener('input', applySensitivity);
applySensitivity();

el('record-drift').addEventListener('click', () => {
  const degrees = tracker.headingOffset;
  if (degrees === null || state !== 'connected') return;
  results.drift = { degrees, seconds: (performance.now() - tracker.recenteredAt) / 1000 };
  show('drift', `${Math.abs(degrees).toFixed(1)}° after ${results.drift.seconds.toFixed(0)} s`);
});

function readDelay(): Results['delay'] {
  const frames = el<HTMLInputElement>('delay-frames').valueAsNumber;
  const fps = el<HTMLInputElement>('delay-fps').valueAsNumber;
  return frames >= 0 && fps > 0 ? { frames, fps } : null;
}

for (const id of ['delay-frames', 'delay-fps']) {
  el(id).addEventListener('input', () => {
    const delay = readDelay();
    show('delay', delay ? `${delayMs(delay).toFixed(0)} ms` : '–');
  });
}

el('copy').addEventListener('click', () => {
  const report = buildReport({
    ...results,
    version: __BUILD__,
    delay: readDelay(),
    flicks: toss.result,
    steering: steering.best,
    smoothingMs: tracker.tauMs,
  });
  const box = el<HTMLTextAreaElement>('report');
  box.value = report;
  box.hidden = false;
  navigator.clipboard.writeText(report).then(
    () => (el('copied').textContent = 'Copied.'),
    () => {
      box.select();
      el('copied').textContent = 'Copying was blocked. Copy the selected text instead.';
    },
  );
});

let lastFrame = performance.now();
const frame = (now: number) => {
  // Capped, so returning to a background tab does not skip ahead.
  const dt = Math.min(100, Math.max(0, now - lastFrame));
  lastFrame = now;
  const orientation = tracker.update(dt);
  const connected = state === 'connected' && !host.isSilent;
  if (mode === 'rotation') {
    phoneView.update(orientation);
    stage.render(phoneView);
  } else if (mode === 'steering') {
    steering.update(dt, orientation, connected);
    stage.render(steering.view);
  } else {
    toss.update(performance.now(), dt, connected);
    stage.render(toss.view);
  }
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
