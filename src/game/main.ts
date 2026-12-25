import '../shared/style.css';
import QRCode from 'qrcode';
import { config } from '../shared/config';
import { el, show, showMessage } from '../shared/dom';
import { ControllerHost, type HostState } from './host';
import { PoseTracker } from './pose-tracker';
import { PhoneScene } from './scene';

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

let state: HostState = 'starting';
const tracker = new PoseTracker();
const scene = new PhoneScene(el<HTMLCanvasElement>('scene'));

const host = new ControllerHost({
  onState: (next) => {
    state = next;
    if (next === 'connected') tracker.reset();
    showMessage('message', ERROR_TEXT[next] ?? '');
    el('pairing').hidden = next !== 'waiting' && next !== 'network-error';
    el('metrics').hidden = next !== 'connected';
  },
  onPose: (packet) => tracker.push(packet.q),
  onEvent: (event) => {
    if (event.type === 'recenter') tracker.recenter();
  },
});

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

let lastFrame = performance.now();
const frame = (now: number) => {
  scene.render(tracker.update(now - lastFrame));
  lastFrame = now;
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
