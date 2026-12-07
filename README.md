# Even Tuner

A guitar tuner and chord recogniser for the [Even Realities G2](https://www.evenrealities.com) smart glasses, built as an [Even Hub](https://hub.evenrealities.com) plugin.

Listen through the glasses' four-mic array, run FFT + pitch detection on the phone, and show the result on the lens: the note you are playing (e.g. `G#2`), how many cents flat or sharp you are, and a tuning meter. Chord mode names the chord you are strumming (e.g. `Am`, `E7`).

## Screens

Rendered at the G2's native 576x288 resolution from the app's own HUD renderers (`src/screens.ts`), so the layouts match what appears on the lens.

| Tuner - in tune | Tuner - flat | Chord mode |
|---|---|---|
| ![Tuner in tune](docs/screens/tuner-ok.png) | ![Tuner flat](docs/screens/tuner-flat.png) | ![Chord mode](docs/screens/chords.png) |

| Chord wheel exercise | Visual metronome | Round summary |
|---|---|---|
| ![Chord wheel exercise](docs/screens/exercise.png) | ![Visual metronome](docs/screens/metronome.png) | ![Round summary](docs/screens/exercise-done.png) |

## Features

- **Tuner mode** — real-time monophonic pitch detection with a ±50-cent meter, flat/sharp indicators, and an in-tune marker at ±5 cents. Detects notes from `C2` (65 Hz) to `C7` (2093 Hz): guitar, bass, ukulele, voice, keys.
- **Target strings** — swipe up/down to select a guitar string (`E2 A2 D3 G3 B3 E4`); the meter then shows cents against that string's reference pitch instead of the nearest note.
- **Chord mode** — chromagram + chord-template matching for majors, minors, 7ths, maj7, m7, sus2, sus4, dim and power chords, with a confidence percentage and second-best guess.
- **Chord wheel exercise** — a timed practice game: the lens shows a randomised chord from your chosen pool, you play it, the mic recognises it, and you score a point and get the next chord. Duration (30–120 s), chord pool, and name-only vs name+fingering-diagram display are all configured from the phone; swipe up/down starts and stops the round.
- **Visual metronome** — a beat pulse row on the lens with a downbeat marker, at 40–208 BPM in 2/4, 3/4, 4/4 or 6/8. Tempo, time signature, and an optional audible click from the phone speaker are set from the phone panel; swipe up/down starts and stops it. The click is sample-accurate phone audio, while the visual pulse beats with the display-update cadence (±30–60 ms of jitter — tight enough to follow, not a replacement for the click).
- **Glasses-native UI** — compact monochrome HUD using the G2's block-glyph progress meter; all DSP runs locally on the phone, no network, no API keys.

## Controls (glasses)

| Gesture | Action |
|---|---|
| Tap | Cycle mode: Tuner → Chords → Exercise → Metronome |
| Swipe up / down | Cycle target string (Tuner) · start/stop round (Exercise) · start/stop beat (Metronome) |
| Double-tap | Exit app |

Exercise settings (chord pool, duration, diagram display, Start/Stop) and metronome settings (BPM, time signature, click, Start/Stop) live in the phone WebView panel.

## Architecture

```
G2 mic array ──BLE──> Even App (phone) ──WebView──> this plugin
                                                     │
                    PCM s16le / 16 kHz mono          │
                     ┌───────────────────────────────┘
                     │
             AudioPipeline (ring buffer, 128 ms hop)
                ├── YIN pitch detection  → note + cents → tuner HUD
                └── FFT (8192, Hann)     → chromagram → chord templates → chord HUD
```

The app is a standard Vite + TypeScript web page running inside the Even companion app's WebView, glued to the glasses by [`@evenrealities/even_hub_sdk`](https://www.npmjs.com/package/@evenrealities/even_hub_sdk). It declares the `g2-microphone` permission in `app.json`; PCM arrives in 16 kHz signed 16-bit little-endian mono chunks via `event.audioEvent.audioPcm`.

Why two detectors? FFT resolution at 16 kHz is ~2 Hz per bin — fine for a chromagram, but at the low E (82 Hz) one cent is 0.05 Hz, so the tuner uses the time-domain YIN algorithm for the coarse period, refines it with cubic-interpolated fractional-lag search, then cross-checks against the FFT spectrum (which is naturally fine at high frequencies) to sharpen the cents reading and correct octave errors at the top of the range.

## Getting started

```bash
npm install
npm run dev        # Vite dev server on :5173
```

Then either:

- **Simulator:** `npm run simulate`
- **Real glasses:** `npx evenhub qr --url http://<your-ip>:5173` and scan the QR code with the Even Hub companion app (developer mode enabled at [hub.evenrealities.com](https://hub.evenrealities.com)).

On first launch the companion app asks for microphone permission — grant it; the app only uses the glasses microphone while it is open and releases it on exit.

## Pack for distribution

```bash
npm run pack       # type-checks, builds, produces .ehpk
```

## Tests

The DSP core is covered by unit tests (FFT vs naive DFT, YIN on synthetic guitar tones, note math, chord recognition on synthetic chords, end-to-end pipeline on PCM frames):

```bash
npm test
```

## Project structure

| Path | Purpose |
|---|---|
| `app.json` | Even Hub manifest (id, entrypoint, `g2-microphone` permission) |
| `src/main.ts` | Bridge setup, page container, event routing, mic lifecycle |
| `src/audio/pipeline.ts` | PCM ring buffer + analysis scheduler (128 ms hop) |
| `src/dsp/pitch.ts` | YIN pitch detection + cubic fractional-period refinement + smoothing |
| `src/dsp/refine.ts` | FFT-peak refinement with octave cross-check |
| `src/dsp/fft.ts` | Radix-2 FFT and Hann window |
| `src/dsp/chroma.ts` | FFT → 12-class chromagram with temporal smoothing |
| `src/dsp/chords.ts` | Chord-template matching (cosine similarity) |
| `src/dsp/notes.ts` | Frequency ↔ note conversion, cents math, string targets |
| `src/screens.ts` | Text renderers for the tuner and chord HUD |
| `src/state.ts` | Mode + target-string state machine |
| `src/exercise.ts` | Chord wheel game: randomised targets, hold-to-score, timer, cooldown |
| `src/metronome.ts` | Absolute-grid beat scheduler: tempo, time signatures, bar/beat wrap, drift-free catch-up |
| `src/chords-data.ts` | Open-chord library with fret fingerings |
| `src/phone-ui.ts` | Phone-side panel: status, glasses preview, exercise settings |
| `tests/` | Vitest DSP tests |

## Roadmap ideas

- Phone-microphone fallback (`AudioInputSource.Phone`) for higher SNR placement
- Reference tone playback cue on target strings
- Chord library screen with suggested fingerings
- Alternate tunings (drop D, half-step down, ukulele/bass string sets)
