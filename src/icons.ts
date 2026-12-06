// The icons of the app: the SVG files in src/assets/icons/. They use currentColor, so CSS sets their color.
// index.html has placeholders: <svg data-icon="name" ...>. applyIcons puts the icon in place,
// and keeps the attributes of the placeholder (for example, width and height).
import chevron from './assets/icons/chevron.svg?raw';
import eyes from './assets/icons/eyes.svg?raw';
import feedback from './assets/icons/feedback.svg?raw';
import info from './assets/icons/info.svg?raw';
import levelGood from './assets/icons/level-good.svg?raw';
import levelMax from './assets/icons/level-max.svg?raw';
import levelOk from './assets/icons/level-ok.svg?raw';
import microphone from './assets/icons/microphone.svg?raw';
import source from './assets/icons/source.svg?raw';

const icons = { chevron, eyes, feedback, info, levelGood, levelMax, levelOk, microphone, source };

export type IconName = keyof typeof icons;

export function isIconName(name: string): name is IconName {
  return Object.hasOwn(icons, name);
}

/** The icon as HTML, for innerHTML. All icons are decorative: the text or the aria-label of the control names it */
export function iconHtml(name: IconName): string {
  return icons[name].trim().replace(/^<svg /, '<svg aria-hidden="true" ');
}

/** Puts the icons into the placeholders of index.html. Call it before the page shows (index.html hides the body until .ready) */
export function applyIcons(root: Document = document): void {
  for (const placeholder of root.querySelectorAll<SVGElement>('svg[data-icon]')) {
    const name = placeholder.dataset.icon ?? '';
    if (!isIconName(name)) {
      console.error(`No icon "${name}"`);
      continue;
    }
    const template = root.createElement('template');
    template.innerHTML = iconHtml(name);
    const svg = template.content.firstElementChild!;
    for (const { name: attribute, value } of placeholder.attributes) {
      if (attribute !== 'data-icon') svg.setAttribute(attribute, value);
    }
    placeholder.replaceWith(svg);
  }
}
