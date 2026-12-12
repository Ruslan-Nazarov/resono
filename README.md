# ReSono

**Experimental source release** · Ruslan Nazarov

Hear how a single production choice changes a sound. Compare a pair of generated signals and follow the evidence behind a historical claim.

## Architecture

The catalog connects lessons, sources and experiment presets. Web Audio synthesizes examples in the browser. Local progress uses a separate storage key.

## Author contribution

Ruslan Nazarov set the historical and audio comparison method, source confidence model and experimental scope. AI tools assisted with implementation, review and documentation.

## Run locally

Use Node.js 22 or newer for the checks. Start `python -m http.server 8760 --bind 127.0.0.1` from the repository root. Open http://127.0.0.1:8760/ in your browser, choose a lab, switch between A and B and export a synthetic WAV.

## Verification

The content validator passed and 27 Node tests passed. Run `npm run check` and `npm test`.

## Limitations

The browser edition has no server database. Native packaging, accessibility on hardware and educational outcomes remain unverified.

## Rights

© 2026 Ruslan Nazarov. [All Rights Reserved](LICENSE). Third-party and previously licensed components retain their terms.

The examples use procedural audio. Source links point to external publications. See THIRD_PARTY_NOTICES.md.
