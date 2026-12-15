// Home, measuring, result and problem screens (T7.8-T7.12). They share one page because the
// measurement state decides what is shown and the camera view stays in place between them.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { CameraFrameSource } from '@services/frameSource/CameraFrameSource';
import type { MeasurementController } from '@state/measurementController';
import type { MeasurementHistory } from '@state/measurementHistory';
import { Disclaimer } from '@ui/components/Disclaimer';
import { LightDisc } from '@ui/components/LightDisc';
import { SignalLevel } from '@ui/components/SignalLevel';
import { WaveformCanvas } from '@ui/components/WaveformCanvas';
import { formatDateTime } from '@ui/lib/format';
import {
  CONFIDENCE,
  CONFIDENCE_LEVEL,
  HISTORY_PROBLEM,
  errorProblem,
  liveMessage,
  retryProblem,
  type Problem,
} from '@ui/lib/messages';

interface Props {
  controller: MeasurementController;
  history: MeasurementHistory;
  /** Shown below the content while no measurement is running. */
  children?: ComponentChildren;
}

export function MeasurePage({ controller, history, children }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const mainButton = useRef<HTMLButtonElement>(null);
  const hadFinger = useRef(false);

  const state = controller.state.value;
  const { name } = state;
  const update = controller.update.value;
  const progress = controller.progress.value;
  const last = history.records.value[0];
  const info = controller.info.value;

  if (name === 'requesting') hadFinger.current = false;
  if (name === 'calibrating') hadFinger.current = true;
  const live = liveMessage(state, {
    update,
    torch: info?.torch,
    restarted: hadFinger.current,
  });
  const problem =
    name === 'retry'
      ? retryProblem(state.reason)
      : name === 'error'
        ? errorProblem(state.error.userMessageKey, navigator.userAgent)
        : null;
  const screen = live ? 'live' : problem ? 'problem' : name === 'result' ? 'result' : 'home';

  // The button that was pressed is gone on the next screen, so hand its focus to the new one.
  const shownScreen = useRef(screen);
  useEffect(() => {
    if (shownScreen.current !== screen) mainButton.current?.focus({ preventScroll: true });
    shownScreen.current = screen;
  }, [screen]);

  useEffect(() => {
    if (name === 'calibrating') navigator.vibrate?.(40);
    if (name === 'result') navigator.vibrate?.([60, 80, 60]);
  }, [name]);

  const start = () => controller.start(new CameraFrameSource(video.current ?? undefined));
  const close = () => controller.close();

  const message =
    live ??
    problem ??
    (name === 'result'
      ? { title: 'Your heart rate', text: CONFIDENCE[state.result.confidence].text }
      : {
          title: 'Measure your heart rate with one fingertip',
          text: 'Cover the camera and the flash, then hold still for about 25 seconds.',
        });

  const hasFinger = name === 'calibrating' || name === 'measuring';
  const bpm = name === 'result' ? state.result.bpm : hasFinger ? update?.latest?.bpm : undefined;
  const sqi = update?.latest?.quality.sqi;
  const { config } = controller;

  return (
    <main class="screen" data-screen={screen}>
      <div class="message" role="status">
        <h1>{message.title}</h1>
        <p>{message.text}</p>
      </div>

      <LightDisc
        video={video}
        look={hasFinger ? 'finger' : info ? 'camera' : 'idle'}
        progress={live ? progress : null}
        hidden={screen === 'problem'}
      >
        {screen === 'home' && (
          <button
            ref={mainButton}
            type="button"
            class="disc-button"
            disabled={name === 'stopping'}
            onClick={start}
          >
            Measure
          </button>
        )}
        {bpm !== undefined && (
          <p class="bpm">
            <strong>{Math.round(bpm)}</strong> BPM
          </p>
        )}
        {hasFinger && bpm === undefined && <p class="disc-note">Finding your pulse</p>}
      </LightDisc>

      <div class="details">
        {hasFinger && update && (
          <>
            <WaveformCanvas
              samples={update.waveformTail}
              sampleHz={config.signal.resampleHz}
              seconds={config.ui.waveformSec}
            />
            <div class="details-row">
              {sqi === undefined ? (
                <SignalLevel level={0} label="Checking signal" />
              ) : sqi >= config.result.highSqi ? (
                <SignalLevel level={3} label="Good signal" />
              ) : sqi >= config.quality.accept ? (
                <SignalLevel level={2} label="Fair signal" />
              ) : (
                <SignalLevel level={1} label="Weak signal" />
              )}
              <p>{Math.ceil((1 - progress) * config.timing.measurementSec)} s left</p>
            </div>
          </>
        )}
        {name === 'result' && (
          <>
            <SignalLevel
              level={CONFIDENCE_LEVEL[state.result.confidence]}
              label={CONFIDENCE[state.result.confidence].title}
            />
            {history.problem.value === 'save' && <p role="alert">{HISTORY_PROBLEM.save}</p>}
          </>
        )}
        {problem && <ProblemSteps problem={problem} />}
        {screen === 'home' && (
          <>
            {last && (
              <p>
                Last result: {last.bpm} BPM, {formatDateTime(last.createdAt)}
              </p>
            )}
            <nav class="links">
              <a href="#/history">Your results</a>
              <a href="#/onboarding">How to hold your finger</a>
            </nav>
          </>
        )}
        {!live && children}
      </div>

      {screen !== 'home' && (
        <div class="actions">
          {live && name !== 'finalizing' && (
            <button ref={mainButton} type="button" onClick={controller.cancel}>
              Cancel
            </button>
          )}
          {name === 'result' && (
            <button ref={mainButton} type="button" class="primary" onClick={start}>
              Measure again
            </button>
          )}
          {problem?.retry && (
            <button
              ref={mainButton}
              type="button"
              class="primary"
              onClick={problem.reload ? () => location.reload() : start}
            >
              {problem.retry}
            </button>
          )}
          {!live && (
            <button
              ref={problem && !problem.retry ? mainButton : undefined}
              type="button"
              onClick={close}
            >
              {problem ? 'Back' : 'Done'}
            </button>
          )}
        </div>
      )}
      {!live && <Disclaimer />}
    </main>
  );
}

function ProblemSteps({ problem }: { problem: Problem }) {
  if (problem.steps.length === 0) return null;
  return (
    <ul class="steps">
      {problem.steps.map((step) => (
        <li key={step}>{step}</li>
      ))}
    </ul>
  );
}
