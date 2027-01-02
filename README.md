# AX Drums

Learn drums with sheet music for thousands of songs. Mute the drum track, play along on your electronic drum kit, practise the hard parts and chase your best score.

**Based on [SightKick](https://github.com/tonygoldcrest/sightkick) by Anton Korolkov**, a free, open source game for learning drums. AX Drums is a separate version of it, and not an official one. SightKick has its own [guide](https://sightkick.dev) and [Discord](https://discord.gg/mqVSKx5N6K).

## What AX Drums adds

* **Profiles**: everyone has their own progress, favorites and saved parts
* **Practice section**: rudiments that unlock in order, grooves, fills, and an editor for making your own
* **One limb at a time**: build a groove up from one hand, adding the next limb once you play it cleanly
* **Hard parts**: save the tricky bars of a song and practise them until they're mastered
* **Timing dial**: see whether you're rushing or dragging as you practise
* **More ways to read**: scrolling staff, scrolling grid, and a drum kit that shows what to hit
* **Hit strength**: see how hard each note of an exercise was hit
* **Progress page**: songs completed, rudiment speeds and time spent practising

## Requirements

* **macOS**, **Windows** (x64), or **Linux** (x64).
* Optional drum-track separation needs the [stem splitter tool](https://github.com/tonygoldcrest/sightkick-tools) (~130 MB, one-time download from within the app; Apple Silicon and Windows only).

## Features

* **Sheet music rendering**: drum charts from Clone Hero and YARG `.mid`/`.chart` files are rendered as standard notation
* **Thousands of songs**: browse and download from the Enchor community library directly inside the app
* **MIDI e-kit support**: connect your electronic drum kit and get hit detection scored against the chart, with a star rating at the end of each song
* **Practice mode**: select a section, loop it, and slow playback down (0.3x to 2x) with scoring off
* **Stem mixer**: mute the recorded drums and hear your own playing; adjust levels per stem
* **Stem splitting**: separate a mixed recording into individual tracks automatically (macOS Apple Silicon and Windows; ~130 MB one-time download)
* **Scrolling playhead**: three modes: Cursor (follows note by note), Measure (highlights the current bar), or None
* **Color-coded notation**: each drum and cymbal maps to a distinct color; filled noteheads for drums, × for cymbals
* **Multiple difficulties**: switch between chart difficulties from the side menu
* **Favorites and search**: local library search plus online search with one-click download

## For developers

AX Drums is an Electron + React 19 desktop app. Drum charts are parsed from Clone Hero `.mid`/`.chart` files and rendered as sheet music with VexFlow; the UI uses Tailwind CSS v4 and Ant Design v6.

Requires [Node.js](https://nodejs.org/) and [Yarn](https://yarnpkg.com/) v4 (Berry). This project uses `yarn` exclusively (don't use `npm`).

```bash
yarn install        # install dependencies
yarn start          # run in dev mode (Electron + hot reload)
yarn build          # compile main, preload, and renderer
yarn lint           # ESLint with --fix
yarn test           # Jest
yarn storybook      # component stories on :6006
yarn package        # build a macOS app (yarn package:win / package:linux)
```

## Acknowledgements

* [Enchor](https://www.enchor.us/) for the song library
* [Beat This!](https://github.com/CPJKU/beat_this) by the Institute of Computational Perception at JKU Linz, and [beat-this-rs](https://github.com/danigb/beat-this-rs), for finding the beats in a recording
* TheNathannator for the [GH/RB specification](https://github.com/TheNathannator/GuitarGame_ChartFormats)

## License

[MIT](LICENSE) © Anton Korolkov
