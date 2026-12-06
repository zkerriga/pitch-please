import { expect, test } from 'vitest';
import manifest from '../public/manifest.webmanifest?raw';
import html from '../index.html?raw';
import { colors, cssVariables, withAlpha } from '../src/tokens';

test('the manifest uses the background color of the tokens', () => {
  // public/ is copied as it is, so the manifest repeats the color.
  const { background_color, theme_color } = JSON.parse(manifest) as Record<string, string>;
  expect(background_color).toBe(colors.bg);
  expect(theme_color).toBe(colors.bg);
});

test('index.html has no colors of its own', () => {
  // Inline SVGs use currentColor. Other colors come from %color.name%.
  expect(html.match(/#[0-9a-f]{3,8}\b|rgba?\(/gi) ?? []).toEqual([]);
});

test('each color is a CSS variable', () => {
  const vars = cssVariables();
  expect(vars['--on-accent']).toBe(colors.onAccent);
  expect(vars['--level-line']).toBe(colors.levelLine);
  expect(Object.keys(vars).filter((name) => !/^--[a-z]+(-[a-z]+)*$/.test(name))).toEqual([]);
});

test('withAlpha', () => {
  expect(withAlpha('#f2f2f2', 0.42)).toBe('rgba(242, 242, 242, 0.42)');
  expect(withAlpha('#fff', 1)).toBe('rgba(255, 255, 255, 1)');
});
