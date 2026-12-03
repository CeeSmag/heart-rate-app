// Fixed-capacity typed-array circular buffer (T3.2).
// Avoids growing arrays and GC churn during 30-60 fps capture.

export class RingBuffer {
  readonly capacity: number;
  private readonly data: Float64Array;
  private writeIndex = 0;
  private count = 0;

  constructor(capacity: number) {
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new RangeError(`RingBuffer capacity must be a positive integer, got ${capacity}`);
    }
    this.capacity = capacity;
    this.data = new Float64Array(capacity);
  }

  get length(): number {
    return this.count;
  }

  get isFull(): boolean {
    return this.count === this.capacity;
  }

  push(value: number): void {
    this.data[this.writeIndex] = value;
    this.writeIndex = (this.writeIndex + 1) % this.capacity;
    if (this.count < this.capacity) {
      this.count++;
    }
  }

  latest(): number | undefined {
    if (this.count === 0) return undefined;
    const idx = (this.writeIndex - 1 + this.capacity) % this.capacity;
    return this.data[idx];
  }

  /**
   * Copy samples in chronological order (oldest -> newest).
   * If `lastN` is given, returns at most the most recent `lastN` elements.
   */
  toArray(lastN?: number): Float64Array {
    if (this.count === 0) return new Float64Array(0);
    const n =
      lastN === undefined ? this.count : Math.max(0, Math.min(Math.floor(lastN), this.count));
    const out = new Float64Array(n);
    if (n === 0) return out;

    const start = (this.writeIndex - n + this.capacity) % this.capacity;
    const firstChunk = Math.min(n, this.capacity - start);
    out.set(this.data.subarray(start, start + firstChunk), 0);
    if (firstChunk < n) {
      out.set(this.data.subarray(0, n - firstChunk), firstChunk);
    }
    return out;
  }

  clear(): void {
    this.writeIndex = 0;
    this.count = 0;
  }
}
