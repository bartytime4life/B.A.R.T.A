# The pictures

Every picture in `docs/images` is made, not drawn by hand. The screens come from the app running on its [sample dock](../../README.md#try-it-in-two-minutes), so no picture shows a real customer. When a screen changes, make its picture again.

```sh
npm ci
node .github/pictures/make.mjs                     # all of them, in about a minute
node .github/pictures/make.mjs hero screen-checks  # only these
```

It needs Google Chrome, and `ffmpeg` for the two animations. The text is set in [Inter](https://rsms.me/inter/) if the computer has it.

| File | What it does |
| --- | --- |
| `make.mjs` | Starts the sample dock, takes the screens, and draws the rest |
| `diagrams.mjs` | The words and numbers in the drawn pictures |
| `walkthroughs.mjs` | The two animations, step by step |
| `style.css` | Colors, type and spacing |

## Before you commit

- Look at each new picture. A long name or a new button can push something out of place.
- Correct the picture's description where it's used, if what it shows has changed. `git grep` finds the places.
- Make the files smaller. A picture straight from the maker is about three times as large as it needs to be. Any tool that reduces PNG files to 256 colors will do, such as `pngquant`.

`tests.png` counts the tests, and `two-weeks.png` adds up the sample dock's shared files. Make them again when either changes.

## The other apps

The six pictures that start with `suite-` were taken by hand on December 23, 2026, from the real apps running together with made-up orders. The maker only puts the frame around them:

```sh
node .github/pictures/make.mjs frame screenshot.png suite-sales
```

Pictures stay out of the installer and the updates. `.gitattributes` leaves `docs/images` out of the download.
