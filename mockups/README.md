# Mockups

Design ideas, outside the app. Nothing here goes into the build.

## Open the preview

1. Run `npm run dev`
2. Open <http://localhost:5173/mockups/devices.html>
3. Click **Start all** to start the demo in every device

The URL keeps the view, for example `devices.html?m=controls-bottom.html&o=portrait`

## Real size

The devices show at their real physical size.
Browsers do not tell the physical size of a screen, so `SCREENS` in `devices.html` lists the screens in use, with their diagonals:

- MacBook Pro 16″ (16.2″)
- ASUS ROG Swift PG27UCDM (26.5″ viewable)

The preview finds the current screen by its aspect ratio. When you move the window to the other screen, it rescales.
The macOS resolution setting and page zoom have no effect on the size.
To use another screen, add it to `SCREENS`.

## Add a mockup

1. Copy `index.html` (or start from an empty page) to `mockups/<idea>.html`. Keep it in one file
2. Add it to `MOCKUPS` at the top of the script in `devices.html`
3. Do not change `src/`. A mockup can import from `/src/` (for example the staff code), because `npm run dev` serves it

## Safe areas

Browsers set no safe areas (`env(safe-area-inset-*)`) inside an iframe.
The preview sets `--safe-top`, `--safe-right`, `--safe-bottom`, and `--safe-left` in each frame instead.
In a mockup, use the variable with the real value as the fallback:

```css
padding-top: var(--safe-top, env(safe-area-inset-top));
```

The current app uses `env()` directly, so the preview adds this padding to it (`shim: true`)

## Limits

- Bar heights and safe areas are approximate. Do the final check on a real phone
- In landscape, the camera is on the left
