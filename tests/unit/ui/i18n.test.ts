import { afterEach, describe, expect, it } from 'vitest';
import { formatDateTime, pickLanguage, setLanguage, t } from '@ui/i18n';
import en from '@ui/i18n/en.json';
import tr from '@ui/i18n/tr.json';

const placeholders = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(String).sort();

afterEach(() => setLanguage('en'));

describe('translations (T9.4)', () => {
  it('have the same keys', () => {
    expect(Object.keys(tr)).toEqual(Object.keys(en));
  });

  it.each(Object.entries(en) as [keyof typeof en, string][])('%s is translated', (key, text) => {
    expect(tr[key].trim()).not.toBe('');
    expect(tr[key]).not.toBe(text);
    expect(placeholders(tr[key])).toEqual(placeholders(text));
  });
});

describe('language', () => {
  it.each([
    [null, ['tr-TR', 'en-US'], 'tr'],
    [null, ['de-DE', 'tr', 'en'], 'tr'],
    [null, ['de-DE'], 'en'],
    [null, [], 'en'],
    ['en', ['tr-TR'], 'en'],
    ['xx', ['tr-TR'], 'tr'],
    ['toString', ['tr-TR'], 'tr'],
  ])('saved %s, browser %j -> %s', (saved, preferred, expected) => {
    expect(pickLanguage(saved, preferred)).toBe(expected);
  });

  it('changes texts and dates', () => {
    expect(t('live.secondsLeft', { n: 5 })).toBe('5 s left');
    setLanguage('tr');
    expect(t('live.secondsLeft', { n: 5 })).toBe('5 sn kaldı');
    expect(formatDateTime('2020-12-15T10:00:00Z')).toContain('Ara 2020');
  });
});
