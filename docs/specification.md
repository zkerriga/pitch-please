# Specification

## Platforms and hosting

- Serverless: static web app hosted by GitHub Pages
- Target browsers: Chrome, Firefox, and Safari
- Target platforms: Android, iOS, macOS, and Windows
- The layout is convenient on phones, tablets, and desktops
- Can be installed to the home screen
- The app keeps the screen awake while it is open

## Privacy and simplicity

- No accounts, no login, no subscriptions, no external links, and no analytics
- The microphone is used only inside of the running page
- Nothing is recorded, nothing is sent anywhere
- The only storage is local device settings

## Settings

- The user can choose between multiple keys relevant for beginners (D Major is a default)
- The user can adjust microphone sensitivity
- The app remembers all settings between visits

## Listening

- The microphone is accessed only after the user's input
- The user is informed clearly when the microphone is blocked, missing, or busy
- The user is asked again if their browser stops the microphone
- The app does best effort to detect pitch correctly in violin range relevant for beginners: from G3 to D6

## Staff

- The app shows the 5 lines of a treble staff with a treble clef
- The app shows the key signature of the selected key
- The app also shows 2 fainter ledger-lines above and below of the treble staff for easier navigation

## Pitch feedback

- The app shows the played pitch as a note at its exact position on the staff
- The target note is the nearest note of the selected key
- The note color shows the error: green when in tune (±5 cents), through yellow, to red at 45 cents or more
- An arrow shows the direction of correction when the error is more than 5 cents
- The note fades out after the sound stops
- A trace shows the pitch of the last 3 seconds
- The readout shows the target note name, the error in cents, and the status: "in tune", "too low", or "too high"
- The readout shows the played frequency and the target frequency in Hz

## Reference tones

- The user can tap a line or a space on the staff to hear its note in the selected key
- The tap range is from G3 to D6
- The tapped note shows on the staff in blue for 2 seconds
- The reference tones work even if the microphone fails

---

## Todo's

- Language support? English only for now
