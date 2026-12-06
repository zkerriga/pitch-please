# Design

[styles.html](styles.html) shows the final design. 
[design-decisions.html](design-decisions.html) shows the reasons. 
This file has only the rules that a static picture does not show.

## Layout

- Dark theme only
- Phones: portrait only. Supporting landscape is unreasonable (a limitation, not a user need)
- Wide screens: the app column is at most about 13 line spaces wide, and centered

## Behavior

- Idleness states:
  - Idle: when listening starts (after an error, when it is resolved), and after 40 seconds without a note
  - Playing: from the first note. If the noise filter is set correctly, each note that shows is the violin. The user often stops to find the next note: pauses up to 40 seconds are part of Playing
  - Adjusting: while the user interacts with a control, and 10 seconds after the interaction stops. It can overlap with Playing
- Controls: the keys, the noise filter, the precision button and the info button. They all change together
  - Idle or Adjusting: 100%. Playing (and not Adjusting): 25%
  - An interaction makes them clear at once. All other changes are slow (1 second): the fade when Playing starts, the fade when Adjusting ends, and the return in Idle
  - Interactions:
    - Keys: a tap on a key (once). The open second row (continuous: it stops when the row is closed, after its fade)
    - Noise filter: a tap on it (once). A drag (continuous: it stops when the finger or the mouse lets go)
    - Precision and info: a tap opens the popup (continuous: it stops when the popup closes, by a choice or by a tap outside)
- Key signature: each accidental is at its base opacity, or brighter when a note matches it (in any octave)
  - Base: 60% in Idle, 14% while Playing. Down quickly when Playing starts (0.3 s), up slowly in Idle (1 second)
  - Matched: base + (80% − base) × the opacity of the matching note. So it jumps to 80% with the note and goes back to the base as the note fades
  - The matching notes: the played note (with its timings), a reference tone on its line or space (with its timings), and a new key: a tap on a key lights all the accidentals for 1.5 s, then out in 0.5 s
- Readout: it follows the note. In Idle, when no note shows, gray eyes appear instead of a text: they look left and right, blink twice, and fade out (4.4 s). A note replaces them at once
  - When: at the start of Idle, after 30 seconds, and after 60 seconds more. Then not again until the next Idle
  - Not in pauses while Playing, and not with an error
- Readout numbers: calm, so nothing blinks
  - A new note shows at once. Then the cents and the Hz change at most 5 times a second (every 0.2 s), and show the mean of that time. So vibrato and noise do not make the digits jump
  - "In tune" has hysteresis: it starts when the cents are inside the limit, but it ends only when they go past the limit plus a margin. So a note at the edge does not blink between "in tune" and "too high"
  - The status, the note color and the chevron use these calm values, so they always agree. The note position on the staff stays live
  - A new note or a new precision level starts with no history
- Fades: everything that ends fades out in 0.5 s
  - The note, its readout and its accidental fade as one: full for 0.1 s after the sound stops (so a bow change does not show), then out in 0.5 s. The accidental reaches its base when the note and the readout are gone
  - Reference tone: 90% while the finger holds it (at least 0.3 s), then out in 0.5 s. The sound stops in about 0.3 s
- Trace:
  - Each dot is the mean pitch of a short time slice, so vibrato and noise do not show, but a correction does
  - The dots move left at a fixed speed: 1.5 line spaces per second
  - They fade slowly with age, to zero at 3 seconds. Over the key signature, they fade fast. No dot goes past the start of the staff lines
- Noise filter: the gray line is the live sound level, the blue thumb is the filter. If the line does not reach the thumb, no note shows. To the right, it filters more
- More keys: the chevron opens a second row of keys over the Noise filter row. It never pushes the staff down, because the staff height sets the note size
  - The row stays open while the user tries keys: a tap on any key (in either row) chooses it, and a tap on the staff plays a reference tone in that key. Other taps do not close it
  - After 10 seconds without a key tap or a reference tone, the user has decided: the row fades out slowly (1 second)
  - A tap on a key while the row fades keeps it open
  - A tap on the chevron opens or closes the row at once
- Staff lines and helper lines do not change with the state
- Precision menu: a tap on a level chooses it and closes the menu
- Precision menu and info card: a tap outside closes them. Only one popup is open at a time
- "Send feedback" opens a Tally form in a new tab
- All microphone errors (blocked, missing, busy, listening stopped) use the same pattern as "blocked": red text in the readout that says what to do

## Values

- Noise filter: the line and the thumb use the same scale, from −60 dBFS (left) to −20 dBFS (right). The default is in the middle (−40 dBFS)
- Precision levels: Max ±5 cents, Good ±10 cents (the default), Ok ±20 cents
- Color: green inside the limit. Outside the limit, from yellow to red, so a miss never looks green. Red at 35 cents past the limit
- The status and its color follow the precision level. The cents and the Hz always show the true values (the mean of the last 0.2 s)
- "In tune" margin: a quarter of the limit, at least 2 cents. Max: in at ±5¢, out past ±7¢. Good: in at ±10¢, out past ±13¢. Ok: in at ±20¢, out past ±25¢
