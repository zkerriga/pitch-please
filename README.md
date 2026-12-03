# Violin Helper

A small macOS app that listens to the microphone and shows the note you play on a treble staff.

- The colored notehead sits at the exact pitch you play, between the staff positions.
- The hollow gray notehead is the nearest note of the selected major scale.
- Color: green = in tune (within 5 cents), yellow, then red at 45+ cents off.
- The arrow shows which way to correct. The trace shows the last 3 seconds.
- Click anywhere on the staff to hear that scale note (blue notehead).

## Build and run

    ./build.sh
    open build/ViolinHelper.app

On the first run, macOS asks for microphone access. Click Allow.
Each rebuild has a new ad-hoc signature, so macOS can ask again.

Self-test (pitch accuracy over the violin range):

    build/ViolinHelper.app/Contents/MacOS/ViolinHelper --selftest
