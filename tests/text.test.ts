import { expect, test } from 'vitest';
import html from '../index.html?raw';
import { isPlainKey } from '../src/text';

const BRAND = 'Pitch, Please!';

test('each text key in index.html has a plain text', () => {
  const keys = [...html.matchAll(/data-text(?:-aria-label)?="([^"]*)"|%text\.(\w+)%/g)].map((m) => m[1] ?? m[2]);
  expect(keys.length).toBeGreaterThan(10);
  expect(keys.filter((key) => !isPlainKey(key))).toEqual([]);
});

test('index.html has no texts of its own, other than the brand name', () => {
  const body = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(svg|style|script)[\s\S]*?<\/\1>/g, '')
    .replace(/<[^>]*>/g, '\n');
  const texts = body
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && line !== BRAND && !/^%text\.\w+%$/.test(line));
  expect(texts).toEqual([]);
  // Accessible names come from data-text-aria-label. Attributes with texts: only the brand name.
  expect(html.match(/\s(?:aria-label|title|alt|placeholder)="[^"]*"/g) ?? []).toEqual([]);
  expect(html.match(/content="[^"%#][^"]*"/g)?.filter((c) => /[a-z] [a-z]/i.test(c) && !c.includes(BRAND)) ?? []).toEqual([]);
});
