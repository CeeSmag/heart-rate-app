// Texts in the user's language (T9.4). `t()` reads a signal, so components that call it while
// rendering update by themselves when the language changes.
import { computed, signal } from '@preact/signals';
import { readPreference, savePreference } from '@services/settings.service';
import en from './en.json';
import tr from './tr.json';

export type TextKey = keyof typeof en;

const TEXTS = { en, tr } satisfies Record<string, Record<TextKey, string>>;
export type Language = keyof typeof TEXTS;
/** Every language under its own name. */
export const LANGUAGES: Record<Language, string> = { en: 'English', tr: 'Türkçe' };

const isLanguage = (code: string | null): code is Language =>
  code !== null && Object.hasOwn(LANGUAGES, code);

/** The saved choice, or else the first browser language the app has. */
export function pickLanguage(saved: string | null, preferred: readonly string[]): Language {
  if (isLanguage(saved)) return saved;
  return preferred.map((tag) => tag.slice(0, 2).toLowerCase()).find(isLanguage) ?? 'en';
}

const current = signal(pickLanguage(readPreference('language'), navigator.languages));
export const language = computed(() => current.value);

export function setLanguage(next: Language): void {
  current.value = next;
  savePreference('language', next);
}

export function t(key: TextKey, values: Record<string, string | number> = {}): string {
  return TEXTS[current.value][key].replace(/\{(\w+)\}/g, (_, name: string) =>
    String(values[name] ?? `{${name}}`),
  );
}

/** At most `digits` decimals, or a percentage, in the format of the current language. */
export function formatNumber(value: number, digits = 0, style: 'decimal' | 'percent' = 'decimal') {
  return value.toLocaleString(current.value, { style, maximumFractionDigits: digits });
}

/** Local date and time, with the year only if it is not the current one. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  // "en" alone means US formats, so prefer the browser's own variant, e.g. en-GB.
  const locale = navigator.languages.find((tag) => tag.startsWith(current.value));
  return date.toLocaleString(locale ?? current.value, {
    ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
