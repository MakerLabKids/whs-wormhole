# To do

Open items, newest first. Tick them off or delete them; the git log is the
record of what got done.

## D1 reads (2026-12-18)
Reads went from ~100 k a day (Dec 11-14) to 3.4 M (Dec 17). GET /api/admin/dbcost shows it per request.
- [ ] `npx wrangler deploy` for 672a2e2 + 055916e: admin tabs (Devices, Classes, Calibrate, a bin page's code
      line) stop asking while the browser tab is hidden and slow to every 2 min after hours (~2.4 M of the
      3.4 M); snapshots keep the Pico targets 60 s (~180 k a day). Check dbcost the day after.
- [ ] Still per snapshot, if it matters: one show_lists UPDATE and one bin_messages upsert per bin (~50 rows),
      and the pending shows/messages lists read in full by every Burrow.

## Each team's two shows on its bin, and the power-on order (2026-12-09 evening)
The order a bin runs: Woodstock High zoom, the Maker Lab Kids logo 1.5 s, readings, team name,
readings, team picture, readings, the worm shows (and round again from the team name).
- [ ] `npx wrangler deploy`, then Admin → Classes → "send each team its two shows": every group with a
      team name and a Pico that has been heard gets team-name and team-picture (from the lab guide's
      docs/shows/teams/), first in its playlist; the box lists who gets them and who is left out, and why.
      Sending again just replaces them. Teams with no show (or a name that doesn't match one) are left out.
- [ ] Release picolab 0.2.18 to the bins (one first): the lid watch (LidWatch: the distance sensor reads long or
      out of range for 1 s = lid off; back near usual for 2 s = on; pushes lid_open, lid_n, lid_last, lid_secs).
      The Surface logs each opening (care kind 'lid'); the bin page shows "lid last opened". Next: news items.
- [ ] Deploy the Surface (human, laptop): `npx wrangler d1 execute wormhole --remote --file schema.sql` (new table
      care, with stars/rater/secs and the care_lid index) THEN `npx wrangler deploy`. Brings: feeding/weight log (bin page card, Classes column), bin page
      shows + class/code/pending line, Bins' code table class columns, "wait" note only for Burrows with bins.
- [ ] Release picolab 0.2.16 (one bin first, then the rest): the new power-on sequence (Woodstock High 4 s,
      team name, readings 5 s, CONNECTED with the bin's number 8.5 s / "Looking for a Burrow" 2 s, readings,
      team picture, readings, the teacher's newest message, Maker Lab Kids 1.5 s; ~48 s), new START_* names so
      carry_config's old BOOT_* lines can't hold it back; NOT CONNECTED cards 2 s each; title "Bin 40: Soil
      Keepers" (0.2.15). tools/picotest/test_startup.py.

## Shows to copy, team shows, animate tools (2026-12-09)
Lab guide (docs/shows.html, live on Pages as soon as it is pushed): every worm screen and logo, every
team's name show and picture show (docs/shows/teams/*.py, made with code), and the teams' own uploaded
shows, to watch, copy, edit in Piskel and save as new; "Animate it" (words, zoom/explode/scroll/... and
keyframes with in-betweens). Website side owed:
- [ ] `npx wrangler deploy`: /api/public/shows (the teams' uploaded shows for the guide's gallery; until
      then that one section is just left out) and "Edit a copy" on a bin's Shows card.
- [ ] One period-6 team's name (bin 62) is what looks like a student's first name: no team show for it, kept
      out of this public repo. "#Builtlikeaworm-DT" is shown as "#Builtlikeaworm". Say if either should change.
- After a new team or a renamed one: a docs/shows/teams/<slug>.py (copy one), then
  `micropython tools/gen-team-shows.py` (renders every team, writes index.json).

## Pico code compiled ahead (2026-12-09)
Done: Surface deployed (checked live 2026-12-09: no PIN in /api/now, papers and Devices fix served);
release A (694fc6b) runs on 39 of 40 bins.
- [ ] Change the teacher PINs: anyone could read them in /api/now until the deploy.
- [ ] `npx wrangler deploy` for 6307db3: "Update every bin" reaches bins that were once updated on their
      own (the newest instruction wins). Until then, a bin that ignores "every bin" needs its own click.
      Same deploy (a051db9): Devices table filters and sorts by every column; Update selected / Update shown.
- [ ] Release picolab 0.2.14 (the commit "picolab 0.2.14: an access point that will not take us"): when
      one WormHole access point refuses a bin, it tries the other one and forgets the refuser. 2026-12-15:
      a9:41:f1 (the 192.168.81 one) turned away bins 30, 48, 50, 63, 71 after their restarts; each went
      back to it (ap.txt) and never tried 84:d2:0b. Bin 50 fixed over USB (ap.txt removed, backup in
      ~/bench-backups/bin50-2026-12-15). Every bin still on a9:41:f1 strands at its next restart until it
      runs 0.2.14: release it BEFORE restarting bins for anything else. The stranded ones cannot fetch it
      (no Wi-Fi): each needs USB (delete ap.txt) or a9:41:f1 taking joins again.
- [x] Release 2f2adf9 (picolab 0.2.13), out 2026-12-15 from the website: a join takes an address from the network it lands on (a bin kept its
      old subnet after a restart onto the other access point: the slow bins). Bin 67 first. Then a restart
      of any bin should be heard within a minute.
- [ ] Bin 62 runs aaaa330 (its updater does not know compiled files): 694fc6b on its own first, then the newest.
- [x] Bin 77 was still on 7235aa1 (0.2.3, flashed Dec 1, never updated). 2026-12-15 updated over USB to b35b100 (backup ~/bench-backups/bin77-2026-12-15); joined via 84:d2:0b, burrow0 took it, 521 buffered rows drained. settings.base.json: NOT_FITTED + "BME280 in (0x76)" and BOOT_MLK_MS 1500 -> MLK flash, "all parts OK". No class row for Pico 77 yet, so no team show.
- [ ] Every bin (46/46 on /api/now) shows "BME280 in (0x76)" failing: each has one BME280, at 0x77. settings.base.json (Dec 1 flasher) can not be changed over Wi-Fi; fix each over USB as bin 77, or a release that adds it. fleet.json now has both settings for future flashes. Done over USB: 77, 57, 42, 78, 58 (2026-12-15; 58 had rolled b35b100 back over Wi-Fi, "did not confirm in 2 starts", most likely restarted twice inside the first minute: on Wi-Fi since, up 1 h 43 m; 78: no BME280 on the bus, only 0x29 + 0x3c).
- [x] Bin 55 was the same (aaaa330, refused e92afe6). 2026-12-15 updated over USB to 275a033: every file
      backed up to ~/bench-backups/bin55-2026-12-15 (holds wifi.json, not in git), the release's 33 files
      (package.json, not boot.py) put on with its settings carried by ota.carry_files on the computer,
      fingerprints checked, ota.json current 275a033. Came up, joined WormHole, burrow0 took its pushes.
      Then over Wi-Fi it took e92afe6 (the release assigned to it), and the human's 2f2adf9 release:
      fetched 16 files, settings carried, confirmed after its minute (on 2f2adf9 since 2026-12-15).
      Bin 62 can be done the same way if it is ever plugged in.
- [ ] Release B, from fdeb6a6 ("Release B: the worm bin runs its library compiled..."): bin 67 first
      (it should come up and say "up to date"), then every bin. Burrows pass compiled files on from
      99e3c31; bins behind a Burrow on older code just wait for it.
- [ ] Bin 38 (bench board, picolab 0.2.2 from 01c5491): no update reaches it over Wi-Fi (its updater
      runs out of memory carrying main.py, and every release brings a new main.py). Plug it in over USB once;
      Claude brings it to the newest, its hand-tuned settings moved across on the computer.
- From now on: after ANY change to lib/*.py run `python3 tools/build-mpy.py` and commit build/mpy with it
  (`--check` says if it is stale; the Surface refuses a release whose .mpy is stale, so nothing bad ships).

## The newspapers (built overnight 2026-12-08): deploy owed
Morning, in this order (no Burrow or Pico change needed):
- [ ] `cd cloud/surface && git pull && npx wrangler d1 execute wormhole --remote --file schema.sql` FIRST.
      New tables: bin_parts (filled once from the chart history), bin_days (finished days of the papers),
      page_views (popular pages), wall_filters, db_cost, news_acc (the papers' running sums). Safe to run again.
      (Either order is safe: without news_acc the papers sum the old way.)
- Rows read, cut 2026-12-08: the papers add readings up as they arrive (news_acc) and read ~30 rows for a
  week instead of the readings; a reading sent again unchanged is no longer rewritten; chart history is
  read a day at a time and kept in the cache (a finished day once an hour, today once in 5 min).
  The first week after deploy still sums its older days the old way; from day 8 the papers read no readings.
- [ ] `npx wrangler deploy`. Also brings: quieter at night (0887953: walls ask every 2 min outside school
      hours when untouched, hidden tabs not at all; /api/now cached 30 s at night) and data files served
      without the Worker (e383667). A day or two later: Admin, Stats, rows and requests by kind, to see it.
- [ ] Open https://whs.makerlabkids.com/news (also: "News" in the top bar, and the wall's look menu).
- [ ] Read the World Worm and one class paper. Anything that reads wrong: tell Claude which story, or edit
      the line in web/dash/news/copy-*.js (plain text, one list per sensor and state).

How it works, where to change it:
- Thresholds: `python3 tools/newsroom/thresholds.py` re-reads the recorded data and rewrites
  web/dash/news/thresholds.json (care guides blended with the data). Run it again as data grows or after
  calibrating sensors; commit; deploy.
- Words: web/dash/news/copy-*.js (sensors, combinations, papers and superlatives, fillers). Add lines freely.
  Check with `node tools/newsroom/test_engine.mjs` (add --live to run it on the real bins).
- Pictures: news/art.js: three layers (10 backgrounds, 13 worms, 16 props) drawn in 5 styles (cartoon,
  stick figure, gross-out sticker, neon future, cave painting): 4,070 pictures. Each paper's two styles
  (stories / comics and corners) are in news/copy-papers.js. Feature pictures: news/art/PROMPTS.md has
  20 prompts; drop files in news/art/features/ and list them in features.json.
- Comics: The Funnies on every paper (a cartoon, biology jokes, the Wormy & Gizzard strip):
  news/copy-fillers2.js (comic, biojoke, cartoon).
- Which paper a class gets, and its picture styles: news/copy-papers.js (names, looks, styles).
- Popular pages: Admin, Stats.
- [ ] Not built: choosing a paper's name per class by hand (it is picked steadily from the 20).
- [ ] Not built: light and sound stories are written but hidden until bins have those sensors.
- [ ] First Friday: check the Week in Review (needs bin_days: from the deploy on, a day is kept each day).

## Deploy owed (2026-12-08, commit after 7b25290)
- [ ] Human: `cd cloud/surface && npx wrangler d1 execute wormhole --remote --file schema.sql` FIRST (table
      bin_parts, filled once from the chart history: without it every missing part still warns), then
      `npx wrangler deploy`. (Covered by the newspapers' steps above.)
- [ ] Next Pico release carries web/dash/msg.js (its boxes fall back to the browser's on the board): no hurry.
- [ ] Bluetooth page boxes moved to the site's box: tested for syntax only (no BLE board in the rig). Try a
      PIN and a rename on a real board before relying on it.

## Site down 2026-12-07 ~12:40-14:48 Eastern: D1's daily rows used up (free plan: 5 M read, 100 k written)
Back at 14:48 when the human moved to Workers Paid; Surface code 5d9135f and schema.sql (six indexes)
were deployed just before. What was measured afterwards: every uncached /api/now read every event of
the day for the wall's drop numbers, and the Devices page read the whole week of events twice a
minute; that is the 5 M rows read. The log lines came from ONE board, bin 67 (the only one on 0.2.7,
through burrow0, the only Burrow on fae2508): the worm bin's heartbeat in main.py ("TROUBLE: ..." /
"screen 2/4: ...", every few seconds) filled each of its pushes with 12 lines; about 3 thousand
events. NOT accounted for: most of the 143 k rows written (50 bins were plugged in that morning; the
per-board-per-minute bin_messages rewrite is part of it). Fixes: f433e27, 62e334d, 26ec9c9, 6053789,
0e7a191, 5d9135f, 759edad.
- [x] 12-07 afternoon: Surface deployed, burrow0/1/2/3 on bb6f8f7, Pico release 2bfba4a on all reporting
      bins but 38 (bin 73 took a few minutes; it is fine).
- [ ] Human, evening of 12-07, in this order (everything is built, tested and pushed, commit 3b3d50c):
      1. `cd cloud/surface && npx wrangler d1 execute wormhole --remote --file schema.sql` (tables db_cost and,
         since the evening, wall_filters: run it AGAIN before publishing a quick filter)
      2. `npx wrangler deploy` (meter, standing alerts, router alerts that end, wall parts 4/4, Devices rows)
      3. Devices, rollout, the human's rule (2 or 3 Burrows, then the bins, one Burrow kept on the old code
         as a fallback): burrow2 and burrow3 first (no bins on them: they prove the build), then burrow0
         (about 13 bins); LEAVE burrow1 (about 33 bins) on the old code. Read each card's "tunnel" line.
      4. Pico release aaaa330 (picolab 0.2.10: stuck buffers drain, no "show lost" line; NOT 3b3d50c: its picolab.py is over the boards' 110 KB fetch limit and no board can take it): bin 67 first; its
         "buffered 22" should fall to 0 within a few minutes; then every bin.
      5. burrow1 last, once the bins have been steady for a while.
- [ ] Human: Admin, Stats, "What the database costs" on 12-08: which requests read and write the rows.
      (D1 Metrics too.) Most of the 143 k rows written on 12-07 were never traced.
- [ ] Live features over the web port. DECIDED by the human 2026-12-07: the school's IT will change
      nothing for us and we will not ask; they also did not object to what we do, so leave them be.
      Cloudflare tunnels (TCP 7844) stay dead at the school: no Live page, signal meter, 1/s view, ssh.
      To have them there, the Burrow must dial OUT on 443 (a WebSocket to the Worker, a Durable Object
      per room relaying to viewers; possible on the paid plan). Not built. Until then the bin page says
      "Live is not available right now" instead of "connecting…" for ever.
- [ ] TWO boards say they are bin 48: uid adaa9057... (running, updated) and uid e4fa01a0... (Humus Heroes,
      the first breadboard build; heard once 12-07 10:31; its buffer alert is still open). The bin number
      sets the board's address, so two 48s on one network fight over 192.168.x.48. Renumber one.
- [ ] Bin 38 (bench board, 01c5491, hand-tuned main.py) refused 2bfba4a: its old updater cannot carry
      settings into a new main.py (out of memory). It needs its files put on over USB; patch its
      main.py, never overwrite it. Its "buffered 105" is the stuck-buffer bug and clears with new code.
- [ ] Bins 42, 77: powered only for minutes on 12-07 morning (42: 11:35-12:15, 77: 10:35), then nothing.
      Most likely unplugged in the chaos; check they are plugged in.
- [ ] Bin 78 (The Casting Pros, Mrs. Sliger period 2 group 5; NOT a demo bin): silent since 12-15 15:10,
      right after its USB update; its BME280 is not on the I2C bus (scan: 0x29, 0x3c only). Check it is
      plugged in; check the air sensor's wires.
- [ ] Hall rooms: burrow2 and burrow3 cannot reach the Portal's Wi-Fi (about 150 feet, walls) and run on
      BYLD by themselves; they upload fine but the bin-room Burrows cannot reach them (the peer down/back
      events all day). Fine while every bin is in one room; matters once bins live in rooms 2 and 3.
- [ ] Prove a main.py change updates on a real board (bin 67): the line-at-a-time carry (2bfba4a) has only
      run off-hardware. Candidate: one BME280 at either address is the bin's air sensor (Adafruit = 0x77);
      the wall already treats it so, the board still reports "BME280 in (0x76)" as failed and the history
      charts still call the reading "room temp".
- [ ] Later, optional: delete the stored heartbeat lines (kind = 'bin.log' AND (text LIKE '%] screen %' OR text LIKE '%] TROUBLE:%')).
- [ ] Still unbounded: the events table is never pruned. Decide a keep-time (30 days?) before spring.

## Pico updates fixed (2026-12-07) - first real fleet update, bin 67 is the test
Found on bin 67: boards flashed 12-01 (code 7235aa1) read at most ~2.5 KB of a Burrow's reply; the
update's 20-file list made it 2.6 KB, so the board could not parse it, showed "No Burrow hears this
bin", hopped Burrows and never updated. Fix (b3362fa): the Surface sends a board only the files that
differ from the commit it reports (baseline fetched from GitHub when a target is set); picolab 0.2.5
reads the whole reply and ota fetches all files on one push.
- [ ] Human: `npx wrangler deploy`; Devices, Update the Bins' code: Make release b3362fa (or later),
      Update bin 67 only, wait for "up to date", then a second small release on 67 to prove the new
      updater updates, then "Update every bin".
- [ ] Keep every reply to an un-updated board under 2 KB (a board still on 7235aa1 cannot read more).

## Classes: which team has which Pico (2026-12-06) - built and tested off-hardware, NOT deployed
What: Admin, Classes (cloud/surface/src/classes.js, web/dash/app.js classesTab): teacher + period, a row
per group (group, the teacher's own bin number, team name, the Pico's number). Saved rows name the wall
at once; each Pico takes its card (team, period, teacher, group) through its Burrow's push reply and
keeps it in bin.json (picolab 0.2.4 `_take_ident`); its number, hotspot name and PIN stay. Wall also
shows active now / dropped off / recovered / drops in 24 h.
The import file is temp/classes/classes-import.csv (48 groups from the three spreadsheets; untracked:
it has the teachers' names). The numbers in the teacher's sheet are HER bin labels, not Pico numbers.
- [ ] Human, in cloud/surface: `npx wrangler d1 execute wormhole --remote --file schema.sql` (adds
      classes), then `npx wrangler deploy`.
- [ ] Human: Admin, Classes, "import a list (CSV)" with temp/classes/classes-import.csv; rename
      "Teacher 1"; then per class, type each group's Pico number and save.
- [ ] Burrows: roll out the commit (Admin, Devices). Until then the wall is right but no Pico is told.
- [ ] Picos: make a Pico release from the commit and target the bins (Admin, Devices). Until a board
      runs 0.2.4 its own page and screen keep "Bin NN"; the Classes page says so per row.
- [ ] First run on real boards with Claude watching: one Pico first, then the rest.

## Dashboard (2026-12-06) - tested in a browser (tools/e2e/cal-e2e.sh), NOT deployed
- Bluetooth page: the same header as every other page (app.js runs it; the page's colours follow the theme).
- Wall: a "seen" filter: active in the last 2 min, dropped in the last 2 min (last reading 2 to 4 min old), or either.
- Calibrate tab: "one bin at a time" (pick a bin, its steps show as the bin takes them, "next bin"); a
  "calibrate" button on a bin's page for teachers. Same back end as calibrate mode: it rides on that deploy.
- [ ] Human: `npx wrangler deploy` in cloud/surface (with the calibrate-mode schema step below, if not done).
- [ ] Burrows: roll out the commit (they serve the same web/dash).

## Build day wiring (2026-12-01) - docs/build.html
- [x] One board built and working from the breadboard drawing (Humus Heroes, bin 48): soil temp,
      moisture on GP26, distance, fan through the 2N2222, display. Faults hit on the way: no b18-b23
      ground jumper, fan plugged in backwards, moisture lead beside its pin (all three now on the page).
- [x] Hotspot address: fixed (c116f95), the page loads at 192.168.4.<bin>; confirmed by phone on bin 48.
- [x] Flasher writes the build settings (MOIST_PIN 26, no mic/light, ADS1115 + lux not fitted).
- [x] All 50 boards flashed 2026-12-01 as Bin 30 to Bin 80 (no 38: the bench board), picolab 0.2.3, class
  settings in settings.base.json. No team names, class or room on any board.
- [ ] Names for the 50 bins: set later (the bin's own page, or roster.csv plus a reflash). Period and room
  are blank in the roster and on the boards until then.
- [ ] Decide for the fleet: fan rule with no BME280 (humidity rule = power-on test only, or a timer in
      fleet.json "settings"), and NOT_CONNECTED_S (20 s of help cards after every show when no Burrow).
- [ ] Not seen yet: a BME280 plugged in live (card + screen row + fan rule should appear by themselves).

## Calibrate mode (2026-12-01) - built and tested off-hardware, NOT deployed anywhere
What: teacher's Calibrate tab (/admin/cal) sets the numbers, picks the bins and what to calibrate,
starts the mode; bins take their points by themselves (empty distance, ice water, moisture dry/wet),
the short distance on the teacher's "short" step; results per bin on the page, odd sensors marked.
Two buttons on a bin do it by hand: A = next item (holes 8-10: GND + GP7), B = do it (holes 11-13:
GP8 + GND). Code: lib/calmode.py, edge/burrow (cloud.py/service.py/server.py), cloud/surface/src/cal.js,
web/dash/app.js (calTab).
- [ ] Human: Surface: `npx wrangler d1 execute wormhole --remote --file schema.sql` (adds cal_mode,
      bin_cal), then `npx wrangler deploy`.
- [ ] Burrows: roll out the commit (admin page, Devices). An old Burrow ignores the mode: harmless.
- [ ] Picos: the fleet flasher / a Pico release picks up lib/calmode.py from package.json.
- [ ] First run on a real bin with Claude watching: page -> Burrow -> bin delay, the screen rows,
      the buttons, a real flaky distance sensor (steady = within 4 mm for 5 s may be too strict).
- [ ] Not built: pressure / air temperature / humidity / light ("all boards on one table" compare).
- [ ] cloud/surface test/alerts.test.js "a re-sent batch is stored and alerted once" fails today on
      this morning's code too (59cf648): [5,3] vs [5,2]. Passed at 16:44 local, failed from 16:50:
      looks clock-dependent. Not looked into.

## Sensor jig (2026-12-01) - tools/jig/README.md
- [ ] Human: run every soldered distance sensor and temp probe through `tools/jig/run.py` (simple
      test: works or not, both readings live on the display). `--summary` lists the failures.
- [x] On hardware 2026-12-01: display found (shares GP0/GP1), VL53L0X "wave a hand" then PASS,
      DS18B20 PASS on GP22 (25.62 C). Not yet seen on hardware: any FAIL path.
- [ ] Later: a calibration script. Seeds are in the jig: the card test (`--targets 150,50`, batch
      default for cal.json) and the bath (`--mode bath --bath-c 0`, per-probe offsets by ROM id).

## Geophones on one bin (2026-11-15) - plan in notes/geophone-bench-plan.md
- [ ] Human: hang one paver from one bungee, measure the stretch (sets the stack's resonance).
- [ ] Human: what is in the stash: op-amps (NE5532/TL072), piezo buzzer discs, proto board, a TRRS
      headset to sacrifice. Order 27 mm piezo discs (~$8) and 3x PCM1808 boards (~$12) if not.
- [ ] Free first channel: one SM-24 into the Galaxy S10's jack (2.2 k to GND + 10 uF series, see the
      plan), WAV at 48 kHz, record the room floor, taps, HVAC.
- [ ] Claude: Pico firmware that streams 3 ADC channels at ~16 kHz over USB + host script writing WAV.
- [ ] Amp boards (geophone and piezo input flavours), then the two-stage bungee stack with a box over it.
- [ ] Worm grunting (Catania 2008, ~80 Hz): a submersible vibration motor (stash) buried at one end of a
      clear-sided bin, PWM via the fan circuit, geophones on both end walls for the dose, camera for the
      count. Control days with the motor off. The geophones' own experiment; page section 7.

## Next steps (2026-11-01 evening) - start here

**No Bins are in the field.** The Picos the kids soldered and tested (distance sensor + display,
Oct 20) went back in the pile; every Pico gets flashed fresh before it is used, so nothing old is
out there and nothing needs migrating. A Pico is set up once by cable and updated over Wi-Fi after.

1. **Leaked passwords: rotated 2026-11-01.**
   - 17:17: new `router_admin` = `backhaul_key` (from .env) on all four Opals, the Portal's WormHole-Core,
     each Tunnel's saved entry and each Pi's tunnel.json; the old value is refused everywhere.
     (Procedure: notes/CLAUDE-RUNBOOK.md 4.9.)
   - Then the Surface admin login: the same new value (the human's choice), set with the admin reset; old
     login refused (401), admin sessions dropped. ~/.config/wormhole/pi-password line 1 updated to match.
   - Still the old value: the Pis' `worm` user password. Low risk (sshd is keys-only, sudo needs no
     password), change only if the human asks.
   - Kept on purpose (the human's call): the WormHole/Pico key, which equals guess_psk and qtastic_psk.
   - Purging public history: optional, only with the human's go-ahead.
1b. **Fans (arrived 2026-11-01).** Code is in (1db189d), wiring in 8fb2120: a 2N2222 on GP15 (pin 20), 470 ohm base, diode
   across the fan (docs/wiring/fan.svg). Bench run with the human: 2026-11-02. Every
   15 min, inside humidity over 80% runs it 1 min; at power-on it toggles with each boot screen while
   `FAN_BOOT_DEMO = True`. After the demo period: set `FAN_BOOT_DEMO = False` (3 s at power-on). Not yet
   run on a real board with a fan. The Surface is deployed (11-01: the navbar's GitHub link goes to the
   Pages lab guide, checked live); the Burrows pick up the same page with their next update.
2. **Set up the Picos for the bins** (first one, then the rest): fleet flasher
   `tools/fleet/flash.py` (MicroPython 1.29, the worm-bin code, boot.py + lib/ota.py, wifi.json,
   bin.json with the bin number 30-79). Label the lids to match. Do ONE first: Claude checks its
   pushes and sends it a Wi-Fi code update before the rest. Recalibrate distance once mounted.
3. **Golden image refreshed 2026-11-03 00:30** from burrow3 (496ff1b: current router password and
   backhaul key, the 0640 cloud-token fix); validated (gzip -t, 6987710464 bytes, p3 at 13647872). The
   old one is burrow-golden-7c69e0c.img.gz: its cards need tunnel.json + token mode fixed by hand.
   The old burrow3 Pi/card (silent since 11-01 18:54) is retired: re-burn its card before reuse.
   **Re-burn the spare Pi cards** from /workspace/burrow-golden.img.gz with the current
   `sudo edge/burrow/tools/clone-card.sh write burrow-golden.img.gz /dev/sdX` (it now adds the
   enrolment secret; cards burned before 2026-11-01 14:30 lack it and cannot enrol).
4. **Watch a real standby takeover**: a spare Pi on a room's Opal (shows up as burrowN-sb-xxxx on
   the Devices page), then unplug the room's Pi: it should take over in ~10 min.
5. **Try "Make your own show" with one team**, especially the Viper IDE upload steps (not yet
   clicked through), and the website's "Shows on the screen" card.
6. **Fault-test evening** (with Claude, a clock): pull a Pi, a Tunnel, the internet, power in
   random order; swap an Opal; swap a Pi from a cloned card; a spare left plugged in; two rollouts
   in a row; a Pico code update to every bin.
7. **Built 2026-11-01 evening, not yet on hardware:** (a) the watchdog restarts a room's 2.4 GHz
   WormHole when every Bin heard in the last 2 h has been silent 10 min (hourly at most), then reboots
   the Opal if still silent 10 min later (6-hourly at most) (ed3887d): on burrow0/1/2; **burrow3 was
   offline (silent since 18:54); on 2026-11-03 00:00 a fresh card (serial e53556f0) enrolled as burrow3 in its place and is on 496ff1b**. (b) Bin settings in
   settings.json, edited on the bin's page (Settings card; lib/settings.py): checked off-board and in a
   browser against the real module, not yet on a board; try it on the bench board with the fan.

Where things are: private notes/runbook/detailed architecture in MakerLabKids/whs-wormhole-private
(notes/ here); teacher overview in the lab guide (How Wormhole Works).

## Deploy (from 2026-10-31; updated 2026-11-01 morning)
- [ ] **Two-step rename (05fa2c8)**: tested 2026-11-03 on Wormholes (bin 47, uid 8eb52b7b, now on 74dc299, only
      lib/picolab.py + index.html copied, buffer kept): propose, wrong PIN refused, right PIN renames, renamed back.
      Still to do: roll the Pico code to the other bins (NOT The Wrigglers, bin 38, Audra's demo bin, unless she asks);
      the website's Bluetooth page goes live with the next `wrangler deploy`.
- [x] **5267724 on all four Pis (2026-11-03 08:48)**: peer list written as {"url"} dicts (broke the peer watch on
      freshly enrolled cards) and roles.py's enrol request had no User-Agent, so Cloudflare answered 403 / error 1010:
      a refused Pi could never re-ask and a standby could never take over. burrow3 recovered at 08:46 by re-asking.
- [ ] **Refresh the golden image** from a Pi on 5267724 (cards burned from the old image carry both bugs until updated).
- [ ] The spare card from 2026-11-03 holds a revoked burrow3 pass: in a different Pi it is refused, re-asks after
      10 min and should come up as a standby. Watch that once (first real test of the fixed re-ask).

- [ ] **User: `npx wrangler deploy` in cloud/surface** for 0a1f923 + the skins dropdown + the admin People screens (add a teacher/admin; a class from a CSV with printable slips, 2026-11-03) + "My password" (teachers and admins change their own password) (2026-11-02; the Pis pick the dashboard up on their next update-burrow.sh): anyone can view the
  wall, bins, charts and live feed; a login only for messages, shows, admin, the signal meter and
  the Bluetooth page. The wrangler.jsonc routing changed too (.html pages go through the Worker).
- [ ] e2e rig (tools/e2e/run.sh): no Bins reach the test Worker ("bins 0"), already broken before
  0a1f923; and cloud/surface test alerts.test.js "a re-sent batch is stored and alerted once"
  fails ([5,3] vs [5,2]) on the old code too. Both need a look.

Done 2026-11-01: Surface deploy + schema + ENROL_SECRET + TUNNEL_TOKENS; the four ssh-burrowN
hostnames (SSH through Cloudflare works on all four); burrow2 rebuilt from a cloned card and
enrolled; all four Pis on the same build; every Tunnel has WormHole-Core saved (`remember`) and
is on the backhaul; the Portal's backhaul AP watch on burrow0.

- [x] **Unhide the backhaul? No need.** Proven 2026-11-01 08:27-08:29: Portal 5 GHz off 60 s and on,
      all three Tunnels' Pis' watchdogs paused; all three Tunnels (two with ONLY the hidden backhaul
      saved) were back on WormHole-Core 35 s after the radio returned, by their own auto-connect.
      The fix was `remember`. (Tunnel 2's 6-min miss earlier that morning followed repeated failed
      joins against the wedged AP: GL.iNet backs off to 5-min retries.)
- [x] **Save the Portal's own upstreams**: done by itself 2026-11-01 08:59 (Guess failed, the
      Portal moved to Loki with remember; saved: Guess, Loki). The backhaul AP did NOT wedge
      this time (Tunnel 1 rejoined it in 6 s at 10:14), but hostapd logs "Failed to set beacon
      parameters" every 6 s since that switch: watch for it after the next upstream switch.
- [x] **Watchdog hold-before-switch + return-home** on all four Pis (2026-11-01 11:05: burrow1
      7223efa, the rest 9c5ba9c, same code). Repeat rejoin trials 10:16-10:57: 60 s outage ->
      back in 18-19 s, 5 min -> 42 s; an Opal returns to the network it was last told to join.
- [ ] **Portal hostapd "Failed to set beacon parameters"** every 6 s since its 08:59 switch to
      Loki (2.4 GHz AP dragged to ch 11). Harmless so far (11:20: burrow0's Wi-Fi joined that AP
      fine); if a Bin in room 0 can't join the
      Portal's WormHole, `wifi up radio0` on the Portal (or reboot it) is the first thing to try.
- [x] **BYLD saved on the Portal and Tunnels 1-3** (2026-11-01, from home): written straight into
      the Opal's saved list (`uci add repeater network`, ssid=BYLD, network=wwan, auto_portal=0,
      disguise=0; no key, it is open), so no school visit is needed. Every Tunnel: WormHole-Core
      selected (the one it returns to), Loki and BYLD as fallbacks. GL's daemon may load the new
      entry only at its next restart; the move to school power-cycles them anyway.
- [x] **Golden image** /workspace/burrow-golden.img.gz is burrow3's card at 73219d5 (2026-11-01 12:54,
      951 MB, boot + root only; the previous one is burrow-golden-0514253.img.gz, delete once the new
      one has made a card). Write: `sudo edge/burrow/tools/clone-card.sh write burrow-golden.img.gz
      /dev/sdX` (about 4 min). A spare Pi: never booted, swap means unplug the old one first (the new
      one enrols as that room's Burrow and the old one's token stops); keep the old card (its data).
- [ ] **Burrow2's buffered data** before 2026-10-29: its old card was binned (a laptop could not
      read it). Most of it had already reached the Surface.
- [ ] **First real rollout** (the Surface deploy is live): admin page -> Devices -> paste a commit,
      Update burrow0, watch it report the build; then the others one by one. (The Pi side was
      exercised tonight against GitHub directly: codeload stalled a 24 MB download, hence the
      bucket.)
- [x] **Surface deployed 2026-11-01 ~14:50** (standby enrolment + Pico code releases). First live code
      update: bench board (bin 38) 58939f0 over Wi-Fi, 17 files in 4 pushes, swapped, confirmed after a
      minute; name, bin.json, messages, calibration, shows + website playlist, and its main.py settings
      (pins, Roswell elevation, 3 unfitted parts) all kept. Golden image is 7c69e0c (standby-aware);
      burrow-golden-0514253 / -73219d5 can be deleted.
- [x] **Bad-update rollback proven on hardware** (2026-11-01 15:42-15:51): a throwaway commit whose main.py
      crashes at start (509f0e1, branch deleted) was released to the bench board: it took all 17 files,
      switched over, crashed, and exactly 5 min later boot.py's timer put 58939f0 back and reset; it reports
      "509f0e1: not confirmed within 5 min" and never fetched it again; shows and settings intact.
- [ ] Watch a real standby takeover once (a spare Pi on a room's Opal, then unplug the room's Pi):
      built and tested in code, not yet seen on hardware.
- [x] **Extra Pis never break a room** and **Pico code over Wi-Fi**: built and tested 2026-11-01
      (roles.py + Surface enrol; lib/ota.py + boot.py + Burrow relay + Devices panel; e2e 11/11
      against real GitHub). On all four Pis; on the bench board.
- [x] **MicroPython 1.29.0**: the default since 2026-11-01 (firmware/, all links, fleet flasher).
- [x] ~~Reflash the classroom Picos~~: none are in the field (see Next steps 2).
- [x] **mkrlbs.com/whsbt -> whs.makerlabkids.com/bluetooth** works (2026-11-01; case-insensitive,
      HTTP://MKRLBS.COM/WHSBT for a smaller QR). The NOT CONNECTED card said mrklabs.com (a typo,
      fixed in worm-bin main.py; the classroom boards get it with the reflash).
- [x] Surface deployed with the alert re-send fix (f411615) and everything after, 2026-11-01.
- [ ] **Physical fault tests** (an evening, with the clock): pull a Pi; pull a Tunnel; pull the
      provider; pull the internet; power everything off and on in random order; swap an Opal;
      swap a Pi (cloned card); two rollouts in a row. Pass times in the plan of 2026-10-31.

## Shows (kids' pictures and videos)

Phase 1 done 2026-11-01: lib/pbmshow.py (shows/*.pbm + shows.txt), docs/shows.html (tutorial +
converter), proven on the bench board. Classroom boards get it with the Pico reflash.
- [x] **Phase 2 built 2026-11-01** (946ccb6 Surface, 855a7cd Burrow, cfcdc18 Pico, b05c666 website):
      the bin's page has "Shows on the screen" (add a .pbm, delete, pick/order what plays, "On the
      bin"); the Burrow fetches files by sha256 and hands them over on a push; lib/showsync.py on the
      Pico fetches, checks, removes only the website's own files, writes shows.txt, reloads.
      tools/e2e/shows-e2e.sh: 15 checks, all pass. Burrows 0-2 run it; bench board runs it.
- [x] Phase 2 live since the 2026-11-01 deploy; proven on the bench board.
- [ ] Try the tutorial with one team, especially the Viper IDE folder/upload steps (written
      from memory of Viper's file panel, not re-checked click by click).

## Bench board (The Wrigglers, now bin 38)

- 2026-11-02 fan bench: fan on GP15 through a 2N2222 works (full on / full off). The first transistor
  was damaged (leaked: the fan twitched all the time), most likely by the diode in backwards; the
  replacement is good, diode goes stripe-to-red. The board still runs 58939f0 (the 509f0e1 OTA was
  rolled back); its main.py got a 5-line patch: fan full on 10 s at power-on (one-shot Timer).
  Backup of the unpatched file: scratchpad only, so re-read from the board before any rewrite.
  Later the same evening: the board was updated over USB to 0a93670 (carry_config kept its settings;
  ota.json current 0a93670; full backup of the old files in ~/bench-backups/, holds wifi.json, not
  in git). Fan ran its 10 s, pushes to burrow0 fine. Its screen (0x3C) is gone from the I2C bus (the
  BME280 0x77 and VL53L0X 0x29 answer): a loose OLED wire, check its VCC/GND/SDA/SCL. This board has
  only the outside BME280, so the humidity fan rule never fires here (it reads the inside one).
  Then (32dfd53, 01c5491): power-on sequence plays during the Wi-Fi join; BME280 driver no longer
  loses humidity on a garbled chip-ID read. Its OLED froze after four quick Pico resets (writes still
  ACKed, no "OLED lost"); a USB power cycle fixed it. If it freezes on its own, add a stuck-screen
  re-init (the screen keeps power through machine.reset()). ota.json: write it with a closed file
  before a reset, or the write is lost.

- [ ] It plays only "hello" then Wormhole (a website playlist from the 2026-11-01 test): "Play
      everything" on its page restores all shows. It runs code 58939f0 over Wi-Fi, MicroPython 1.29.

- [ ] **Eyeball the screen cycle** (flashed 2026-10-31 afternoon): card 2 s, name 5 s,
      marquee, name 5 s, a show (the wolverine zoom, the Maker Lab gear, then the ten
      worms, in order), then a message card, round again. The bench board has a test
      `msg.json` on it (slot 1 "Go Worms!" forever, slot 3 "Test slot 3" twice): clear
      them from the dashboard's MESSAGES card (Open, Clear) or `mpremote rm :msg.json`.

- [ ] **Moisture probe reads 100 % at 0.4 V** since the wire fix. Dry in air it read
      2.7 V this morning. Check which pin the AOUT wire is on (GP26 = pin 31) and
      redo the dry/wet points on the dashboard if the probe moved.
- [ ] **DS18B20 bus on GP22 reports trouble** every cycle: no probes found, or no
      4.7k pullup to 3V3.
- [ ] **The breadboard's 3V3 rail went dead and came back without being touched**,
      and the distance sensor dropped off the I2C bus whenever its laser fired until
      the moisture wire was reseated. Both are rail/jumper flakiness. For the
      classroom bins: soldered or screw-terminal power rails, not breadboard jumpers.
- [ ] **Eyeball the title marquee** on the OLED: team name centered 5 s, then
      "Woodstock High School and Maker Lab Kids - Vermiculture PBL by:" scrolls
      through at 50 px/s, name again. (Checked off-board and in the log, not watched.)

## Ideas, not scheduled

- [x] Bluetooth config: done 2026-10-31 (lib/blelink.py, the Nordic UART service; the
      website's /bluetooth.html page and any BLE terminal app).
- [x] Surface alert when a Bin reports a large `buffered` count: done 2026-11-01 (alerts.js
      watchBuffers, >= 60 rows, closes at 0). Also catches a Tunnel's wedged 2.4 GHz WormHole
      (the Bins buffer while their Burrow reports fine). Needs the `wrangler deploy` below.
- [ ] A battery RTC module on the Pico would turn "estimated" backfill timestamps
      (rows from a boot that never reached a Burrow) into exact ones. Only matters
      if a bin loses power *and* network for the same stretch.
- [x] `projects/distance-station` README: continuous mode + `status` paragraph (2026-11-01).
- [ ] `projects/distance-station/main.py` CALIBRATION_MAP predates the full VL53L0X driver:
      re-measure with a tape (needs a board on the bench).
