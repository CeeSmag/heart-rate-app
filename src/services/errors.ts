// Application error model (T4.3, implementation-plan.md §12).

export abstract class AppError extends Error {
  abstract readonly code: string;
  abstract readonly userMessageKey: string;
  readonly recoverable: boolean = true;
}

export class InsecureContextError extends AppError {
  override readonly code = 'E_INSECURE';
  override readonly userMessageKey = 'err.insecure';
}

export class CameraUnavailableError extends AppError {
  override readonly code = 'E_NO_CAMERA';
  override readonly userMessageKey = 'err.noCamera';
}

export class UnsupportedBrowserError extends AppError {
  override readonly code = 'E_UNSUPPORTED';
  override readonly userMessageKey = 'err.unsupported';
}

export class PermissionDeniedError extends AppError {
  override readonly code = 'E_PERMISSION';
  override readonly userMessageKey = 'err.permission';
}

export class CameraInUseError extends AppError {
  override readonly code = 'E_IN_USE';
  override readonly userMessageKey = 'err.inUse';
}

export class LowFrameRateError extends AppError {
  override readonly code = 'E_LOW_FPS';
  override readonly userMessageKey = 'err.lowFps';
}

export class FingerTimeoutError extends AppError {
  override readonly code = 'E_NO_FINGER';
  override readonly userMessageKey = 'err.noFinger';
}

export class WorkerError extends AppError {
  override readonly code = 'E_WORKER';
  override readonly userMessageKey = 'err.generic';
}

/** Map a `getUserMedia` / media playback failure to an `AppError`, keeping the original as `cause`. */
export function mapMediaError(e: unknown): AppError {
  if (e instanceof AppError) return e;
  const { name, message } = e instanceof Error ? e : { name: '', message: String(e) };
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return new PermissionDeniedError(message, { cause: e });
    case 'NotReadableError':
    case 'AbortError': // the spec's "hardware problem prevented the device from being used"
      return new CameraInUseError(message, { cause: e });
    default: // NotFoundError, OverconstrainedError and anything unexpected
      return new CameraUnavailableError(message, { cause: e });
  }
}
