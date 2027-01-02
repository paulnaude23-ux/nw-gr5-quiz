# Pocket Links

From the repository root, use Node.js 22.18+ and run `npm ci`, then `npm run dev`.
Vite serves the game at the server root. The existing quiz in `../index.html` is independent.
`npm run build` type-checks the sources and writes a static, relative-path build to `dist/`.
Use `npm run preview` to try that production build.

Choose a club before each shot. The bag runs from Driver to the lob wedge, with a putter.
Carry is a solid amateur full shot, and each club has its own loft and backspin. The star marks
the suggested club. Swipe **down** on the course to set power, slide left or right to aim, then
swipe **up** in the same gesture to strike. The club goes back as you pull down, then swings
through and follows through after the strike. Lift before the upswing to cancel. Dots show the
first 70% of a perfect, windless flight. Wind moves the ball only while it is airborne, and a
longer shot drifts more. **Flyover** previews the hole from the ball to the green, or flies the
planned swing with the selected club. Tap the course to skip it. Tap the minimap to open the course
map and choose an aim point. The camera sits behind the ball and faces the cup, or the
fairway ahead on long holes. The course is drawn in 3D with a perspective camera.
Hole files have no surveyed elevation grid, so the terrain mesh follows the hole
layout and the green slope the putt already uses. Shot results stay on the same
simulation. Menu · Graphics chooses Low, Medium or High, or Auto, which picks a
level from the device. The sky uses a CC0 HDRI from Poly Haven.
Ground colour, normals and roughness come from CC0 maps: ambientCG Grass001,
Grass004, Grass006 and Ground054, and Poly Haven Clean Asphalt. The terrain
shader blends those maps by surface, with soft mowing bands, a first-cut collar
around fairways and greens, and wet bunker edges. Rough near the camera grows
instanced grass that moves with the wind and fades into the texture. Water
reflects the sky and foams at the shore. State Mines holes show a terraced mine
dump behind the green.

## Swing skill

`skill.ts` rates every gesture:

- **Tempo.** Pausing 0.15–0.35 s at the top is ideal, shown by the green zone on the tempo arc.
  Adjusting power or aim restarts the pause. Rushing pulls and hooks the ball and costs a few
  metres. Waiting too long costs power.
- **Path.** A straight upswipe is neutral. Up-left draws or hooks and up-right fades or slices.
  The curve grows with the angle and is largest with the woods and smallest with the wedges.
  A putt only starts left or right of the line.
- **Strike.** Each club has a target swipe speed. A slow swipe is fat and short. A jerky swipe
  is thin, low and runs on.
- **Power risk.** Above 90% power the readout shows Max, tolerances shrink and every error grows.

After each shot a label and a dot on the clubface show the result. Pure strikes click and
vibrate harder than poor ones, which thud. The scorecard shows the share of pure strikes in
the round. **Range**, on the title screen and in the menu, has one tee, markers at 50, 100,
150, 200 and 230 m, unlimited shots and a running pure-strike percentage. It leaves a saved round
untouched.

## Ball flight

Each club launches, peaks and lands at its own angle. Drag and backspin lift shape the flight, so the ball climbs, peaks and then drops more steeply than it rose. Headwind costs distance, tailwind adds it, and a crosswind pushes longer, higher shots farther sideways. After the ball stops, the club whose carry best matches the distance to the pin is selected. The putter is chosen only on the green, or within 10 m of it. Each green is soft, medium or firm. Within 40 m a wedge
can play a Pitch or a Bump & run. On the green the camera drops lower, the putter's power is
sized to the putt, and Read briefly shows the break. Fast or off-centre putts lip out.

Play State Mines Country Club or Benoni Lake Club. Choose the course on the title screen, then the front nine, the back nine or all 18. Each course keeps its own best round and ghost replays.
An unfinished round is saved and can be resumed from the title screen. Its
fairways, greens, bunkers, water, tees and trees come from the Tagshot hole editor and are
stored in `state-mines.ts` and `benoni-lake.ts`. To refresh them, run
`node scripts/import-tagshot.mjs <path-to-hole-editor>` for State Mines, or pass
`benoni-lake` as the second argument.

Nine-hole and daily records live in this browser under `pocket-links.v2`. Ghost mode
replays the corresponding shot of your best completed round, falling back to the best
finish on an individual hole. The Daily Hole seed changes at midnight UTC. A replay
on the same date doesn't extend the streak. Sharing copies a plain-text scorecard;
on browsers without clipboard access you can select the text manually.

## Checks

- `npm test` exercises the fixed-step simulation, swing skill, courses, scoring and saved records.
- `npx playwright install chromium` then `npx playwright test` runs the touchscreen
  and mouse checks, including all nine holes, at a 390 × 844 CSS pixel viewport.
  The tests start Vite or reuse a local server on port 5173.
