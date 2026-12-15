// What the app says in each situation (T7.10-T7.12, IMPLEMENTATION_PLAN.md §10.3).
import type { FingerStatus, MeasurementResult, PipelineUpdate, SourceInfo } from '@core/types';
import type { MeasurementState } from '@state/measurementMachine';

export interface Message {
  title: string;
  text: string;
}

const MAX_MOTION = 0.5;

const FINGER_HINTS: Record<NonNullable<FingerStatus['reason']>, string> = {
  'too-dark': 'Cover both the camera and the flash with your fingertip.',
  'not-red': 'Place your fingertip fully over the camera. The circle turns red.',
  'non-uniform': 'Cover the whole lens.',
  saturated: 'Press a little more gently.',
};

export interface LiveContext {
  update: PipelineUpdate | null;
  torch: SourceInfo['torch'] | undefined;
  /** The finger was already on once in this session. */
  restarted: boolean;
}

/** Guidance while the camera is on. `null` in the other states. */
export function liveMessage(
  state: MeasurementState,
  { update, torch, restarted }: LiveContext,
): Message | null {
  switch (state.name) {
    case 'requesting':
      return {
        title: 'Opening the camera',
        text: 'If your phone asks, allow the camera. The video stays on your phone.',
      };
    case 'waitingFinger': {
      const reason = update?.finger.reason;
      const noFlash = torch !== undefined && torch !== 'on';
      const hint = FINGER_HINTS[reason ?? 'too-dark'];
      const lampHint = 'Cover the camera with your fingertip and hold it close to a bright lamp.';
      return {
        title: restarted ? 'Your finger moved, starting again' : 'Place your fingertip',
        text: noFlash && (reason ?? 'too-dark') === 'too-dark' ? lampHint : hint,
      };
    }
    case 'calibrating':
      return { title: 'Finger found', text: 'Hold still while the light settles.' };
    case 'measuring': {
      const moving = (update?.latest?.quality.motionPenalty ?? 0) > MAX_MOTION;
      return {
        title: 'Measuring',
        text: moving ? 'Hold still.' : 'Keep your finger there and breathe normally.',
      };
    }
    case 'finalizing':
      return { title: 'Measuring', text: 'Almost done.' };
    default:
      return null;
  }
}

export const CONFIDENCE: Record<MeasurementResult['confidence'], Message> = {
  high: { title: 'High confidence', text: 'The signal was clear and steady.' },
  medium: {
    title: 'Medium confidence',
    text: 'The signal was a little uneven. Measure again to be sure.',
  },
  low: {
    title: 'Low confidence',
    text: 'The signal was weak. Treat this as a rough number and measure again.',
  },
};

export const CONFIDENCE_LEVEL = { low: 1, medium: 2, high: 3 } as const;

export const HISTORY_PROBLEM = {
  load: 'Your earlier results could not be read. The browser may be blocking storage.',
  save: 'This result could not be saved and will be gone when you close the app. The browser may be blocking storage.',
  delete: 'The results could not be deleted. Reload the page and try again.',
} as const;

export interface Problem extends Message {
  steps: string[];
  /** Label of the main button. Without one, trying again cannot help. */
  retry?: string;
  reload?: boolean;
}

const RETRY = 'Try again';

export function retryProblem(reason: 'low-quality' | 'insufficient-data'): Problem {
  return reason === 'low-quality'
    ? {
        title: 'No clear pulse found',
        text: 'There was too much movement or too little light to give you a number.',
        steps: [
          'Rest your hand and the phone on a table.',
          'Press lightly. Pressing hard hides the pulse.',
          'If your fingers are cold, warm them up first.',
        ],
        retry: RETRY,
      }
    : {
        title: 'The measurement was too short',
        text: 'Your finger has to stay on the camera for about 25 seconds without a break.',
        steps: [
          'Rest your hand and the phone on a table.',
          'Cover the camera and the flash with one fingertip.',
          'Lift your finger only when the result appears.',
        ],
        retry: RETRY,
      };
}

function permissionSteps(userAgent: string): string[] {
  if (/iPhone|iPad/.test(userAgent)) {
    return [
      'In Safari, open the page menu in the address bar, then Website Settings, and allow the camera.',
      'In another browser, open the iPhone Settings app, choose the browser and turn on Camera.',
      'Reload this page.',
    ];
  }
  return [
    'Tap the icon next to the address and open the permissions.',
    'Allow the camera.',
    'Reload this page.',
  ];
}

/** Keyed by `AppError.userMessageKey`. */
export function errorProblem(key: string, userAgent: string): Problem {
  switch (key) {
    case 'err.permission':
      return {
        title: 'The camera is blocked',
        text: 'This app reads your pulse through the camera, so it needs permission to use it.',
        steps: permissionSteps(userAgent),
        retry: 'Reload',
        reload: true,
      };
    case 'err.noCamera':
      return {
        title: 'No camera found',
        text: 'Open this page on a phone with a camera on the back.',
        steps: [],
        retry: RETRY,
      };
    case 'err.insecure':
      return {
        title: 'This page is not secure',
        text: 'Browsers allow the camera only on secure pages. Open the address with https://.',
        steps: [],
      };
    case 'err.inUse':
      return {
        title: 'The camera stopped',
        text: 'Another app or a call may be using it.',
        steps: ['Close other apps that use the camera.', 'Try again.'],
        retry: RETRY,
      };
    case 'err.lowFps':
      return {
        title: 'The camera is too slow',
        text: 'It did not send enough pictures per second to see your pulse.',
        steps: ['Turn off battery saving.', 'Close other apps.', 'Try again.'],
        retry: RETRY,
      };
    case 'err.noFinger':
      return {
        title: 'No finger found',
        text: 'The camera and flash turned off after 30 seconds of waiting.',
        steps: [
          'Cover the camera and the flash with one fingertip.',
          'The circle on the screen shows what the camera sees. It should turn red.',
        ],
        retry: RETRY,
      };
    default:
      return {
        title: 'The measurement stopped',
        text: 'Something in the app failed. Reloading the page usually fixes it.',
        steps: [],
        retry: 'Reload',
        reload: true,
      };
  }
}
