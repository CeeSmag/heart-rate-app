// How it works, privacy, medical disclaimer, language and versions (T9.5).
import { ALGORITHM_VERSION } from '@core/config';
import { language, LANGUAGES, setLanguage, t, type Language } from '@ui/i18n';

const SECTIONS = ['how', 'privacy', 'medical'] as const;

export function AboutPage() {
  return (
    <main class="screen" data-screen="about">
      <nav>
        <a href="#/">{t('nav.back')}</a>
      </nav>
      <h1>{t('about.title')}</h1>
      {SECTIONS.map((name) => (
        <section key={name}>
          <h2>{t(`about.${name}.title`)}</h2>
          <p>{t(`about.${name}.text`)}</p>
        </section>
      ))}
      <fieldset class="languages">
        <legend>{t('about.language')}</legend>
        {(Object.entries(LANGUAGES) as [Language, string][]).map(([code, name]) => (
          <label key={code} lang={code}>
            <input
              type="radio"
              name="language"
              checked={language.value === code}
              onChange={() => setLanguage(code)}
            />
            {name}
          </label>
        ))}
      </fieldset>
      <p class="disclaimer">
        {t('about.version', { app: __APP_VERSION__, algorithm: ALGORITHM_VERSION })}
      </p>
    </main>
  );
}
