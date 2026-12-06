// The texts that the user sees. Now English only.
// To add a language: copy en.ts with the type Text (TypeScript then finds each missing key), and choose it here.
import { en } from './en.ts';

export type Text = typeof en;

export const text: Text = en;

/** The keys of the plain (string) texts: only these can go into index.html. */
export type PlainKey = { [K in keyof Text]: Text[K] extends string ? K : never }[keyof Text];

export function isPlainKey(key: string): key is PlainKey {
  return typeof (text as Record<string, unknown>)[key] === 'string';
}

/**
 * Fills the texts of index.html: data-text sets the content, data-text-aria-label sets aria-label.
 * Call it before the page shows (index.html hides the body until .ready).
 */
export function applyTexts(root: Document = document): void {
  root.documentElement.lang = text.lang;
  for (const el of root.querySelectorAll<HTMLElement>('[data-text]')) {
    el.textContent = plain(el.dataset.text ?? '');
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-text-aria-label]')) {
    el.setAttribute('aria-label', plain(el.dataset.textAriaLabel ?? ''));
  }
}

function plain(key: string): string {
  if (isPlainKey(key)) return text[key];
  console.error(`No text for the key "${key}"`);
  return key;
}
