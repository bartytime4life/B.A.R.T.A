# Pictures

The guides use pictures made from the sample plant, so they can be made again after a change.

```sh
node .github/art/capture.mjs     # screenshots of the app
node .github/art/graphics.mjs    # diagrams and charts, or name the ones you want
```

Both need [Playwright](https://playwright.dev/) with Chromium. The app itself does not. `story.mjs` holds the sample repairs, and the amounts come from the app's own `model.mjs`. Dates follow the day you run them, so run both on the same day.
