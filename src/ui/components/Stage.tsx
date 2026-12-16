// One technique on the step-by-step page, with its place in the textbook (T7.18).
import type { ComponentChildren } from 'preact';
import { TECHNIQUES, type TechniqueName } from '@core/imageProcessing/index';
import { t, type TextKey } from '@ui/i18n';

interface Props {
  title: TextKey;
  text: string;
  /** Techniques of the book this stage shows. Without any, it is our own method. */
  from?: TechniqueName[];
  children: ComponentChildren;
}

export function Stage({ title, text, from = [], children }: Props) {
  const places = from
    .flatMap((name) => TECHNIQUES[name].book)
    .map((place) => t('steps.book.place', place));
  return (
    <li class="stage">
      <h3>{t(title)}</h3>
      <p class="stage-book">
        {places.length > 0 ? t('steps.book', { places: places.join('; ') }) : t('steps.book.none')}
      </p>
      <p>{text}</p>
      {children}
    </li>
  );
}
