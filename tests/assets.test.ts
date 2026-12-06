import { expect, test } from 'vitest';
import html from '../index.html?raw';
import { iconHtml, isIconName } from '../src/icons';
import { parseGlyph } from '../src/staff';

const files = import.meta.glob<string>('../src/assets/**/*.svg', { query: '?raw', import: 'default', eager: true });

test('index.html has only empty icon placeholders, with known names', () => {
  const svgs = [...html.matchAll(/<svg\b[^>]*>[\s\S]*?<\/svg>/g)].map((m) => m[0]);
  expect(svgs.length).toBeGreaterThan(3);
  for (const svg of svgs) {
    expect(svg).toMatch(/^<svg data-icon="\w+"[^>]*><\/svg>$/);
    expect(isIconName(/data-icon="(\w+)"/.exec(svg)![1])).toBe(true);
  }
});

test('each asset is one SVG with a viewBox, and has no colors of its own', () => {
  expect(Object.keys(files).length).toBeGreaterThan(5);
  for (const [path, svg] of Object.entries(files)) {
    expect(svg.trim(), path).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="[^"]+">[\s\S]*<\/svg>$/);
    // CSS and the canvas set the color: the files use only currentColor.
    expect(svg.match(/#[0-9a-f]{3,8}\b|rgba?\(/gi) ?? [], path).toEqual([]);
  }
});

test('icons are decorative', () => {
  expect(iconHtml('chevron')).toMatch(/^<svg aria-hidden="true" /);
});

test('each glyph has one path and a stroke width', () => {
  for (const name of ['sharp', 'flat']) {
    const { d, lineWidth } = parseGlyph(files[`../src/assets/glyphs/${name}.svg`]);
    expect(d).toMatch(/^M/);
    expect(lineWidth).toBeGreaterThan(0);
  }
});
