# Pictures

The guides use pictures made from the sample register, so they can be made again after a change.

```sh
node .github/art/capture.mjs     # screenshots in docs/images
node .github/art/graphics.mjs    # diagrams and charts, or name the ones you want
node scripts/layouts.mjs --screens    # the larger screenshots in docs
```

All need [Playwright](https://playwright.dev/) with Chromium. The app itself does not. Dates follow the day you run them. Make the files smaller before you commit. Any tool that reduces PNG files to 256 colors will do.
