# Pocket Links

From the repository root, use Node.js 22.18+ and run `npm ci`, then `npm run dev`.
Vite serves the game at the server root. The existing quiz in `../index.html` is independent.
`npm run build` type-checks the sources and writes a static, relative-path build to `dist/`.
Use `npm run preview` to try that production build.

Choose a club before each shot. The star marks the suggested club. Swipe **down** on the
course to set power, slide left or right to aim, then swipe **up** in the same gesture to
strike. The golfer takes the club back as you pull down, pauses at the top, then swings
through and holds the finish after the strike. A straight, centred upswing is pure; drifting left draws or hooks and drifting right
fades or slices. Above 85% power the readout shows Max and the shot scatters slightly. Lift
before the upswing to cancel. Dots show the first 70% of a perfect, windless flight. Wind
pushes airborne shots more the higher and longer they fly. Tap the minimap to open the course
map and choose an aim point. The camera sits behind the ball and faces the cup, or the
fairway ahead on long holes.

Each club launches, peaks and lands at its own angle. Drag and backspin lift shape the flight, so the ball climbs, peaks and then drops more steeply than it rose. Headwind costs distance, tailwind adds it, and a crosswind pushes longer, higher shots farther sideways. After the ball stops, the club whose carry best matches the distance to the pin is selected. The putter is chosen only on the green, or within 10 m of it. Each green is soft, medium or firm. Within 40 m the Wedge
can play a Pitch or a Bump & run. On the green the camera drops lower, the putter's power is
sized to the putt, and Read briefly shows the break. Fast or off-centre putts lip out.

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
