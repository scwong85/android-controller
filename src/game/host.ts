import { Peer, type DataConnection } from 'peerjs';
import { config } from '../shared/config';
import { PoseChannel } from '../shared/pose-channel';
import {
  decodeControllerEvent,
  type ControllerEvent,
  type HostEvent,
  type Packet,
} from '../shared/protocol';
import { LinkMetrics } from './metrics';

export type HostState =
  | 'starting'
  | 'waiting'
  | 'connecting'
  | 'connected'
  | 'broker-error'
  | 'network-error';

type StatePacket = Extract<Packet, { type: 'pose' | 'input' }>;

interface Session {
  conn: DataConnection;
  clientId: string;
  metrics: LinkMetrics;
  mock: boolean;
  open: boolean;
  lastHeard: number;
  stop: () => void;
}

export interface HostHandlers {
  onState: (state: HostState) => void;
  /** Only ever newer than the previous one. */
  onPacket: (packet: StatePacket) => void;
  onEvent: (event: ControllerEvent) => void;
}

/** The PC's side of the connection. Accepts one controller at a time. */
export class ControllerHost {
  private readonly peer: Peer;
  private session: Session | null = null;

  /** A fixed `id` lets a phone come back without a new QR code. Keep it unguessable. */
  constructor(
    private readonly handlers: HostHandlers,
    readonly id: string = crypto.randomUUID(),
  ) {
    handlers.onState('starting');
    this.peer = new Peer(this.id, {
      config: { iceServers: config.link.iceServers },
      debug: 0,
    });
    const brokerTimer = setTimeout(() => this.brokerDown(), config.link.connectTimeoutMs);

    this.peer.on('open', () => {
      clearTimeout(brokerTimer);
      if (!this.session) handlers.onState('waiting');
    });
    this.peer.on('connection', (conn) => this.accept(conn));
    this.peer.on('disconnected', () => {
      // A phone needs the broker to reconnect later, so keep trying to get back.
      setTimeout(() => {
        if (this.peer.disconnected && !this.peer.destroyed) this.peer.reconnect();
      }, config.link.brokerRetryMs);
    });
    this.peer.on('error', (error) => {
      // These concern one phone's connection, which has its own timeout.
      if (error.type === 'peer-unavailable' || error.type === 'webrtc') return;
      clearTimeout(brokerTimer);
      this.brokerDown();
    });
    window.addEventListener('pagehide', () => this.peer.destroy());
  }

  get metrics(): LinkMetrics | null {
    return this.session?.open ? this.session.metrics : null;
  }

  get isMock(): boolean {
    return this.session?.mock ?? false;
  }

  /** Connected, but nothing has arrived for a while. */
  get isSilent(): boolean {
    const s = this.session;
    return !!s?.open && performance.now() - s.lastHeard > config.link.silenceMs;
  }

  send(event: HostEvent): void {
    if (this.session?.open) void this.session.conn.send(event);
  }

  private brokerDown(): void {
    // A running session does not depend on the broker.
    if (!this.session) this.handlers.onState('broker-error');
  }

  private accept(conn: DataConnection): void {
    const clientId = String((conn.metadata as { clientId?: unknown } | null)?.clientId ?? '');
    const old = this.session;
    if (old) {
      const sameClient = clientId !== '' && old.clientId === clientId;
      if (!sameClient && !this.isSilent) {
        this.turnAway(conn);
        return;
      }
      this.session = null;
      old.stop();
    }

    const metrics = new LinkMetrics(conn);
    let pingTimer: ReturnType<typeof setInterval> | undefined;
    const openTimer = setTimeout(() => end('network-error'), config.link.connectTimeoutMs);
    const session: Session = {
      conn,
      clientId,
      metrics,
      mock: false,
      open: false,
      lastHeard: 0,
      stop: () => {
        clearTimeout(openTimer);
        clearInterval(pingTimer);
        metrics.stop();
        conn.close();
      },
    };
    this.session = session;
    const end = (state: HostState) => {
      if (this.session !== session) return;
      this.session = null;
      session.stop();
      this.handlers.onState(state);
    };
    this.handlers.onState('connecting');

    conn.on('open', () => {
      if (this.session !== session) return;
      clearTimeout(openTimer);
      session.open = true;
      session.lastHeard = performance.now();
      const channel = new PoseChannel(conn, (packet) => {
        if (this.session !== session) return;
        const now = performance.now();
        session.lastHeard = now;
        if (packet.type === 'echo') metrics.addRoundTrip(now, now - packet.time);
        else if ('seq' in packet && metrics.addPose(now, packet.seq)) {
          this.handlers.onPacket(packet);
        }
      });
      let pingId = 0;
      pingTimer = setInterval(
        () => channel.send({ type: 'ping', id: pingId++, time: performance.now() }),
        config.link.pingIntervalMs,
      );
      this.handlers.onState('connected');
    });
    conn.on('data', (data) => {
      const event = decodeControllerEvent(data);
      if (!event || this.session !== session) return;
      if (event.type === 'hello') session.mock = event.mock;
      this.handlers.onEvent(event);
    });
    conn.on('close', () => end(session.open ? 'waiting' : 'network-error'));
  }

  private turnAway(conn: DataConnection): void {
    const busy: HostEvent = { type: 'busy' };
    conn.on('open', () => void conn.send(busy));
    // Long enough to deliver the message. The phone normally hangs up first.
    setTimeout(() => conn.close(), config.link.connectTimeoutMs);
  }
}
