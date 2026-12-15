import { effect } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import type { Recording } from '@services/devRecorder';
import { setGuideSeen, wasGuideSeen } from '@services/settings.service';
import { toRecording } from '@state/devRecording';
import { MeasurementController } from '@state/measurementController';
import { MeasurementHistory } from '@state/measurementHistory';
import { RecordingForm } from '@ui/components/RecordingForm';
import { DebugPage } from '@ui/pages/DebugPage';
import { HistoryPage } from '@ui/pages/HistoryPage';
import { MeasurePage } from '@ui/pages/MeasurePage';
import { OnboardingPage } from '@ui/pages/OnboardingPage';

export function App() {
  const debug = new URLSearchParams(location.search).get('debug') === '1';
  return debug ? <DebugPage /> : <MeasureApp />;
}

function MeasureApp() {
  const [hash, setHash] = useState(location.hash);
  const [guideSeen, setSeen] = useState(wasGuideSeen);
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

  if (hash === '#/onboarding' || !guideSeen) {
    const onDone = () => {
      setGuideSeen();
      setSeen(true);
      location.hash = '#/';
    };
    return <OnboardingPage onDone={onDone} />;
  }
  if (hash === '#/history') return <HistoryPage history={results} />;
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
    if (onEntry()) return;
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
