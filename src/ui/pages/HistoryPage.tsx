// Saved results: chart, list, export and deletion (T8.3-T8.5).
import { useRef } from 'preact/hooks';
import { datedName, saveFile } from '@services/saveFile';
import type { MeasurementHistory } from '@state/measurementHistory';
import { SignalLevel } from '@ui/components/SignalLevel';
import { TrendChart } from '@ui/components/TrendChart';
import { formatDateTime, t } from '@ui/i18n';
import { historyCsv } from '@ui/lib/historyCsv';
import { CONFIDENCE_LEVEL } from '@ui/lib/messages';

export function HistoryPage({ history }: { history: MeasurementHistory }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const records = history.records.value;
  const problem = history.problem.value;

  return (
    <main class="screen" data-screen="history">
      <nav>
        <a href="#/">{t('nav.back')}</a>
      </nav>
      <h1>{t('nav.results')}</h1>
      {problem && <p role="alert">{t(`history.problem.${problem}`)}</p>}
      {records.length === 0 ? (
        <p>{t('history.empty')}</p>
      ) : (
        <>
          <TrendChart records={records} />
          <ul class="results">
            {records.map((r) => (
              <li key={r.id}>
                <strong>
                  {r.bpm} {t('bpm')}
                </strong>
                <span>{formatDateTime(r.createdAt)}</span>
                <SignalLevel
                  level={CONFIDENCE_LEVEL[r.confidence]}
                  label={t(`confidence.${r.confidence}.title`)}
                />
              </li>
            ))}
          </ul>
          <div class="actions">
            <button
              type="button"
              onClick={() => void saveFile(datedName('heart-rate', 'csv'), historyCsv(records))}
            >
              {t('history.export')}
            </button>
            <button type="button" onClick={() => dialog.current?.showModal()}>
              {t('history.delete')}
            </button>
          </div>
        </>
      )}
      <dialog ref={dialog} aria-labelledby="delete-title">
        <form method="dialog">
          <h2 id="delete-title">{t('history.delete.title')}</h2>
          <p>{t('history.delete.text')}</p>
          <div class="actions">
            <button type="submit" class="primary" onClick={() => void history.deleteAll()}>
              {t('history.delete')}
            </button>
            <button type="submit">{t('history.keep')}</button>
          </div>
        </form>
      </dialog>
    </main>
  );
}
