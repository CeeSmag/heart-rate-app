import { describe, expect, it } from 'vitest';
import { AppError, InsecureContextError, mapMediaError } from '@services/errors';

describe('mapMediaError (T4.3)', () => {
  it.each([
    ['NotAllowedError', 'E_PERMISSION'],
    ['SecurityError', 'E_PERMISSION'],
    ['NotFoundError', 'E_NO_CAMERA'],
    ['OverconstrainedError', 'E_NO_CAMERA'],
    ['NotReadableError', 'E_IN_USE'],
    ['AbortError', 'E_IN_USE'],
    ['SomethingNewError', 'E_NO_CAMERA'],
  ])('maps %s to %s', (name, code) => {
    const original = new DOMException('original message', name);
    const mapped = mapMediaError(original);
    expect(mapped).toBeInstanceOf(AppError);
    expect(mapped).toMatchObject({ code, message: 'original message', cause: original });
    expect(mapped.userMessageKey).toMatch(/^err\./);
    expect(mapped.recoverable).toBe(true);
  });

  it('passes an AppError through and survives non-errors', () => {
    const e = new InsecureContextError();
    expect(mapMediaError(e)).toBe(e);
    expect(mapMediaError('boom')).toMatchObject({ code: 'E_NO_CAMERA', message: 'boom' });
  });
});
