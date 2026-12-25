import { Peer, type DataConnection } from 'peerjs';
import type { Quaternion } from 'three';
import { config } from '../shared/config';
import { PoseChannel } from '../shared/pose-channel';
import {
  decodeHostEvent,
  type ControllerEvent,
  type ControllerMetadata,
  type GamepadInput,
  type HostEvent,
} from '../shared/protocol';

export type LinkFailure = 'broker' | 'not-found' | 'network' | 'busy' | 'lost';
export type LinkState =
  | { name: 'connecting' | 'connected' }
  | { name: 'failed'; reason: LinkFailure };

export const LINK_FAILURE_TEXT: Record<LinkFailure, string> = {
  broker:
    'Cannot reach the public pairing service (PeerJS). It may be down, or the phone may be ' +
    'offline. This is not a problem with your Wi-Fi between the devices.',
  'not-found':
    'The PC side was not found. Check that it is still open. If it shows a new QR code, scan that.',
  network:
    'The phone and the PC could not reach each other. Guest networks and some routers block ' +
    'this. Put both on the same normal Wi-Fi network and turn off mobile data and any VPN.',
  busy: 'The PC is already using another controller. Close that one first.',
  lost: 'The connection to the PC was lost.',
};

/** The phone's side of the connection. Call `connect` again to reconnect. */
export class ControllerLink {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private pose: PoseChannel | null = null;
  private seq = 0;
  private lastHeard = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private watchdog: ReturnType<typeof setInterval> | undefined;
  private readonly metadata: ControllerMetadata = { clientId: crypto.randomUUID() };

  constructor(
    private readonly hostId: string,
    private readonly mock: boolean,
    private readonly onState: (state: LinkState) => void,
    private readonly onEvent: (event: HostEvent) => void,
  ) {
    // Pings do not arrive in the background, so start the silence count afresh.
    document.addEventListener('visibilitychange', () => (this.lastHeard = performance.now()));
    window.addEventListener('pagehide', () => this.close());
  }

  connect(): void {
    this.close();
    this.onState({ name: 'connecting' });
    const peer = new Peer(crypto.randomUUID(), {
      config: { iceServers: config.link.iceServers },
      debug: 0,
    });
    this.peer = peer;
    this.failAfterTimeout('broker');

    peer.on('open', () => {
      if (this.conn) return;
      this.failAfterTimeout('network');
      this.openConnection(peer);
    });
    peer.on('error', (error) => {
      // Once connected directly, the broker is no longer needed.
      if (this.peer !== peer || this.pose) return;
      if (error.type === 'peer-unavailable') this.fail('not-found');
      else if (error.type === 'webrtc') this.fail('network');
      else this.fail('broker');
    });
  }

  sendPose(q: Quaternion): void {
    const packet = {
      type: 'pose' as const,
      seq: this.seq,
      time: performance.now(),
      q: [q.x, q.y, q.z, q.w] as [number, number, number, number],
    };
    // Skipped poses use no number, so the PC does not count them as lost.
    if (this.pose?.send(packet)) this.seq++;
  }

  sendInput(input: GamepadInput): void {
    const packet = { type: 'input' as const, seq: this.seq, time: performance.now(), ...input };
    if (this.pose?.send(packet)) this.seq++;
  }

  sendEvent(event: ControllerEvent): void {
    // `pose` is set only while the connection is open.
    if (this.pose) void this.conn?.send(event);
  }

  private openConnection(peer: Peer): void {
    const conn = peer.connect(this.hostId, {
      reliable: true,
      serialization: 'json',
      metadata: this.metadata,
    });
    this.conn = conn;
    const current = () => this.conn === conn;

    conn.on('open', () => {
      if (!current()) return;
      clearTimeout(this.timer);
      this.seq = 0;
      this.lastHeard = performance.now();
      this.pose = new PoseChannel(conn, (packet) => {
        if (packet.type !== 'ping') return;
        this.lastHeard = performance.now();
        this.pose?.send({ ...packet, type: 'echo' });
      });
      this.sendEvent({ type: 'hello', mock: this.mock });
      this.watchdog = setInterval(() => {
        if (document.hidden) return;
        if (performance.now() - this.lastHeard > config.link.silenceMs) this.fail('lost');
      }, 500);
      this.onState({ name: 'connected' });
    });
    conn.on('data', (data) => {
      if (!current()) return;
      const event = decodeHostEvent(data);
      if (event?.type === 'busy') this.fail('busy');
      else if (event) this.onEvent(event);
    });
    conn.on('close', () => {
      if (current()) this.fail(this.pose ? 'lost' : 'network');
    });
  }

  private failAfterTimeout(reason: LinkFailure): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.fail(reason), config.link.connectTimeoutMs);
  }

  private fail(reason: LinkFailure): void {
    this.close();
    this.onState({ name: 'failed', reason });
  }

  private close(): void {
    clearTimeout(this.timer);
    clearInterval(this.watchdog);
    const { peer } = this;
    // Cleared first, so the resulting close events are ignored.
    this.peer = this.conn = this.pose = null;
    peer?.destroy();
  }
}
