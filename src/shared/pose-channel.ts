import type { DataConnection } from 'peerjs';
import { config } from './config';
import { decodePacket, encodePacket, type Packet } from './protocol';

/**
 * Unordered channel without retransmits, for data that is worthless when late.
 * PeerJS's `reliable: false` (checked in 1.5.5) only turns off ordering and still
 * retransmits. Both sides must call this once the connection is open.
 */
export class PoseChannel {
  private readonly channel: RTCDataChannel;

  constructor(conn: DataConnection, onPacket: (packet: Packet) => void) {
    this.channel = conn.peerConnection.createDataChannel('pose', {
      negotiated: true,
      id: 100,
      ordered: false,
      maxRetransmits: 0,
    });
    this.channel.binaryType = 'arraybuffer';
    this.channel.addEventListener('message', (e) => {
      const packet = decodePacket(e.data);
      if (packet) onPacket(packet);
    });
  }

  /** False if skipped, because the channel is not open or has a backlog. */
  send(packet: Packet): boolean {
    if (this.channel.readyState !== 'open') return false;
    if (this.channel.bufferedAmount > config.link.maxBufferedBytes) return false;
    this.channel.send(encodePacket(packet));
    return true;
  }
}
