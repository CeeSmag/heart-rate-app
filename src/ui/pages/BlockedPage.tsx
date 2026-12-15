// Shown instead of the app where it cannot work at all (T9.10).
import type { AppError } from '@services/errors';
import { Disclaimer } from '@ui/components/Disclaimer';
import { Steps } from '@ui/components/Steps';
import { errorProblem } from '@ui/lib/messages';

export function BlockedPage({ error }: { error: AppError }) {
  const { title, text, steps } = errorProblem(error.userMessageKey, navigator.userAgent);
  return (
    <main class="screen" data-screen="problem">
      <div class="message">
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
      <Steps steps={steps} />
      <Disclaimer />
    </main>
  );
}
