import { ALGORITHM_VERSION } from '@core/config';
import { DebugPage } from '@ui/pages/DebugPage';

// placeholder shell, real pages come in P7
export function App() {
  if (new URLSearchParams(location.search).get('debug') === '1') return <DebugPage />;

  return (
    <main class="app">
      <h1>Heart Rate</h1>
      <p>Project skeleton is up. Core DSP library and P1 camera spike are ready.</p>
      <p>
        <a href="/spike/">Open P1 Camera &amp; Torch Spike →</a>
      </p>
      <p class="muted">algorithm v{ALGORITHM_VERSION}</p>
      <footer class="muted">
        Not a medical device. Not intended to diagnose, treat or prevent any condition.
      </footer>
    </main>
  );
}
