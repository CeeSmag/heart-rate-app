import { effect } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Recording } from '@services/devRecorder';
import { findCameraBlocker } from '@services/camera.service';
import { readPreference, savePreference } from '@services/settings.service';
import { toRecording } from '@state/devRecording';
import { MeasurementController } from '@state/measurementController';
import { MeasurementHistory } from '@state/measurementHistory';
import { RecordingForm } from '@ui/components/RecordingForm';
import { language, t } from '@ui/i18n';
import { pendingUpdate } from '@ui/lib/appUpdate';
import { AboutPage } from '@ui/pages/AboutPage';
import { BlockedPage } from '@ui/pages/BlockedPage';
import { DebugPage } from '@ui/pages/DebugPage';
import { HistoryPage } from '@ui/pages/HistoryPage';
import { MeasurePage } from '@ui/pages/MeasurePage';
import { OnboardingPage } from '@ui/pages/OnboardingPage';
import { StepsPage } from '@ui/pages/StepsPage';

export function App() {
  const debug = new URLSearchParams(location.search).get('debug') === '1';
  return debug ? <DebugPage /> : <MeasureApp />;
}

const STEPS = '#/steps';

function MeasureApp() {
  const [hash, setHash] = useState(location.hash);
  const [guideSeen, setSeen] = useState(() => readPreference('guideSeen') === '1');
  const [blocker] = useState(findCameraBlocker);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [results] = useState(() => new MeasurementHistory());
  const [controller] = useState(
    () =>
      new MeasurementController({
        onResult: (result, info) => void results.add(result, info),
        onSessionEnd: import.meta.env.DEV ? (s) => setRecording(toRecording(s)) : undefined,
      }),
  );

  useEffect(() => void results.load(), [results]);

  useEffect(() => {
    document.documentElement.lang = language.value;
    document.title = t('app.name');
  }, [language.value]);

  // Start reading at the top of the new page. On the first page there is nothing to move.
  const shownHash = useRef(hash);
  useEffect(() => {
    const heading = shownHash.current === hash ? null : document.querySelector('h1');
    shownHash.current = hash;
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }, [hash]);

  // Updating reloads the page, which nobody notices on the home screen.
  const onHome = !['#/onboarding', '#/history', '#/about', STEPS].includes(hash);
  const updateNow = onHome && controller.state.value.name === 'idle' ? pendingUpdate.value : null;
  useEffect(() => updateNow?.(), [updateNow]);

  useEffect(() => {
    const onHashChange = () => {
      setHash(location.hash);
      scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHashChange);
    const releaseBackButton = cancelWithBackButton(controller);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      releaseBackButton();
      controller.dispose();
    };
  }, [controller]);

  if (hash === '#/about') return <AboutPage />;
  if (hash === STEPS) {
    return <StepsPage session={controller.finished.value} config={controller.config} />;
  }
  if (hash === '#/history') return <HistoryPage history={results} />;
  if (blocker) return <BlockedPage error={blocker} />;
  if (hash === '#/onboarding' || !guideSeen) {
    const onDone = () => {
      savePreference('guideSeen', '1');
      setSeen(true);
      location.hash = '#/';
    };
    return <OnboardingPage onDone={onDone} />;
  }
  return (
    <MeasurePage controller={controller} history={results}>
      {import.meta.env.DEV && recording && <RecordingForm recording={recording} />}
    </MeasurePage>
  );
}

/**
 * A measurement gets its own history entry, so the phone's back button returns to the home screen
 * instead of leaving the app. The address stays the same, because changing it makes iPhones ask
 * for the camera again when the app runs from the home screen.
 */
function cancelWithBackButton(controller: MeasurementController): () => void {
  const onEntry = () => (history.state as { measuring?: true } | null)?.measuring === true;
  const onPopState = () => {
    if (onEntry() || location.hash === STEPS) return; // the result stays open behind that page
    controller.cancel();
    controller.close();
  };
  history.replaceState(null, ''); // after a reload nothing is being measured
  window.addEventListener('popstate', onPopState);
  const stopWatching = effect(() => {
    const { name } = controller.state.value;
    if (name === 'requesting' && !onEntry()) history.pushState({ measuring: true }, '');
    if (name === 'idle' && onEntry()) history.back();
  });
  return () => {
    window.removeEventListener('popstate', onPopState);
    stopWatching();
  };
}
