# Pocket Links

From the repository root, use Node.js 22.18+ and run `npm ci`, then `npm run dev`.
Vite serves the game at the server root. The existing quiz in `../index.html` is independent.
`npm run build` type-checks the sources and writes a static, relative-path build to `golf/dist/`.
Use `npm run preview` to try that production build.

Pull anywhere on the course **away** from your target and release. Return to the starting
point to cancel. Tap any club to change the suggested shot. Dots show nominal carry or
flat-green putting range; allow for wind in flight, bounce and roll after landing, and
the animated downhill arrows on the green.

Nine-hole and daily records live in this browser under `pocket-links.v1`. Ghost mode
replays the corresponding shot of your best completed round, falling back to the best
finish on an individual hole. The Daily Hole seed changes at midnight UTC. A replay
on the same date doesn't extend the streak. Sharing copies a plain-text scorecard;
on browsers without clipboard access you can select the text manually.

## Checks

- `npm test` exercises the fixed-step simulation, courses, scoring and saved records.
- `npx playwright install chromium` then `npx playwright test` runs the touchscreen
  and mouse checks, including all nine holes, at a 390 × 844 CSS pixel viewport.
  The tests start Vite or reuse a local server on port 5173.
