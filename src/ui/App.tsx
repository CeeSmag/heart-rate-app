import { ALGORITHM_VERSION } from '@core/config';

// placeholder shell, real pages come in P7
export function App() {
  return (
    <main class="app">
      <h1>Heart Rate</h1>
      <p>Project skeleton is up. Camera spike is next.</p>
      <p class="muted">algorithm v{ALGORITHM_VERSION}</p>
      <footer class="muted">
        Not a medical device. Not intended to diagnose, treat or prevent any condition.
      </footer>
    </main>
  );
}
