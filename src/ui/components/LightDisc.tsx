// The round light at the centre of the app: the live camera view while measuring, so a covered
// camera really glows, and a drawn glow before and after.
import type { ComponentChildren, RefObject } from 'preact';
import { t } from '@ui/i18n';

interface Props {
  video: RefObject<HTMLVideoElement | null>;
  /** `idle`: drawn glow. `camera`: live view. `finger`: live view, dimmed for the text on top. */
  look: 'idle' | 'camera' | 'finger';
  /** 0..1, or `null` to hide the ring. */
  progress: number | null;
  hidden?: boolean;
  children?: ComponentChildren;
}

export function LightDisc({ video, look, progress, hidden, children }: Props) {
  return (
    <div class="disc" data-look={look} hidden={hidden}>
      <video ref={video} class="disc-video" muted playsInline tabIndex={-1} aria-hidden="true" />
      {progress !== null && (
        <svg
          class="disc-ring"
          viewBox="0 0 100 100"
          role="progressbar"
          aria-label={t('live.progress')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <circle cx="50" cy="50" r="48.5" />
          <circle
            class="disc-ring-done"
            cx="50"
            cy="50"
            r="48.5"
            pathLength={1}
            style={{ strokeDashoffset: 1 - progress, opacity: progress > 0 ? 1 : 0 }}
          />
        </svg>
      )}
      <div class="disc-content">{children}</div>
    </div>
  );
}
