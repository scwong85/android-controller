/** Measures update rate and the longest gap over sliding windows. Times in ms. */
export class RateMeter {
  private times: number[] = [];
  private startedAt: number | null = null;

  constructor(
    private readonly rateWindowMs: number,
    private readonly gapWindowMs: number,
  ) {}

  reset(): void {
    this.times = [];
    this.startedAt = null;
  }

  add(now: number): void {
    this.startedAt ??= now;
    this.times.push(now);
    this.trim(now);
  }

  /** Null until there is enough data to be meaningful. */
  perSecond(now: number): number | null {
    if (this.startedAt === null) return null;
    const span = Math.min(this.rateWindowMs, now - this.startedAt);
    if (span < this.rateWindowMs / 2) return null;
    return (this.times.filter((t) => t > now - span).length * 1000) / span;
  }

  /** Includes the gap still in progress, so a stalled sensor shows up at once. */
  longestGapMs(now: number): number | null {
    if (this.startedAt === null) return null;
    this.trim(now);
    let longest = 0;
    for (let i = 0; i < this.times.length; i++) {
      longest = Math.max(longest, (this.times[i + 1] ?? now) - this.times[i]);
    }
    return longest;
  }

  /** Keeps one sample older than the window, as the start of a gap reaching into it. */
  private trim(now: number): void {
    const cutoff = now - Math.max(this.gapWindowMs, this.rateWindowMs);
    let drop = 0;
    while (drop + 1 < this.times.length && this.times[drop + 1] <= cutoff) drop++;
    if (drop > 0) this.times.splice(0, drop);
  }
}
