# Specification

## Users

### Who

- Adult violin beginners in their first months, who practice with determination
- They have a teacher, and they practice alone at home between lessons
- They know how to read notes on the staff, but they read slowly
- They play simple songs: one note at a time, string changes, first position (fingers 0–4), sometimes a little higher on the E string
- They do not have a trained ear yet, and their fingers are not yet precise enough to correct the pitch by themselves

### Problem

- Without a teacher, it is hard to remember how each note must sound
- On the violin, a finger can move a little, and then the whole sequence goes out of tune without the player noticing it
- Tuner apps show a note name and a gauge, and they are made to tune the open strings
- This app connects the paper notes with the sound: it shows where the played note is on the staff, in the selected key

### How they practice

- In a quiet room, with paper notes on a music stand or a table. They look at the paper most of the time
- On a phone, the app is on the main screen. With a laptop, the app is on a larger screen and easier to see
- The device is on a table or a stand, about 1 m away
- They may practice outside of home, where having only a phone is likely 

### What they want

- Clear feedback now, about the note they play now
- The good moment when a note that was wrong becomes right
- No scores, no counters, and no history of results: they don't want another Duolingo

### What makes them stop

- Pitch detection that is wrong or unstable
- A display that flickers
- Reference tones that do not sound correct
- An app that shows an error after they did their best: the app must encourage, not punish
- Later, when they play more complex music (expected)

### Design principles

- Clarity first, fun second, but fun is still important
- Readable in a quick glance from about 1 m, between looks at the paper notes
- Calm: no flicker, nothing moves without a reason
- The staff looks like the paper notes, so that the player can compare them easily
- Honest and kind feedback: the precision matches a beginner

### Not for

- Teaching how to read notes, or teaching violin technique
- Tuning the open strings (other apps do it well)
- Children, advanced players, and other instruments
- Progress tracking over days


## Platforms and hosting

- Serverless: static web app hosted by GitHub Pages
- Target browsers: Chrome, Firefox, and Safari
- Target platforms: Android, iOS, macOS, and Windows
- The layout is convenient on phones, tablets, and desktops
- Can be installed to the home screen
- The app keeps the screen awake while it is open

## Privacy and simplicity

- No accounts, no login, no subscriptions, and no analytics
- The microphone is used only inside of the running page
- Nothing is recorded, nothing is sent anywhere
- The only storage is local device settings

## Settings

- The user can choose between multiple keys relevant for beginners (D Major is a default)
- The user can set a noise filter, so that room noise does not show as a note
- The user can lower the precision level to get "in tune" feedback even tho the note is slightly off
- The app remembers all settings between visits

## Listening

- The microphone is accessed only after the user's input
- The user is informed clearly when the microphone is blocked, missing, or busy
- The user is asked again if their browser stops the microphone
- The app does best effort to detect pitch correctly in violin range relevant for beginners: from G3 to D6
- Outside the staff range (E3 to G6), the behavior is not defined. This is ok: the app is made for this range

## Staff

- The app shows the 5 lines of a treble staff
- The app shows the key signature of the selected key
- The app also shows 2 helper lines above and below the staff, at the ledger-line positions, for easier navigation
- The key signature does not distract, but it shows if the played note is sharp or flat in the key

## Pitch feedback

- The app shows the played pitch as a note at its exact position on the staff
- The target note is the nearest note of the selected key
- The note color shows the error: green inside the limit of the precision level, from yellow to red outside it. A note that is clearly off never looks green
- The app shows the direction of correction when the error is outside the limit
- The note fades out after the sound stops
- A trace shows the pitch of the last 3 seconds
- The readout shows the target note name, the error in cents, and the status: "in tune", "too low", or "too high"
- The status follows the precision level. The cents always show the true value
- The readout shows the played frequency and the target frequency in Hz

## Reference tones

- The user can tap a line or a space on the staff to hear its note in the selected key
- The note sounds while the finger holds it, and stops soon after the finger lets go. A quick tap gives a short note
- The tap range is from G3 to D6
- The tapped note shows on the staff in blue while it sounds, then fades out
- The app hears the reference tone, so the user can test the app
- The reference tones work even if the microphone fails

## Info

- The user can read short facts about the app, send feedback, and open the source code
- Feedback goes through an external form. The app itself sends nothing
- The app shows its version

---

## Todo's

- Language support? English only for now
- Create the Tally feedback form, and put its link in the info card
- Experiment with a detection confidence for a new note: a short delay that the user does not notice, to avoid a wrong note for one moment
- Watch during testing: a note halfway between two notes of the key (for example F in D major) can flicker between them (the name, the color, the chevron, and the lit accidental). Fix it (hysteresis on the target note) only if it happens often and it bothers

## Ideas (not planned)

- A helper with the note name in another naming system (for example Do, Re, Mi) in the readout, to help remember the names
