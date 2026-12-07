# App store screenshots

These are untouched 576×288 RGBA PNG exports from Even Hub Simulator 0.9.5's `/api/screenshot/glasses` endpoint. Use these originals for the Even Hub listing. The ZIP generated at `artifacts/fretlens-app-store.zip` contains the same files and capture metadata.

The simulator stores pixel brightness in the alpha channel. Viewers that ignore transparency may show a solid green rectangle. The images one directory above are composited onto black for the README; their dimensions and UI content are unchanged.

The capture runs the real app module, SDK, DSP, and screen renderers with deterministic synthesized audio and exercise progress. It uses demo data, including the saved best score. Details and screen text are recorded in [captures.json](../captures.json).

To refresh every screenshot, run `npm run screenshots` from the project root. This requires Python 3 with Pillow (`python3 -m pip install Pillow`) and the native simulator installed by `npm install`. The capture uses dedicated localhost ports 5184 and 9899 and closes its simulator and server on completion. Override them with `CAPTURE_APP_PORT` and `CAPTURE_AUTOMATION_PORT` if needed.

The screenshot fixture is injected by the dedicated capture server. It is not part of the production app or the normal dev server.
