# Pitch, Please!

- `docs/specification.md`: what the user gets. Business level, no visual details
- `docs/design.md`: design rules that a static picture does not show
- `docs/styles.html`: the final design, in many situations. `docs/design-decisions.html`: the reasons
- `src/text/`: all texts that the user sees, by key. Only the brand name "Pitch, Please!" stays in the code. `tests/text.test.ts` keeps texts out of `index.html`
- `src/tokens.ts`: the colors, timings, and opacities of the app, with comments. The CSS gets them as variables. Staff geometry and sound settings stay in their modules
- `src/assets/`: SVG files, with currentColor only. `icons/`: the icons of the controls (`src/icons.ts`, and `<svg data-icon>` in `index.html`). `glyphs/`: the staff symbols, drawn on the canvas (one path and a stroke width). `public/`: the app icon and the manifest, served as they are
- `tests/visual/`: screenshot tests (`npm run test:visual`). Run them after each change that can change the visuals. If the change is on purpose, update the screenshots and look at each one
- `preview/`: a dev tool that shows the real app in many devices
- `experiments/`: dev tools from finished investigations, with their results. Not in the build

## Change the design

On small changes: edit `docs/styles.html` directly.

Many options: copy `docs/styles.html` to a draft page and draw the options side by side.
When an option is chosen:
- Put it into `docs/styles.html`, and add or change the situations that show it
- Add a decision to `docs/design-decisions.html`: the chosen option, the rejected ones, and the reasons. For pictures of rejected options, keep the draft page frozen (as `docs/design-rounds.html`), or describe them in text
- Update `docs/design.md` only for rules that a static picture does not show
- Update `docs/specification.md` only if what the user gets changes
