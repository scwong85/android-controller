import type { HostState } from './host';

export const STATE_TEXT: Record<HostState, string> = {
  starting: 'Contacting the pairing service…',
  waiting: 'Waiting for the phone',
  connecting: 'Phone found, connecting…',
  connected: 'Connected',
  'broker-error': 'Pairing service unavailable',
  'network-error': 'Could not reach the phone',
};

export const ERROR_TEXT: Partial<Record<HostState, string>> = {
  'broker-error':
    'Cannot reach the public pairing service (PeerJS). It may be down, or this PC may be ' +
    'offline. This is not a problem with your Wi-Fi between the devices. Reload or restart to try again.',
  'network-error':
    'The phone and this PC could not reach each other. Guest networks and some routers block ' +
    'this. Put both on the same normal Wi-Fi network, turn off any VPN, then try again on the phone.',
};

export function describeRoute(route: { local: string; remote: string } | null): string {
  if (!route) return 'Checking…';
  const types = [route.local, route.remote];
  const meaning = types.includes('relay')
    ? 'through a relay server'
    : types.includes('srflx')
      ? 'direct, but using a public address'
      : 'direct, local network';
  return `${route.local} / ${route.remote} (${meaning})`;
}
