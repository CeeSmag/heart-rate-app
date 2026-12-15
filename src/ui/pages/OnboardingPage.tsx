// How to place the finger, shown on the first visit and from the home screen (T7.7).
import { Disclaimer } from '@ui/components/Disclaimer';

export function OnboardingPage({ onDone }: { onDone: () => void }) {
  return (
    <main class="screen" data-screen="guide">
      <h1>How to hold your finger</h1>
      <PhoneAndFinger />
      <ol class="steps">
        <li>
          <strong>Cover the camera and the flash.</strong> Use one fingertip on the back of the
          phone. The circle on the screen shows what the camera sees, and it turns red.
        </li>
        <li>
          <strong>Press lightly.</strong> Pressing hard pushes the blood away and hides your pulse.
        </li>
        <li>
          <strong>Hold still for about 25 seconds.</strong> Rest your hand on a table. The flash can
          feel warm, so lift your finger if it gets uncomfortable.
        </li>
      </ol>
      <div class="actions">
        <button type="button" class="primary" onClick={onDone}>
          Got it
        </button>
      </div>
      <Disclaimer />
    </main>
  );
}

/** Back of a phone with a fingertip over the camera and flash, lit from below. */
function PhoneAndFinger() {
  return (
    <svg
      class="guide-picture"
      viewBox="0 0 320 190"
      role="img"
      aria-label="The back of a phone. One fingertip covers both the camera and the flash."
    >
      <defs>
        <radialGradient id="lit" gradientUnits="userSpaceOnUse" cx="95" cy="98" r="96">
          <stop offset="0" stop-color="#d9ac9b" />
          <stop offset="0.25" stop-color="#b9756a" />
          <stop offset="0.6" stop-color="#a56c60" />
          <stop offset="1" stop-color="#a98475" />
        </radialGradient>
        <clipPath id="crop">
          <rect width="320" height="190" rx="20" />
        </clipPath>
      </defs>
      <g clip-path="url(#crop)">
        <rect width="320" height="190" class="guide-ground" />
        <rect x="52" y="22" width="216" height="300" rx="34" class="guide-phone" />
        <rect x="70" y="40" width="84" height="92" rx="24" class="guide-module" />
        <circle cx="95" cy="66" r="14" class="guide-lens" />
        <circle cx="95" cy="66" r="6" class="guide-module" />
        <circle cx="95" cy="106" r="8" class="guide-flash" />
        <g transform="rotate(14 100 86)">
          <rect x="52" y="42" width="340" height="90" rx="45" fill="url(#lit)" />
        </g>
        <circle cx="95" cy="66" r="14" class="guide-hidden" />
        <circle cx="95" cy="106" r="8" class="guide-hidden" />
      </g>
    </svg>
  );
}
