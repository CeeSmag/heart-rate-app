import { describe, expect, it } from 'vitest';
import { RingBuffer } from '@core/dsp/ringBuffer';

describe('RingBuffer', () => {
  it('validates positive integer capacity', () => {
    expect(() => new RingBuffer(0)).toThrow(RangeError);
    expect(() => new RingBuffer(-5)).toThrow(RangeError);
    expect(() => new RingBuffer(2.5)).toThrow(RangeError);
  });

  it('stores and retrieves chronological values before wraparound', () => {
    const rb = new RingBuffer(5);
    expect(rb.length).toBe(0);
    expect(rb.isFull).toBe(false);
    expect(rb.latest()).toBeUndefined();
    expect(rb.toArray()).toEqual(new Float64Array(0));

    rb.push(10);
    rb.push(20);
    rb.push(30);
    expect(rb.length).toBe(3);
    expect(rb.isFull).toBe(false);
    expect(rb.latest()).toBe(30);
    expect(Array.from(rb.toArray())).toEqual([10, 20, 30]);
    expect(Array.from(rb.toArray(2))).toEqual([20, 30]);
    expect(Array.from(rb.toArray(0))).toEqual([]);
    expect(Array.from(rb.toArray(10))).toEqual([10, 20, 30]);
  });

  it('overwrites oldest items on wraparound and preserves chronological order', () => {
    const rb = new RingBuffer(4);
    for (let i = 1; i <= 7; i++) {
      rb.push(i);
    }
    expect(rb.length).toBe(4);
    expect(rb.isFull).toBe(true);
    expect(rb.latest()).toBe(7);
    expect(Array.from(rb.toArray())).toEqual([4, 5, 6, 7]);
    expect(Array.from(rb.toArray(3))).toEqual([5, 6, 7]);
    expect(Array.from(rb.toArray(1))).toEqual([7]);
  });

  it('clears state without reallocating', () => {
    const rb = new RingBuffer(3);
    rb.push(1);
    rb.push(2);
    rb.clear();
    expect(rb.length).toBe(0);
    expect(rb.isFull).toBe(false);
    expect(rb.latest()).toBeUndefined();
    expect(rb.toArray().length).toBe(0);

    rb.push(99);
    expect(Array.from(rb.toArray())).toEqual([99]);
  });
});
