# Pitch, Please!

A small web app. 
Listens to the microphone and shows the note you play on a treble staff.
Visually suggests how to correct it.


## Todo's

* iOS cannot use an SVG icon. iOS needs a PNG for apple-touch-icon, usually 180×180
* Put the link of the Tally feedback form in `FEEDBACK_URL` (`src/main.ts`). Now it is a placeholder
* Confirm the keys in the second row (`MORE_KEYS` in `src/music.ts`, `SECOND_ROW` in `docs/styles.html`). Now: B, F♯, E♭, A♭
* Confirm the version in the info card. It comes from `package.json` (now `1.0.0`). The design shows `v0.1`
