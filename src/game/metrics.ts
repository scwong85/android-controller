import type { DataConnection } from 'peerjs';
import { config } from '../shared/config';
import { percentile } from '../shared/percentile';
import { RateMeter } from '../shared/rate-meter';
import { SequenceTracker } from '../shared/sequence';

export interface LinkReading {
  medianMs: number | null;
  p95Ms: number | null;
  posesPerSecond: number | null;
  longestGapMs: number | null;
  lost: number;
  expected: number;
}

/** Measurements for one connection. */
export class LinkMetrics {
  private readonly poses = new RateMeter(config.stats.rateWindowMs, config.stats.gapWindowMs);
  private readonly sequence = new SequenceTracker();
  private roundTrips: { at: number; ms: number }[] = [];
  private readonly routeTimer: ReturnType<typeof setInterval>;
  /** Selected ICE candidate types, for example "host / host". */
  route: { local: string; remote: string } | null = null;

  constructor(conn: DataConnection) {
    this.routeTimer = setInterval(() => {
      // PeerJS clears this when the connection closes.
      const pc = conn.peerConnection as RTCPeerConnection | null;
      if (pc) void findRoute(pc).then((route) => (this.route = route ?? this.route), () => {});
    }, config.stats.routeRefreshMs);
  }

  stop(): void {
    clearInterval(this.routeTimer);
  }

  /** True if the pose is newer than every earlier one. */
  addPose(now: number, seq: number): boolean {
    this.poses.add(now);
    return this.sequence.accept(seq);
  }

  addRoundTrip(now: number, ms: number): void {
    this.roundTrips.push({ at: now, ms });
  }

  read(now: number): LinkReading {
    this.roundTrips = this.roundTrips.filter((r) => r.at > now - config.stats.pingWindowMs);
    const ms = this.roundTrips.map((r) => r.ms);
    return {
      medianMs: percentile(ms, 0.5),
      p95Ms: percentile(ms, 0.95),
      posesPerSecond: this.poses.perSecond(now),
      longestGapMs: this.poses.longestGapMs(now),
      lost: this.sequence.lost,
      expected: this.sequence.expected,
    };
  }
}

async function findRoute(pc: RTCPeerConnection) {
  const stats = await pc.getStats();
  let pair: RTCIceCandidatePairStats | undefined;
  stats.forEach((s) => {
    if (s.type === 'transport' && s.selectedCandidatePairId) {
      pair = stats.get(s.selectedCandidatePairId);
    }
  });
  if (!pair) return null;
  const local = stats.get(pair.localCandidateId)?.candidateType as string | undefined;
  const remote = stats.get(pair.remoteCandidateId)?.candidateType as string | undefined;
  return local && remote ? { local, remote } : null;
}
