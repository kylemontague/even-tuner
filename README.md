# FretLens

A hands-free guitar practice companion with tuning, chord recognition, a chord wheel, scales and a metronome for the [Even Realities G2](https://www.evenrealities.com) smart glasses, built as an [Even Hub](https://hub.evenrealities.com) plugin.

Listen through the glasses' four-mic array, run FFT + pitch detection on the phone, and show the result on the lens: the note you are playing (e.g. `G#2`), how many cents flat or sharp you are, and a tuning meter. Chord mode names the chord you are strumming (e.g. `Am`, `E7`).

## Screens

Actual 576×288 framebuffer screenshots from Even Hub Simulator 0.9.5, running the app with repeatable demo audio and exercise progress. These README copies are composited onto black so the simulator's alpha-encoded brightness displays correctly. [Untouched app store PNGs](docs/screens/app-store/) · [All screenshots](docs/screens/contact-sheet.png).

| Tuner - in tune | Chord recognition | Chord library |
|---|---|---|
| ![Tuner in tune](docs/screens/tuner-ok.png) | ![Chord recognition](docs/screens/chords.png) | ![Chord library](docs/screens/library.png) |

| Chord wheel exercise | Scale trainer | Visual metronome |
|---|---|---|
| ![Chord wheel exercise](docs/screens/exercise.png) | ![Scale trainer](docs/screens/scales.png) | ![Visual metronome](docs/screens/metronome.png) |

| Tuner - flat | Bass scale trainer | Round summary |
|---|---|---|
| ![Tuner flat](docs/screens/tuner-flat.png) | ![Bass scale trainer](docs/screens/scales-bass.png) | ![Round summary](docs/screens/exercise-done.png) |

More examples: [F chord](docs/screens/library-f.png) · [C major scale](docs/screens/scales-major.png).

Regenerate the gallery and an upload ZIP with `npm run screenshots`; see the [capture instructions](docs/screens/app-store/README.md).

## Features

- **Tuner mode — real-time monophonic pitch detection with a ±50-cent meter, flat/sharp indicators, and an in-tune marker at ±5 cents. Detects notes from `C1` (33 Hz, bass profile) to `C7` (2093 Hz): guitar, bass, ukulele, voice, keys.
- **Guided string tuning — pick a string (or let AUTO find the note), hold it in tune for about a second, and the tuner marks it done and advances to the next one automatically, with per-string progress on the lens.
- **Alternate tunings — Drop D, half-step down, Open G, Open D, DADGAD, bass 4-string and ukulele GCEA, selectable from the phone; swipe targets follow the active tuning.
- **Instrument profiles — Guitar, Bass and Ukulele presets that set the tuning, the detection frequency range, and the scale-trainer fretboard.
- **Chord mode — chromagram + chord-template matching for majors, minors, 7ths, maj7, m7, sus2, sus4, dim and power chords, with a confidence percentage and a bitmap fretboard. Familiar chords show a standard guitar grip; other chords and alternate tunings show all chord-tone positions across frets 0–12.
- **Stable recognition — a display filter confirms note/chord changes before showing them, smooths the cents meter, and holds through brief dropouts and fading harmonics. New pitch names need about 250 ms of agreement to replace a held note; chord replacements need about 500 ms. Silence clears held pitches after 700 ms and chords after 1.2 seconds. These times are in addition to audio analysis; exercise scoring and guided tuning keep using the original analysis frames.
- **Chord library — swipe through the nine built-in open chords with bitmap fretboard diagrams on the lens: high strings at the top, note names, filled roots, and x marks for muted strings. These chord shapes use standard guitar tuning.
- **Chord wheel exercise — a timed practice game with a randomised chord pool, hold-to-score recognition, live streak tracking, per-miss accuracy, and a persistent best score per round length. Duration (30–120 s), chord pool, and name-only vs name+fingering-diagram display are all configured from the phone; swipe up/down starts and stops the round.
- **Scale trainer — a bitmap fretboard on the lens showing any of five scale patterns (major, natural minor, major/minor pentatonic, blues) in any key, for the active instrument's tuning. High strings appear at the top, frets 0–12 are numbered, filled notes mark roots, and outlined notes mark the rest of the scale. A live in-scale/off-scale verdict tracks the note you play.
- **Visual metronome — a beat pulse row on the lens with a downbeat marker, at 40–208 BPM in 2/4, 3/4, 4/4 or 6/8, with an optional sample-accurate click from the phone speaker. Beat changes bypass the render debounce for tighter visual sync.
- **Auto mode switch** (optional) — hear a sustained confident chord while tuning and the app jumps to chord mode; a stable single note in chord mode jumps back. Power chords are ignored so single-string tuning doesn't false-trigger.
- **Audio source — glasses mic (default) or phone mic fallback; the phone path captures at the native rate, resamples to 16 kHz, and releases the glasses microphones.
- **Sync test — fires six click+pulse pairs and reports the app-side timing gap between the scheduled phone click and the glasses display update.
- **Glasses-native UI — compact monochrome HUD using the G2's block-glyph progress meter; all DSP runs locally on the phone, no network, no API keys.

## Controls (glasses)

| Gesture | Action |
|---|---|
| Tap | Cycle mode:Tuner → Chords → Library → Exercise → Scales → Metronome |
| Swipe up / down | Cycle target string (Tuner) · browse chords (Library) · start/stop round (Exercise) · start/stop beat (Metronome) |
| Double-tap | Exit app |

Everything else — instrument profile, tuning, guided tuning, mic source, auto-switch, scale root/pattern, exercise settings, metronome settings, and the sync test — lives in the phone WebView panel, which also has one-tap buttons to jump straight to any mode.

The library and exercise's optional chord diagrams share the bitmap fretboard renderer with scales. Images are split into four tiles; only changed tiles are sent when notes change. Timers, scores and live note feedback use separate text updates. The SDK replaces a complete image container per update, so this reduces transfers at tile granularity rather than patching individual pixels on the glasses.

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

Use Node.js 20.19+, 22.12+, or 24+ to match the Vite and Vitest requirements.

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
npm run pack       # type-checks, builds, produces fretlens.ehpk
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
| `src/exercise.ts` | Chord wheel game: randomised targets, hold-to-score, misses, streaks, timer |
| `src/metronome.ts` | Absolute-grid beat scheduler: tempo, time signatures, bar/beat wrap, drift-free catch-up |
| `src/tuner.ts` | Guided string-by-string tuning state machine |
| `src/tunings.ts` | Tuning presets (standard, drop D, open G/D, DADGAD, bass, ukulele) |
| `src/profiles.ts` | Instrument profiles: tuning + detection frequency range |
| `src/dsp/scales.ts` | Scale patterns and pitch-class membership |
| `src/fretboard-bitmap.ts` | Native-resolution scale/chord fretboard drawing and PNG tiles |
| `src/glasses-display.ts` | Serialized text/image updates; sends only changed image tiles |
| `src/recognition.ts` | Pitch/chord display persistence, confidence gating and cents smoothing |
| `src/autoswitch.ts` | Tuner ↔ chords auto-switching heuristic |
| `src/phone-mic.ts` | Phone microphone capture, float→s16le, 48 kHz→16 kHz resampler |
| `src/calibration.ts` | Click/pulse sync-test statistics |
| `src/chords-data.ts` | Open-chord library with fret fingerings |
| `src/phone-ui.ts` | Phone-side panel: status, glasses preview, exercise settings |
| `tests/` | Vitest DSP tests |

## Roadmap ideas

- Setlist / chord teleprompter with timed chord changes
- Ear-training mode (app plays an interval, you answer on the guitar)
- Reference tone playback for by-ear tuning
- Session stats: practice time, tuning stability histogram
