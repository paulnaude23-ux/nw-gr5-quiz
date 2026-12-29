# Pocket Links

From the repository root, use Node.js 22.18+ and run `npm ci`, then `npm run dev`.
Vite serves the game at the server root. The existing quiz in `../index.html` is independent.
`npm run build` type-checks the sources and writes a static, relative-path build to `dist/`.
Use `npm run preview` to try that production build.

Choose a club before each shot. The star marks the suggested club. Swipe **down** on the
course to set power, slide left or right to aim, then swipe **up** in the same gesture to
strike. A crooked upswing curves the shot. Lift before the upswing to cancel. Dots show
where the ball lands with wind, or flat-green putting range; allow for bounce and roll after
landing, trees in the way, and the animated downhill arrows on the green. Tap the minimap
to open the course map and choose an aim point. The camera sits behind the ball and faces the cup, or the fairway ahead on long holes.

The course is State Mines Country Club. Play the front nine, the back nine or all 18.
An unfinished round is saved and can be resumed from the title screen. Its
fairways, greens, bunkers, water, tees and trees come from the Tagshot hole editor and are
stored in `state-mines.ts`. To refresh them, run
`node scripts/import-tagshot.mjs <path-to-hole-editor>`.

Nine-hole and daily records live in this browser under `pocket-links.v2`. Ghost mode
replays the corresponding shot of your best completed round, falling back to the best
finish on an individual hole. The Daily Hole seed changes at midnight UTC. A replay
on the same date doesn't extend the streak. Sharing copies a plain-text scorecard;
on browsers without clipboard access you can select the text manually.

## Checks

- `npm test` exercises the fixed-step simulation, courses, scoring and saved records.
- `npx playwright install chromium` then `npx playwright test` runs the touchscreen
  and mouse checks, including all nine holes, at a 390 × 844 CSS pixel viewport.
  The tests start Vite or reuse a local server on port 5173.
