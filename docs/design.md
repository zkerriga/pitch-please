# Design

[styles.html](styles.html) shows the final design. 
[design-decisions.html](design-decisions.html) shows the reasons. 
This file has only the rules that a static picture does not show.

## Layout

- Dark theme only
- Phones: portrait only. Supporting landscape is unreasonable (a limitation, not a user need)
- Wide screens: the app column is at most about 13 line spaces wide, and centered

## Behavior

- Key signature opacity:
  - For 3 seconds after the user taps a key: 100%
  - When no note sounds: about 60%
  - While a note sounds: about 14%, but the accidental of the played note (in any octave) stays at about 80%
  - The opacity changes immediately, together with the new note
- The note fades out after the sound stops: full for 0.2 s, then out in 1.3 s
- Trace:
  - Each dot is the mean pitch of a short time slice, so vibrato and noise do not show, but a correction does
  - The dots move left at a fixed speed: 1.5 line spaces per second
  - They fade slowly with age, to zero at 3 seconds. Over the key signature, they fade fast. No dot goes past the start of the staff lines
- More keys: the chevron opens a second row of keys over the Sensitivity row. It never pushes the staff down, because the staff height sets the note size
  - The row stays open while the user tries keys: a tap on any key (in either row) chooses it, and a tap on the staff plays a reference tone in that key. Other taps do not close it
  - After 10 seconds without a key tap or a reference tone, the user has decided: the row fades out slowly (1 second)
  - A tap on a key while the row fades keeps it open
  - A tap on the chevron opens or closes the row at once
- Precision menu: a tap on a level chooses it and closes the menu
- Precision menu and info card: a tap outside closes them. Only one popup is open at a time
- "Send feedback" opens a Tally form in a new tab
- All microphone errors (blocked, missing, busy, listening stopped) use the same pattern as "blocked": red text in the readout that says what to do

## Values

- Precision levels: Max ±5 cents, Good ±10 cents (the default), Ok ±20 cents
- Color: green inside the limit. Outside the limit, from yellow to red, so a miss never looks green. Red at 35 cents past the limit
- The status and its color follow the precision level. The cents and the Hz always show the true values
