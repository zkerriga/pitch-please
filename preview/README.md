# Preview

A dev tool: it shows the real app in many devices side by side, at their real physical size. Nothing here goes into the build.
The design itself is in [`docs/`](../docs/design.md).

## Open the preview

1. Run `npm run dev`
2. Open <http://localhost:5173/preview/devices.html>
3. Click **Start all** to start the demo in every device

The URL keeps the view, for example `devices.html?o=landscape`

## Real size

The devices show at their real physical size.
Browsers do not tell the physical size of a screen, so `SCREENS` in `devices.html` lists the screens in use, with their diagonals:

- MacBook Pro 16″ (16.2″)
- ASUS ROG Swift PG27UCDM (26.5″ viewable)

The preview finds the current screen by its aspect ratio. When you move the window to the other screen, it rescales.
The macOS resolution setting and page zoom have no effect on the size.
To use another screen, add it to `SCREENS`.

## Add a page

To compare a draft page with the app in the same devices, add it to `MOCKUPS` at the top of the script in `devices.html`.
A path that starts with `/` is from the project root (for example `/docs/draft.html`). Other paths are relative to `/preview/`.

## Safe areas

Browsers set no safe areas (`env(safe-area-inset-*)`) inside an iframe.
The preview sets `--safe-top`, `--safe-right`, `--safe-bottom`, and `--safe-left` in each frame instead.
In a page, use the variable with the real value as the fallback:

```css
padding-top: var(--safe-top, env(safe-area-inset-top));
```

The app uses `env()` directly, so the preview adds this padding to it (`shim: true`)

## Limits

- Bar heights and safe areas are approximate. Do the final check on a real phone
- In landscape, the camera is on the left
