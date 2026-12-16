// Fast Fourier transform and its inverse: Gonzalez & Woods, section 4.11 "The fast Fourier
// transform", p. 303. Iterative radix-2 version of the successive-doubling method (T3.8).

export interface ComplexArray {
  re: Float64Array;
  im: Float64Array;
}

/** Smallest power of two >= n (minimum 1). */
export function nextPow2(n: number): number {
  if (n <= 1) return 1;
  let p = 1;
  while (p < n) {
    p <<= 1;
  }
  return p;
}

function isPow2(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && (n & (n - 1)) === 0;
}

function fftCore(reIn: Float64Array, imIn: Float64Array, inverse: boolean): ComplexArray {
  const n = reIn.length;
  if (!isPow2(n) || imIn.length !== n) {
    throw new RangeError(`FFT length must be a power of 2 and re/im lengths must match (got ${n})`);
  }

  const re = new Float64Array(n);
  const im = new Float64Array(n);
  re.set(reIn);
  im.set(imIn);

  if (n === 1) {
    return { re, im };
  }

  // Bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while ((j & bit) !== 0) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i] ?? 0;
      re[i] = re[j] ?? 0;
      re[j] = tr;

      const ti = im[i] ?? 0;
      im[i] = im[j] ?? 0;
      im[j] = ti;
    }
  }

  // Iterative radix-2 decimation-in-time butterflies
  const sign = inverse ? 1 : -1;
  for (let len = 2; len <= n; len <<= 1) {
    const halfLen = len >> 1;
    const ang = (sign * 2 * Math.PI) / len;
    const wLenRe = Math.cos(ang);
    const wLenIm = Math.sin(ang);

    for (let start = 0; start < n; start += len) {
      let wRe = 1;
      let wIm = 0;
      for (let k = 0; k < halfLen; k++) {
        const iEven = start + k;
        const iOdd = iEven + halfLen;

        const uRe = re[iEven] ?? 0;
        const uIm = im[iEven] ?? 0;
        const oRe = re[iOdd] ?? 0;
        const oIm = im[iOdd] ?? 0;

        const vRe = oRe * wRe - oIm * wIm;
        const vIm = oRe * wIm + oIm * wRe;

        re[iEven] = uRe + vRe;
        im[iEven] = uIm + vIm;
        re[iOdd] = uRe - vRe;
        im[iOdd] = uIm - vIm;

        const nextWRe = wRe * wLenRe - wIm * wLenIm;
        wIm = wRe * wLenIm + wIm * wLenRe;
        wRe = nextWRe;
      }
    }
  }

  if (inverse) {
    const invN = 1 / n;
    for (let i = 0; i < n; i++) {
      re[i] = (re[i] ?? 0) * invN;
      im[i] = (im[i] ?? 0) * invN;
    }
  }

  return { re, im };
}

/** Forward complex radix-2 FFT. */
export function fft(re: Float64Array, im: Float64Array): ComplexArray {
  return fftCore(re, im, false);
}

/**
 * Forward radix-2 FFT of a real signal `x`, zero-padded (or truncated) to power-of-two `nfft`.
 * Matches `numpy.fft.fft(x, n=nfft)`.
 */
export function fftReal(x: Float64Array, nfft: number): ComplexArray {
  if (!isPow2(nfft)) {
    throw new RangeError(`nfft must be a power of 2, got ${nfft}`);
  }
  const re = new Float64Array(nfft);
  const im = new Float64Array(nfft);
  const copyLen = Math.min(x.length, nfft);
  for (let i = 0; i < copyLen; i++) {
    re[i] = x[i] ?? 0;
  }
  return fftCore(re, im, false);
}

/** Inverse complex radix-2 FFT matching `numpy.fft.ifft`. */
export function ifft(re: Float64Array, im: Float64Array): ComplexArray {
  return fftCore(re, im, true);
}

/** Signed DFT bin frequencies in Hz matching `numpy.fft.fftfreq(nfft, d=1/fsHz)`. */
export function fftFreq(nfft: number, fsHz: number): Float64Array {
  const f = new Float64Array(nfft);
  const half = Math.floor(nfft / 2);
  const df = fsHz / nfft;
  for (let k = 0; k < nfft; k++) {
    f[k] = k <= half ? k * df : (k - nfft) * df;
  }
  return f;
}
