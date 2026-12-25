/** Drops stale packets and counts lost ones. */
export class SequenceTracker {
  private first: number | null = null;
  private latest = -1;
  private received = 0;

  /** True if the packet is newer than every earlier one. */
  accept(seq: number): boolean {
    this.first ??= seq;
    // From before the first packet seen, so outside the counted range.
    if (seq < this.first) return false;
    // A late packet is dropped, but it did arrive, so it is not lost.
    this.received++;
    if (seq <= this.latest) return false;
    this.latest = seq;
    return true;
  }

  get expected(): number {
    return this.first === null ? 0 : this.latest - this.first + 1;
  }

  get lost(): number {
    return Math.max(0, this.expected - this.received);
  }
}
