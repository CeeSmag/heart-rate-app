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
import { Steps } from '@ui/components/Steps';
import { WaveformCanvas } from '@ui/components/WaveformCanvas';
import { formatDateTime, t } from '@ui/i18n';
import {
  CONFIDENCE_LEVEL,
  errorProblem,
  liveMessage,
  resultMessage,
  retryProblem,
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
  const finished = controller.finished.value;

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

  const shownState = useRef(name); // coming back to a shown result must not vibrate again
  useEffect(() => {
    if (shownState.current === name) return;
    shownState.current = name;
    if (name === 'calibrating') navigator.vibrate?.(40);
    if (name === 'result') navigator.vibrate?.([60, 80, 60]);
  }, [name]);

  const start = () => controller.start(new CameraFrameSource(video.current ?? undefined));
  const close = () => controller.close();

  const message =
    live ??
    problem ??
    (name === 'result'
      ? resultMessage(state.result.confidence, finished?.info.torch === 'on')
      : { title: t('home.title'), text: t('home.text') });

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
            {t('home.measure')}
          </button>
        )}
        {bpm !== undefined && (
          <p class="bpm">
            <strong>{Math.round(bpm)}</strong> {t('bpm')}
          </p>
        )}
        {hasFinger && bpm === undefined && <p class="disc-note">{t('live.finding')}</p>}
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
                <SignalLevel level={0} label={t('signal.checking')} />
              ) : sqi >= config.result.highSqi ? (
                <SignalLevel level={3} label={t('signal.good')} />
              ) : sqi >= config.quality.accept ? (
                <SignalLevel level={2} label={t('signal.fair')} />
              ) : (
                <SignalLevel level={1} label={t('signal.weak')} />
              )}
              <p>
                {t('live.secondsLeft', {
                  n: Math.ceil((1 - progress) * config.timing.measurementSec),
                })}
              </p>
            </div>
          </>
        )}
        {name === 'result' && (
          <>
            <SignalLevel
              level={CONFIDENCE_LEVEL[state.result.confidence]}
              label={t(`confidence.${state.result.confidence}.title`)}
            />
            {history.problem.value === 'save' && <p role="alert">{t('history.problem.save')}</p>}
          </>
        )}
        {problem && <Steps steps={problem.steps} />}
        {(name === 'result' || problem) && finished?.analyzed && (
          <nav class="links">
            <a href="#/steps">{t('nav.steps')}</a>
          </nav>
        )}
        {screen === 'home' && (
          <>
            {last && (
              <p>{t('home.last', { bpm: last.bpm, time: formatDateTime(last.createdAt) })}</p>
            )}
            <nav class="links">
              <a href="#/history">{t('nav.results')}</a>
              <a href="#/onboarding">{t('nav.guide')}</a>
              {finished?.analyzed && <a href="#/steps">{t('nav.steps')}</a>}
              <a href="#/about">{t('nav.about')}</a>
            </nav>
          </>
        )}
        {!live && children}
      </div>

      {screen !== 'home' && (
        <div class="actions">
          {live && name !== 'finalizing' && (
            <button ref={mainButton} type="button" onClick={controller.cancel}>
              {t('live.cancel')}
            </button>
          )}
          {name === 'result' && (
            <button ref={mainButton} type="button" class="primary" onClick={start}>
              {t('result.again')}
            </button>
          )}
          {problem?.action && (
            <button
              ref={mainButton}
              type="button"
              class="primary"
              onClick={problem.action === 'reload' ? () => location.reload() : start}
            >
              {t(`problem.${problem.action}`)}
            </button>
          )}
          {!live && (
            <button
              ref={problem && !problem.action ? mainButton : undefined}
              type="button"
              onClick={close}
            >
              {t(problem ? 'problem.back' : 'result.done')}
            </button>
          )}
        </div>
      )}
      {!live && <Disclaimer />}
    </main>
  );
}
