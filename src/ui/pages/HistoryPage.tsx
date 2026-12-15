// Saved results: chart, list, export and deletion (T8.3-T8.5).
import { useRef } from 'preact/hooks';
import { datedName, saveFile } from '@services/saveFile';
import type { MeasurementHistory } from '@state/measurementHistory';
import { SignalLevel } from '@ui/components/SignalLevel';
import { TrendChart } from '@ui/components/TrendChart';
import { formatDateTime } from '@ui/lib/format';
import { historyCsv } from '@ui/lib/historyCsv';
import { CONFIDENCE, CONFIDENCE_LEVEL, HISTORY_PROBLEM } from '@ui/lib/messages';

export function HistoryPage({ history }: { history: MeasurementHistory }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const records = history.records.value;
  const problem = history.problem.value;

  return (
    <main class="screen" data-screen="history">
      <nav>
        <a href="#/">Back to measuring</a>
      </nav>
      <h1>Your results</h1>
      {problem && <p role="alert">{HISTORY_PROBLEM[problem]}</p>}
      {records.length === 0 ? (
        <p>No results yet. Each measurement you finish appears here.</p>
      ) : (
        <>
          <TrendChart records={records} />
          <ul class="results">
            {records.map((r) => (
              <li key={r.id}>
                <strong>{r.bpm} BPM</strong>
                <span>{formatDateTime(r.createdAt)}</span>
                <SignalLevel
                  level={CONFIDENCE_LEVEL[r.confidence]}
                  label={CONFIDENCE[r.confidence].title}
                />
              </li>
            ))}
          </ul>
          <div class="actions">
            <button
              type="button"
              onClick={() => void saveFile(datedName('heart-rate', 'csv'), historyCsv(records))}
            >
              Save as CSV file
            </button>
            <button type="button" onClick={() => dialog.current?.showModal()}>
              Delete all results
            </button>
          </div>
        </>
      )}
      <dialog ref={dialog} aria-labelledby="delete-title">
        <form method="dialog">
          <h2 id="delete-title">Delete all results?</h2>
          <p>They are stored only on this phone, so they cannot be brought back.</p>
          <div class="actions">
            <button type="submit" class="primary" onClick={() => void history.deleteAll()}>
              Delete all results
            </button>
            <button type="submit">Keep them</button>
          </div>
        </form>
      </dialog>
    </main>
  );
}
