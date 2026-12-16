// What the app says in each situation (T7.10-T7.12, implementation-plan.md §10.3).
import type { MeasurementResult, PipelineUpdate, SourceInfo } from '@core/types';
import type { MeasurementState } from '@state/measurementMachine';
import { t } from '@ui/i18n';

export interface Message {
  title: string;
  text: string;
}

const MAX_MOTION = 0.5;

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
      return { title: t('live.opening.title'), text: t('live.opening.text') };
    case 'waitingFinger': {
      const reason = update?.finger.reason ?? 'too-dark';
      const noFlash = torch !== undefined && torch !== 'on';
      return {
        title: t(restarted ? 'live.restarted.title' : 'live.place.title'),
        text: t(noFlash && reason === 'too-dark' ? 'live.hint.lamp' : `live.hint.${reason}`),
      };
    }
    case 'calibrating':
      return { title: t('live.found.title'), text: t('live.found.text') };
    case 'measuring': {
      const moving = (update?.latest?.quality.motionPenalty ?? 0) > MAX_MOTION;
      return {
        title: t('live.measuring.title'),
        text: t(moving ? 'live.measuring.moving' : 'live.measuring.text'),
      };
    }
    case 'finalizing':
      return { title: t('live.measuring.title'), text: t('live.measuring.finalizing') };
    default:
      return null;
  }
}

export const CONFIDENCE_LEVEL = { low: 1, medium: 2, high: 3 } as const;

export function resultMessage(confidence: MeasurementResult['confidence'], flash: boolean) {
  return {
    title: t('result.title'),
    text: t(flash || confidence === 'low' ? `confidence.${confidence}.text` : 'confidence.noFlash'),
  };
}

export interface Problem extends Message {
  steps: string[];
  /** What the main button does. Without one, trying again cannot help. */
  action?: 'retry' | 'reload';
}

export function retryProblem(reason: 'low-quality' | 'insufficient-data'): Problem {
  return reason === 'low-quality'
    ? {
        title: t('retry.quality.title'),
        text: t('retry.quality.text'),
        steps: [t('tip.table'), t('tip.light'), t('tip.warm')],
        action: 'retry',
      }
    : {
        title: t('retry.short.title'),
        text: t('retry.short.text'),
        steps: [t('tip.table'), t('tip.cover'), t('tip.stay')],
        action: 'retry',
      };
}

/** Keyed by `AppError.userMessageKey`. */
export function errorProblem(key: string, userAgent: string): Problem {
  switch (key) {
    case 'err.permission':
      return {
        title: t('error.permission.title'),
        text: t('error.permission.text'),
        steps: /iPhone|iPad/.test(userAgent)
          ? [t('error.permission.safari'), t('error.permission.iphone'), t('tip.reload')]
          : [t('error.permission.icon'), t('error.permission.allow'), t('tip.reload')],
        action: 'reload',
      };
    case 'err.noCamera':
      return {
        title: t('error.noCamera.title'),
        text: t('error.noCamera.text'),
        steps: [],
        action: 'retry',
      };
    case 'err.unsupported':
      return {
        title: t('error.unsupported.title'),
        text: t('error.unsupported.text'),
        steps: [t('error.unsupported.step')],
      };
    case 'err.insecure':
      return { title: t('error.insecure.title'), text: t('error.insecure.text'), steps: [] };
    case 'err.inUse':
      return {
        title: t('error.inUse.title'),
        text: t('error.inUse.text'),
        steps: [t('error.inUse.step'), t('tip.tryAgain')],
        action: 'retry',
      };
    case 'err.lowFps':
      return {
        title: t('error.lowFps.title'),
        text: t('error.lowFps.text'),
        steps: [t('error.lowFps.step'), t('tip.closeApps'), t('tip.tryAgain')],
        action: 'retry',
      };
    case 'err.noFinger':
      return {
        title: t('error.noFinger.title'),
        text: t('error.noFinger.text'),
        steps: [t('tip.cover'), t('tip.circle')],
        action: 'retry',
      };
    default:
      return {
        title: t('error.generic.title'),
        text: t('error.generic.text'),
        steps: [],
        action: 'reload',
      };
  }
}
