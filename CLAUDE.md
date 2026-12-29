# Eze Angeloni Landing — Project Notes

## Stack
Astro 5 static site, single page (`src/pages/index.astro`). The whole UX is the **Cronovisor**, a 3D constellation of the archive (the name and "pasado observado" come from Eze's own frases of 2026-08-07; "· futuro soberano" added 2026-11-06, shown wherever the tagline is: bottom line, teaser, Sun statement, meta description; the contact sheet keeps "Pasado observado" as its title). Built on Three.js, the only runtime dependency besides Astro: it's bundled by the build and served from the VPS, so it doesn't break the self-hosted positioning.

`astro dev` proxies `/frases.json`, `/sets.json`, `/images` and `/sets/` to production (see `astro.config.mjs`), so local shows the real content. It does not affect the build.

## Cronovisor

**Until the release, 2026-12-01 00:00 Barcelona (`RELEASE`), the site is a teaser** (Eze, 2026-11-04, for an Instagram video): the page stays up and the universe loads, the camera comes in from deep space to 1.7× the overview and the galaxy turns slowly with the Wiphala balloon, but every input is swallowed in the capture phase (`swallow`: pointer, wheel, keys, touch; `pollPad` returns), deep links and arrivals are ignored, the HUD, marks and tags are hidden, and `#teaser` shows "Cronovisor · pasado observado · 01 · 12 · 2026 · in N days" with a faint `sign in` (bottom right). On a phone held upright the camera rolls a quarter turn each frame (`rolled`, applied before the balloon's rig copies the camera so the balloon stays upright on screen, undone after drawing) and stands closer (`2.5/pf` of the overview instead of 1.7×), so the galaxy stands along the screen and fills it. Anyone signed in with a valid galaxy password (`teaserGate`, `whoami`) gets the full site. It opens by itself on the day (a page left open reloads at that moment when it's under ~24 days away). Only a curtain in the browser: `frases.json` and the images are as public as ever. Remove the teaser code after the release.

- **Stations**: `buildStations()` merges frases and sets by date. `n` is the archive number (oldest = 1), shown in the meta line; it shifts when something is dated into the past. The share link is the stable `id`: a photo's file name (`#1773216235`), `t`+hash of date and text for a frase, `s-slug` for a set. Old `#013` links still resolve through `legacy`, the number counted without pieces whose `subida` (upload day) is after their `fecha`. Station 0 is the logo, at the origin. New content needs no code: it appears from the JSON.
- **Distance is time**: `layout()` puts months as clusters on a spiral (`spiral(k)`: an Archimedean spiral walked at constant speed, ~30 apart along the curve and between turns, so it grows with the archive instead of crowding; `galaxyR` follows the oldest month and the overview distance, `PILOT_R` and the worlds' placement scale with it), newest near the centre, deterministic per `n` (seeded RNG) so the map is stable. A relaxation pass keeps plates apart.
- **Stellar life** (`stellar()`): each piece's age is computed from its date on every visit, on a log scale, and maps to protostar, young star, main sequence, red giant, white dwarf. Span depends on mass: sets 200 days, photos 365, frases 520. A set past its span goes supernova once per visitor (`supernovas()`, localStorage) and stays as a nebula. Far away a piece is a star; zooming in, hovering or opening it reveals the original, which age never alters. `?days=365` previews the future.
- **The newest piece** (by date: the first in `stations` after the logo, nearest the heart) shines as a **nova** (Eze, 2026-11-24, so visitors see from afar what came last): `buildNova`/`updateNova`, a white-gold ring with four thin rays breathing on the universe's clock, never under ~46 px on screen, plus a wave going out from it every 3.2 s (`novaWave`); additive, through everything (`depthTest` off), its colour used by nothing else. It fades out as you open that piece (`calm`) and follows the next one if it's removed.
- **Pieces** are billboarded planes with a custom shader: halftone signals in their tint at mid distance, approaching or hovering resolves them to the original. Their gain is .74 from afar (whites stay under the bloom threshold) and rises with closeness to 1 (`cerca`, from `near`), so flying past a photo shows it at full brightness (Eze, 2026-11-25: "no tiene sentido que estén apagadas"); meanwhile the bloom steps aside in proportion to how close the nearest visible plate is (`pegado` → `acerca`), as `calm` does at a piece, so its whites don't burn. Thumbnails stream in **by proximity** (`manageThumbs`): the server keeps a 384px JPEG of every photo in `images/t/` (`makeThumb` on upload, `backfillThumbs` on start, ffmpeg); only photos within `THUMB_NEAR` of the camera or the balloon get one, nearest first, 4 at a time, at most `THUMB_MAX` held, the farthest given back only when over budget (so orbiting doesn't reload them); hovered/focused/neighbours always. No thumbnail (a set's artwork, dev before the server made it) falls back to the full image. `loadHi` swaps in full resolution for the focused piece and its neighbours. The index sheet uses the thumbnails too. (Until 2026-11 every photo was downloaded in full and shrunk in the browser, fine for ~50 photos, not for the ~550 from Instagram.)
- **Frases** are drawn to square canvases (`renderCard`/`fitText`, as big as the plate allows). Every third (`n % 3 === 0`) is a full-colour plate. `#now` is the aria-live text equivalent.
- **Atmosphere**: procedural nebula, stars, dust around the pieces, and `buildThread()`: one curve through the chronology with pulses running along it.
- **Post**: `UnrealBloomPass` plus a `lens` pass (radial blur and chroma during flights, grain, vignette). Rule: `calm` takes all of it to zero at a focused piece, so a photo is always shown untouched. If bloom is raised, check it doesn't burn the plates (`uGain` keeps them under the threshold).
- **Navigation**: orbit and zoom with `OrbitControls` (slow auto-rotate when idle); click/tap flies to a piece (`focusOn`). In focus: arrows, wheel, horizontal swipe or `j`/`k` step through time (the wheel steps once per gesture: a trackpad swipe's inertia is waited out, 220 ms of quiet, before the next), Esc / `← all` / click outside goes back (`backOut`).
- **Sound**: hover, arrival and each word play notes from `NOTES`, flights carry band-passed noise, letting go has the burner's breath. Starts on first click/key (browser rule), `m` or the `sound` button mutes, persisted in localStorage. Key `1` still plays Redemption Song.
- **Balloon** (`buildBalloon`, the way to leave a message): a hot air balloon drifts its own never-repeating route (`route()`, in view space) inside `rig`, a group glued to the camera, so orbiting or zooming doesn't move it. It stays upright, bobs and turns slowly (`placeBalloon`, `upright()`). The envelope is a full pear of 12 bulging gores (`ENVELOPE`, `lobe()`) cut into panels in the Wiphala colours (`WIPHALA`, which also hold the pride rainbow), stepped one per gore so they run in diagonals; an intentional exception to the site palette. The burner fires in bursts and lights the envelope from inside (`skin`, kept under the bloom threshold at full burn). Red skirt, rimmed wicker basket. A `#balloon-tag` DOM label tracks it, so it's also keyboard focusable. Click, tag or `t` boards it (`board`): it re-parents to the scene, the camera moves alongside and `#cockpit` overlays the writing form. The 11 words are a string of lights hanging under the basket (`setLit`, `swayGarland`); over 11 they flash red. `launch()` ("let go") only fires after the webhook returns OK: the balloon releases the lights one every `LET_GO` s, each with its note, they fall in curves into the central logo while the balloon rises lighter, and the camera watches from the side of the fall. When the last one lands, `impact()` makes the logo flash and throw out a shockwave plus the palette colours. The balloon returns after a few seconds. While a piece is open, it slides out from behind it (`peekOut`) and waits under a `keep travelling` label: clicking it returns to the universe. A failed send leaves you aboard with the error. Without WebGL the tag opens the form flat. (Until 2026-11 this was a vector-line spaceship; it was removed.)
- **Logo** (station 0) is clickable: hovering it says "leave a word", clicking it boards the balloon to write one (words land in the logo, so it's the natural door). In a joystick pause it's choosable too, and opening it boards.
- **Pilot** (joystick, Gamepad API, no dependency): any stick or button input flies the balloon through the universe (`enterPilot`): it leaves `rig` for the scene, the camera rides behind it (`updatePilot`, chase lerp) and pieces reveal themselves as you get close (the usual distance-based reveal). Driven **like a car** on purpose (a pure balloon model, wind-only, felt wrong to people who aren't balloonists): stick up accelerates to `TOP`, down brakes and then backs up (`REVERSE`), left/right turns and banks. The one balloon thing kept is the **burner** button: hold it and it goes up right away (`CLIMB`), let go and gravity brings it down gently (`SINK`). No air-heating model on purpose: it felt like too much physics. The wind only drifts it a little (`WIND_PUSH`). Tuned for Eze's Speedlink Competition Pro Extra USB (4 buttons: 2 round, 2 triangular; digital 8-way stick). It identifies as "Game Controller for Android (Vendor: 0079 Product: 181c)", a DragonRise chip: stick on axes 0/1, 10 axes with axis 9 resting at 0, and its 4 buttons report as indices 0, 1, 3, 4 (no 2): left round = 3, right round = 0, triangles = 1 and 4. `readPad()` maps those to roles for vendor 0079 and uses 0-3 for anything else; it also reads the standard d-pad (12-15) and a hat switch on axis 9, ignoring an exact 0 there (a real hat never reads 0, and treating it as one made the stick read as permanently down). Buttons by index: 0 burner, 1 **select** (pause the universe): the balloon stops dead and the pieces in front of you become choosable (`startSelection`): every piece on screen, stars included (within 220, clear of the HUD lines, nearest 40), each marked with faint cyan corners (`#cands`); the others dim. The balloon turns to a ghost while paused (`ghostBalloon`) so nothing behind it is hidden. It starts from the one nearest the screen centre that the balloon wasn't covering; the stick jumps to the next piece in that screen direction, `moveSelection`; the chosen one uses the normal hover look and gets `#selector`, four cyan viewfinder corners that slide between pieces, `placeSelector`). While choosing, **the universe stops**: `sim`, the universe's own clock, stops advancing, so star twinkle, thread pulses, halos, sky rotation and the wind streaks freeze; only the balloon stays alive. 1 again opens the chosen piece, 2 resumes. At a piece opened from a pause, any stick push goes back to that pause (`backToPicked`, `pilot.picked` keeps the group): same pieces marked, viewfinder on the one you were seeing, the chase camera brings the view back; otherwise stick ←→ browses. At a piece (the slideshow): 0 toggles the auto slideshow (same as Scan), 1 next, 2 back behind the balloon (`flyOn()`: seen from the basket, the burners fire first, overhead, for ~1.2 s while the piece is still on screen (`blastPower` 2.2: a tongue of fire rising from the cans, `flameJet`/`flameCore`, kept in the top band; firelight flooding the whole view around the piece through `#blast-light`, a DOM box sized to the piece with a huge screen-blended box-shadow, so the piece itself is cut out and untouched; fabric lit near white-gold, warm wicker, the basket shaking, one long roar plus a low rumble), then `backOut()` resumes piloting instead of flying to the overview, with a burst of the burners: roar, flare, glowing envelope and a small lift, `burstAt`; `backOut(true)` is the quiet way back to a pause). Flying: 2 lands (`exitPilot`, camera returns to the overview), 3 boards to leave a word; 2 also closes sheets and leaves the cockpit. A mouse press or Esc lands (Esc first cancels a selection). Only a new press or push stops the slideshow; holding a button doesn't. The balloon is kept inside `PILOT_R`/`PILOT_Y`. `#pilot-hud` shows the controls for each state (flying, selecting, at a piece).
- **Still** (`still`, `enterStill`, `leaveStill`; Eze, 2026-11-07: to stop at a nice composition and look): piloting, `P` (or, in a pause, the other ▲ / the touch `still` button, role 3) freezes everything without the selection frames: one last frame is drawn with time stopped, no wind streaks and no flight blur (`still.drawn`), then nothing is drawn at all until any key, button, push, click or tap goes on (back to flying, or to the pause it came from; that input is spent on going on). The interface fades out (`body.still`), `#still-msg` says how to go on and fades. Not on an expedition (the others would lose you); the sky keeps hearing you're there (`updateSky`). A resize redraws the frame.
- **Gas** (`gas`, `buildNebulae`, `updateGas`, `goHome`): the burner runs on gas, full on every visit. Only the burner spends it (`GAS_BURN`, climbing costs, sinking and drifting are free) plus a pilot flame (`GAS_IDLE`): a trip lasts ~6–8 minutes. Below `GAS_LOW` the flame coughs (`burnerOn` drops out in bursts), climbs at half strength and the envelope dims; The tank is the string of eleven lights (the same that carries the words): one per gallon, the last one fading as it's spent, a low note per gallon spent and a rising one per gallon gained; nearly empty they flash red. `#pilot-hud` only adds a line of text (low, drawing, going home). Empty, it never falls: `goHome()` flies it along a slow arc to beside the logo, which refills the tank (burner roar, three notes) and sends it out again facing the archive. Gas comes from nebulae (`gasClouds`, positions from `layout()` → `gasSpots`): one at each turn of the year (where one year gives way to an older one), the biggest beyond the oldest month, at least three, kept clear of the pieces; so refuelling means travelling into the past. A set gone supernova is a station too. Inside one the balloon slows, `inhale()` plays, the string of lights stretches into the nebula's core (`reach`, `reachCloud`, in `swayGarland`) and once plugged in the gas runs up it as particles (`intake`) and the lights fill one by one and leaves the fabric tinted in the nebula's colour (`gasTint`) for a while; each nebula holds a reserve, dimmer as it empties, that comes back with time (`GAS_REGEN`). A dev-only `window.__cv` hook (pilot, clouds, gas) helps testing; Vite strips it from the build.
- **From the basket** (`buildBasketView`, `updateBasketView`): opening a piece while piloting, you see it from inside the basket. A camera-glued set in `rig`, drawn over everything (depthTest off, renderOrder 20+), frames the edges only: a round-cornered basket: its plan is an ellipse around you, so the rim draws a soft arc (highest in the middle ~89% down, curving down through the corners out of frame), a woven wicker ribbon wall (`wickerTexture`, a canvas texture) and a leather-padded rim with dashed stitching (`TubeGeometry`) following it; leather-sleeved corner uprights at the screen edges (~97% across), slightly tapered, with a stitched seam and three straps with small brass buckles; the burner frame bar with two cans and a burner glow, the envelope's underside as quilted Wiphala panels lit from inside and rippling (a lathe shaped so every point sits ~19–26° above the view axis), and load tapes. `shade()` gives flat meshes volume through vertex colours. On arrival the basket rises from below and the canopy comes down; it sways slightly; every 10–16 s the burner fires on its own (`burnerBreath`, also used by the launch): sound, glow, fabric and wicker warm up. The piece keeps the middle 72% of the screen untouched: rim top ~89%, canopy band ~0–13%; check any change against a square plate and a wide photo. Focusing from the overview with the mouse shows no basket.
- **Keyboard piloting**: the keyboard feeds the same virtual pad (`keys`, merged in `readPad()`), so everything above works without a joystick. WASD always (that's the take-off from the overview; ↑ also takes off from the overview, while ←/→ still browse there); arrows, space, E/Enter, Q/Backspace only while `pilot` is active (`KB_PILOT`), so before that arrows/space keep browsing the archive and the old keydown handler skips them while flying. Space = burner, E/Enter = pause / open, Q/Backspace = back / land, T = leave a word, Esc as before. Ignored while boarded or typing. `body.kb` switches `#pilot-hud` to keyboard labels (`.kb` / `.pad` spans); the joystick labels use the physical buttons (● left/right, ▲). The overview hint says "wasd to fly".
- **Touch piloting** (`tpad`, merged in `readPad()` like the keyboard): on touch screens (`body.touch`, from `(hover: none)` or the first touch) a round `fly` button (`#t-fly`, through `flyWanted` so it waits for the balloon to be free) takes off. Piloting, the left half (`#t-zone`) is a stick that appears where the thumb lands (`#t-base`/`#t-knob`, 16 px dead zone, read in 8 directions like the Competition Pro), and four round buttons on the right carry the pad's roles (`#t-b0` burner, `#t-b1` pause/open/next, `#t-b2` land/resume/fly on, `#t-b3` word), labelled per state. Quick taps are latched so they count once. A finger tapping the universe while flying doesn't land (only the mouse does); `land` does. Tapping `fly` also asks for fullscreen (Android, iPad; iPhone Safari can't, so the site has a `manifest.webmanifest` with `display: fullscreen`, `apple-touch-icon.png`/`icon-512.png` and the apple web-app metas: added to the home screen it opens without browser bars). `viewport-fit=cover`, so `#hud` and the touch buttons keep clear of the notch with `env(safe-area-inset-*)`. Tilt steering (DeviceOrientation, iOS asks permission) is the planned next step, as an optional mode.
- **Wind** (`windLayer`, `windAt`), ambient while piloting: 5 layers by altitude (`WIND_LAYERS`), blended smoothly, driven by the visitor's real local time: calm at night, rising after 6h, strongest early afternoon with thermal gusts (more by day). Each layer veers through the day, higher ones stronger and faster; base directions are seeded per day (`makeRng`), so every day is new but everyone flying at the same hour feels the same wind. Made visible by `windMotes` (streaks around the balloon, drawn 2.2× faster than the wind so it reads), heard through the flight noise, and read out in `#pilot-hud` (arrow relative to the view, local time, km/h, altitude).
- **Scan** button: guided tour piece by piece, any input stops it. **Index** (`i`): contact sheet of the whole archive.
- **Performance** (it ran hot on a fanless M2 Air: ~4M pixels, bloom and lens every frame, always): render ratio capped at `DPR` 1.25; bloom renders at half resolution (`bloom.setSize` wrapped); `frameBudget()` caps frames: 60 while something moves (flight, piloting, boarding, delivery, impact, recent input), 24 at a piece or with the universe paused, 30 after 20 s with no input or mouse movement, 10 when another window has the focus. `lowPower` only judges the device when full rate was asked for.
- **A big archive** (2026-11, before importing ~3500 Facebook photos; measured with 4250 pieces: 7000 draw calls, 22 ms CPU a frame, 36 fps → ~260 draw calls, ~5 ms): every star is one instance of a single mesh (`buildStarField`, `STAR_VERT`/`STAR_FRAG`: per-star attributes, only `aOpacity` updated per frame, a star at opacity 0 emits no pixels); the field draws after the plates (`renderOrder` 1) and sits a hair in front of its own plate, and a plate seen solid (`uOpacity > .5`, not the logo) writes depth so the stars behind it stay hidden. A plate or halo at opacity ~0 is not drawn (`visible`; the raycaster ignores `visible`, so hover and clicks work as before). `layout()` relaxes with a grid, not all pairs. Dev only (Vite strips it): `?fake=3600` adds that many photos dated in clumps, `?stats` shows draw calls, CPU ms per frame and fps (60 is the cap, not the headroom: watch the ms; ~16.6 is the limit) and skips the teaser.
- `prefers-reduced-motion` gets cuts instead of flights and no auto-rotate. Slow devices drop bloom and resolution automatically (`lowPower`). Without WebGL the contact sheet is the whole site.
- Styles are `is:global` on purpose: much of the DOM is created from JS and Astro's scoping would skip it.

## Deploy

Push to `main` → GitHub Action (`.github/workflows/deploy.yml`) builds (`npm ci && npm run build`) and rsyncs `dist/` to the VPS at `/var/www/ezeangeloni.xyz/html/`.

Rsync runs with `--delete`, so anything on the VPS that's NOT in `dist/` is wiped — except the paths in `--exclude`. Currently excluded (these live ONLY on the VPS, NOT in git; `galaxies.json` and `galaxies/` too, other people's universes):

- `frases.json` — phrases + photo metadata, edited live on server
- `images/` — photos referenced from `frases.json`
- `sets.json` — DJ sets metadata, edited live on server
- `sets/` — MP3 files for DJ sets
- `links.json`, `links/` — the floating links and their logos (admin's links tab)

The `public/frases.json` and `public/sets.json` in the repo are dev/template only. The "real" versions on the VPS are separate.

## VPS

- Ubuntu, root, single nginx serving multiple subdomains as static + reverse proxies
- Landing at `/var/www/ezeangeloni.xyz/html/` (owner UID 1001 = user `eze`)
- nginx config: `/etc/nginx/sites-enabled/ezeangeloni.xyz`
- SSL via Certbot for `ezeangeloni.xyz` (covers `www` and `sets/` path automatically)
- Other subdomains on the box: `almacen` (separate Node app), `n8n.ezeangeloni.xyz` (n8n workflows for the Telegram bot that uploads frases/photos), `sj` (Next.js app)
- 233GB disk, ~217GB free

Known minor nginx issue: the `www → no-www` redirect uses `http://` instead of `https://`, causing a double redirect. Not urgent.

## Adding a new DJ set

1. Build the page locally and push (Action deploys, `sets/` stays intact).
2. SSH into VPS, copy MP3:
   ```bash
   scp ./mi-set.mp3 root@VPS:/var/www/ezeangeloni.xyz/html/sets/
   ```
3. SSH into VPS and add an entry to `/var/www/ezeangeloni.xyz/html/sets.json`:
   ```json
   {
     "sets": [
       { "slug": "mi-set", "title": "Mi Set de Junio", "date": "2026-06-15", "audio": "/sets/mi-set.mp3" }
     ]
   }
   ```
4. Verify with `curl -I https://ezeangeloni.xyz/sets/mi-set.mp3` — should return 200, `Accept-Ranges: bytes`, `Content-Type: audio/mpeg`.

The landing fetches `sets.json` at runtime, so no rebuild needed when adding sets.

## How the audio player works

- Each entry in `sets.json` is a piece placed by date: pink→purple plate with the title (or its artwork as a photo), larger than the rest and ringed in pink.
- The round "play set" button opens a sheet with the custom player: play/pause, gradient seek bar with buffer indicator, time, copy-link button.
- `?set=<slug>` URL param goes straight to the set and opens the player on load — that's the share link.
- Playback position is saved to `localStorage` per slug; reopening picks up where you left.

## Aesthetic conventions
- Background `#080810`, text `#f0ede8`, muted `rgba(240,237,232,0.3)`
- Fonts: Cormorant Garamond (serif, italic, light) for titles and frases; DM Mono (monospace, uppercase, wide letter-spacing) for UI labels and metadata
- Sheets: full-screen, opaque, hard-edged, huge italic title. No glass, no rounded cards
- Color palette: `['#ff3f3f','#ff9f1c','#6ef9f5','#b8f75b','#c77dff','#ff6eb4','#38bdf8','#ffd166']`
- Station tint: `COLORS[n % 8]`; sets are always pink/purple `#ff6eb4`/`#c77dff`

## Why this exists

The project's reason for being is **digital independence**. The user (Eze) is a DJ who wanted to publish his sets without depending on SoundCloud / Mixcloud — no ads injected over his music, no algorithm dictating reach, no third party owning his stats or audience. The whole site exists so that when a venue, label or festival receives a link to his set, they hear pure music in his own visual identity, on his own infrastructure. This positioning ("digital independence, my own system, not the same channel as every other DJ") matters when scoping new features: prefer self-hosted, prefer ownership, avoid dependencies that would dilute that story.

## Removing pieces

`POST /api/frases/remove` (`removeItem` in `frases.js`, any galaxy's own password, for its own root): finds the entry (by index and/or `imagen`, or `texto`+`fecha`), takes it out of `frases.json` and moves its photo to a private trash outside the web root, `/root/cronovisor-trash/<galaxy>/` (env `ARCHIVE_TRASH`), logging the entry in `trash.json` there, so it can be put back by hand; the thumbnail is dropped. Two doors: the admin's **archive** tab (every piece by month, newest first, searchable, ✕ with a confirm) and, on the site, `#remove-piece` ("remove from the archive") shown only to the galaxy's owner logged in on that device (`mine`) at a photo or frase (not sets). Telegram's `/delete N` (by index) still works too. Removing on the site hides the piece at once (and moves it to layer 31 so clicks don't hit it) and drops its index cell; `frases.json` and `sets.json` are always fetched with `cache: 'no-cache'` (revalidated), so a removal or a new piece shows on the next visit even without nginx cache headers.

## Describing photos later

Describing from a phone is fiddly, so photos often go up bare. The admin's **archive** tab gives every photo a description field and a date field, saved as you leave them (`POST /api/frases/edit`, `editItem` in `frases.js`, `checkWho`, own root only; green border saved, red failed, the new barrio in its tooltip), and a checkbox "only photos without a description". A photo's link is its file name, so nothing breaks; frases aren't editable (their link is a hash of date and words).

And flying, which Eze liked better: at one of their own photos the owner (`mine`) sees `#describe-piece` ("add a description", blinking while there's none, or "edit the description") above `remove from the archive`; it opens `#describe`, a serif field over the basket (Enter saves through the same `/api/frases/edit`, Esc or flying on cancels), and the words show at once in the meta line (`showMeta`) and the index cell's title.

## Photos and frases with their own date (barrios)

The site makes barrios from the month of `fecha`, so backdating is all it takes. Two doors write `frases.json`, both through `apps/uploader/frases.js` (one writer at a time, atomic rename; new entries get `subida`):
- **Admin → photos tab** (`/admin/#photos`, installable on the phone via `manifest.webmanifest`): pick a batch, each date read from EXIF (green), the file name (`IMG_20190714…`) or the file time (gold, check it), editable, grouped by month as the barrios they'll form. Resized in the browser to 2400px JPEG (orientation applied; HEIC only where the browser decodes it), sent one per request to `POST /api/frases/photo`.
- **Admin → words tab** (`/admin/#words`): write a frase, date optional (today by default), `POST /api/frases/text`; shows the last 8 frases with their links.
- **Telegram bot** (n8n workflow "My workflow 3"): photo and text messages are forwarded raw to `POST /api/frases/telegram` on loopback; the uploader checks the chat id (`TELEGRAM_CHAT`), downloads the photo (`TELEGRAM_TOKEN`) and replies with the barrio and link. A date at the start of the text dates it: `2019-07-14 Misil`, `14/07/2019 · Misil`, `2019-07 …`. A photo sent as a file (uncompressed) keeps its EXIF date. `/list` and `/delete` are still the old n8n SSH nodes (index-based, still valid since entries are appended).

## Galaxies: neighbouring universes (family, invite-only)

ezeangeloni.xyz is Eze's galaxy. Others open with `/?g=<slug>` (`/g/<slug>` also works if nginx ever sends it to index.html). Same engine, same files under their own root: `/galaxies/<slug>-<token>/` (frases.json, images/, images/t/, links.json, links/). The site reads `/galaxies.json` (public registry) first (`galaxyReady`): `BASE` is the data root (empty for Eze's), `galaxyName` its owner; photo paths get `BASE` prepended; sets are Eze's only; the centre card shows the owner's name instead of the eZe logo.

**Getting into a private galaxy is knocking** (Eze's idea, after a visa-link flow proved too fiddly): the site asks `POST /api/frases/doors` with this browser's random `cv-device` id (and, if someone is logged into an admin on this device, that password: then the visitor *is* that galaxy's owner, `who`). Each private galaxy comes back `open` (with its folder), `pending`, `declined` or `closed`. Closed, its panel (and `#locked`, if you arrive at its address) shows a knock form: your name (pre-filled when known: `whoAmI` from `whoami`, or `cv-name`), `knock` → `POST /api/frases/knock`. Pending, it says so and asks the door again every 12 s; the moment the owner says yes it opens by itself with a chime (`opened`: the nebula turns into its spiral in place; at `#locked` the page reloads into the galaxy). The owner decides in their admin's **door** tab (`let in` / `not now`; `turn away` for those already in). A device knocking without a galaxy is let in on that device only; a galaxy owner knocking is let in on every device where they're logged in, and **the two galaxies are connected both ways**. Turning someone away gives the galaxy a new token (its folder is renamed), so a remembered address dies while everyone still welcome gets the new one at the door. Balloon words in someone else's galaxy go to `POST /api/frases/words` (allowed only if you can enter) instead of Eze's n8n/Telegram. Dev proxies `/api` to production too, so knocking works locally against the real galaxies.

**The statement at the Sun.** Flying within 200 of the Sun (visitors every time they arrive, re-armed once they've been more than 260 away, `sunArmed`; a signed-in owner only the first time ever, `cv-sun-seen`; not while voyaging, following or leading), the journey pauses (`sunScene`, treated as moored: no input, no gas spent, the tank still fills): warm light swells (`#sun-glow`), a low chord, the camera steps back and right of the balloon so the balloon and the Sun sit on the left (on a phone the Sun rides high), and `#sun-words` (Eze's platform statement, written with him 2026-11-04, English; sets left out until he records them) appears line by line on the right, paced by length. A fresh push of the stick or the burner flies on (`endSunScene`), and so does pushing on for 1.2 s (Eze arrived holding the stick and felt trapped); landing ends it too.

**Crossing without a cut** (Eze, 2026-11-06: the white flash felt wrong, "everything appearing in its own time"). An open neighbour is drawn with its **real stars** (`attachField`, `fieldData`): `stationsOf` + `layoutOf` (both pure, the same code this page lays itself out with) place its pieces exactly as they'll be once you're there, drawn by `makeStarField(…, neighbour)` (the same instanced star shader, shrunk by `uScale`, at least `uMinPx` on screen and dimmer for it, young ones bigger by `uBoost`); the flat `galaxyCard` stays unseen for clicks (`mat.visible = false`), and closed galaxies keep their blurred card. `enterGalaxy` starts `crossAnim` (4.6 s, `updateCross`): the field grows around its heart to true size while the camera (and the balloon, kept in front) is carried, in the field's own coordinates, to `arrivalPose(R, inward, fly)`, the pose the next page starts from; the galaxy you leave goes out (`crossFade`: pieces, thread, nebula, other fields, and every plain material through `dimScene`/`undimScene`), the interface steps aside (`body.crossing`). The last frame goes to sessionStorage (`cv-shot`, JPEG) and the next page shows it before anything else (inline script, `#handoff`), arrives at the same pose (`arriveFlying`, also `fly: false` from the panel's enter button), draws only its stars for 2 frames, then melts the frame in .45 s (`releaseHandoff`) while the rest comes in (`arriveFade`, 2.8 s; logo and plates after the stars) and the title shows. To keep the frozen last frame short (Eze felt the pause), the leaving page hands over what it already has (`cv-pass`: galaxies.json, the doors, the target's frases and sets, that you were let in past the teaser) and the next page skips those requests (`PASS`): ~1.3 s → ~0.55 s in dev, less built. Arriving flying, the balloon hovers where it came out (`pilot.still`) until you fly. Reduced motion or a neighbour whose stars aren't loaded falls back to a fade through the night (`#warp`, now dark). Dev only: `?doors` opens every private galaxy filled with this archive (`?doors=25`: a young one, from afar only), `cv-dev-hold` in sessionStorage holds the handoff (`window.__release()`) to compare the two frames.

**The Sun and the Tzolk'in.** The Sun sits at the centre of everything (`buildSun`: a warm core and breathing corona, its own beacon and `☉ the Sun` mark), a fixed reference from any galaxy (Eze's sister is called Sol; the Sun is the star, not her). Every galaxy, Eze's too, lies around it by its owner's Tzolk'in kin (`universeAt(kinFor(slug))`): the day sign's direction (East, North, West, South; five signs fanned ±30° across each; north is -z) and the tone (1–13) for distance (`300 + tone*35`). The scene is centred on the galaxy you're in, so neighbours sit at `universeAt(theirs) - universeAt(yours)` and the Sun at `-universeAt(yours)`; twins in the calendar are nudged apart. Birth dates are set in Eze's admin (galaxies tab: his own row and each galaxy's) and stay private on the server; `galaxies.json` only carries `kin` (and `main.kin` for Eze's), computed by `kinOf` (GMT correlation: 21 Dec 2012 = 4 Ajaw, kin 160). No date yet: a stable place from the slug. Eze is kin 241, 7 Imix (East, the first sign); Sol and Lucho are tone 12, West and South. Near the Sun (< 210) the tank fills by itself (full in ~8 s); inside `SUN_HEAT` (105) its heat pushes you out softly, turns you aside if you face it and won't let you push on into it ("too hot" in the HUD), and its two big glows fade as the camera nears so the view isn't flooded (Eze felt trapped: it used to be a hard wall at 70 inside a white-out; the wall stays only as a last edge). `camera.far` is 6000 and `PILOT_R` grows to reach every neighbour and the Sun. The overview stands on the far side from the nearest neighbour or the Sun (`overviewHome`), so you see it beyond this galaxy's heart, and a small galaxy stands back at least 0.3 of that distance (`nearestAway`) so its neighbours fit.

Seen from any galaxy, the others are worlds too (`neighbours()`, `galaxyCard`), slowly turning, where the calendar puts them. One you may enter is drawn with **its own shape** (`loadShapes` fetches its frases (and Eze's sets), `shapeOf` lays its months on the same `spiral()`, every piece a point of light in its colour with a soft halo, sets pink, as a tilted disc), so each is recognisable from afar: Eze's big and dense, a new one a few larger lights (`boost`); its size grows with its archive (`galaxySize`, 0.85–1.7 × 40). A closed one stays a blurred nebula until its door opens, then takes its shape. To find them from anywhere (they're small and far, and the gas nebulae look alike), astronomy's ways: a **pulsar** at each heart (`addBeacon`/`updateBeacons`: a sprite of constant screen size flashing on its own seeded period, warm if you may enter, cold and faint if not), and a **star-chart mark** (`#sky-marks`): a thin ellipse and a catalogue name, `Lucho · CV 2` (CV 1 is Eze's, the rest in the order they were born, `catalogue`); when the galaxy is off screen the mark sits at the screen's edge with an arrow pointing to it. Hidden at a piece, aboard, while choosing, and for the galaxy you're at. **A galaxy's mark is a link** (`goToWorld`): a galaxy you may enter is **sailed to** (`voyage`): the balloon takes off (or keeps flying; a click on an open galaxy while piloting sets sail instead of landing) and steers itself to its heart, climbing or sinking to it, the chase camera behind, then crosses over; if the tank won't last the void plus the crossing it goes by the Sun first and waits there till full (`pilot.auto.sun`); if the Sun lies on the way (it often does: opposite calendar directions put it between two galaxies) it goes round it 190 out, inside its refuelling reach and clear of its heat (it used to fly straight into it and get held there); on the way **the stick looks around** (`lookYaw`/`lookPitch` swing the chase camera round the balloon; let go and it eases back behind) while the course holds, and **the burner takes the helm** back. Planets and closed galaxies are still flown to by the camera with their panel; and since a far galaxy is a few pixels wide, `pickWorld` also takes a click within ~34px of its heart, checked before the balloon and the logo (which used to swallow those clicks as "leave a word"). Same panel as the planets ("Lucho's galaxy", a line about it, `enter …` or, closed, the knock form). Piloting, galaxies aren't moored at (planets are): within `w.size*1.7` the panel shows (`pilot.nearGalaxy`) and you keep flying; **fly into its heart** (`w.size*.42`) and you cross over (● right / E also does); a closed one holds you off at that edge. Crossing is one continuous movement, no flash (see **Crossing without a cut** below) and, if you were flying, leaves `cv-arrive` in sessionStorage (where from, your gas): the next galaxy starts you piloting in front of its heart and its name, on the axis from the galaxy you came from, `arrivalOut()` out (58, close to a young galaxy's name; past a big one's last barrio, `galaxyR + 35`, its heart ahead and far, a little higher), the balloon still, out of the light (`arriveFlying`): Eze wanted to arrive where the name reads, as when you open a galaxy. Coming out of the light, the galaxy's name shows like a chapter title for a few seconds (`#arrival`: "you have arrived at · Lucho’s galaxy", "back where it all began · Eze’s galaxy"), and a **gate nebula** sits beside the arrival point at the edge facing each neighbour (`addGateNebulae`, after `placeWorlds`), so whoever arrives short of gas can fill up in sight. Eze wanted to fly home from Lucho's without a button. While flying, an open galaxy shows no panel (just a HUD line); only a closed one does, for its knock form. **Crossing costs gas**: out past the barrios (`inVoid`: beyond `galaxyR + 30`) the pilot flame burns `VOID_IDLE` (5×) and the burner `VOID_BURN` (2×), and crossing takes `CROSS_COST` (2 of the 11 gallons); without them the heart holds you off ("you need 2 gallons to cross"). You arrive with what's left, never less than one gallon (arriving empty, `goHome` took the helm at once and Eze sat at the edge being carried to the heart; one gallon reaches the gate nebula), and the void (`inVoid`) only starts 20 beyond the arrival point, so a big galaxy's arrival isn't billed at void rates. From another galaxy, Eze's is "where it all began". `PILOT_R` grows so the balloon can reach them.

Server (`apps/uploader/galaxies.js`): private registry `/root/cronovisor-galaxies.json` (slug, name, token, public, scrypt password hash, `requests`, `grants`; env `GALAXIES_JSON`; changes serialized with `locked()`), public `<web root>/galaxies.json` (public ones with their folder, private ones by name only), words in `/root/cronovisor-messages/<slug>.json` (`MESSAGES_DIR`), removed galaxies moved to `/root/cronovisor-galaxies-trash/`, never erased. `checkWho`: Eze's `UPLOAD_PASSWORD` opens his galaxy and everything; a galaxy's password opens only that galaxy (photo, text, links, messages, requests, guests, `whoami`). `ownerOf` identifies a visitor's password without counting a wrong one as an attack. Eze-only: `GET/POST /api/frases/galaxies`, `PATCH /:slug` (public), `POST /:slug/password` (new one, shown once), `DELETE /:slug`. Public, rate-limited: `doors`, `knock`, `words`. Owner: `GET /api/frases/requests` (knocking + guests), `POST /requests/:id` (approve/decline), `DELETE /guests/:id` (turn away + new token). Passwords are four Spanish words and a number, easy to dictate. Private = unlisted, not encrypted. Admin: Eze gets a **galaxies** tab (create → password shown once with the admin and galaxy links; copy link; public/private; new password; remove, typing the slug); someone else logging in with their password gets their name in the title and only photos, words, links, **door** (with the count of knocks) and **messages**. Decided with Eze 2026-11-03: separate neighbouring galaxies, private by default, no Telegram bot for family (admin app only), words to a messages tab, `?g=` URLs, knocking instead of visas. First ones: Lucho (his brother) and Sol.

## Tanu, the whale of the cosmos (in progress, stage A done 2026-11-08)

Eze's idea (`~/Downloads/prompt-1-cuerpo-tanu.md`): Tanu, from the Selk'nam telling (a woman of the ancestors who became a small whale), one being with two forms: the whale, who swims, sings, guides the balloon and reacts to it, and Tanu, a tall conical figure in a black mantle with pale vertical stripes and hundreds of white points; the whale's skin wears the same pattern. Air (the balloon), water (the whale), cosmos. Slow, contemplative, dignified: a spirit of the Hain ceremony of a people who live today, nothing mocking, exotic or frightening. No AI in this phase: she must be alive and **controllable from outside** (the "brain" comes later). Eze dropped the pipe-cleaner light net: for the transformation "our galaxy already is that neural net".

Code in `src/cronovisor/tanu/` (the first part of the Cronovisor outside `index.astro`): `whale.ts` (the body made in code, a humpback: profile `PROFILE`, long knobbed fins, notched serrated flukes; per-vertex `aS` along the body, `aKind`, `aT`, `aSide`), `skin.ts` (the shared skin shader, in the language of Selk'nam body paint after Eze's reference image of 2026-11-08: a washed grey-black body, long white lines head to tail along the flanks drawn by hand, rows of red dots between them, a pale grooved throat, white knobs on the head and along the fins' leading edge, two red bands across the fins, a calm pale eye that blinks; one draw call. The motion is in the vertex shader and bends the body for real (Eze, 2026-11-08: she moved "in one block"): every cross-section turns with a spine (`spineY`: a wave growing past the chest plus the torso rocking on a pivot at the chest; `spineX`: the body bows into a turn), the fins row from their hinge (`uFinRoot`: swept fore and aft a little behind each stroke, the tip lagging the root so they bend like flexible wings; hovering she sculls with them more, `uHover` and her own `finClock`; the outside one lifts in a turn, both tilt like elevators when she climbs or dives, `uPitch`; Eze asked for more fin life 2026-11-09), the fluke tips lag; the pectoral fins were redone 2026-11-09 after Eze's anatomical reference (`fin()` in `whale.ts`: born low behind the mouth, an arm that hangs down, bends at an elbow and sweeps back, a broad flat paddle along the flank with big rounded knobs on the leading edge, white in the paint, and a rounded tip); `tanu.ts` alternates a few strokes with a glide (`glide`, `power`) and beats harder when she speeds up), `trail.ts` (`Dust`: star dust wake and the breath plume, a ring of points on the whale's clock), `tanu.ts` (the controller), `debug.ts` (dev panel). `index.astro`: `buildTanu()` (only Eze's galaxy, not in the teaser), zones from `monthSpots` (every barrio's heart), `gasClouds`, the Sun, the logo, the balloon (`tanuBalloon`: only while piloting); updated in `frame()` with the universe's clock, so a pause or still holds her too.

**Her body** (2026-11-09): the sculpted "Game-ready Humpback Whale" by Allie2k (CC BY 4.0, `public/models/tanu-humpback.glb`, credited in the about sheet, `#credits`), loaded by `model.ts` (`loadWhale`) and turned into the procedural body's convention (length 1, head +z, `aS`/`aKind`/`aT`/`aC`/`aSide` found from its shape: fins beyond the flank between s .26 and .47, flukes past .83), so the paint and the swim work on it unchanged; its normal map gives the sculpture's relief (`relief()` in the skin shader, from derivatives, plus a soft light `lit`; it falls back to the plain normal rather than ever output NaN, since the bloom spreads one NaN pixel into a black frame over the whole screen. That happened 2026-11-09: rebuilding the geometry for the eye caps I copied the UVs as `uv.array`, but the model's attributes are interleaved, so the UVs were garbage; read attributes point by point with `getX`. Measured with `__cv.renderer`: count fully black rendered frames), its colours are ignored; its eyes were open holes (the eyeballs weren't part of the model; Eze saw the inside of the head through them): `loadWhale` finds them as the mesh's open edges and closes each with a cap made of the rim's own points, swelling a little outwards (`aKind` 3, `aC` 1 at its centre), painted as an eye in the skin shader: light, so it reads from afar on the dark head (Eze wanted the blink to show): ivory round an amber-brown iris and a dark pupil, a catchlight, under the bloom threshold; blinking (`uBlink`, a third of a second every 5–14 s) a skin-dark lid comes down from above and lifts. A separate eyeball mesh stood out of the socket or left a gap, so it was dropped. The socket itself is almond-shaped (the eye shows that shape; a round pale lid ring I drew made it look round, so it went); the paint gives way to a dark patch round it (`uEyeR`), and breathing is kept to the chest so the head and its eyes stay still; its outstretched fins are let down from their hinge (`uFinRest` −.72), `uFlukeS` moves the fluke pitch. She stays hidden until it loads and her shaders are compiled in the background (`prepare` → `renderer.compileAsync` on a stand-in mesh sharing her material; appearing used to stall the page twice ~0.1 s right after load, which Eze saw as flicker); if it can't, the procedural `whale.ts` body swims instead (Eze had found my procedural fins unlike a humpback's, even redone). Behaviour: `idle` swims CatmullRom paths to random places in the galaxy (22 long, cruise 6.5/s, a stroke every ~3 s, banking into turns; Eze found 4/s "hiperlento"). **Moving like a heavy body** (Eze, 2026-11-09: rising to the balloon she "turned, then moved the whole body", abruptly): the turn rate builds up and dies down (`turnRate`, at most .5 rad/s), heading and slope turn separately (a turn right round never swings through straight up), the slope is limited as an angle (`MAX_PITCH` ~24°) before she turns to it, her body's velocity (`vel`) eases and may lead her heading towards where she means to go (so she rises while pitching up), and pitching bows the spine too (`uPitch` in `spineY`), as turning bows it sideways. Curious, her spot is always beside the basket at its height (never under or over it); while she's on screen within 160 (`tanuNear`) `frameBudget` keeps 60 fps so her swim stays smooth; `curious` (switched off 2026-11-09 by Eze's wish for a freer swim: `CURIOUS = false` in `tanu.ts`; the code stays) when the flown balloon comes within 48 (not again for 20 s after giving up): she glides to a spot 21 off the basket, brakes there and faces it, follows slowly (≤4.5/s) if it moves off, gives up past 135. Breathes star dust every ~half minute. Against flashes over the whole screen (Eze, 2026-11-09): a dust grain's size on screen is capped (36 px) and it fades right at the lens, and on her own she keeps clear of the camera (`viewer`: wander targets ≥90 from it; within 45 she turns away, `dodgeAt`); her light eye stays under the bloom threshold. API (`Tanu`): `swimTo(zoneId)` ('logo', 'sun' (stops 150 out, clear of the heat), 'YYYY-MM', 'gas-N', 'balloon'), `lookAt('balloon' | zone)`, `sing(emotion)`, `blowConstellation(label)`, `transform(form)`, `setMood(emotion)`; each returns a promise when done, one at a time through a queue; while one runs her own whims wait. `sing`/`blow`/`transform` are placeholders until stages B–D. **Finding her**: a coral `Tanu` mark in the sky (`tanuMark`, `.sky-mark.tanu`, placed by `placeMark` like the galaxies', an arrow at the screen's edge when she's off screen, hidden within 75 of the camera); clicking it (`goToTanu`), flying, she swims to the balloon (faster from far: up to 14/s); otherwise the camera flies to her and rides along (`tanuFollow`, orbit still works) until something else takes the camera (a flight, a piece, a world, taking off). `buildWorlds` now removes only the worlds' own marks, so the Sun's, Xibalbá's and Tanu's survive it. Dev: `?tanu` opens the panel (buttons for each action, "ride along" camera) and `window.__tanu`.

**The sentinel** (Eze, 2026-11-09: she guards the galaxy and takes you through time). Flying, bump into her (`updateTanuGuide`: the envelope's centre within her body's capsule, `tanu.touches`; or call her with her name in the sky and she offers once beside you) and the balloon is pushed softly off, she turns to you (`attend`) and `#tanu-ask` opens beside her (camera as when moored): "which years?", up to five stretches of years cut so each holds about the same share of the archive (`tanuRanges`), then that stretch's years or "the whole stretch". Stick / W S / left thumb choose, ● right / E / `go` goes, ▲ / Q / `back` goes back or says not now, the burner or Esc closes. Choosing starts `startTrip`: one leg per year (`Leg` in `tanu.ts`: through the previous year's barrios on to the first barrio of the next, from whichever end is nearer, heights flattened so the balloon keeps up), `tanu.guide(legs)` at `GUIDE` 13/s. The balloon is **towed** (`trip.auto`, `tow` in `updatePilot`: 28 behind her and 10 to the side, no gas spent, the stick looks around); the burner takes the helm and you follow her yourself (`follow Tanu` in the HUD), and she **waits** whenever you fall behind (`WAIT_FAR` 62, turning to look back; on again within `WAIT_NEAR` 40). Entering each year she stops and **waits as long as you like** (`hold` legs, `tanu.atStop`; Eze, 2026-11-09: look at that year's photos, then tell her to go on): she turns to the balloon, breathes out a big plume (`signal`), calls (`tanuCall`: two sliding synthesised moans in an echo, a first sketch of stage B) and the year shows in `#arrival` ("Tanu brought you to · 2014"); the balloon stops beside her, looking a little past her so she isn't hidden behind it. At the stop the stick flies you round the barrio (towing lets go), E pauses to choose photos as usual, and she breathes now and then so she's easy to find; **go on, Tanu** (`goOnTanu`: ▲ word / T or G / touch `go on` / the coral `#tanu-go` button, also from an open photo, which flies you out with the burners) sets her off again and tows you along. At the end she stays beside you up to 40 s (`stay`); move 34 away and bump her again for other years. Landing, running out of gas, an expedition or sailing to a galaxy ends the journey (`endTrip` → `tanu.cancel()`). Dev: `__cv.openAsk()`, `__cv.startTrip(['2019'], '2019')`, `__cv.ranges()`.

Next: B, the song (synthesised in Web Audio, no samples for now, by emotion: calm, curious, joyful, nostalgic) and spatial sound (PannerNode by distance to the balloon); C, `guide` (the balloon follows her wake, like an expedition) and `blow` (a small constellation); D, Tanu herself and the transformation through the galaxy's own net of light.

## The dragon (2026-11-24)

The oriental dragon designed for a restaurant client's table projection (`~/Desktop/dev/dragon-mesa`, a standalone 2D
canvas prototype, in profile), flying free in Eze's galaxy besides Tanu, **in 3D** (his choice: a free-flying creature
like Tanu; told the concerns, a client's design shown before the restaurant opens and a festive Chinese dragon beside
Tanu, and he went ahead; first a 2D billboard, then rebuilt in 3D the same day). `src/cronovisor/dragon/dragon3d.ts`,
made in code from primitives with the 2D design's proportions, parts and festive palette:
- **Body:** a tube (`N` 90 rings × `M` 14 sides, rebuilt each frame) along the head's own history of positions, sampled
  by distance (`hist`, `columna`), with the 2D anatomy (`perfil`) and a wave running head to tail, sideways and up-down.
  Its skin is a shader (`PIEL_*`: crescent scales, a light stripe on the back, yellow belly with plates; `aS` along,
  `aA` around, 0 the back, .5 the belly). Red flame fins on the back, a fan of flame at the tail.
- **Legs:** each grows from a muscle mass, the shoulder or the haunch (`hombro`: an ellipsoid along the body, on its side
  and bulging a little below, so the leg melts into the body; Eze found the bare cylinder sticking out unnatural), the arm
  born inside it, thick and tapering; rounded elbow/knee (`codo`). Arm and forearm (tapered cylinders, elbow/knee by two-bone IK in the body's forward/up plane), a hand, five
  toes with talons and a spur, flame tufts at the elbows; flight pose with a slight paddle and, every ~13 s, the reach
  for the pearl.
- **Head:** skull, snout, yellow bulbous nose with nostrils, cheeks, two eyes (white, iris, pupil, glint) with yellow
  brows, open jaw on a hinge with teeth, a tongue, two horns that curl with a forward tine (tubes), a mane of flame cards
  in a ring round the nape, a beard, whiskers (tubes rebuilt every third frame). The pearl in flames ahead.
- **No lights in the scene:** every material lights itself (`LUZ_COMUN`: a warm key light from above left, a cool fill
  from below, Blinn-Phong specular per material (`pintura(color, rim, doble, brillo, dureza)`: talons and horns polished,
  eyes glassy, tongue wet), a rim), bright enough to project on wood, under the bloom. The skin has relief: scales as
  domes and belly plates as ridges, by derivative bump mapping (`relieve`, no tangents).
- **Life** (2026-11-24): the body banks into the path's turns (`roll`, from the curvature before the wave, smoothed along
  the body and in time), the chest breathes, the pearl weaves ahead and the head follows it (35 % toward it, the neck
  rules), the eyes blink (`ojos`, kept out of the merge), the whiskers trail with inertia (the tip lags most).
- **A sculpted head, not ellipsoids** (2026-11-25; Eze: the face was "elongated spheres", the joins weak): the head and
  the jaw are each one continuous surface lofted from cross-sections (`esculpir(Seccion[])`: superellipses along x with
  centre, width, top/bottom height, squareness, and features: dorsal `cresta`, brow arches `ceja`, cheekbones `pomulo`;
  Catmull-Rom between sections, ends capped). The nape starts at the neck's own thickness (scaled by the style's
  `grosor`, so the ryū's slimmer neck flows in too) and the neck widens into it (`perfil`); the snout narrows and widens
  again at the nose; the mouth line is flat. Eyes, brows (seated on the brow arch), nostrils, teeth, horns and whiskers
  are still separate pieces; the ox ears were dropped (they sank into the new skin). A golden **ruff** (`crin` cards from
  the cheeks and the jaw angle, swept back over the neck) hides the head–neck join, as in Eze's reference.
  **The join itself is skinned** (Eze still saw the cut: a rigid head on a curving neck met it at an angle):
  `doblarNuca()` bends the back of the head's skin with the neck every frame: each vertex behind the eyes is also placed
  on the spine at its distance behind the head (that point's frame and banking), blended with its rigid place (fully at
  the nape, where the last section *is* the neck ring at that point: same centre, same thickness, a hair inside; not at
  all at the eyes). The head skin is kept out of `fusionar` (`userData.vivo`) for that; normals recomputed each frame.
  **What finally made the join seamless** (found with Eze's paused screenshots, space on /dragon/, and by measuring):
  (1) the head and jaw wear the body's own skin shader (`conPiel`: `aS` = distance behind the neck front in body lengths,
  `aA` the same turn as the tube, `aV` how much belly, fading towards the snout), so the scales run on from the neck
  without a change of pattern; (2) the head skin starts far back on the neck (`NUCA` -1.6), born *inside* it (×0.9 of
  `rCuello`) and coming out very gradually (×0.985, 1.03, 1.06, 1.11 by -0.5, then the skull): it used to swell 25-40 %
  in a short stretch, and that "shoulder" was the edge; (3) the neck tube tucks in gradually along the whole stretch
  where the head skin grows (`dentro` in `dibujarCuerpo`, by where each ring falls in head units), not in one step, so
  the two surfaces only ever meet at a grazing angle (checked on the most bent necks of a pass, mane hidden); (4) the cheek ruff roots are staggered on the cheek, not in one row.
  **The mane is not a collar** (Eze spotted it: the ring of flame cards radiating round the nape at one point drew a hard
  line behind the head, the "cut"): its cards now rise along the nape and the top of the neck, staggered backwards over
  the top and upper sides (golden-ratio spread), lying back along the back and waving. Every mane and ruff strand is two crossed
  cards (`cruz`: seen edge-on a single card became a line and the hair seemed to vanish as the dragon moved), and they
  ride the bent neck (`crinSobreCuello` through `alCuello`, the same point mapping as the head skin), so the ones over
  the neck never sink into it when it bends. And they draw after everything solid (`renderOrder` 2 on the flame instanced meshes, 3 on the
  pearl's halo and sparks): the whole dragon is transparent (to fade), three.js sorts that pass by mesh distance, and as
  the neck moved the body sometimes drew after the flames (which don't write depth) and wiped out the hair in front of
  it. Measured on /dragon/ by counting mane pixels per frame: 1 frame in 5 lost >15 % of the mane; after, nothing beyond
  the noise of redrawing the same frame (~3 %).
- **The face** (2026-11-25, Eze: the mouth flat and too round; cartoon brows): `esculpir` also takes `labio` (the upper
  lip bulging over the jaw on the lower side of the snout) and `labioSup` (the lower lip on the jaw's upper side); the
  head has strong cheekbones behind and below the eye (`pomulo` up to .1) and a hollow between them and the snout
  (negative `pomulo`); the jaw has jowls at the hinge. Eyes: a yellow upper lid covering nearly the top half (it blinks
  with the eye), and `cejaArco`, a thick arched brow tube hugging the eye, thick at the front, tapering back to a
  raised tip (smaller and lower for the ryū).
- **Horns are deer antlers** (Eze didn't like the uniform tubes with a hook): `tuboAfinado` (a tube tapering along a curve,
  closed at the tip), swept back and out along the mane and the flight, three tines rising forward, a rough ring at the
  base, warm polished gold.
- **Neck into head** (Eze: the head sat on the neck like a ball): `perfil` no longer thins right before the head, it widens
  into it; a nape and a throat (head pieces behind and below the skull) blend the skull into the neck.
- **A Chinese dragon's head, not a dog's** (Eze found it dog-like): low flat forehead with ridges, long flat snout
  widening at the tip, lion nostrils (two raised openings looking up, no ball), big bulging eyes under heavy angled brows,
  ox ears laid back, flame fins on the cheeks, a long mouth full of teeth with fangs; scales on the head and legs too
  (`pintura(..., escamas)`: crescent domes from object-space position, with relief); talons curved into hooks (the cone
  bent, oriented so the hook points down).
- **Shape** (2026-11-24): flames are curved tongues (the card bent back along its length and cupped across, so they don't
  vanish edge-on), the mane three layers (red, orange, light); the head has bony brow ridges, an upper eyelid over each eye
  (the look), a ridge along the snout, rimmed nostrils, fangs above and below, a chin. The pearl glows (`halo`, a pulsing
  additive sprite) and sheds fire sparks backwards (`chispas`, Points whose age comes from the clock: no state, so loops
  and frame-by-frame videos stay exact). **Performance:** the head's static parts are merged per material (`fusionar`), and flames, toes and talons are
  `InstancedMesh`es fed from empty `Object3D`s hung where they belong (`pieza`); measured: ~0.5 ms CPU, and no change
  in frame rate with it on screen. The lit shader handles `USE_INSTANCING`.
- **Its endless round** (`newRoute`; Eze, 2026-11-25: it shouldn't vanish; it travels oldest to newest and the balloon
  can follow it, no leash): ~8 s after load it fades in once outside the oldest barrio and never leaves: it flies through
  the barrios in date order (`spots()` sorted by month), from the tip of the spiral to the newest near the centre, at
  12/s (the balloon's top is 22, so it can be followed; a round takes ~7 min). A sustained flight, not a roller coaster
  (Eze found passing each heart at its own height abrupt): the hearts are smoothed (Gaussian over ±3 months for x/z,
  ±14 for height, so it's nearly level), a point at most every 45; at the newest it carries on and sweeps round the
  outside of the galaxy in a wide arc turning the way it was turning (never doubling back, a gentle rise of 18), and
  comes in again from outside the oldest (measured: steepest 20°, sharpest turn ~9°/unit); each round joins the last without a cut (`next`, the body keeps its own trail). An
  amber `the dragon` mark in the sky (`dragonMark`, `placeMark`, hidden within 60) shows where it is; it's a guide, not
  a link. On the universe's clock; fades with `calm` at a piece and with the galaxy crossings; `onScreen` keeps the frame
  budget at 60. Eze's galaxy only, not in the teaser, not with reduced motion (`buildDragon`, from `buildTanu`).
- Dev: `window.__dragon` (`.wait = 0` sends it out now; `.spine`, `.T` to ride along). Testing it, a joystick left
  connected kept taking the balloon up: `navigator.getGamepads = () => []` in the tab.

**The winged dragon** (2026-12-04; Eze: "add the dragon to my universe, besides Tanu and the other dragon", in 3D, with
the flat dragon's "dragon" wings and the "bermellón y oro" palette): a second `Dragon` in `index.astro` (`dragonAlado`,
its own amber-red `the winged dragon` mark, dev `window.__dragonAlado`), the same `DragonCuerpo` ('chino') built with a
palette and wings: `new DragonCuerpo(estilo, paleta, alas)`. Palettes are `PALETAS3D` (`festiva`, the blue one, still
the default everywhere, and `bermellon`: vermilion body, gold belly, snout, flames and eyes; the colours that were
hard-coded, flame textures, far legs, antlers, are in the palette now; `C` is set at construction). The wings
(`dibujarAlas`, built in the constructor when `alas`): per side an arm from the back over the shoulders (f .2) out,
forward and up to the wrist, four finger bones fanning back, a membrane rebuilt each frame (5 panels × 5 rings × 9
points, fan from the wrist: tips, then the flank further back (f ~.38), then the shoulder) with scalloped edges curving
towards the wrist and a slight billow, alternating lighter/darker panels dark at the wrist to gold at the edge
(`ALA_VERT`/`ALA_FRAG`, vertex colours lit by `LUZ_COMUN`, two-sided), a wrist knob and a thumb claw; a slow beat
(~4 s), the hand lagging the arm. Same round as the blue one, half a lap behind (`desfase` .5, the body laid along the
route behind the head) and 14 higher (`alto`). Measured close up filling the screen: ~6 ms CPU a frame, the same as the
blue one close up. The table page's 3D dragons (1, 2, 5) are unchanged.
Then (Eze: "it should be faithful to the one we designed; now it looks like the first dragon") the `seis` mode,
`new DragonCuerpo('chino', PALETAS3D.seis, true, true)`, the flat 6 brought to 3D: its flames are textures drawn with
the 2D `llama` of estilo.ts itself (`texturaLlama2D`: the same shapes, near-black shadow and one-sided cream rim),
cut out with `alphaTest` and writing depth so hundreds overlap without sorting; the **coat** (`manto`,
`dibujarManto`): regular flame scales lying back on the back and down the flanks, rows every 3 rings (7 / 6 / 4 round
the body), placed just over the skin along the chord to the body further back (as `atrasDe` in 2D), tips lifting a
little over the root of the row behind; **flank strands**, free flames out and back (two layers every 3 rings each side,
longer at the shoulders, shorter towards the tail); a wide **tail** fan of 9 free flames with gold ribbons; no dorsal
fins; mane, beard and pearl flames from the same 2D textures; a dark **outline** (`contorno`, inverted hull, only on the
body tube, the head and jaw skin and the legs: on the thin antlers it swallowed them); gold reptile eyes with a slit
pupil; gold whiskers; deep red skin, legs and head. Seen from above it reads as the 6; from the side less so (the 6 was
designed from above). Then the head and smaller wings (Eze: "the head now, and the wings a bit smaller"): in `seis` the
sculpted head takes the width of the flat dragon's new head (`SIL6`/`anchoSeis`: `cabezaNueva`'s silhouette from above
mapped onto the 3D head's length, ×.9; the height unchanged, so it's wide and flat: broad cheeks, a waist in the
muzzle, a wide round lion's nose), the jaw, mouth and teeth widened to match (`ANCHO6`), nostrils further apart,
whiskers starting wider; the eyes are the 2D reptile eye: an amber almond (no lid) with a dark slit across and a glint,
set out on the wide skull and turned up and outwards so they read from above, blinking; the tube brows are replaced by
two thin flame brows on the outer edge of each eye; the cheek ruff is a fan of four flames framing the face. Wings
`SP` L*.37 (was .5). Still the 3D antlers (three tines, gold) and the body's scale pattern on the head. ~4–7 ms CPU a
frame close up.
**Two styles, one palette** (2026-11-25, for the restaurant, first described as Japanese / Korean / Southeast Asian fusion (it turned out to be Japanese fusion, Eze 2026-11-27); Eze kept the
colours): `new DragonCuerpo('chino' | 'japones')`, parameters in `ESTILOS`. The Chinese long (default, and the one in the
galaxy): five claws and a spur, deer antlers, sturdy head. The Japanese ryū: three claws (the legend of the dragon losing
claws as it travelled from China: four in Korea, three in Japan), a slimmer body (`grosor` .8) with a longer, wider wave,
finer legs, a long slender snout with small nostrils, long thin antlers swept back with one tine, a mane flowing back
like water, long whiskers, the pearl further ahead. **Seen from above** (`'cenital'`, option **5** on `/dragon/`, 2026-11-26; Eze, after the Paris restaurant's
effect): the Chinese dragon, wider side to side (`ancho` 1.55: the tube is an ellipse, and the neck mapping `alCuello`,
the head group's z scale and the whiskers widen by the same factor, so the head–neck join stays seamless), bigger legs
splayed out to the sides (`abiertas`: the leg's IK "up" turned outwards round the spine, so the feet fall sideways and
read from above). Reworked the same day (Eze: the zigzag was mechanical, the skin texture didn't work from above;
"act as a motion designer"): the head draws one wide, lazy S across the table (two slow sines, no crests) and stays
serene, while what snakes is the body: one long side-to-side wave (`ondaL` .85) growing slowly from the neck
(`ondaDesde` .55), almost nothing up and down (`ondaV`), the pearl barely weaving (`vaiven`); the pace surges ±6 % with
the strokes (`impulso`, whole cycles per pass so the loop stays seamless). Measured per frame: head turns ≤ 19°/s, the
tail swings ±35° every ~3 s. Bigger scales (`esc` 72×12; 150×22 from above was bubble-wrap noise), and in every style
the scale pattern fades where a scale gets only a few pixels wide (`fwidth`, no shimmer). The dorsal flames lie back flat
along the spine as a crest, and the tail fan lies in the back's plane, so both open up seen from above.
On the table page `montarVista(true)`: the camera straight above, the dragon ~0.78 of the table long. The other styles
have `ancho` 1, `abiertas` 0 (unchanged).
**The flat dragon** (option **6** on `/dragon/`, `src/cronovisor/dragon/dragon2d.ts`, `DragonPlano`; 2026-11-26, after
Eze's video of Miss Ko's table in Paris: "not 3D, flat like this"): a graphic drawing in Canvas 2D seen from above, in
the same palette: thick cream outlines (`C.borde`) that read when projected, a big head (`H` .14 of the body: skull and
widening snout as one silhouette, ring eyes that blink, yellow brows and nostrils, deer antlers, long whiskers, cheek
flames), a blue body with broad yellow crescent bands, four tapered clawed limbs drawn first, under the fur of flames (Eze: as in Miss Ko, the legs go under the fur, not over it), long enough that the hands and claws come out beyond it, and above all wavy flame strands
coming off both flanks, the nape (the mane) and the tail: that's what makes it wide. The strands were redone after Eze's
second screenshot ("more irregular, look at the wings"): `llama` gives each strand its own character from a hash of its
`fase` (stable frame to frame): wave count, sway, thickness, a small curl at the tip; one in five is a long ribbon that
waves several times. Even thickness almost to a rounded tip, swaying more than their own width, flowing back; separated
by a near-black shadow, not a cream outline; the cream is only a light rim on one side, cut before the tip, and not on
every strand (less white). The wings (Eze: "bigger, open"): over the shoulders and chest (`ala`, a bump round f .26) the strands are up to
twice as long, denser, and open out sideways (`abre` up to ~.9), breathing open and closed slowly with a wave running
back; the S of the flight is flatter here (±.22 of the half height) so the open wings stay on the table. The legs swim:
same frequency as the body wave, diagonal pairs, each stroke a quick reach forward with the hand opening (40 %) and a
slow pull back with it closing (60 %), the forearm lagging so the hand trails in the pull. Then (Eze: "too much noise", "seen from above the torso can't be bare"): the back is covered by a coat of
calm flames lying back (rows every 4 rings, 2–3 per row by width, overlapping like scales from the tail forwards,
`regular`, thin shadow), the flanks have fewer and steadier strands (one every 3 rings, little variation, ribbons 1 in
10), the nape 6 strands; the blue body shows only at its edges. The coat and the flank strands point along the chord to the body further back
(`atrasDe`), not the local tangent: the tangent turns with the body wave at every ring, and a long stiff strand along it
swept side to side fast and jerkily (Eze saw it mid-back); their own sway is slow (coat 1.6 rad/s, flanks 2.8). The hands
are claws: four short thick fingers (one a thumb turned back) each with a big hooked talon, a filled crescent, cream
with a dark shadow, fanning open on the reach and curling shut on the pull. A strand's character is seeded from its `fase` and `lado` only, never its length or width: the chest
breathes, so a seed with the coat's length in it changed every frame and 51 of 190 strands, from the head to the hind
legs, changed shape every frame (Eze: "too fast, out of flow"; measured by wrapping `llama` and comparing two frames;
now 0). `__mesa.plano` exposes the instance for such checks. Then (Eze: "same coverage, fewer elements"; "the wings must stand apart"; smaller claws): the
flank fur is one strand every 5 rings, wider; the coat rows every 6 rings, 1–2 wider strands; the wings are their own
piece (first, from each shoulder, a fan of seven big flame feathers in orange and gold (the fur is red), roots spread
along the shoulder at the body's edge, open and swept back (~7° to ~70° from the side), curving towards the tail,
flapping slowly (the fan opens and closes, back feathers more, each a little after the one before), drawn over the
coat). Finally (Eze's photo of felt dragon wings: "fewer elements", "be a dragonologist") membrane wings, bat or
wyvern style: per side an arm bone (shoulder to wrist, the leading edge with a cream rim), four long fingers fanning
back from the wrist, one membrane stretched between them (gold to orange radial gradient) with a scalloped trailing
edge (each stretch between tips curves towards the wrist) returning to the body behind the shoulder; bones dark red;
the wings open and fold a little and sweep slowly. Drawn under the fur and the coat (right after the legs), roots inside the body, so the fur hides where they join. Then the same silhouette filled with scales instead of a smooth membrane (Eze: "size and shape perfect, but in the
style of the scales"): the outline clips, a dark red ground fills any gap, and four rows of flame scales run along ten
rays from the shoulder to the edge (wrist, finger tips and between them), outer rows first so the inner ones cover
their roots, like the coat; no bones; dark outline and the cream rim on the leading edge. Finally the silhouette went too (Eze: "remove that wing shape, scales only, not so many"): nothing clips or
fills; five rays from the shoulder (to the wrist and each finger tip, the same flapping skeleton) and three rows of larger
scales on each, the outer row reaching the old edge, so the size and overall shape stay with 15 scales a wing. The hand claws are small (fingers ~.13, talons ~.19 of the flame
scale). The legs are deep red (`C.pata`, #9c2216) with orange scale arcs and the flames' dark outline, not the body's blue (Eze: the light blue didn't match); then the head too (a gradient from that deep red at the nape to the bright red at the snout, orange ridges, golden eyes with a dark pupil, the cream rim kept so it stays the focus) and the body under the coat, so no blue is left. The eyes, seen from above (Eze: they didn't read; they were two white googly discs outside the skull): an almond set into the side of the skull, tilted back and out, nearly all amber iris (radial gradient) with a slit pupil and a glint, a dark socket shadow, and a thick bony brow (dark red with a gold crest line) hugging it from outside to a point behind; the blink closes the almond across. Then the whole head was redone with the body's elements (Eze: it had no relation to the body; gold brows on red
looked like the Spanish flag; "like a biologist of the age of dragons"): a reptile's wedge skull in deep red covered
with scutes (rows of small calm flame scales lying back, clipped by the silhouette, front rows over the roots of the
ones behind, like the coat), a row of bigger ones on the snout ridge, supraorbital crests of three scale spines over
each eye (drawn before the skull so their roots hide under it), keratin horns swept back (dark at the base to light at
the tip, with growth rings), raised nostrils with a dark slit, long orange barbels, the flame cheek fins; a thin very dark red
edge (the thick black outline didn't suit it) and a cream rim only along the snout, as on the flames. The head is 1.25× bigger than before (`H` = .175 of the body, Eze: in proportion to the body with its wings). The mane fans at most ~40° from straight back (it used to reach 90° and read as spikes); the
pearl's flames are `regular`. The pearl ahead. Same flight as the 3D top view
(one lazy S, the body snaking, ±6 % surge). Stateless: `draw(ctx, u, t)` from the pass position and the clock, so the
loop and the frame-by-frame video are exact; the table is empty at both ends of the pass. Its own canvas `#plano`
(`body.modo-plano` hides the WebGL one; G records it; its hiding rule must out-weigh `#stage canvas`, hence
`#stage #plano`: before 2026-12-06 it never hid, and after a flat variant its last frame stayed frozen over the 3D
ones, which seemed not to load). ~0.5 ms a frame.
**The /dragon/ interface, redone** (2026-12-06, Eze: keep only 6 and 3; the `diseño` button among the numbers was bad
UX): a bottom bar (`#barra`) with only **Dragón** (6) and **Caras** (3), a `?` for the keys (`#ayuda`, instead of the
long help line over everything), `▶ presentar` (interface out + fullscreen; leaving fullscreen brings it back), and
the pause state. The design is part of the flat dragon: a panel fixed on the right (`#color`), always open with a flat
variant, in tabs **Colores** (the proposals; the nine colours by hand folded in a `details`) · **Alas** · **Cabeza**
(the last tab remembered, `dragon-pestana`), and at its foot the view (en movimiento / entero, E) and «copiar enlace»;
C or `plegar` folds it (`panel-cerrado`; a `diseño ‹` button in the bar opens it again). The stage leaves the top and
bottom bars and the panel free (`body:not(.clean)`); H or presentar give it the whole screen. Without `?estilo` it
opens the flat dragon. 1, 2, 5, 7 and 8 are off the bar and the keyboard but still open by address, from the archive
on /leo/ (then the bar shows "Archivo · …"). `mesa-usb.mjs` hides the new interface and sets `clean`.
**Colour configurator** (2026-12-04, Eze: to show the client other colour possibilities for the 6): on /dragon/ with a
flat dragon (6, 7, 8), the `color` button or C opens `#color`: ten proposals (`PRESETS` in
`src/cronovisor/dragon/paletas.ts`: fuego (the original, exact), brasas, bermellón y oro, oro imperial, laca negra y oro,
sakura, jade, porcelana azul, tinta, sobre papel; deliberately outside the fire rule, for exploring) and nine colours by
hand (`CLAVES`: llamas, llamas oscuras, llamas claras, piel, luz, ojos y oro, filo de luz, perla, fondo); the rest is
derived (`derivar`: iris, horn base, head edge, pearl halo, claws, the bands under the coat). It mutates `C` live (the
drawing reads it every frame; the colours that used to be hard-coded in `dragon2d.ts`/`ojoReptil` now live in `C`:
`irisLuz`, `irisOsc`, `cuernoBase`, `filoCabeza`, `perla`, `haloLuz`, `haloFuego`). It stays in the URL (`?paleta=jade`,
or the nine hex without # joined by `-`), so `copiar enlace` sends the client that dragon; `al azar` builds one from a
random hue. While it's open the stage shrinks to the left of the panel (nothing hidden behind it). The `color` button sits in `#estilos`, so the variant buttons are `#estilos button[data-e]` (taking every button, the colour button called `elegir(undefined)`, which left the flat dragon frozen: Eze saw it stop). The original measured against the previous code: max difference 3/255 (the halo's outer edge).
`PALETA=jade ESTILO=6 node tools/video/mesa-usb.mjs` records it.
**A new head** (2026-12-04, Eze: "the eyes' shape is fine, not their size; the head, prettier"): `cabezaNueva` in
`dragon2d.ts`, the default for every flat dragon (`cabezaForma: 'nueva' | 'antes'`, `ojos` scales the eyes: 1.35 new,
1 the old size). A Chinese dragon's head from above: wide cheeks, a gentle waist in the muzzle, a round lion nose with
spiral nostrils, fewer and bigger scales shrinking towards the snout, a soft light between the eyes, a collar of flames
over the nape hiding the join with the neck, two thin flame brows, deer antlers with two tines, cheek mane, whiskers
ending in a curl. The muzzle (Eze: no corners, and bigger): longer and wider, the nose a quarter ellipse of dense points (tip at 1.32, half-width .33), the scale rows fading under a soft round pad (radial gradient to transparent: an outlined circle read as a clown's nose); the pearl 0.15 further ahead. Then no cream rim along the muzzle (Eze: it looked like a sticker; the dark edge, as on the rest of the head) and wider cheekbones to go with the bigger muzzle (half-width .53, the cheek mane following). The old one stays in the code as `'antes'` but is no longer offered (Eze, 2026-12-06: not needed): /dragon/'s Cabeza tab has only the eye slider, and a saved design or old link with `antes` gets the new head. The colour panel became **Diseño** (button `diseño`, C): head
nueva/antes and an eye slider, in the URL as `?cabeza=antes`, `?ojos=1.6`. First proposal, still being shaped with Eze.
**Wings to choose** (2026-12-04, Eze: the scale wings in rays read as a bird's; then, not convinced by my membrane
either, "let the owner choose"): `alaForma` on `DragonPlano`, a group in the Diseño panel, `?alas=` in the URL:
`escamas` (the default, what the client saw), `dragon` (`alaDragon`: its own skeleton, the arm well out and forward,
four finger bones back from the wrist, four membrane panels in fire colours alternating lighter and darker, faint veins,
scalloped trailing edge, a thumb claw; with the wrist near the body it opened like a fan; then (Eze: the white lines
looked wrong, the profile should be rounder) no light rims at all, and the leading edge one smooth curve from the
shoulder through the wrist to the first tip, the arm and first finger bones following it as tapered tubes with a red
light along their back), `fuego` (long free flames fanning from the shoulder to the same skeleton's points, light inside to dark outside)
and `sin` (the classic Chinese long has none).
**See it whole** (2026-12-04, Eze: "static, and whole: the wings come out cut"; the table is lower than the wingspan):
`ver entero` at the top of the Diseño panel, or E, `?entero=1`. `poseEntera` draws the dragon small off screen at
u .2–.8 (`medir`: alpha bounding box at 1/5 scale) and takes the most centred moment, then scales it to 86 % of the
width / 80 % of the height, no table clip; recomputed when the head, eyes, wings or variant change. Its place is fixed
but it stays alive (flames, wingbeat, the body's wave); space freezes it completely.
**The flat dragon from the deep** (option **7** on `/dragon/`, `new DragonPlano(w, h, undefined, true)`, 2026-11-26;
Eze: "coming up from the bottom", depth while you eat; chose this 2.5D route over rebuilding it in real 3D): the same
drawing, but every spine point has a depth under the glass (`z`, 0 at the glass). It's projected in perspective towards
the table's centre (`k = 1/(1 + z·.55)`: deeper, smaller; every size and outline at that point scaled by `kk[i]`) and
fades into the black abyss (`vis`, gone by z ≈ 3.2, through `globalAlpha` per element). The route (`armarHondo`), redone after Eze found
the turns jerky (measured: the head spun >1000°/s where the old Catmull-Rom route rose almost vertically, so seen from
above it barely moved and its heading jumped; then 3700°/s where the head left the table on the right and the
perspective, as it sank, brought it back as if turning round): what's seen from above is always a wide regular curve, a
spiral (`R0` .62 of the half height, on the left) leaving tangentially into a gentle crossing; the depth is separate,
a smooth function along the way (rises with the spiral, grazes the glass, then sinks no faster than lets it keep
moving outwards on screen: `x·k` must keep growing); it dives right of centre, inside the table. Now the head turns at
most ~87°/s (the spiral itself) with no jerk (max ~130°/s², was ~30,000). Real 3D wouldn't have fixed it by itself:
the route was the problem. Embers (`brasas`) rise from the deep
in perspective, driven by the pass position with whole cycles so the loop is seamless (first vs last frame: mean
difference ~0). Its pass is 26 s (`PERIODO` per option unless `?seg=`). Next, if it works for Eze: more choreographies
(the look: stops by a diner and rises to the glass to look and blink; chasing the pearl).
**The fish** (option **8**, `new DragonPlano(w, h, w*.7, 'pez')`, 20 s; Eze: "like a fish rising to the surface"):
it rises from the deep at the left end, surfaces, runs the length of the screen grazing the glass, and sinks at the
right end. Built differently from 7 so it can't jerk: the route is designed as it LOOKS on screen (a Catmull-Rom curve
in screen units) and the depth separately along it; the position in space comes from undoing the perspective (world =
screen · (1 + .55 z)), so on screen it always follows that curve and only its size and light change. It comes in from beyond the left edge (Eze: not
appearing inside the screen, "from the middle", but from the end opposite to where it leaves): the route starts off
screen at depth 2.4 and rises while it enters (to point 2.7 of the curve), grazes the glass, and sinks from point 4.69
of the curve: from the 4th control point on it is the original route untouched, and the dive is anchored to the same
point of the curve as in the first version (Eze: the ending was perfect, only the beginning was wrong; anchoring the dive
to a percentage of the longer route had moved and steepened it). Then the dive itself (Eze: it didn't look like going
down, it deformed badly, no sense of depth): depth is now darkness, not transparency, in 7 and 8 alike (`envolver`, a
Proxy on the context that takes every colour set towards a faintly blue black by `osc`, gradients by opacity; pure black
at the deepest so no ghost silhouette): the overlapping flames, made transparent, showed through each other and the
dragon came apart; now every piece stays solid and just goes dark, head first while the tail still glows. And the end of
the curve slows and converges on a point, so the whole body goes down through the same spot, like a fish diving. The pass
starts when the pearl and its halo, ahead of the (depth-scaled) head, are about to show at the edge; before the route's
start the body continues backwards along the curve (piled on one point, it spun the head). Measured: the head turns at
most ~14°/s, no jerk; seamless loop. Also in the bar configurator.
A Korean yong (four claws, pearl in the mouth or claw) or a naga
(legless; a religious figure, handle with care) would be further styles; not made yet.

**A model dragon was tried and dropped** (2026-11-25): "Chinese Red Dragon" (Sketchfab, CC BY 4.0), a static sculpture
bent along the same spine in a shader, with its neck articulated on its own. Eze preferred the dragon designed here, so
it was removed before being committed. If ever wanted again: each vertex's place along the body (head 0 → tail 1, from
the main horizontal axis) plus its offsets in that frame, the spine and its frames sent to the shader as a float texture.

**One dragon, two flights** (2026-11-24): `DragonCuerpo` is everything that's drawn; it's told each frame the curve it
lies along (`pose(llenar, t, opacity)`: a function that fills the spine with points every `paso`, head to tail) and does
the rest. `Dragon` (the Cronovisor's) flies routes over the galaxy and fills it from the head's history. The **table**
version for the restaurant client is `src/pages/dragon.astro`, served at **/dragon/** (noindex, unlisted; Eze shows it
to the owner): the same body seen three-quarter (camera 35° up), crossing the table corner to corner (top left to bottom
right on screen) on a fixed curve sampled by arc length, in a seamless loop (it starts when the head and pearl are about
to show and ends once the last of the tail has left the table, computed by projecting points; the camera's matrices
must be updated before that). The camera's frame *is* the table (viewport + scissor), so everything else stays black.
`renderer.outputColorSpace = LinearSRGBColorSpace` to match the Cronovisor's colours (which renders through its
composer); whiskers are rebuilt at once when the head jumps (the loop's restart). Keys O, P, G (MediaRecorder, one pass),
H, F, space to pause (and ← → a frame at a time while paused, for screenshots), and 1 / 2 / 5 / 6 (or the buttons bottom left, hidden with H, or `?estilo=1|2|5|6`) for the Chinese, the Japanese, the Chinese seen from above or the flat one; `?mesa=WxH` cm, `?seg=`. The 2D original stays in `~/Desktop/dev/dragon-mesa`. **The USB video:** `node tools/video/mesa-usb.mjs [out.mp4] [mesa] [seg] [fps]` (`ESTILO=2` for the Japanese, `ESTILO=5` seen from above, `ESTILO=6` the flat one; dev server running) renders exactly one pass frame by frame (two warm-up passes first), 1920×1080 H.264, black at both ends so the projector's loop doesn't show the seam; default `~/Desktop/dragon-mesa-USB.mp4`. `tools/video/dragon-story.mjs` does the Instagram story in the galaxy the same way (the page's clock made manual).

## The bar with a screen (for the restaurant client, 2026-11-26)

`/barra/` (`src/pages/barra.astro`, noindex): a 3D sketch of what the client asked for after the meeting: a long bar
(250 cm) with an LED screen 60 cm wide along the middle, wood on both sides to eat on (35 cm each by default, 130 cm in
all), and one tempered glass over all of it (no joints to clean). Sliders for length, total width and screen width, bar (105) or table (75) height, views (general,
diner, from above), toggles for glass, dragon and place settings; it reads out the wood left per side (red under 30 cm:
a 27 cm plate doesn't fit), the screen's aspect, the glass area and weight (laminated 12 mm, 2.5 kg/m²/mm) and the
covers. The screen shows the flat dragon at the strip's real proportion (`new DragonPlano(w, h, largo)`: the optional
body length, for strips narrower than the table's 2:1). (At first I read 60 cm as the whole width; Eze: 60 is the
screen.) A **pros y contras** sheet (button, key T, or `?tradeoffs`): the one-piece glass (cleaning and protected wood for;
scratches where people eat and replacing the whole ~100 kg piece if it's damaged against, with the three-piece
alternative; laminated safety, fabrication, sealed edge with a drip), the screen under glass (reflections solved by the
lighting design, AR glass as plan B; gap and double image; LED fine pitch vs LCD; heat; service access from below;
cost) and the content. Three heights (Eze: "the chairs will be low; then the table lower too"): bar 105 with 76 stools, table 75 with 46
chairs, low 65 with 40 lounge chairs (`MODOS`); the panel reads the thigh room under the wood and the knee room under
the screen (`BAJO_PANTALLA`, 10 cm of module and box), red under 20 cm; the sheet has a section on it. Wood (Eze: choose types and colours): seven species with an approximate natural matte colour each (`MADERAS`:
light oak, oak, ash, cherry, teak, walnut, wengé; the grain drawn per species with a fixed seed), one for the top and
one for the body, as swatches. Structure: **isla** (default; Eze: "more like an island") a solid central body with a
recessed plinth, the top overhanging all round, the long sides by `voladizo()` (what knees need, 30 bar / 35 table, never
more than the wood), housing the screen's electronics with vents; or **patas**, four legs and a thin box under the
screen. Screen presets (`MODELOS`, from lg.com/es on 2026-11-26): the two LG Ultra Stretch that fit, **88BH7G-B** (2158 × 611
× 85 mm, 3840 × 1080 32:9, 700 nits, 450 W typ., 33.9 kg; the default) and **86BH5F-M** (2158 × 349 × 82 mm, 3840 × 600
58:9, 500 nits, 220 W, 20.5 kg), or "a medida" (the old free width over the whole length). A model fixes the strip to
its outer size, leaves 35 cm of wood a side, fills the strip's two ends with wood (~17 cm on a 250 bar), sizes the image
(outer minus bezels; LG doesn't publish the active area) and lists its specs, with the heat flagged and "face-up: ask LG
(N/D)": neither sheet says it may lie face up. A new screen size rebuilds the canvas texture (`pantallaTex.dispose()`),
or the image came out split. The glass is subtle (Eze: too shiny, the wood's real colour must show): opacity .05, little clearcoat and environment;
the green edge says "glass". Tone mapping `NeutralToneMapping` (ACES washed and shifted the wood) and near-neutral lights.
The wood is computed per pixel with value noise (`texturaMadera`, 2048 × 512, cached per species, map + bumpMap):
growth rings along the board at irregular spacing that changes slowly along it (lines converge and part), a wide
cathedral arch here and there, the latewood band of each ring darker and uneven, fine elongated pores, soft tone
patches. More realistic (Eze: "make the sketch more realistic"): a room (polished microcement floor from noise, dark plaster
walls and ceiling, `scene.environmentIntensity` .35 so the white studio environment doesn't light a dim restaurant);
two linear pendants hung over the wood strips (RectAreaLight, warm; not over the screen, as the pros/cons sheet
advises) plus a high key light for the shadows (2048 map); the screen tints the tableware with its average colour
(`luzPantalla`, a weak PointLight sampled from the canvas every 6 frames); rounded edges on every box (`RoundedBoxGeometry`)
and wood UVs from world position (`aEscala`: 250 × 40 cm per texture, grain along the bar; before, the island's front
had giant grain). GTAO, an MSAA composer, transmission glass and a quality button were tried and removed (Eze: "it all
gets slow; the quality before was more than enough"): plain render with antialias, pixel ratio up to 2, light glass. The screen plays the dragon variants that share the 2D engine (Eze: see each animation on the table): **en la
pantalla** 6 (flat, 16 s pass), 7 (from the deep, 26 s, body a bit shorter, `ph*1.7`, so its spiral has room in a
strip), or off; built for the screen's real proportion (`hacerDragon`, cached per option). 8 (the fish, 20 s) too; in the panel the fish is "desde el fondo (8)" and the default, the spiral "espiral (7)" (Eze looked for the fish under "from the deep"). The screen's width label sits on the end wood, not over the image where the dragon comes in, and a **medidas** button hides all the labels. The 3D variants (1, 2, 5)
and the faces aren't there: they'd need a second render per frame. Japanese fusion (Eze: the restaurant is Japanese fusion; the low chairs didn't convince him; cutlery?): no cutlery but
lacquered chopsticks lying across in front of the diner, tips to the left on a ceramic rest (hashioki); dark stoneware
plates (`gres`, the plate lathe at .82), a soy dish on the right and a low glass on the left, both behind the plate
(`enZ`: depth from the diner's edge); light-oak seats: bar stools with four splayed legs and a foot ring; chairs in a
minimal Japanese style (frame, woven paper-cord seat from a canvas texture, back legs rising to one curved rail; the low
one wider, deeper, lower back). A sketch to discuss, not a fabrication drawing.

## The table project's pages and the style (2026-11-27)

**At `/leo/`** (2026-12-06, Eze: the owner is called Leo; it was `/mesa/`, the table project where it all began):
the pages and thumbnails live under `src/pages/leo/` and `public/leo/`; nginx sends old `/mesa/…` links on to `/leo/…`
with their query. Internal names (the `mesa` cookie, `mesa.js`, `CabeceraMesa`, `MESA_PASSWORD`) stay.
**Behind a password** (2026-12-06, Eze chose "pretty and safe"): `/leo/` (everything under it), `/dragon/` and
`/barra/` are served only with the `mesa` cookie. nginx asks the uploader first (`auth_request` to
`/api/frases/mesa/check`, the block in `apps/uploader/nginx-mesa.conf`, `^~` so the image regex doesn't let /leo/'s
pictures past) and sends anyone without it to **`/entrada/`** (`src/pages/entrada.astro`, public: a small fire drawn
with the style's `llama`, "Pasa, por favor", the password; back to where they were going, `?a=`). `apps/uploader/mesa.js`:
one shared password `MESA_PASSWORD` in .env (Eze's UPLOAD_PASSWORD opens it too), `POST /api/frases/mesa/entrar`
rate-limited like the admin, a 60-day HttpOnly cookie holding its expiry signed with a key made from both passwords
(change either and every session closes; nothing stored). `/caras/` stays public (the galaxy's "Caras" work embeds
it). The bundled JS under `/_astro/` is public as always: the pages and pictures are what's protected.
**`/leo/` is now the progress page for the owner** (2026-12-05, Eze: to send him or show him over Zoom; the grid of
cards was confusing, the dropped table next to what was chosen): one page telling the project top to bottom, everything
live with the tools' own code, drawn only while on screen: a cover with the dragon crossing, **1 · the dragon** (whole or
crossing, with the colour presets and wings as buttons the owner can touch himself; they go through `dragon/diseno.ts`,
so the noren and elements follow, and into the URL as `?dragon=`; a link opens /dragon/ with that design), **2 · the
noren** (six chosen starter compositions, link into the editor), **3 · the faces**, **4 · the elements** (one gallery,
each drawn still at its `FOTO` second, one per frame as it scrolls in; the one under the mouse animates), **5 · next
steps** (a draft, `pasos` at the top of the file, for Eze to correct), and "exploraciones anteriores" small at the end,
the table last. P or `▶ presentar`: one chapter per screen, fullscreen, ← → / space, Esc. The nav bar: Avance | Dragón
plano · Caras · Noren | Elementos · Escenas · Guía de estilo · La mesa. Face images, the faces' cover and the
thumbnails carry a version in their URL (nginx serves images immutable for a year; renumbered faces kept the old photos
in browsers). Before that, the page was the entry to everything for the restaurant (Eze: one page that
reaches all that's done, plus an elements section): cards with thumbnails for the bar simulator, the flat dragon (8, 7,
6), the 3D dragon (5, 1, 2), the faces (3, 4), the style guide and the elements. Thumbnails in
`public/leo/miniaturas/*.jpg` (this ffmpeg has no WebP encoder), shot with Puppeteer from each page (the dragons at a
fixed point of their pass through `__mesa.dibujar`). A shared navigation bar (`src/components/CabeceraMesa.astro`, **Dragón plano · Caras** | Mesa · Simulador · Dragón · Guía de estilo · Elementos · Escenas; the first two are what the client chose on 2026-12-04, the table having fallen through: the flat dragon 6 for their web and the faces for the wall, now the main work; framed and first, also as "Lo elegido" at the top of /leo/; on /dragon/ they switch variant in place through `data-estilo`, without reloading, and `marcarNav` lights the one on screen)
is always in view (Eze: to jump between the modules; its links can't be dragged, `-webkit-user-drag: none` on every link of these pages, and have a 22 px hit area: a click that moved 3 px started a link drag and didn't navigate, Eze's "it shows the link but doesn't go in", measured and fixed 2026-12-06): sticky at the top of the /leo/ pages, fixed at the top of
`/barra/` (its panels moved down to 50 px) and `/dragon/`, where H hides it with the rest of the interface (it's what
goes to the projector) and `tools/video/mesa-usb.mjs` hides it from recordings.

**Light and dark** (Eze, 2026-12-14: "un modo de fondo blanco, intercambiable"): the button at the right end of the
nav bar (`☀ claro` / `☾ oscuro`) switches every project page (/leo/*, /dragon/, /barra/; not /entrada/ or /caras/). Dark
is the default; remembered in `leo-tema`, followed live by other tabs, and `?tema=claro` in a link sets it (then leaves
the address). The interface's colours are tokens by role (`--t-fondo`, `--t-titulo`, `--t-linea`, `--t-oro-texto`…),
both sets defined in `CabeceraMesa.astro` (`:root[data-tema='claro']`): in these pages never write an interface colour by
hand, use a token. Gold as a fill stays #e8b04a with dark text on it; gold text and lines get darker on white. The
pieces keep their own background (they're the work, not the interface), except /leo/'s cover, where in light the dragon
crosses the page's white (`sinFondo`).

**The style** (`src/cronovisor/dragon/estilo.ts`): the flat dragon's graphic rules extracted as code, the base for
designing the elements (Eze chose designing them here in code over Claude Design, so they're born animatable in the
same engine): the palette (`C`, `PALETA` with each colour's role), `SOMBRA`, the flame `llama()` (the base shape, its
character from its seed), the reptile eye `ojoReptil()`, depth as darkness (`Hondura`, `escalaHondura`, `luzHondura`),
and the rules in words at the top. `DragonPlano` uses it; the refactor changed nothing on screen (6, 7, 8 compared pixel
for pixel: 0 difference). **`/leo/estilo/`** draws the guide live with that same code: the rules, the palette, free
flames / ribbons / regular ones, outline and light, a scale surface, the eye blinking, the same piece at five depths.

**The elements** (`src/cronovisor/elementos/index.ts`, `ELEMENTOS`): each element has an id, a name, a line, and a
stateless `dibujar(ctx, w, h, t)`, drawn with the style; **`/leo/elementos/`** is a menu on the left (by group) and the chosen one large
on the right with its description and planned movement, where its animation will play (only the chosen one is drawn;
`#id` in the URL opens one, ↑ ↓ / j k walk the menu; Eze, 2026-11-27). An **animado / estático** switch (E; remembered in
localStorage): static draws each element at its best second, `FOTO` in `elementos/index.ts` (the ensō written, the bowl
repaired, the neon lit, the fireworks open; 0 when absent). To add one: a file in that folder exporting its `Elemento`, added to `ELEMENTOS`; then a thumbnail.
Elements are 2D and static for now (Eze: design first); each keeps its planned movement, Eze's own description, in
`animacion` (shown as "movimiento previsto"), and may have a `grupo` (the page groups them).
- **Noren** (`noren.ts`, group "Noren · cortinas de entrada", first in the menu; Eze, 2026-12-04: the owner more or
  less has his visual element, the noren). Dyed cloth panels on a bamboo rod, split into panels, the design crossing
  the slits; the restaurant's warm light behind, showing through the slits and under the hem. The flat noren is
  painted once per size (`diseno`, cached: dyed gradient, faint vertical grain, the sleeve with its seam, the emblem,
  a little wear); only the breeze moves them (Eze, 2026-12-04: he disliked "someone walks in", the middle panels parting; removed, `entra` kept off in the platform). **Made realistic** the same day (Eze: it looked flat, "no sé cómo describirla"): each panel has real folds, a depth `z` across its width (`pliegue`: two waves plus a gathered sleeve, deeper towards the hem, drifting slowly, deepened by gusts), lit by a lamp front-left (diffuse from the fold's normal plus occlusion in the valleys), computed at 48 × 40 (`SX`, `SY`) and stretched over the panel; the panel is then drawn in cells (18 columns × H/6 rows), each column of cloth as wide on screen as its slope leaves it (cos of the angle), rescaled so every row keeps the panel's full width (Eze: narrowing with the folds, the bottom "lost its real width" and breathed), plus the breeze per row. Then a touch subtler (Eze, 2026-12-04): the breeze a third less (hem sway max ~83 → ~56 px per 1000 of height), the folds shallower and drifting slower, and the slits between panels narrower (`RENDIJA` .007 of the width, was .012). The cloth (`diseno`): uneven hand dye (soft blotches), the emblem slightly bled into it, stitched hems at the bottom and down each panel's sides, a fine weave and slubs (kept faint: stronger it read as a grid). The bamboo rod (`vara`) is drawn first so the sleeves hide it and it shows between panels and at the cut ends (round cylinder light, grain, nodes, iron hooks with rings). 60 fps on /leo/noren/ and /leo/elementos/ in headless Chrome; ~16–20 ms a frame at 960×640 when timed alone. Dragon-style dark shadow round each panel, a light rim on one side
  only. The dyed emblem is light by noren tradition (an exception like the Daruma's face). **Noren · 龍** (ryū, dragon:
  four deep red panels, the kanji in cream across them, a cream line at the hem; every `CICLO` 12 s someone walks in:
  the middle panels part, the light shows, they fall back swaying) and **Noren · emblema** (two black panels, a gold mon
  split by the slit: a mitsudomoe of fire, three commas whose tails taper like flames; flames from `llama` read as a
  propeller). The restaurant's name isn't known: if the owner wants his name or mon on the cloth, change `emblema`.
- **Dragón** (`dragon.ts`, group "Dragón", second in the menu; Eze, 2026-12-04: "the dragon as an element for the
  noren"): the flat dragon's 2D variants as elements, so they can be layered like any other (the fire palette, the new
  head, scale wings, as /dragon/ by default): **entero** (the 6, whole and still in place but alive: the most centred
  moment of its pass, measured once per size by drawing it small off screen, scaled to fit with margin, like "ver
  entero"), **de paso** (6, 14 s, crossing side to side as on /dragon/ but with the body shortened by the factor "entero" needed, so it's seen whole as it crosses a wide frame; Eze wanted it crossing in the noren, not still), **desde el fondo** (7, 26 s), **el pez** (8, 20 s). One `DragonPlano` per size and
  variant. **They wear the design left on /dragon/** (Eze, 2026-12-04: "I set up the dragon in its simulator, wings,
  colours… and the noren takes it"): `src/cronovisor/dragon/diseno.ts` keeps it (palette id or nine hex, head, eyes,
  wings; localStorage `dragon-diseno`, text `paleta~cabeza~ojos~alas`). /dragon/ saves it on every change and, opened
  without design parameters, restores it; the dragon elements read it and follow live (`storage` event) if /dragon/ is
  open in another tab. The colours go into `C` only while the dragon draws (`conPaleta`, then restored), so every other
  element keeps the style's palette; the head and wings are set on each instance (`aplicarForma`), and what's measured
  for "entero" and the crossing size is keyed by them. The noren editor puts it in its link (`&dragon=`, which wins over
  the saved one on load) when the composition has a dragon, and the dragon layer's panel says which design it wears with
  a link to change it on /dragon/. Two starter compositions in the noren editor use them (El dragón en el noren, El dragón tras el noren).
- **Caras** (`caras.ts`, group "Caras"; Eze, 2026-12-04: "the faces projected on the curtain too"): the morphing faces
  of /caras/ as an element, **Caras · se transforman** (36 s loop). The morph itself moved to
  `src/cronovisor/caras/morph.ts` (`cargarCaras`, one shared load; `Morph`: `medir`, `preparar(t ms)`, then draw
  `escenaMezcla`), used by /caras/ too (checked pixel for pixel against the old page: plain, ?cosmos, ?mascara=0, 0
  difference). The element renders with one off-screen WebGLRenderer (transparent, premultiplied) and pastes it with
  drawImage, so around the face is see-through and with `sinFondo` only the face lands on the cloth. Until the images
  load it draws black; `listo()` (optional on `Elemento`) tells the noren library's thumbnails to wait. Two starters in
  the noren editor: **Rostros en la tela** (black cloth, 3 panels: the slits fall beside the face; with 2 they cut the
  nose) and **Rostros tras el noren** (smaller and lower, `s` .7 `y` .64, so the noren doesn't hide the eyes). 60 fps.
- **Geisha** (`geisha.ts`, group "Geisha"; Eze, 2026-12-06, after a photo of a noren printed with a Japanese woman in
  engraving / tattoo style): an illustration made by Eze with Gemini from our own prompt (not a real person, not a copy
  of that noren's design: modern ukiyo-e / tattoo art, red, cream and black, no text so the kanji can be ours),
  vectorised by parts with `tools/geisha/preparar.py` (source `tools/geisha/geisha.jpg`, ×2, quantised to five inks,
  connected components: the biggest is the figure, the branch is the second plus the pieces near it, small loose ones
  are petals; each part traced ink by ink with potrace) into `public/leo/geisha/geisha.json` (~1 MB, under /leo/, so
  behind the project password). **Animated**: the branch sways from where it enters on the left, the 16 loose petals
  (and two copies of each, starting from the branch) fall in a loop turning and flipping, she blinks (a skin-coloured
  lid comes down the eye's shape, measured by hand in `OJOS`; one blink every 6.1 s, a double one every third). The
  figure and the branch are painted once per size and only copied (~0.1 ms a frame); petals are sprites. Anchored to
  the bottom edge (the figure is cut at the chest). **Geisha · en profundidad** (`geisha-honda`, Eze asked
  for her in 3D and chose the layered diorama, which keeps the engraving, over a relief or a full 3D model): the camera
  drifts in a 24 s loop and each layer shifts by its depth (`corre(z)`: background and shadows at 1.7, she at 1, the
  branch in front at .72, petals spread from .38 to 1.9: far ones smaller and fading into the red, near ones big and
  blurred, pre-blurred sprites); she and the branch cast soft shadows on the background (light from upper left), which
  is what sells the depth. The camera only moves right of and below its rest: the branch enters from the left and top
  edges, and moving the other way would show where it ends. ~0.1 ms a frame. **Her rhythm** (Eze asked for more than the
  blink; he chose these, both versions): she breathes (`aliento`, ~4.7 s, the figure widened and raised a hair from the
  bottom edge); the two strings of hanging flowers on her comb sway from it (`colgante`, separated by the script inside
  `COLGANTES`, their hole in the figure filled with the nearest ink, so the swing stays ≤ ~.065 rad or the fill shows);
  an irregular blink (one at a random moment of every 4.3 s, about one in four double; measured: 34 in 2 min, 1.3–9.8 s
  apart); a wink with her left eye every 37 s (`guino`, slower, no blink near it); and every ~28 s a gust (`rafaga`,
  ~5 s) shakes the branch, swings the ornaments and tears off 26 petals that fly right and fall (`deRafaga`).
  `momentos` exports the timings for tests. **Herself moving** (Eze: "those animate what's around her; what about the
  lips, the kimono?"; he asked for all of them, switchable): `geishaMalla.ts` draws her figure through a WebGL mesh
  (10 px cells, one shared off-screen canvas pasted with drawImage; falls back to the plain figure without WebGL or if
  the program won't link: a uniform shared by both shaders must have the same precision, or the figure came out blank),
  each vertex moved by where it is in the original image (zones measured by hand): the head tilts on the neck (pivot
  720, 450; a slow sway and, with the wink, towards it; the ornaments and lids turn with it), the mouth corners lift
  (a half smile with the wink, a light smile every 45 s), the kimono's cloth ripples (more in a gust); and in colour
  only, a silk sheen crossing the kimono diagonally (lightens the dark cloth only) and a gold ring opening from the
  tattooed chrysanthemum every 19 s. `opciones` switches each animation, `ahora` fires one at a given clock second.
  /leo/geisha/ has a panel on the right (`#anim`, three groups, gold switches, ▸ shows one now, todas/ninguna, C or
  `plegar` folds it; remembered in localStorage `geisha-animaciones`, `geisha-panel`); elsewhere all are on. **A noren behind her** (Eze: "to see how it looks", always switchable; then "configurable: colours, shapes,
  movement", and NOREN, which looks like it'll be the restaurant's name): `norenCfg` (`norenGeisha.ts`: `NorenCfg`,
  `PRESETS`, `telaDe` builds the noren engine's `Tela` from it), hung across the whole frame from its top (placed in the
  frame, not the image, or a tall frame left an empty band above) down to `largo` of her height; in the diorama at
  z 1.3, so her shadow falls on it. The panel's first block: a switch, then colour presets (red and cream, indigo
  aizome, black and gold, raw and vermilion, ochre and black, garnet and gold) and two colour pickers (cloth, dye); what's
  dyed (the name: 暖簾 / のれん with «NOREN» small under it, or NOREN alone; 龍; the mon recoloured; nothing) and where
  (right or left panel, vertical as on many noren; top; centre; then `x`/`y` shift it from there, fractions of the noren, reset when another place is chosen) and its size (`tam`, the dyed letters, 龍 or the mon, 30–160 % of what fills the panel; `tamLat`, «NOREN» under the Japanese, 0–300 %, 0 hides it; with NOREN alone `tam` sizes it); panels 2–5, length, slit; breeze and how much a gust
  adds; the cloth. Off by default and everywhere else; remembered in `geisha-noren` (JSON), `copiar enlace` puts it in
  the address (`?noren=`, base64url JSON; the old `ryu`/`mon`/`liso` still read).
  **Real cloth for every noren** (Eze: "the cloth must be really real; a real fabric texture?"): Poly Haven's CC0 "Stretch
  Poplin" (cotton, the default) and "Rough Linen", turned by `tools/telas/preparar.py` into grey weave maps centred on
  128 (`public/leo/telas/algodon.jpg`, `lino.jpg`, ~0.4 MB each: the photo's grain plus its normal map lit from the upper
  left), applied by `tejer` in `noren.ts` over the dyed cloth: soft-light, plus multiply with the gaps and screen with
  the threads (soft-light alone barely showed on the light dye: the letters looked like stickers). One tile is ~29 cm of
  cloth for a ~150 cm noren. `Tela.tejido` ('algodon' default, 'lino', 'ninguno' = the old drawn weave, also used until
  the image loads; the design cache is keyed by whether it has); `Tela.rendija` overrides `RENDIJA`. Pending: a relief from a depth map if the diorama convinces. Her own page, **`/leo/geisha/`** (Eze:
  "a section that says GEISHA, so the owner sees her big like the faces, the dragon and the noren"): full screen like
  /dragon/, the project bar on top (Geisha is the fourth highlighted item), below only **En profundidad · Plana** (Eze took the note, pause
  and present buttons out; keys 1 / 2, space pause, F fullscreen, H hides the interface; `?v=plana`); and chapter **4 · La geisha** on /leo/ (the elements are 5, the steps
  6; she's left out of the elements gallery there, like the dragon and the faces). Starters
  **La geisha** / **La geisha en profundidad** in the noren editor (red cloth, 3 panels: the slits fall beside her face). She wears an off-shoulder
  kimono. **Without the neckline** (Eze, 2026-12-14: "una versión sin tanto escote"): `geishaJuban.ts` draws the crossed
  under-garment every kimono has (juban: cream edge, red collar, seigaiha cloth, engraved hatching) over the figure,
  between the two lapels, in image coordinates, on the same canvas, so the mesh and shadows take it along; face,
  shoulders and tattoo untouched. Chosen in /leo/geisha/ (Versión: original / sin escote; `vestir`), remembered in
  `geisha-vestido` and followed everywhere she appears in that browser; `?vestido=discreta` in the address wins. The
  original is the default. A fully closed kimono (shoulders covered, so no tattoo) isn't made.
- **Kong · neón** (`kong.ts`, page **`/leo/kong/`**, Eze, 2026-12-14): the restaurant is called **KONG** (El Born, 2027;
  *noren* is only its N), and its brand book (SoléStudio, `~/Downloads/Kong_IdentidadVisual.pdf`, two logo proposals, not
  decided then; palette AKA #D11D1E, SUMI #000000, GOHAN #F4F0E5, DAIDAI #E16622, ANZU #F59D4A) has a samurai that is
  another face turned 180°. Here it's a neon sign that **draws itself**: `tools/kong/preparar.py` (needs scikit-image in a
  venv) turns the book's vectors (`tools/kong/*.svg`) into centre lines traced as long strokes → `public/leo/kong/kong.json`;
  the element blows each tube end to end with a spark at its tip, it stutters and stays lit with «DRINK SAKE» (a
  wink was tried and dropped: Eze didn't like it), then Leo's dragon crosses **behind** the sign and as it passes the samurai turns 180° in its ring: the other face, «STAY
  KONG», power cut; stateless, 27 s. `kong-1` and `kong-2`, one per proposal; `kong-dragon`, the dragon
  alone (18 s). The neon dragon (`kongDragon.ts`) is the same `DragonPlano` drawn through a Proxy of the context: each
  fill erases what's under it and strokes its outline as a tube coloured by its palette role, so it follows the design
  left on /dragon/ (head, eyes, wings; not its colours). Painted in two phases, the light on the wall (plaster texture
  over it, `pared`) and then the tubes; what's fully drawn is cached as sprites (`sello`): 60 fps. Keys 1 / 2 / 3, R, space, ← →, F, H; `?v=2`, `?t=9`. The drawings are SoléStudio's: permission to animate them
  pending. The geisha's noren still says NOREN.
- **Kong · arroz** (`kongArroz.ts`, same page `/leo/kong/`, keys 4 / 5, C: red or black ground, `?fondo=negro`; Eze,
  2026-12-14: the owner's own idea, rice grains forming the restaurant's name; the G of KONG is gohan, their cream is
  "the white of rice", "No rice, no sushi"). Real 3D (instanced grains of Japanese rice, sun with shadows on a
  `ShadowMaterial` floor, so the ground stays the exact brand red), both logos from their vectors
  (`public/leo/kong/logo-1.svg`, `logo-2.svg`): grains are placed by dart throwing on the logo's distance field, the
  edge ones lying along the outline so the letters read crisp. 22 s: they rain and bounce, run to their places, one last
  grain falls in, a slap on the table makes them jump, a breath blows them off. **In neon** (the default on the page,
  `fondo` neon / rojo / negro; Eze found the realistic rice far from the signs' look): the same grains as embers, dark
  with a lit outline (`BRASA`), and the last grain closes the circuit: the light runs from it through the tubes (3D
  tubes of `kong.json`'s logo lines, both logos as outlines) and KONG switches on; the slap cuts the power. Own
  elements `kong-arroz-neon-1/2`. Logo 3 is the book's stacked KO/NG (key 6), for tall formats. **Instagram story:**
  `node tools/video/kong-story.mjs <1|2|3> [neon|rojo|negro] [out.mp4]` (dev server running; frame by frame with motion
  blur; `FOTOS=3,14` only shoots those seconds). It drives the page through `window.__kong` (`lista`,
  `dibujar`, `parar`) and averages sub-frames (14 while the rice falls or blows, 5 otherwise: with 4 the grains left
  ladders of ghosts). In tall frames `poner` stretches the scatter so the rice fills the screen. Delivered 2026-12-14 in
  `~/Desktop/kong-historias/` (logo 1, 1 stacked, 2, and both in a row, 43 s, joined by hand with ffmpeg), neon, silent.
  The faces for a phone: `BASE=http://localhost:4455 node tools/video/caras-story.mjs out.mp4` (1080×1920, 36 s, 5.6 MB). The page caps the canvas at ~1900 px wide (the glow is costly on retina). Stateless (no simulated physics), exact
  loop, 60 fps.
- **KONG en movimiento, para Leo** (`src/pages/leo/presentacion.astro`, **`/leo/presentacion/`**, Eze, 2026-12-15: "un
  link donde aparezcan los logos animados, las caras y los logos"): one scrolling page to send him, **public** (Eze, 2026-12-15: nginx opens
  only `/leo/presentacion/` and the four files it loads, `/leo/kong/kong.json` and `logo-1/2/3.svg`; the rest of /leo/ keeps
  the door), without the project bar and in the brand's own colours (AKA, SUMI, GOHAN, ANZU) instead of the
  theme tokens, on purpose (a presentation of KONG, not a tool). It says plainly that the logos and samurai are
  SoléStudio's design and the animation is Eze's (cover and footer). Top to bottom: the name as a neon sign (logo 1 / 2 /
  KO/NG: `kongNombre1/2/3` in `kong.ts`, `dibujarNombre`, 12 s: blown letter by letter with sparks, stutter, hum, power
  cut; it replaced the still logos on brand colours, which Eze found read as the branding studio's work, not animation),
  the name in rice lighting up in neon (logo 1 / 2 / KO/NG, neon / on red / on black),
  the two samurai in neon **without the dragon** (`kong1Solo`/`kong2Solo` in `kong.ts`: `dibujarKong(…, conDragon =
  false)`; Eze wanted the dragon apart), the neon dragon, **the dragon becoming rice** (`kongDragonArroz.ts`, Leo's idea, 2026-12-15: the neon dragon comes in
  and stops whole in the middle; glowing grains fly in from outside the screen, some settling on the lit pixels of its
  tubes (`Origen`, sampled once per size from the dragon layer), the rest filling the space around it, dimmer (`fuera`;
  Eze: the dragon alone in rice looked bare), while its neon fades slowly (a first version wiped it into grains tail to
  head: too abrupt); the rice dragon holds a moment and its grains run straight to the logo (no scattering first, Eze's
  call), the neon rice choreography (`poner(c, 'neon', origen)` in `kongArroz.ts`), which lights it; ~28 s, logo 1 / 2 /
  KO/NG; on this page every neon dragon wears the fire wings, `neonDragon.alas = 'fuego'`, the ones Eze likes), and the faces. Each piece draws only while on screen and starts
  from 0 every time it scrolls into view (so the neon is seen being blown); `⤢ grande` puts one in fullscreen (hidden
  where element fullscreen doesn't exist, iPhone). Works on a phone (4:5 / 4:3 frames under 720 px). The selectors sit above each animation (Eze: easier to choose). Neon
  faces were tried (edge-detected tubes; the portrait tinted in a neon ring) and dropped by Eze.
- **Wagara** (`wagara.ts`, group "Patrones tradicionales (wagara)"; planned: pulse or change colour to the restaurant's
  music): **Seigaiha** (fans of concentric rings, deep red outside to pale gold inside, rows overlapping like tiles, cream
  rim on the outer ring's upper left; **animated**, the first element to move, 2026-11-27: a broad swell crosses the
  pattern diagonally, lifting the fans a little at its crest and lighting them (each ring takes some of the colour of the
  one inside, `mezcla`), the cream rim growing like foam, and the whole sea drifts sideways; an exact loop, 18 s: the
  swell turns every `OLA` 9 s and the drift moves one module, 2R, every 18 s), **Asanoha** (a triangle grid, each triangle split into three kites, one per
  vertex; the six kites round a vertex form a six-point star, three colours so neighbouring stars differ; **animated**:
  heartbeats born at the centre open in rings, `LATIDO` 4.5 s; as the front passes each star flashes towards pale gold,
  its radii glow, and it moves to the next of the three colours (all on a ring at once, so neighbours never match),
  settling slowly; three beats bring every star back, an exact loop of 13.5 s; the traditional
  lines, sides and centre-to-vertex, in shadow; colouring each third by its side's direction looked like Escher cubes
  instead), **Shippo** (circles on a square grid crossing their four neighbours: orange lenses, red four-point stars,
  deep red inside, a small gold diamond at each centre, cream rim on some circles; **animated**: four gold glints run round each
  ring, alternating direction like a checkerboard and starting at the crossings, so neighbours mirror each other, meet
  at every crossing at once and the light seems to pass from ring to ring; the lenses light up as they meet, the
  diamonds twinkle each in its own time; an exact loop, a quarter turn every `VUELTA` 4 s).
- **Shodō** (`shodo.ts`, group "Caligrafía (shodō) y tinta"; planned: brush strokes that write themselves in the air and
  turn into smoke or golden particles). Black ink wouldn't show on the black table, so it's **ink that burns**: the
  stroke is a reddish black sumi (`SUMI`) with a wet sheen along it, dry-brush gaps (kasure) opening towards the end, an
  ember glow round it and a red edge with an orange rim on one side; the brush lands round (an arc behind the stroke; the
  other way made a notch); and the tip dissolves into golden particles, a frozen moment of the transformation
  (`pincelada(linea, ancho(q), …)`, reusable for any stroke). **Ensō** (the zen circle in one stroke, heavy landing at
  the upper left, thinning, drying before it closes into gold dust); **animated** (`ENSO` 13 s cycle): the brush lands, the circle
  writes itself (slow at the landing, fast round, slow at the lift, an ember at the tip), stays breathing while the tip's
  dust drifts off as gold smoke (`soplo` in `pincelada`), then comes apart from where it began, erased on its own
  canvas with a feathered edge while the ink becomes gold particles that rise and fade; a dark pause, again and **火** (fire, four strokes: two dots, the long
  stroke sweeping down left, the right sweep widening; both sweeps end in gold dust; **animated** (`FUEGO` 14 s): the four strokes write
  themselves in calligraphy's stroke order, `ORDEN`, the brush lifting between them, the kanji stays burning, then comes
  apart in gold dust). Both share `vivos()`: strokes half written with an ember tip, the dust drifting as smoke, and
  the coming apart on their own canvas.
- **Kintsugi** (`kintsugi.ts`, group "Kintsugi · reparar con oro"; planned: a dark ceramic or stone texture that cracks,
  liquid gold flowing through the cracks; "fusion" and luxury). The surface is a warm black (ceramic glaze or grainier
  stone) computed per pixel once per size (`cache`), only copied each frame; the cracks (`grietas`) are near-straight
  runs with sharp kinks and few branches (smooth wandering ones looked like veins or lightning); the gold (`oro`): a dark
  shadow under it, deep gold with a glow, gold, a light rim on one side, small pools where branches start. **Chawan
  reparado** (a black tea bowl from above: rim lip with a cream rim at the upper left, glaze pooling in the well, cracks
  from a blow at the rim) and **Piedra agrietada** (full-screen stone with a gold crack network, a background). **Animated** (`reparar`, `CICLO` 16 s):
  whole, then it breaks (dark cracks run fast from the blow, a flash where it hits; each `Grieta` knows its `inicio`,
  how far from the blow it's born, so cracks and gold run in order), the liquid gold flows slowly along every crack
  with a lit drop at each front (a branch fills when the gold reaches where it's born: `oro(…, hasta)`), once repaired
  a glint runs along the gold seams, then it fades to dark and comes back whole (`telon`).
- **Neo-Tokio** (`neon.ts`, group "Neo-Tokio · carteles de neón"; planned: neon flicker). Warm neon, not the usual pink
  and cyan (the dragon's rule is fire): red, orange and gold tubes with a near-white hot core (`neon()`: halo, glass,
  core, each a glowing stroke), the Japanese text as hollow tube letters (`strokeText` of each glyph's outline), on a
  dark board with a metal edge and screws, a glow on the wall, and the Spanish word under it so diners understand.
  **融合** (yūgō, "fusión", a vertical street sign), **味** (aji, "sabor", a big kanji in a neon ring like a ramen shop),
  **ようこそ** (yōkoso, "bienvenidos", a horizontal sign underlined in red). **Animated** (`brillo`, stateless, `CICLO` 22 s):
  the sign starts dark (the unlit glass tubes show) and each tube lights in turn with a starting neon's stutter, then
  hums, now and then a tube stutters for an instant, each sign has one loose tube (`flojo`) that stutters more and
  sometimes sits at half light; at the end the power cuts, one last flash, and again. Each kana of ようこそ is its own
  tube, lighting left to right; the wall glow follows the tubes. The Japanese font is the system's
  (Hiragino, Yu Gothic, Noto): if the table's player has none, serve Noto Sans JP from our own server.
- **Daruma** (`daruma.ts`, group "Daruma"; planned: rolling or winking, for livelier moments). Red by tradition, so it
  sits in the palette: an egg-shaped body with the dark shadow round it, a red radial shading and a cream rim at the upper
  left; gold dragon flames rising from the bottom and sweeping out on both sides (`llama`, free ones; regular ones
  stacked looked like corn); the face in a warm bone tone (the one exception to "cream only as a rim": a Daruma's face
  is light) with its traditional gold border, crane eyebrows, turtle beard, small nose and mouth; 福 (fuku, fortune) in
  gold on the belly (system Japanese serif font). **Daruma · el deseo** (front, one eye painted, the other blank: the
  wish made) and **Daruma · guiño** (tilted mid-roll, winking). **Animated**: the deseo (`DESEO` 16 s): a self-righting
  okiagari rocking gently; the second eye gets painted (the ink sweeps round like a brush, `pinta`), the wish come
  true; it shakes with joy, a damped wobble, among gold sparkles (`destellos`); fades and returns with one eye. The
  guiño (`GUINO` 12 s): rolls in from the left (turning on its centre, `rueda`, angle = distance / radius, slowing),
  rights itself with a damped wobble, winks with a little hop, rolls off to the right accelerating.
- **Torii** (`torii.ts`, group "Torii"; planned: floating on water with moving reflections, or an "infinite tunnel" the
  camera moves through). `torii()` draws a myōjin torii from the front: vermilion (our red) pillars leaning in a little,
  with shade on one side and a cream rim on the other, black nemaki bases, the nuki crossbeam sticking out, the gakuzuka
  with its tablet, the red shimaki, and the black curved kasagi with raised ends (black by tradition, but outlined in
  deep red with a warm rim along its top: plain black with a dark shadow vanished against the night and the gate looked
  roofless). **Torii sobre el agua** (dark water under a low gold moon with its trail; the gate's reflection flipped
  below the horizon in many thin strips shifted by the ripples, gentler near the horizon; the gate kept small enough for
  the whole reflection, beams included, to fit) and **Túnel de torii** (gates one behind another towards a vanishing
  point like Fushimi Inari, smaller and darker with distance through `Hondura`, the dragon's depth rule, over a path). **Animated**:
  on the water (`AGUA` 24 s) the ripples run through the reflection, the moon's trail shimmers, and paper lanterns (tōrō
  nagashi) drift across with their reflections; the gate's layer is drawn once per size. The tunnel walks forward
  endlessly (`PASO` 2.6 s per gate: the nearest passes over the camera, a new one is born in the dark at the back, the
  path's joints come towards you, the view sways a little like walking; exact loop after one step).
- **Sensu y wagasa** (`sensu.ts`, group "Abanicos (sensu) y sombrillas (wagasa)"; planned: opening and closing in sync,
  revealing geometric patterns). What they reveal are the wagara already designed (drawn once into their own canvas,
  `patron()`, and clipped into the paper), so the elements speak to each other. `sensu()`: the paper an annular sector
  folded into facets alternating light and shade, dark lacquer ribs under it, the two thick outer guards over it with a
  light rim, a gold edge, a gold rivet. **Sensu · abanico abierto** (seigaiha), **Wagasa · desde abajo** (the paper
  umbrella from below: gores alternating light and shade, the asanoha drawn large (small, its lines plus the ribs were
  noise), light through the paper, ribs, the coloured thread rings round the hub) and **Coreografía de abanicos** (five
  fans in a row, each more open than the last: the synchronised opening frozen, revealing the three wagara). **Animated**
  (`abierto()`: closed, opening with a small bounce like a flick of the wrist, open, closing evenly): the sensu opens,
  fans itself (swaying round its pivot) and closes (`SENSU` 10 s); the wagasa opens from a small slack circle, turns
  slowly as in a dance (ten gores exactly, so the loop doesn't jump) and closes (`WAGASA` 13 s); the row opens in a
  wave left to right, sways in sync, closes in a wave (`FILA` 12 s).
- **Chōchin** (`chochin.ts`, group "Linternas de papel (chōchin)"; planned: hanging and swaying gently, a warm light
  that lights the rest of the scene). `chochin()`: a cord and gold hook, a barrel of red paper lit from inside (gold at
  the centre to red and deep red at the edge, with an outer glow), shade on the right, the kanji in slightly transparent
  ink, bamboo ribs as arcs following the barrel, black lacquer caps with a warm rim, a cream rim on one side, a tassel;
  `halo()` the warm light on what's around (drawn first). **Chōchin · 祭** (matsuri, festival) and **Hilera de faroles**
  (lanterns on a sagging cord, each caught at another point of its sway: 酒 sake, 食 food, 宴 banquet; their light adds
  up over the scene). **Animated**: each lantern swings gently from its hook (a pendulum with a smaller sway on top, as
  a breeze pushes it), the candle inside flickers (`vela`: a few oscillations, now and then a brief dip as the flame
  leans; `fuego` lights or dims the paper) and the halo follows the lantern and its flame; on the row the breeze passes
  left to right, each lantern a little after the last, the cord's sag breathing.
- **Monte Fuji** (`fuji.ts`, group "Monte Fuji"; planned: clouds passing over the summit, lighting changes). Flat
  minimalist shapes: the mountain with concave slopes (height rising with q^1.8: gentle at the base, steep near the
  top; the first try bulged out), a flat notched summit, a snow cap with a jagged lower edge (tongues down the gullies)
  and gully lines, a light rim on the left slope; two small ukiyo-e clouds (bands with round ends, a dark outline and a
  light rim), one across the summit. Three lights in the fire palette (`Luz`): **amanecer** (deep red to peach sky, a big
  low sun behind the right slope, snow in a fiery pink), **noche estrellada** (near-black sky, warm stars, a crescent
  moon clipped with an even-odd path (a dark disc showed over the glow), dim snow, moon-rimmed clouds), **eclipse** (a
  black disc over the summit with a gold corona, rays and a diamond-ring glint, the mountain in silhouette). **Animated** (`CICLO` 30 s): the clouds drift past the summit and come back in (an
  exact loop); dawn: the sun rises behind the slope, a dark curtain at the cycle's ends; night: the stars twinkle and a
  shooting star crosses once; eclipse: the moon crosses the sun to totality (the corona and its rays fade in and turn
  slowly, the mountain dims, a diamond-ring flash just before and after) and uncovers it.
- **Bambú** (`bambu.ts`, group "Bambú"; planned: swaying in the wind, light beams through the leaves; freshness and
  elegance). Bamboo is green but the rule is fire, no greens: warm key (told Eze; green would be an exception to the
  palette if he wants it). `tallo()`: a round cane (light on one side, shade on the other) with nodes (a dark ring and a
  light line above); `ramo()`: a thin arching twig with leaves alternating along it, drooping a little (fanned from one
  point they looked like palm fronds); `haces()`: diagonal light beams added with "lighter". **Bosque de bambú al
  atardecer** (three layers of canes, the far ones thinner and darker through `Hondura`, leaves in silhouette with an
  orange rim, golden beams between the layers) and **Bambú dorado** (golden bamboo, Phyllostachys aurea, which exists:
  amber canes, reddish-gold leaf sprays with a light rim, dappled light). **Animated** (the wind, `rafaga`: gusts crossing left to right over a slow sway, stateless):
  canes bend from the ground up (the offset grows with the square of the height, `enTallo`; near canes move more, and
  the sprays stay on their cane), twigs nod and every leaf flutters at its own rate, the beams breathe and the dappled
  spots drift and pulse; up close the thick canes barely sway and the leaves do the moving.
- **Sakura y momiji** (`sakura.ts`, group "Sakura y momiji"; planned: petals falling gently in the wind, for
  transitions between animations or depth in the background). Momiji is the fire palette itself; sakura is pink, in the
  peach "fire pink" of the Fuji dawn. `momiji()`: a seven-lobed Japanese maple leaf (the shadow of all lobes first, then
  the fill, so the outline is only outside), stem, veins, a light rim; `petalo()`: an oval petal with a small notch (a
  deep one made it a heart), darker at the base, a light rim; both turned and tilted (scaled by the cosine of the
  tilt). Depth like the dragon (`caida`: smaller and darker far away through `Hondura`). Hundreds of pieces, so each
  piece's picture is drawn once per size (`enCache`) and only copied each frame. **Momiji cayendo** (background depth),
  **Sakura cayendo**, **Cortina de transición** (a wide dense diagonal band of both crossing the screen, thinning
  outside it: the moment of a transition between animations; **animated**: every piece is painted once as a sprite, `figura`, by
  type, colour and one of `NIVELES` darkness levels, then only copied, turned, shrunk by depth and squashed by the
  cosine of its tumble, so it turns from face to edge; they fall, near ones faster (parallax), the wind carrying them
  sideways in waves; the curtain's band sweeps across the screen perpendicular to itself, from lower right to upper
  left, in `CORTINA` 9 s with an empty pause).
- **La gran ola** (`ola.ts`, group "La gran ola"; planned: the water's movement with stylised foam, hypnotic on LED;
  Eze suggested gold, turquoise or neon: turquoise clashes with the rule, gold and warm neon fit). An own wave in
  Hokusai's style (his, of 1831, is public domain): the shape in normalised coordinates (`LOMO` the back rising from the
  lower left to the crest, `LABIO` the lip curling forward into a hook, `FRENTE` the face), Catmull-Rom. **La gran ola
  dorada**: bands parallel to the back in deep reds and gold, the hollow under the lip as a soft dark cavity with a few
  curved bands (a rectangle shading first showed hard edges), the crest foam as Hokusai's "claws" made with the dragon's
  `llama` in cream and gold (almost the same shape), gold spray, a smaller wave behind, a little Fuji far away. **Animated** (`RESPIRA` 7 s): the wave breathes
  (`marea`: the crest rises and the lip curls further, as if about to break, then relaxes), the bands run up its face
  towards the crest (each keeps its colour as it moves), the foam claws sway (the `llama` moves on its own) and the
  drops leap from the lip in arcs and fall; the small wave behind breathes at another time. **La gran
  ola en neón**: the same wave only in warm neon tube lines (open at the bottom: closed it looked like a mound), gold
  curls along the crest.
- **Maneki-neko** (`neko.ts`, group "Maneki-neko"; planned: waving gently; a pop/urban take). One silhouette
  (`formas`: sitting, front, a paw raised well clear of the head, collar with bell, koban coin) in two styles. **Negro y
  oro**: the cat in deep black against a warm halo, only a few glowing gold strokes (all outlines stroked first and the
  black filled over them, so there's one outer outline; stroked after, they crossed inside), and the dragon's reptile
  eyes (`ojoReptil`), gold and slit, perfect on a cat. **Streetwear**: a pop sticker, flat reds, thick outline, the
  sticker's offset shadow in gold, happy closed eyes, blush, the chest printed with shippo, 福 on the koban, gold
  four-point sparkles around. **Animated**: the raised arm beckons, turning from the shoulder (`saludo`: down quickly, back
  slowly, a pause up; the path is built already rotated, so stroke and fill match); the black-and-gold one blinks its
  reptile eyes and a light runs round its gold outline (a moving dash); the streetwear one sways with each wave and its
  sparkles pulse.
- **Kitsune** (`kitsune.ts`, group "Kitsune"; planned: a mask with neon details or a fox in spirit fire, "fusion").
  **Máscara de kitsune · neón**: the traditional mask in a warm bone tone (light faces are the exception, like the
  Daruma), red ear insides, red flame marks over the eyes and on the forehead, red whiskers, slanted dark eyes, and warm
  neon tubes on the outline (red) and the marks (gold, orange). **Kyūbi**: the sitting fox with the dragon's reptile
  eyes and nine tails fanned behind, each a big dragon `llama` (fox tails and our flames are nearly the same shape: the
  fox and the dragon of one lineage), with kitsunebi around. Kitsunebi is usually blue; the rule is fire, so here a pale
  gold, almost white ghost fire with a glow (blue would be an exception to ask Eze about). **Animated**: the mask floats (bobs and tilts), each
  neon tube breathes at its own time, a light runs round its outline, and every `MASCARA` 11 s the spirit lights up
  behind the eye slits (a gold glow that grows and fades, the neon rising with it); the kyūbi's nine tails sway in a
  wave and ripple like flames, it blinks, and the kitsunebi circle slowly round their places and flicker.
- **Tsuru** (`tsuru.ts`, group "Grullas (tsuru)"; planned: flying in slow motion over a giant red sun or among
  stylised clouds). The red-crowned crane (white body in a warm bone tone, black neck and secondaries, red crown) seen
  from below with wings spread, like the emblems (in profile with the wings up it read as a sail): `grulla()` with open
  primaries as fingers, the black secondaries as a scalloped band on the trailing edge, a deep red rim so the black
  doesn't vanish at night, `u` shortening the span for the wingbeat pose; flocks in depth through `Hondura`.
  **Grullas sobre el sol rojo** (a giant red sun with thin cloud bands) and **Grullas entre nubes** (gold curl clouds,
  `kumo`, one in front so the cranes fly between them). **Animated** (slow motion): every crane flaps slowly at its own
  phase (the span shortens up and down, `u` = cosine of the beat, flattened so they glide between beats) and flies
  towards its heading, near ones faster, wrapping round the frame; the cloud bands over the sun and the gold clouds
  drift the other way, the front cloud faster.
- **Koi** (`koi.ts`, group "Peces koi"; planned: relaxing loops, swimming in a circle as the yin-yang, trails of
  shining water or sumi-e ink). Koi are already in the palette: kohaku (bone white, red patches), ogon (gold), showa
  (black with small red and white patches). `koi()` draws one from above along a curved spine (stout: a long thin one
  looked like a snake), patches clipped to the body, small scale arcs, butterfly fins and tail made with the dragon's
  `llama`, a light rim on one side. **Koi · yin-yang** (a kohaku and a showa chasing head to tail, the circle and the S
  as shining gold water trails, `estela`, the symbol's two eyes as pearls of light) and **Koi · estanque de tinta**
  (three koi circling one centre at different radii, a loop, each leaving a trail of burning ink: `pincelada`, now
  exported from `shodo.ts`; faint ripple rings on dark water). **Animated**: the body undulates (a wave running head to tail,
  wider at the tail) and the fins sway; the whole yin-yang turns slowly the way the two koi swim (`YINYANG` 24 s, an
  exact loop) with the water's sparks twinkling; in the pond each koi swims its ring at its own speed (inner ones
  faster) with its ink trail behind, and the ripples open and fade.
- **Hanabi** (`hanabi.ts`, group "Hanabi"; planned: a festive moment, a birthday or a toast; bursts opening, falling,
  fading, the sparkler crackling). Japanese fireworks are the fire palette itself. `estallido()` draws the classic
  types: kiku (chrysanthemum: stars on a Fibonacci sphere seen from the front, so the rim is denser and it reads round,
  each with a trail that droops a little), botan (peony: stars without trails), yanagi (willow: long gold trails that
  fall), all with "lighter". **Hanabi sobre el río** (a double-hearted kiku, a gold willow, a peony and senrinka, a
  thousand small flowers, over a river: the sky reflected in thin strips moved by ripples, a far shore with lanterns),
  **Kiku · el crisantemo** (one huge three-layer burst) and **Senkō hanabi · la bengala** (the Japanese paper sparkler:
  a hanging ball of fire with sparks branching into pine needles, `chispa`, recursive; the table's own scale). Each
  picture was drawn once per size. **Animated**: `estallido(…, e)` takes the burst's age (opens fast and slows, the
  trail shortens towards the star, gravity pulls it down, a flash at the burst, stars twinkle before going out);
  `sube` is the shell rising with its spark trail; `programa` plays a list of shells (`Carcasa`: when, where, type,
  colour, life). The river (`RIO` 16 s): a peony, the gold willow falling long, the double-hearted chrysanthemum, a
  red kiku and a willow, then a finale of nine small ones almost at once, all reflected in the moving river (the sky
  layer is one cached canvas). The kiku (7 s): rises, bursts in its three layers a beat apart, falls, fades. The
  sparkler (`SENKO` 19 s) lives its whole Japanese life: the ball forms (tsubomi), crackles more and more (botan),
  pine-needle sparks at full (matsuba), calmer falling sparks (yanagi), fading, then the ball drops; each spark lives
  ~0.3 s and is reborn with another seed.

**The scenes** (`src/cronovisor/escenas/index.ts`, **`/leo/escenas/`**, 2026-11-27; Eze: a module where the
animations combine into scenes, "a tu criterio"): eight compositions of a Japanese night, each a few elements in layers
(`capa`: an element drawn shifted and scaled, on its own clock, optionally through `sinFondo`, a Proxy of the context
that ignores fillRect/clearRect covering the whole canvas, so the cranes come without their sky, the petals without
their black; the elements themselves are untouched): **La llegada** (the torii tunnel, a row of swaying lanterns,
falling momiji), **El estanque** (koi and their ink, cherry petals), **El templo en el agua** (torii on the water with
its floating lanterns, cranes among gold clouds), **Amanecer en el Fuji** (dawn, cranes), **El dragón en el mar** (the
flat dragon 8, the fish, over a dimmed seigaiha sea), **Matsuri** (fireworks on the river, the lanterns, the Daruma
rolling and winking), **El espíritu del bambú** (the kitsune mask floating in the swaying bamboo), **Zen** (the stone
cracking into gold, the ensō writing itself). **La función completa** (`funcion`, `DURACION` ~3 min) plays them in a
loop; at each change the petal curtain crosses (its band covers the centre exactly at the cut, `MEDIA`) and a brief
dark veil hides the cut. The page: menu on the left (the function first, then each scene), the canvas on the right,
a progress bar of the function by scene, F fullscreen (only the canvas, as it would go to the table), `#id`.

**The noren as a platform: a composition editor** (2026-12-04; Eze asked, in steps: the noren "as a platform to show
the animated elements", then a section of its own in the top menu, then "combine several elements… a much better UX/UI…
set the index of the elements and build nice compositions"): **`/leo/noren/`** (`src/pages/leo/noren.astro`), the
third highlighted item in the top bar (Dragón plano · Caras · **Noren**). Engine: `src/cronovisor/noren/plataforma.ts`;
the layering tools (`E`, `sinFondo`, `capa`, `velo`) live in `escenas/capas.ts`. A `Composicion` is a stack of `Capa`s
(element id, centre `x`/`y` and size `s` as fractions of the zone, opacity `a`, clock speed `v` and offset `d`, with
or without its own background, mirrored, hidden), drawn back to front (`componer`; a layer with opacity is drawn on its
own canvas and pasted with it, since many elements set their own globalAlpha), plus a way to show it: **en la tela**
(dyed on the cloth: the dark cloth (`TELAS`: noche, rojo, índigo, negro; 2–5 panels) is painted each frame with the
composition in the zone under the sleeve (`geometria`), and that canvas is the cloth `noren()` cuts into panels and
sways) or **detrás del noren** (the composition full screen and a short noren, 龍 or the emblem, hanging over the top
36 %, like a shop's doorway: it replaced the telón that parted in the middle, which Eze disliked). The editor: left,
the name, save / new / undo / redo, the compositions (`COMPOSICIONES`, the starters, and the ones saved in this
browser, localStorage `noren-composiciones`) and the layers front to back (drag to reorder, eye to hide, thumbnails);
centre, the way and its options, pause, link, fullscreen, and the canvas where the chosen layer is dragged (snaps to
the centre), scaled with the wheel or its corner handle, and a click without moving picks the layer underneath; right,
the chosen layer's sliders (double-click resets) and actions (centre, duplicate, front/back, change element, delete).
The library (`dialog`) shows every element (not the noren themselves) as a thumbnail drawn once at its `FOTO` second,
a few per idle moment, with search. Keys: A add, D duplicate, ⌫ delete, [ ] order, arrows move, space pause, F
fullscreen, ⌘Z / ⇧⌘Z. The whole composition is in the URL (`?c=`, base64url JSON, `aTexto`/`deTexto`), so a link
sends it to the client. 60 fps at 1600×900 in headless Chrome. Two noren scenes remain in /leo/escenas/
(`NOREN_ESCENAS`, not in the función).

**The noren in 3D** (2026-12-06, Eze, after a photo of a real noren: "are there 3D noren to download?"; the ones on
CGTrader/RenderHub are static cloth with a baked print, so we made our own): `src/cronovisor/noren/noren3d.ts`, a
**plano · 3D** switch in the noren editor (`comp.vista`, `v: 3` in the `?c=` link; three.js loads only when 3D is
chosen). A bamboo rod with nodes, each panel's sleeve wrapping over the rod (pinned), and the panels are **simulated
cloth** (Eze: "more natural, more faithful"; the first version, waves computed from the clock, looked right but not
like cloth): `Paño`, a 22 × 40 Verlet grid per panel with position-based distance constraints (threads, diagonals,
soft bending), gravity, a hem three times heavier, air drag, a long-range constraint so no point hangs further from
the rod than the cloth above it (no stretching with few iterations), and a wind that pushes by how the cloth faces it
(`viento`: mostly front to back, a slow breath, gusts crossing left to right, eddies; `ajustes.viento` .15: at .8 the hem swung up to .34 of the noren's width and Eze found it "abusive, like a gale"; .15 measures typical .016, max .078, the same as the wave version he liked; dev hook `window.__n3d`). The cloth
**remembers its hanging folds**: it starts with gentle waves (deeper towards the hem) and the horizontal threads and
the horizontal bending take their rest lengths from that shape, so with a gentle wind it isn't flat as a board (it was,
measured: fold depth .004 of the width; now ~.007 at the hem) without needing more cloth than the rod (extra cloth,
`HOLGURA` 1.035, made the panels flare and overlap). Each panel is kept inside its own lane (they don't collide). Stepped at 1/120 s from the editor's
clock (paused, it holds; a jump resumes from there), settled 3 s on build. It's stateful, so not an exact loop (only
matters for recording a video). Measured: a frame costs the same as the flat view (~13 ms with the dragon composition,
which is most of it). Valleys darkened through vertex colours, Lambert light from a lamp front-left. The cloth's texture is the very canvas the flat noren cuts into panels
(`telaDe` in `plataforma.ts`), redrawn every frame, so any composition works in both views. In the cloth: the
restaurant's warm light behind (a glowing plane, seen through the slits and under the hem); behind the noren: the
composition on a plane facing the camera (so it covers even when turned) with a shadow under the short noren. Drawn on
its own WebGL canvas and copied into the editor's 2D canvas, so fullscreen and links are unchanged. In 3D, dragging the
canvas turns the view (yaw ±.7, pitch −.25..+.35; double-click: front again); layers are moved in the flat view.
Geometry rebuilt on the CPU each frame (≤ 5 panels × 41 × 73 points); 60 fps at 1600×900 in headless Chrome.

## Morphing faces (for the restaurant client, 2026-11-25)

`/caras/` (`src/pages/caras.astro`, noindex): AI-generated faces (Gemini; not real people) morphing one into the next in
a loop, the second piece of content for the restaurant table (Miss Ko-style). Classic morph: `public/caras/morph.json`
holds each face's points (MediaPipe's 468 + two rings round the face so head, hair and shoulders follow + the border)
and one shared Delaunay triangulation; two meshes (leaving face, arriving face) are drawn in the in-between shape, each
textured from its own shape, the arriving one fading in. Like Miss Ko (Eze's recording of it), only the face shows: a mask painted per face in `preparar.py` (`cara<k>-m.png`: MediaPipe's face oval, enlarged a little so the hairline is in, Gaussian-blurred evenly; it replaced a per-vertex mask whose edge was polygonal and uneven), sampled at the face's own uv so it morphs with it, fades the face into pure black (the photos' near-black lifted to 0 in the shader, `uNegro`), it morphs with the face, and the camera frames the faces' box so the face fills the screen; `?mascara=0` shows the whole photo. Each face is drawn alone into its own render target (no blending: 9 of the 1022 triangles, beside the ears, flip during some transitions and overlap their neighbours; summed straight to the screen they counted twice, thin bright lines Eze spotted), then the two are mixed, the leaving one at 1-f and the arriving at f (an exact crossfade even in the soft edge: drawn one over the other, the old face showed under the new one's edge and vanished at once at the end, Eze's "pamm"). Premultiplied alpha throughout, solid black except as a work in the galaxy (`uOpaco`). `?cosmos` draws the faces over an animated, generic cosmos made in the page itself (domain-warped fbm nebula in violet/blue with magenta veins, drifting; twinkling stars; a soft round shadow behind the face; no archive content, decided with Eze: his galaxy behind the faces would show his personal archive at a client's table); its clock is the animation's, so recordings are exact; it was option **4** on `/dragon/` until 2026-12-06 (Eze removed it from the table pages; `/caras/?cosmos` itself stays, the story tools use it). `?alfa` renders transparent (used by `tools/video/caras-galaxia.mjs`, which composites the faces over a recording of the real galaxy for an Instagram story; `caras-story.mjs` does the black one). On `/dragon/` it's option **3** (button bottom left, key 3, `?estilo=3`): the faces page in an iframe over the dragon (no pointer or focus; the table page forwards space, ← → and H to it and stops drawing the dragon meanwhile), so switching never leaves fullscreen. **Only Asian faces** (the client, 2026-12-04): of the 14 generated, the 9 Asian ones stay (old cara1, 3, 5, 6, 7, 8, 10, 12, 13, renumbered 0–8, triangles recomputed from their mean, cover redone); the old cara9 (bearded man, ambiguous) was left out too. Rerunning `preparar.py` on the original grid brings all 14 back: feed it only the faces to keep. `tools/caras/preparar.py` builds it (grid image or a folder of
one-face images; MediaPipe 0.10.14 in a separate venv, it bundles the model). Roadmap and the restaurant notes:
`~/Desktop/dev/dragon-mesa/ROADMAP.md`.

## Eze's house (/casa/, public since 2026-12-08)

Eze's PH (from his Canva sketch: three bedrooms in a row, the translucent-roofed passage, living, kitchen, an L-shaped
patio, bathroom and a small hall, and the long open pasillo to the street door), in three.js to walk through it and
plan the refurbishment. Red in his sketch = doors, green = windows / glazed openings to the patio.
- **Public on purpose** (Eze, 2026-12-08: "no pasa nada si queda pública"; he pushed it to main himself): live at
  https://ezeangeloni.xyz/casa/, each variant at `?p=<id>` (several: `?p=a,b`). The door below exists in code but was
  never activated on the VPS (no nginx block, uploader not restarted); activate both to close it again.
- **The door (inactive)**: its own, like /leo/'s but separate (`apps/uploader/puerta.js` is the door factory; `casa.js` the
  door: Eze's UPLOAD_PASSWORD or `CASA_PASSWORD` if he sets one to share it; cookie `casa`, the restaurant's `mesa`
  password and cookie never open it). nginx block in `nginx-mesa.conf`; `/entrada/` posts to `/api/frases/casa/entrar`
  when it's taking you back to /casa/.
- **The plan is data** (`public/casa/plano.json`, behind the same door; the engine in the public bundle knows nothing
  about the house): metres, x to the right of the sketch, z down it towards the street; `ambientes` (rects, floor
  `madera`/`calcareo`/`ceramica`/`patio`, roof `losa`/`traslucido`/`ninguno`, `exterior`), `muros` (axis-aligned
  segments, `medianera` or `interior`, with `aberturas`: puerta / ventana / ventanal, `en` = distance from `de`).
  Measurements were **estimated from the sketch** (x ~55 px/m, z ~41 px/m), to be corrected with a tape.
- Engine `src/casa/casa.ts`, page `src/pages/casa.astro`: **caminar** (eyes at 1.6 m, WASD / arrows, shift runs, click
  locks the mouse; touch: left half a stick, right half looks; circle-vs-wall collision from every wall piece that
  reaches the floor) and **plano** (V: near top-down, no roofs, name, size and m² per room; a click on the floor puts
  you walking there); the `ambientes` list with covered / uncovered m². Sun with shadows, a warm lamp per roofed room.
- **Levels**: an `ambiente` may have `nivel` (a terrace's floor height), a `muro` `base`/`alto` (a parapet on top of a
  medianera) or `tipo: 'baranda'` (iron railing, `paso` openings). Walking keeps your feet height: you only move where
  there's a floor within `ESCALON` (0.42) of it (`alturas`/`pisoEn`: the ground, terraces, spiral steps, landings), and
  walls only stop you if they're at body height (`choques` carry y0/y1).
- **Proposals** (`propuestas` in the JSON: extra ambientes, muros, `caracoles`), switched from buttons on the left
  ("como está" / each one, `?p=<id>` in the URL); the scene is rebuilt (`construir`). First one (Eze, 2026-12-07,
  after weighing stairs: along the right medianera felt unsafe, a stair beside a neighbour is a ladder over the wall):
  **a terrace over the kitchen** (3.6 m, red terrace tiles, 1.8 m parapet towards the neighbours, 1 m railing towards
  the patio and the translucent roof) **with a spiral stair** in the patio corner against the kitchen (Ø 1.6 m, 16
  risers of 22.5 cm, 30° treads, landing facing the terrace plus a plate bridging to it; `peldanosDe` turns it into
  sectors). It sits in front of part of the kitchen window and the first ventanal: Eze to judge by walking it.
  **Climbing it like a game** (Eze couldn't: walking straight you hit the stair or fell off its edge): on the steps
  your push becomes progress along the helix at r ≈ .5 (`enEspiral`: forward climbs, back goes down, the view turns
  to face the way; on the landing, pushing into the column goes down; on the first step going down steps you off
  outwards); at its foot, pushing towards it walks you round it to the first step, the view turning with you, never
  through a wall (`alPie`). Checked from 9 points of the patio and 3 of the terrace (`__casa.paso` in a loop).
- **Drainage** (Eze, 2026-12-07: today the gutter where the translucent roof meets the kitchen is "un desastre", "eso
  hay que hacerlo muy bien"): `desague` in a proposal (`Desague`: canaletas, babetas, rejillas, embudos, `caños`,
  bocas, gárgolas, recorridos; points [x, y, z]). Slopes: `pendiente` on a floor (the terrace falls 2 % towards the
  patio; walking follows it), `techoPendiente` on a roof (the translucent roof falls towards the kitchen, ~7 %, an
  inference from where the gutter is). The design: a 15 cm curb under the railing keeps terrace water out of the
  gutter; a linear grate along the terrace's patio edge, flowing to an outlet by the stair; the gutter 20 × 12,
  one-piece sheet, falling to an outlet at z ≈ 5.05 (two segments), flashing up the curb, an overflow towards the
  living's losa. Both PVC 110 downpipes come down side by side in the corner behind the stair and go under the floor
  into **the existing drain under the spiral stair**, which already runs under the patio to **the big 60 × 60 grate in
  the strip south of the living, centred on the patio's width** (Eze), then the existing pipe to the street (route a guess). The plan's own
  `desague` holds what exists (both drains and their pipes), drawn in every view. In the plan: the water's path in blue
  arrows (dashed underground), details labelled when you zoom in. **lluvia** (button or L): rain falling to the first
  roof or floor and drops running along the paths.
- **The stair's top serves the terrace and the living's losa** (Eze, 2026-12-07: both at 3.6): the landing runs from
  the stair to the losa's edge (`descanso` [6.9, 4.7, 8.25, 5.0]); the losa is walkable as `Losa del living`. A gate
  and a grating walkway across the translucent roof to the bedrooms' roof were tried first and dropped by Eze (the
  engine still supports `piso: 'rejilla'`, `cajas` for steel pieces, and `enPlano: false`). Roofs you walk on carry `enPlano: false` (ambientes and
  muros): seen walking, hidden in the plan so they don't cover the ground floor; `cajas` in a proposal are iron pieces
  (the beams).
- **Roofs** (Eze, 2026-12-07): bedrooms, bath and hall (the left block) are `techo: 'tejas'`; the living is a flat losa: a machimbre (tongue-and-groove pine) ceiling on
  wooden tirantes every 50 cm (seen from inside; Eze: not exposed brick), red tiles on top, seen from outside (Eze: no membrane; `teja` texture, also a bump map), falling from the left medianera towards the patio
  (`techoPendiente` with `de`/`a`: one plane over several rects; techoAlto 3.85: the tirantes rest on the long wall at x 4.15, which rises above the living's losa and the translucent
  (Eze), and 1 m of fall up to the left medianera, ~24 %, estimated; the medianeras round that block are 5.4 high so the
  roof stays under them). Interior walls rise to the sloped roof (`bajoTecho`). The walkable roof in the proposal follows the same
  fall with `piso: 'ninguno'` (walked, not drawn: the membrane is what you see). The patio was widened 1 m (Eze: it's
  wider): the right medianera, the pasillo and the entrance moved +1 in x, the kitchen with them.
- **The translucent roof sits at the terrace's level** (Eze, 2026-12-07): `techoAlto` 3.6 (its low side, by the
  kitchen; an ambiente's roof height when it isn't the house's `alto`), falling .15 towards the kitchen; the gutter,
  flashings and its downpipe went up with it, A wall's end
  takes the roof height of its own side (`bajoTecho` looked up 3 cm in from the end), so walls meeting the raised
  translucent don't poke through the bedroom roofs. Where the raised translucent meets the living's lower losa a wall
  closes the gap (`hastaTecho: true`: a muro whose top follows the roof above it, looked up on its axis without the
  ends that run into the next wall; walls are split every 50 cm so their top follows a slope).
- **The water tank** (Eze, 2026-12-07): `tanques` in the plan (what exists): a large masonry tank on a concrete base
  built into the two medianeras of a corner of the tile roof, nothing under it on the roof (Eze: it hangs from the
  medianeras; a slab fixed on two edges, its free edges thickened as beams), lid with a hatch, vent and outlet pipe; it blocks walking. Placed over the bathroom (front-left corner,
  2 × 2 m, base at 5.4, tank 1.3 high): my guess at "the left corner", to confirm with Eze.
- **The big bedroom's built-in wardrobe** (Eze, 2026-12-07): `armarios` in the plan (body, doors with their gaps and
  handles, `frente`), against the wall to bedroom 2, 2.3 high with six doors, and a baulera above it from side to side
  (2.38–3.38, four doors). It's built in (Eze: "EMPOTRADO", it looks inside the wall): `empotrado` is the thick wall
  it sits in, wall to wall and up to the sloped ceiling (`bajoTecho`), the doors flush with its face, dark behind the gaps. The room keeps its 4.15 and the wardrobe is added, so the house grew 60 cm: everything past
  z 6.35 moved +0.6 (bedroom 3 is now 4.15 × 4.75 with the wardrobe, the living 8.45 long, patio, pasillo, entrance,
  tank, drains and proposal with it). The tank is hidden in the plan view like the roofs.
- **Exposed brick to the waist** (Eze, 2026-12-07: "un detalle muy bonito"): a `ladrillo` on a muro (`Ladrillo`: face,
  height, stretch) draws a skin of common brick in running bond (`PISOS.ladrillo`, 25 × 5.5 cm, 1 cm joints, some burnt
  ones, bump-mapped) from the floor to 1.0 m with a brick-on-edge cap, cut at doors and stopping under each window's
  sill; on the bedrooms' long wall, facing the translucent passage and the living (x 4.15, z 0–13.65).
  Each window there has a sill on that side (Eze): a thin brick-red tile, the window's width plus 8 cm, 16 cm deep,
  falling ~11° outwards. And wooden shutters (postigos, Eze: "obleas de madera"): two louvred leaves per window, hinged at its sides
  on that face, open outwards (`POSTIGO_ABRE`, .6π from closed); a wide window (> 1.4 m: the big bedroom's) has
  folding ones, each side two leaves hinged together, folded flat against the wall beside the window (Eze: not
  half open); the bedroom 3 → living door moved to en 9.8 so the folded pack clears its frame; colour to confirm.
- **Calcáreos in brick tones** (Eze, 2026-12-07: "normal in Mar del Plata", darker, matching the brick): `PISOS.calcareo`
  keeps its design (quarter circles making a big flower across four tiles, a dark four-petal flower and an ochre centre
  in each) in terracotta, deep brick red, cream rings and near-black, each tile a little different, worn; the living
  wears it too now, like the translucent passage (and the hall and entrance, which use the same `calcareo`).
- **The real floor of the gallery** (Eze's photos, 2026-12-28; replaces the `calcareo` there): `PISOS.olambrilla` on the
  whole long strip x 4.15–7.4 (`techo*`, `living`, in the variants too; the hall and entrance keep `calcareo`):
  plain red 2:1 tiles laid as a pinwheel with a small black encaustic tile (olambrilla) at each crossing, crown / lion /
  fleur-de-lis / castle running in diagonals (`(i + j) % 4`), as in the photo. The four drawings are traced from the photos
  by `tools/casa/olambrillas.py` (straightened by their corners, split into three inks, potrace) → `src/casa/olambrillas.ts`.
  Size assumed: 7 cm the small one, 14 × 28 the red one (the classic Spanish size), to be measured. Floor textures are now
  anchored to world coordinates (`tex.offset`), so a pattern runs on from one room to the next.
- **The real floor outside, below the patio's step** (his photo, same day): `PISOS.rombos` on `galeria` and `patio-franja`
  (by the entrance and the laundry door): ochre sanded tile with a stepped wine and white diamond, one tile laid mirrored
  so four close the small and the big diamond, steps measured on the photo; 20 cm assumed, to be measured.
- **The big patio as it is** (Eze, 2026-12-28): matte red tiles (`PISOS.colorada`, 20 cm assumed), the neighbour's wall,
  the kitchen's and the living's (the one with the ventanales) painted green on the patio side (`pintura` on a muro: a
  thin skin on one face, cut at the openings; the shade is a guess), and on top of it a
  1 m fence of thick woven wire (`tipo: 'alambre'`, cells 4 cm wide × 15 cm high; posts every ~2.7 m are mine).
- **The patio measured: 8.00 × 4.00 m clear** (Eze's tape, 2026-12-28; kitchen wall to the step, ventanales to the
  neighbour): it was 8.9 × 4.3. Everything past the step moved −0.875 in z (living's end, galería, back medianera, tank,
  pasillo, entrance) and the right medianera, pasillo and entrance −0.275 in x (the kitchen narrower too), in every
  variant. So the coordinates in the older notes above are from before this. On the left block the bathroom and hall
  took the cut (3.5 long, from 4.4); upstairs in the variants, the bedroom did (3.9, so bath and laundry keep theirs).
  Only the patio is measured; the rest is still the sketch. Sizes shown in the plan and the list are now wall to wall
  (`neto`), as a tape gives them; the `rects` in the JSON still go to the walls' axes.
- **White inside** (same day): interior walls and the underside of every losa (`cieloraso`, faintly lit) white; a medianera only on the faces that give onto a room, up to its
  ceiling (automatic, `pielDe`), its outer faces as they were; the galería de entrada counts as outside.
- **Bedroom floors: "atigrado" tiles** (Eze, 2026-12-07: not wood, a typical tile "with a tiger-like design"):
  `PISOS.atigrado`, 20 × 40 cm cement tiles in staggered rows (Eze: rectangular, the pattern much smaller), marbled in
  fine wavy stripes of honey, brown and dark brown (fbm-warped sines, per pixel), each tile's stripes in another
  direction; Eze: "casi clavado".
- **A wider living** (Eze, 2026-12-07): the living / translucent column is 3.25 wide (was 2.75): everything east of
  x 4.15 moved +0.5 (kitchen, patio, pasillo, entrance, drains, terrace, stair). The house is now 11.9 wide.
- **A tile canopy over the kitchen window** (Eze, 2026-12-07): an `alero` on an abertura (the side it faces) draws a
  small roof along it, the window's width + 50 cm, 60 cm out, falling 28 cm, the roof's own tiles on top, machimbre
  under, two wooden brackets. In the terrace proposal the spiral stair's top steps run into its western end.
- **A corner on the terrace** (Eze, 2026-12-07): `muebles` in a proposal (`Mueble`: parrilla, tumbona, mesa-plegable,
  mesita, maceta; `en` on whatever floor is there, `mira` the front), each built from boxes and cylinders at real size:
  a brick parrilla with firewood store, counter, embers, grate, hood and chimney against the neighbours' parapet; two
  teak loungers with cushions facing the patio and a side table; a wall-mounted folding table (fixed batten, top
  unfolded on two hinged brackets) with two folding chairs; pots with plants. Placement mine, to confirm.
- **A covered entrance** (Eze, 2026-12-07: the part by the entrance door and the way to the laundry and bathroom,
  "continuing the losa"): the strip south of the living, x 4.15–7.4 (the living's door to the strip and the hall's
  door), is its own ambiente `galeria` under the living's losa, open to the rest of the strip; the walkable losa in the
  proposal reaches over it. Which is the laundry (the hall?) to confirm. Then 50 cm deeper (1.85, Eze): everything past z 13.7
  moved +0.5, so the bathroom and hall grew too (bathroom 2.3 × 4.4); the tank stays in the medianeras' corner.
- **Variants that change the house** (Eze, 2026-12-07: "cambios más estructurales, guardados como variantes"): a
  proposal may `quita` what exists (`ambientes` by id, `muros` by their two ends) and bring its own in their place, plus
  `muebles` (also sofa, sillon, mesa-ratona, alfombra). First one, **living-estar**: the patio door moves to the middle
  between the two ventanales, the galería is closed with a wall and a new window towards the strip and joins the living
  as a sitting corner (sofa against the back medianera, armchair by the window, coffee table, rug); the hall opens from
  it. **Variants combine** (Eze, 2026-12-07): each button toggles its own, «como está» clears them, `?p=a,b`;
  `ponerPropuesta(ids)` merges them in the plan's order into one `Propuesta` (later `quita` also removes from earlier
  ones; an ambiente with the same id or a caracol with the same centre replaces the earlier one; desague arrays add
  up); `requiere` pulls in what a variant needs (the studio requires the terrace), and turning one off turns off
  those that require it.
- **Studio over the losa** (variant `studio`, Eze, 2026-12-07: "onda studio", with a bathroom): the terrace and caracol
  of the first proposal (`requiere`, it takes out its walkable losa) plus a studio on the living's losa and the galería (nivel 3.6,
  3.25 × 10.8), entered from the caracol's landing (widened to z 5.3) through a door in its east wall, so it's
  independent of the house (option A; option B, an inner stair in the translucent with that roof raised, was offered
  and not built). Tile roof falling to the patio (`techoAlto` 2.6 + .55) with machimbre inside; walls with `base` and
  `hastaTecho` follow a raised floor's roof (`techoArriba`); kitchenette, table, sofa, double bed (`cocineta`, `mesa`,
  `cama`), and a bathroom at the south end (proposal `sanitarios`, drawn on the floor they stand on), next to the
  tank, whose bottom is at the shower's height: a pressure pump is needed. Drainage: a valley gutter at the foot of the
  studio's west wall now takes the bedrooms' tile roof (it used to spill onto the losa), the studio roof has its own
  gutter towards the patio, both down to the big grate; a flashing where the translucent meets the studio.
  The entrance made safer (Eze): `descanso` may be several plates, a second one in front of the studio door (0.8),
  with iron railings round its open edges and a short one at the landing's east end (only to z 4.92: longer, it
  blocked the stair's last steps and you got stuck at 3.18 climbing; test climbing with the keyboard from the patio); the stair's west side runs under that plate
  (it used to sit over the stair's west side: going down you hit its railings at 1.9 m, as a head would; so the
  caracol moved 40 cm towards the patio in the terrace proposal, centre [8.7, 5.6], still over the existing drain). The high windows over the
  bedroom roof are 1.6 × 1.3. (Walls of a raised floor: only their top piece follows the roof; frames and glass stay
  put, they used to stretch.)
- **A bigger bathroom** (Eze, 2026-12-07: shower, toilet, bidet and basin; it felt small): 2.3 × 3.9 (was 1.8 × 3.4):
  its wall with the hall moved to x 2.3 and everything past z 11.1 moved +0.5 (the house grew again). `sanitarios` in
  the plan (`Sanitario`: lavabo, inodoro, bide, ducha; `en` the wall point, or the shower's open corner; `mira` into the
  room), at real size, along the left medianera with the shower across the far end; placement is a guess. The tank's
  collision box used to start at the floor and blocked half the bathroom; it starts at its base now.
- **The big patio is a step up** (Eze, 2026-12-07: a step across the patio where the living ends, going up into
  the patio): the big patio (by the living and kitchen) is its own ambiente at `nivel` 0.2; the strip with the big grate
  (`patio-franja`) stays at the house's and the pasillo's level. A small `nivel` (|n| < 1, `enPlantaBaja`) is a ground
  floor a step up or down, not a terrace: `sueloEn` replaces the 0 ground there, a riser is drawn round its edge, walls
  reach 30 cm under the floor (the outside ground plane sits at −0.3), bocas sit on their floor, and a caracol has
  `base` (where it starts: 0.2 here). Under the stair that floor isn't walkable (only its steps).
- **Orientation** (OpenStreetMap, confirmed by Eze 2026-12-07: from the street, the pasillo is on the right, so the
  plan isn't mirrored): the street runs 32°/212°, the house is on its west side; +z (towards the street) is 122° (ESE),
  +x is 32° (NNE). So the living's wall with the ventanales (x 7.4) faces NNE, the sunny side, and the right medianera
  (x 11.9) faces SSW: no direct sun in winter, and at noon its shadow covers the whole patio in winter (~5.1 m), ~2.2 m
  at the equinoxes, ~0.75 m in summer. That medianera is 3.5 m over the patio (Eze), so 3.7 in the plan from z 4.7 to
  15.5 (the rest keeps the default H + .6).
- **Canteros in the patio** (variant `patio-canteros`, Eze, 2026-12-07): `canteros` in a proposal (`Cantero`: `r`,
  `alto`, `contra` (the wall behind) and `separa` (5 cm: wet soil never touches the medianera), `banco` (a stretch along
  it with teak slats instead of soil, closed by two brick partitions), `cables` (stainless cables in a 50 cm grid on
  that wall up to that height), `plantas` (`Planta`: hortensia, helecho, clivia, jazmin, limonero, romero, lavanda, each
  at its point, kept off the wall by `lim`)). Brick walls with a terracotta cap, soil 7 cm below the rim, collision.
  Plants are made of leaves, flower balls and stems as instances of three geometries (one InstancedMesh each, colour
  per instance, ~9300 instances, 3 draw calls), seeded by position so they don't change between builds. The shade
  cantero runs along the medianera (0.50 × 8.65, 45 high) with 2 m of bench facing the ventanales, hortensias,
  ferns, clivias and four star jasmines climbing the cables to 2.8 m; the sun cantero (1 × 1.65) at the far end by
  the living's wall holds a lemon tree, rosemary and lavender. Both drain to the big grate (`desague`). Plants and
  sizes are a first proposal, to choose with Eze.
  **Redone 2026-12-28** (Eze: planters only along the big wall, and in the middle his mother's pine grown as a bonsai): the sun
  cantero went; `pino-bonsai` in a wide low pot (Ø 1 m) facing the patio door; and the greenhouse below is now
  its own variant (`invernadero`, `requiere` patio-canteros), which replaces the cantero's planting and moves the pine: a
  cantero with the same `nombre` replaces the earlier one.
  Then a bench for two in the middle of the cantero, facing the pine (`banco`, now with a backrest and cushions).
- **A greenhouse to play in** (Eze's nephew, 2026-12-08: where the cantero's bench was, a glass nook with a small table
  for two, chess or truco): `invernaderos` in a proposal (`Invernadero`: plan `r`, the wall it leans on `contra`, a
  14 cm brick plinth with the canteros' cap, black steel posts and rails, glass sides cut under the roof, a glass roof
  falling from `alto` at the wall to `altoFrente`, a sliding glass `puerta` in the front, a gutter, a pendant lamp
  with a warm PointLight; walls collide, the door doesn't). In `patio-canteros`: 2.3 × 1.6 over the old bench stretch
  (z 8.0–10.3), 2.75 m of patio left; inside, booth style (Eze chose it over bench + chair), two teak benches with
  low backs facing each other across the depth (`banco`) and between them `mesa-juego` (a chessboard mid-game, a
  truco deck and three cards); the cantero's bench gave way to soil with clivias and a fern, as the plant shelf along
  the wall. That medianera is the shade side: a glass shelter from wind and rain more than a warm greenhouse.
  On the back wall over the table hangs a sea painting (`cuadro`: `ancho` × `largo`, centre 1.6 m up, a seascape at
  dusk painted on a canvas texture: sky, sun on the horizon and its reflection, waves, shore foam, a sailboat).
- **Living with sitting corner, seating** (Eze, 2026-12-07): one corner sofa in L (`sofa-l`: `en` the outer corner,
  `ancho` the long run, `largo` the return, `fondo`), along the back medianera and under the new window to the patio;
  no armchair, nothing with its back to the translucent passage.
- **The studio's north window** was blind: the ground floor's 2 cm strip between the translucent roof and the living
  (x 4.15–7.4 at z 4.7) is an interior wall, so it rose to the studio's roof and covered the window; the studio
  `quita` it. Any variant building over a ground-floor wall must take it out the same way.
- **The square translucent roof, the wider terrace and the bigger back bedroom (`dormitorio-grande`) are part of
  `planta-alta`** (Eze, 2026-12-28: as separate buttons the first two gave visual errors, the gutter, railings and corner plate of the others didn't know about them): no variants of
  their own any more; the gutter ends with the square, its downpipe runs inside the new losa, and the diagonal plate is
  only the triangle over the patio. The next two entries, and the corner details in `planta-alta`'s, are how it was.
- **A square translucent roof** (variant `traslucido-cuadrado`, Eze, 2026-12-08: "achicarlo", a square): 3.25 × 3.25
  against the back medianera (chosen over centred or by the living: light where it's darkest, one joint instead of two);
  the 1.45 m left up to the living is a losa at the living's height (`techo-franja`), the closing strip moves from z 4.7
  to 3.25 (`quita` the old one), and it takes out planta-alta's `techo-esquina`. Bedroom 2's window and the kitchen door
  end up under the losa. The terraza-caracol gutter still runs to z 4.6 (its desague can't be taken out by `quita`).
- **A wider terrace** (variant `terraza-ampliada`, Eze, 2026-12-08, `requiere` planta-alta and traslucido-cuadrado): the
  1.45 m losa strip joins the living's terrace (`terraza-franja`), its railing moves to z 3.25 on a 15 cm curb, the
  diagonal railing over the translucent corner goes, the kitchen terrace's railing towards the translucent stops at
  z 3.25, so the two terraces meet across the whole width. A variant that needs two others is how combinations get
  their own changes (the engine has no conditional parts).
- **Its gutter** (2026-12-28) hangs over the big table: two outlets (the second 4 cm higher), whose pipes stay
  apart until an open hopper box (`cubeta`, a short `canaleta`) on the patio wall, so a blocked downpipe spills in the
  patio and never backs up indoors.
- **Its beams** (Eze, 2026-12-28): wooden, running with the slope (across, wall to wall), one per sheet joint (~1.08 m: two in
  the square), under the sheet; before, five thin purlins ran lengthwise.
- **Plants under the translucent roof** (variant `traslucido-plantas`, Eze, 2026-12-08: "un lugar increíble para
  plantas"): a cantero may be a round pot (`maceta`: its colour; diameter from the short side of `r`); a banana plant
  (`platanera`, two suckers, big paddle leaves that roll on their midrib, `hoja(..., giro)`), a monstera, a fern and a
  clivia, against the back medianera and the kitchen wall, the doors and the passage left free.
- **A gabled attic over the whole upper floor** (variant `buhardilla`, Eze, 2026-12-08: "como los Dachwohnungen", then "de la extensión del techo entero, como un quincho" after a 4.15 × 5 m first try with a cross ridge left too little standing room round the stairwell; `requiere` planta-alta): the U stair goes on in the same well (two more flights of 9 risers, landing at 5.2, arrival at 6.8; the middle wall rises to 7.8 and stands as a parapet upstairs, railings round the well), and the attic covers the upper floor up to the laundry and tank (4.15 × 13.5) under one tile roof with `cumbrera` (a `Pendiente` with `cumbrera: true` rises `caida` to the middle of de–a and falls again): the ridge along the house at 9.75 (40°), 1.2 m knee walls on the medianera and towards the translucent, a blind gable against the back neighbour and one towards the street with a ventanal over the tank. The whole upper floor gets a flat ceiling at 3.0 (its ambientes replaced by id). Bed at the back gable, a sofa against the bathroom wall. Over the low end of the second-to-last flight (x 2.0–3.34) the attic floor goes on (Eze: use the stair's "ceiling"): 2.08 m or more stays over the treads below, and over the landing and the flight's upper part, against the medianera, a platform 60 cm higher (`buhardilla-tarima`, nivel 7.4, 2.1 × 1.3, two steps from the nook under the ridge, solid fronts as low `base` walls; 2 m stays over the landing below) with a low mattress and cushions (`colchon`, Eze chose it over closed storage). Steps are their own ambientes with their own bit of roof and cut out of the attic floor: where floors overlap, walking keeps you on the one nearest your height, so an overlapping step is never climbed. A bit of tile roof under 0.6 m² gets no lamp, and lamps hang 45 cm under the sloped roof where it is, not under its low side. A bathroom up there too (Eze, 2026-12-08), 2.3 × 2.4 over the other two (pipes in line): the toilet under the low side against the medianera, basin and shower towards the ridge where there's height, its door in its high side (x 2.3), a small window in the street gable; the attic's own window beside it is smaller (0.8). Four low wide windows in the NNE knee wall, 0.4–1.1 m over the floor, to look out sitting or lying (by the bed, at the stair's arrival, two in the sitting area; Eze chose them over dormers). Four roof windows on the NNE slope (`tragaluces` in a proposal, `Tragaluz`: centre `en`, `largo` in x and `ancho` in z in plan, `nivel` of the floor whose tile roof they cut): the tile roof is built in pieces round each hole (and split at the ridge so each piece is flat), the rafters crossing it are cut, an aluminium frame stands over the tiles with glass; over the bed, the stair and the sitting area. Walls with `hastaTecho` follow only the roof of their own floor (`techoArriba(x, z, base)`: ambientes whose `nivel` is near the wall's `base`), or the upper floor's walls climbed into the attic's roof.
- **Shortcuts** (Eze, 2026-12-28: not climbing the stair every time): `#atajos`, a row of buttons per floor at the bottom
  (`ATAJOS` in casa.astro: a new room needs its line there), the ten main ones on keys 1–9 and 0, the same key always the
  same place; `visitar(a)` puts you walking in a corner clear of furniture, looking at the room's centre.
- **White that reads white** (Eze, 2026-12-28: "the walls don't look white"): `muroMat` and `cieloraso` carry an emissive
  part standing in for the light bounced between white walls (off in the galaxy's model), and room lamps are nearly
  neutral; measured on screen, a living wall went from (167, 157, 144) to about (226, 223, 219).
- **Open kitchen** (variant `cocina-abierta`, Eze, 2026-12-28; needs no other variant): the wall to the passage opened
  under a beam (it carries the kitchen's terrace) and a table for eight set across the opening, half under the translucent
  roof, plus a first kitchen layout (furniture `mesa-grande`, `mesada`, `heladera`, and since 2026-12-28 `despensa`: a tall pantry on the back wall whose doors open as you come near, the fridge built in beside it; an under-counter freezer, `freezer` on the `mesada`; the hood's duct,
  `salida-campana`, runs 2 m under the ceiling and goes up in the corner behind the parrilla, clear of the pergola's canvas, never joined to its chimney;
  hot water in the window
  corner is two variants that exclude each other: `termotanque`, the round one the house has (size assumed; gas or electric unanswered), and `caldera-mural`). A low wall with a wooden top (`barra`,
  still in the engine) and the table along the passage came first: too tight.
- **Variants merged into «La casa nueva»** (Eze, 2026-12-28): `casa-nueva` holds no pieces, it `requiere` everything decided; those parts
  stay as separate proposals with `oculta: true` (no button; `?p=<id>` still works), so each is still edited in its own entry. Buttons left:
  como está hoy, La casa nueva, `invernadero` and `techo-un-agua` (`reemplaza` techo-panel). Archived, also `oculta`: terraza-caracol,
  studio, buhardilla, termotanque. Each part's note is folded under the button's note.
- **A low daybed at the first ventanal** (`divan`, in `living-l`, Eze, 2026-12-28): 42 cm high, no back, so it doesn't cover the glass (sill at 35).
- **A coat rack** (`perchero` with a bench by bedroom 3's door) and, at the second ventanal, a long low **plant cabinet** (`mueble-plantas`; it replaced a table for two that
  crowded the way through; in `living-l`, Eze, 2026-12-28). Its pots are `canteros` with `base` (standing on furniture) and `pisos: []`.
- **The storage under the stair is closed now** (`placard-escalera`, Eze, 2026-12-28; it replaced the open `estanteria`): doors following the slope, the two tall ones a wardrobe that opens as you come near. The same piece, level (`inclina` even), is the upper bedroom's wardrobe by the bathroom's door.
- **Heating** (variant `calefaccion`, Eze, 2026-12-28; `requiere` planta-alta, living-l, caldera-mural): water radiators, gas only to the
  boiler; pipes cross under the kitchen's ceiling in a moulding, up to a manifold and out through the new upper screed, so no old
  floor is broken. `redes` (`Red`: system, colour, points) is the generic layer for installations, seen through the walls with X /
  `instalaciones`, with a legend; meant for the water, electric and gas maps he wants next, after merging the variants he has settled on.
- **Water and sewer map** (`agua-cloacas`, hidden part of `casa-nueva`, Eze, 2026-12-28): X steps through the maps one at a time (`Red.mapa`: agua,
  cloacas, calefacción; gas and luz next), `punteado` = still to confirm. The roof tank is shared with one other home: never move it, keep its access;
  a pressure pump (`bomba`) on this home's own outlet, in the laundry right under it.
- **Curtains on the living's three ventanales** (`cortinas`, in `living-l`, Eze, 2026-12-28): ceiling to floor on a double rail, a sheer linen and a thick one;
  near them E steps open → sheer → closed (they share `lonas` with the pergola's canvas). The daybed, table and sofa stand 19 cm off that wall for them.
- **Night** (N / `noche`, Eze, 2026-12-28): `luzDelDia()` sets everything (rain too): moon, stars, warm stronger lamps, the walls' daytime bounce (emissive) turned
  down, real glows (`PRENDIDAS`) up. Lights with `userData.noche` exist only then (invisible by day, so free): the `aplique` wall lights and one under the pine.
- **A garden cupboard** (`mueble-jardin`, in `patio-canteros`, Eze, 2026-12-28) on the green wall past the planter: tall one for long tools, potting counter, doors open as you come near.
- **Electric map** (`electricidad`, hidden part of `casa-nueva`, Eze, 2026-12-28): written by `python3 tools/casa/electrico.py` (points and trunks per circuit live
  there; never edit that variant by hand). A `Red` may carry `tramos` and `marcas` (toma / llave / boca / tablero: symbols in the map, real plates on the wall). Shows
  one floor at a time; a click on a legend's colour shows only that circuit (any map). Two boards, outdoor circuit apart, dashed = meter and feed to confirm.
- **Gas map** (`gas`, hidden part of `casa-nueva`, Eze, 2026-12-28: the cooker is gas): only cooker and boiler, pipe in sight along corridor and patio wall, two
  permanent vents (`rejilla-aire`); meter's place assumed. The water pump upstairs is a proposal (there's none today), with a bypass drawn so gravity still feeds the house.
  Air conditioning only in the upper bedroom (`aire`, `aire-afuera`).
- **Raised skylight** (`tragaluz-bajo`, hidden part of `casa-nueva` since the same day, up to just under the upper estar's window (4.38, 14 %), so that window stays
  outdoors and the medianera untouched, fixed, no opening leaf (he says «tragaluz» for the translucent roof), with **no gutter at all**: the water slides off its edge
  (`alero`) into a straight floor grate right below, which joins the diagonal one (metal gutters were drawn and he dropped them); and the archived `tragaluz-alto`, which `reemplaza` it, described here; his idea, Eze, 2026-12-28: the hidden gutter worried him): the translucent roof goes from just under the upper
  roof's gutter (5.84) down ~31° to 32 cm over the kitchen terrace, sheds onto its tiles and the existing grate; `quita.desague` drops pieces by name, `vidrios`
  is its side, a solid wall now (`macizo`; he found the glass triangle unnecessary). The upper estar's window (one of 2.70 m since the same day, instead of two; light blackout curtains, `blackout` on `cortinas`) then looks indoors; the rain tank would be fed by the terrace's water (greasy). A ground-floor wall
  stops where an upper wall starts right above it (`bajoTecho`), or it would cover those windows.
- **Rain simulation** (L, `#sim`, `simular()`, Eze, 2026-12-28): three intensities (10/50/120 mm/h), l/min and % used per outlet from its m² (`desague.salidas`), a click
  blocks one: its water takes `va`, its paths (`pasa`) stop and the emergency ones (`si`) run in orange. Capacities are rough; the pipe to the street
  (assumed Ø 110, unknown) is the bottleneck: over 100 % in the heaviest.
- **Star jasmine on the kitchen terrace's pergola** (Eze, 2026-12-28; it replaced three pots he didn't like): plant `trepadora` with `guias` (posts and beams, absolute
  points), two brick planters beside posts, clear of the grates and stopping short of the parrilla. In `planta-alta`.
- **Door leaves** (Eze, 2026-12-29): openings of type `puerta` are bare frames unless they carry `hoja` (which way it opens; hinge at `en` + `ancho`): wood and glass,
  they open as you come near. On the three to the outside: living–patio (inwards), stair top–terrace (outwards: the landing is only 80 cm deep) and laundry–terrace; solid wood (`maciza`, `bisagra`) on
  the upper bathroom, the passage–laundry and the upper bedroom; the other inner ones are still bare. The
  bedroom's `puerta-ventana` slides by itself now. Its curtains gather on one side (`junta`), the window's stop above the radiator (`desde`).
- **Sofa bed** upstairs (`cama` on a `sofa`, E near its stair-side arm, Eze, 2026-12-29): Italian type, a 1.70 × 1.95 mattress slides out; the coffee table with `aparta`
  moves out of the way by itself (it must come after the sofa in the JSON). It shares `lonas` with the canvas and curtains (`textos`).
- **Stair: 11 risers below, 9 above** (Eze found the arrival tight, 2026-12-29: it was 10 + 10 with 73 cm on arrival): both landings are now 92 cm, as wide as the flight; the
  first step starts 40 cm from the living's opening, and the storage over it has a notch (x 1.72) for headroom. That storage's doors (`alacena` with `abre`) open as you come near, onto real openings
  in its walls and what's kept inside (`cosas-guardadas`). Older notes' coordinates (3.34, 1.0, landing at 1.8) are from before.
- **Small kitchen in the upper laundry** (`cocina-chica`, Eze, 2026-12-29; it replaced `pileta-lavar` there): under-counter fridge, one deep sink for both uses, two-ring
  induction hob (no gas up there: vents) and an extractor through the terrace wall, on its own circuit. The washing machine stands at the edge of the tank facing the terrace door (`suelto`), so you use it standing up. Plus a breakfast table for two (`sillas: 2`) on the living's terrace.
- **Clotheslines over the patio** (`tender`, his idea, Eze, 2026-12-29): three pulley loops from the living's terrace, outside the laundry door, across the strip with the big
  grate to two steel posts of our own by the medianera; E there runs the clothes out or in (into a basket). They share `lonas` (`vel`: its pace).
- **Where the translucent roof sheds** (Eze, 2026-12-29: it fell on the railing, "an architect has to understand this"): the sheet overhangs its low wall 13 cm with an
  aluminium drip edge, over the middle of a 24 cm grate laid right against that wall; the railing stands beyond the grate (x 7.72), the pergola's posts moved to x 7.8.
  The first 40 cm of tiles beside the grate fall 1.5 % towards it (his question; only in the drawing and the note, too small to model).
  Its section with measurements: `public/casa/detalles/traslucido.svg`, drawn to scale by `tools/casa/corte_traslucido.py` (numbers copied from the plan: change both);
  a proposal's `detalles` show under the `cortes` button / T.
- **The plan is an aerial view you fly** (Eze, 2026-12-28: the text made it unreadable and you could only turn it): one floor at a time, cut 2 m above it
  with the cut walls dark (`cortar`), or `todo junto`; names small, that floor's only, never overlapping (`acomodarNombres`); drag or WASD moves, Q/E turns,
  wheel or R/F height, 1–0 fly to a room (`sobre`), a click on the floor walks there. The rain's path and labels show only with the rain on. Notes folded.
- **Exposed beams** (Eze, 2026-12-28): a muro with `viga: 'madera'` is a beam clad in wood (steel inside); the two that hold
  the openings of `living-l` and `cocina-abierta` are 30 cm deep, size to be calculated by the engineer.
- **Drinks bar and an outdoor sink** (Eze, 2026-12-28): `minibar` on the upper estar's back wall beside the library (dry, a
  small glass-door fridge), `bacha-exterior` on the kitchen terrace, on the parrilla's wall but over 2 m from it (heat,
  ash; right above the kitchen's sink), with a masonry prep counter running on from it (same piece, `ancho` 2.9, the sink at its end; it
  replaced the folding table), and a `mesa-redonda` for four instead of the loungers there ( its drain to the sewer, not the rain pipes).
- **The long terrace drains over its edge into a hanging gutter** (Eze, 2026-12-28; in `planta-alta`), as today but caught: a
  green gutter outside the slab's edge on the patio side, three PVC 110 downpipes painted the wall's green (`color` on a
  `caño` or `canaleta`; z 7.8, 12, 15.05, away from doors and windows), no curb there (water passes under the railing). A
  grate there was tried first: its channel needs ~7 cm where the screed is thinnest, raising the whole floor. Since 2026-12-29 the
  same gutter turns the corner and runs along the kitchen terrace too (Eze: two systems side by side looked wrong): no curb, no linear grate there, one
  gutter with every downpipe backing up the others; only the joining grate across the passage stays. (Rain chains: he found them odd.) The new roof's water never touches the
  terrace (2026-12-28): its gutter runs the whole eave, falls from the middle (z 7.7) to an outlet at each end (z 3.45, 15.26),
  exposed pipes along the railing's and the medianera's foot (none lying in the slab over the living, as it first was), two
  overflows in sight, three inspection chambers (`bocas`); outlet 1 goes on through a grate across the
  passage into that gutter; since 2026-12-29 outlet 1's pipe no longer lies on the floor (Eze disliked it): it comes down the wall onto a grate along the foot of
  the translucent roof's side wall, which joins that one (his idea: nothing hidden in the slab). (Spouts with rain chains were tried; he found
  them odd.)
- **The entrance is 16 m** from the street door to the patio's strip (Eze, 2026-12-28; it was 9): in the base plan everything past
  z 16 moved +7 (street door at z 31.5). It's **roofed** (Eze: a fact, not to be
  changed) except ~2 m open to the sky (`pasillo-abierto`, z 17.5–19.5) that start 4 m before
  the patio, with 2 m roofed again up to it: losa, white walls, flush ceiling lights in a row (`luces` on an ambiente: one every so many metres; no lamp per photo, he didn't want them).
  **Photo gallery** along it (variant `galeria-fotos`): `foto` furniture (file in `public/casa/fotos/`, reduced copies of
  photos he already published), black and white on one side, colour on the other, staggered every 1.65 m, none in the open part nor in the last 2 m (`pasillo-patio`), painted the patio's green. Family photos and children were left out on purpose: the page is public.
- **Iron door before the patio** (variant `puerta-pasillo`, Eze, 2026-12-28; there used to be one): `puerta-hierro` furniture at
  z 17.4, inside the open stretch, so it also stops whoever climbs down there; bars and glass, fixed panels beside and above
  up to the ceiling; it opens by itself towards the patio as you come near (`puertas`, in the loop).
- **Rainwater tank** (variant `tanque-lluvia`, `requiere` planta-alta): under the kitchen window, ~450 l, fed by the
  downpipe of the translucent roof (clean water, not the terrace's), overflow back to the drain.
- **Storage over the stair** (variant `guardado-escalera`, Eze, 2026-12-28; excludes buhardilla, whose stair uses that well): a
  small slab at 4.8 (1.85 × 2.2 m, ~1.5 high, closed) over the landing and up to x 2.0, 2.08 m clear below, doors by the
  library and on the bedroom side. He wanted storage only, not a place to be (a reading loft with steps was tried and
  removed). A mueble may carry its own height `y`; a lamp over a `Placa` hangs under it. Its walls come down to the floor (Eze, 2026-12-28), railing only where the stair stays open. Those railings stay all metal (Eze chose it over concrete, a plasterboard half wall and an oak cap); the stair's own sloped one went, the wall made it redundant.
- **The patio's woven wire on the kitchen terrace too** (Eze, 2026-12-28): 1 m on top of the two 1.8 m parapets towards the
  neighbours (5.4 → 6.4), in `terraza-caracol` and `planta-alta`; not on the railings towards the patio. On the back
  medianera it runs on over the translucent roof to x 4.15. Also on the street-side medianera (z 15.5, x 4.15–10.025, `planta-alta`).
- **A smaller bathroom with its door out of sight** (variant `bano-chico`, Eze, 2026-12-28; `requiere` living-l): a 0.9 m
  passage by bedroom 3 with a cupboard at its end, the bathroom (2.07 × 2.35) behind it with its door sideways, the TV wall whole.
  `quita.sanitarios: true` drops the base plan's fixtures. Alternatives discussed: by the entrance (window, but loses the
  sofa corner) or by the kitchen/bedrooms (long sewer run). Where the sewer runs today is unknown.
- **A library upstairs instead of the TV** (Eze, 2026-12-28): `biblioteca`, wall to wall on the upper estar's medianera (3.78 ×
  2.68): cupboards below, lit shelves full of books (one InstancedMesh, seeded), an upholstered reading niche in the middle,
  a ladder on a rail. The TV is only downstairs now.
- **Inside and patio at one level** (Eze, 2026-12-28; the older "the big patio is a step up" had the house lower): the house
  and the big patio are at 0; what's a step down is the entrance side: `galeria`, `patio-franja`, `pasillo` and `entrada` at
  `nivel` -0.2 (the 20 cm is a guess). The caracol starts at 0, the patio's medianera is 3.5, a riser is only drawn where the
  neighbouring floor is at another height, and walls with base ≤ 0 reach below the floor.
- **A deeper bedroom 3** (Eze, 2026-12-28: "in reality it's quite a bit bigger", no measure yet): 5.625 long between axes
  (was 4.75; ~4.9 m clear in front of the built-in wardrobe), giving the left block back the 0.875 cut when the patio was set
  to 8 m. Everything beyond it moved +0.875 in z on every floor and variant (back medianera now z 15.5, bath and hall from
  11.975, upstairs bathroom from 11.1); the step (z 12.775) and the patio stay, so the strip by the step is 2.6 deep, not 1.7:
  both to be measured. Coordinates in older notes are from before this.
- **An L-shaped living** (variant `living-l`, Eze, 2026-12-28: drop the ground-floor laundry, which is the `hall`, since the
  washing machine is upstairs; `requiere` living-estar and planta-alta): the whole hall opens to the living under a
  beam (that wall carries the upper floor); the TV on the bathroom's wall facing the sofa, the bathroom's door moved to the
  far end of it, bedroom 3's door to the hall gone (a closed passage to the bathroom was drawn first; Eze dropped it).
  It re-adds planta-alta's x 4.15 wall cut short: change that wall's openings in both.
- **A light roof of sandwich panel** (variant `techo-panel`, Eze, 2026-12-28, after comparing costs: the gable is among the
  dearest, one slope of sheet or panel the cheapest; the old walls carry it all; `requiere` planta-alta, `excluye`
  buhardilla and techo-un-agua): one slope at 10 % towards the translucent, `cubierta: 'panel'` on a `tejas` ambiente
  (light grey ribbed sheet instead of tiles; machimbre and rafters inside as before), no extra raising of the medianera.
- **A roof pitched for tiles, slabs of joists** (variant `techo-un-agua`, Eze, 2026-12-11, after a talk on roofs and slabs; `requiere` planta-alta, `excluye` buhardilla): the upper floor's roof stays a single slope falling towards the translucent (away from the medianera: no gutter against the neighbour's wall), but at 35 % (`caida` 1.45 over 4.15) instead of 14 %, which only suits sheet metal or a membrane; the left medianera rises .85 more and the back and street ones in steps under the slope. The slab is prestressed joists with EPS blocks and the machimbre applied straight under it: `tirantes: false` on an ambiente drops the visible rafters of a `tejas` roof. The note also records the floor slab (joists with ceramic blocks for sound, EPS if the old walls can't take it) and the legal/engineering checks.
- **The upper bedroom opens onto the terrace** (Eze, 2026-12-11, besides the door at the top of the stair): its ventanal (en 8.3 on the x 4.15 wall of `planta-alta`) is a `puerta-ventana`, a new abertura type: a two-leaf sliding glass door drawn open, both leaves stacked on the first half (solid), the other half free to walk through, with a threshold rail.
- Dev only: `window.__casa` (`ponerEn(x, z, y, yaw)`, `paso(dx, dz)`, `mirar`, `yo()`) to test the climb.
- **Upper floor with a concrete stair** (variant `planta-alta`, Eze, 2026-12-08: instead of the patio's caracol, a stair
  inside, building over the tile roof): a U-shaped concrete stair in bedroom 2 (20 risers of 18 cm, 26 cm treads,
  90 cm flights, landing at 1.8 against the left medianera; the room stays as a desk with the stair), the bedrooms'
  tile roof replaced by a losa at 3.4 and an upper floor at 3.6 (the translucent roof, the terraces and the living's
  losa are all at 3.6): an open estar over bedrooms 1 and 2 with high windows over the translucent roof (NNE, sun), a
  bedroom over bedroom 3, a bathroom stacked on the one below through a small paso, a new tile roof falling towards
  the translucent with the medianeras raised 1.55; from the upper bedroom a door to a terrace on the living's losa, and
  the kitchen terrace (copied from `terraza-caracol` without the caracol) joined at the corner by a chamfer (Eze: the
  two terraces met point to point through a narrow grating bridge, "feo y peligroso"): a diamond `placa` 1.2 out from
  the corner each way (a 1.7 m wide diagonal passage), diagonal railings on both sides, half over the translucent
  roof's corner (that 1.2 × 1.2 becomes losa, `techo-esquina`, so the translucent's gutter ends at z 3.4) and half over
  the patio on a steel column; the kitchen terrace's grate and outlet moved to x 8.8, out of the way. At the end of the
  upper floor, where the water tank is, a closed laundry (Eze, 2026-12-08, closed over semi-closed for Mar del Plata's
  wind and salt): entered from the bathroom's paso, a door to the living's terrace to hang clothes, a high vent; under
  the tank only 1.6–1.8 m, so the washing machine and shelves go there (`lavadero-bajo`, you can't walk in: the
  tank's collision), the laundry sink (`pileta-lavar`, new furniture with `lavarropas`) in the full-height part. Items
  of the plan as it is (no `pisos`) always stand on the ground floor (`pisoMueble`): the ground shower's glass used to
  climb to a new floor above it. It
  The upper estar (Eze, 2026-12-08): a TV (`tv`: 65" on the wall over a low walnut unit) on the left medianera (x 0) as you come up the stair, the sofa facing it with its back to the high windows, rug and coffee table between. The U stair, redone (Eze, 2026-12-08: first the middle wall's end showed in the doorway, then the 37 cm slot left beside the first flight was odd and dangerous): the first flight is 1.20 wide, wall to wall (z 5.075–6.275), the second 0.925 (4.05–4.975), the middle wall at z 5.025, the landing [0.15, 4.05, 1.0, 6.275]; the living's door is moved to en 5.225 so it's centred on the first flight (the long wall at x 4.15 is taken out with `quita` and re-added with that door: the only way to move an opening of the base plan). Oak tread caps with a nosing (`huellas` on an `Escalera`, the landing too), wooden wall handrails on brackets (`pasamanos` per `Tramo`: both walls of the first flight, the middle wall on the second), step lights low in those walls every three steps (`luces`). Climbing checked with `__casa.paso`: 0 → 1.8 → 3.6. At the top (Eze, 2026-12-08: going out through the bedroom was worse): the bedroom door is to the right, and in front a door out to the living's terrace (x 4.15, z 4.72–5.52, where the stair window was; it starts past the railing over the translucent at z 4.7, so it works without terraza-ampliada too); the bedroom's terrace door became a window. Both stair doors fit their flight exactly (Eze, 2026-12-09): the living's door is 1.3 (en 5.04, its jambs flush with the middle wall and the far wall), the top door to the terrace 1.02 (en 3.99, in line with the last flight); outside it a small tiled landing over the translucent's corner (`rellano-terraza`, 1.0 × .75, with `techo-rellano` losa under it, railings and closing strips; railing and closing strip ends differ on purpose, since `quita` removes every muro with the same two ends); traslucido-cuadrado and terraza-ampliada take those pieces out. The upper bedroom's door is 1.1 wide (Eze, 2026-12-09: 0.75 was too narrow to move furniture through): the upper floor goes on over the foot of the first flight (x 2.0–3.34, z 5.025–6.35, part of `alto-estar`; 2.37 m or more stays over the treads), with railings along x 2.0 and z 5.025, so there's room in front of it. With the buhardilla the third flight starts right there, so that variant takes the extension out (its own `alto-estar`/`alto-hueco`) and puts back the wall with the old 0.75 door. The two high windows over the translucent are 1.25 wide at en .35 and 1.8 (Eze: the railing and the closing strip at z 3.25 cut the second one in half); terraza-ampliada also takes out that closing strip. Under the stair (Eze, 2026-12-08; the 37 cm strip behind the first flight was too narrow to use, so he chose this): an oak `estanteria` under the second flight, against the middle wall, facing the desk, its top following the flight's soffit (`inclina`: 3.03 → 1.6), bays of ~0.6 with books, wicker baskets and boxes seeded by position; and an `alacena` door closing the space under the landing (0.85 × 1.42, 1.85 deep). **A bigger back bedroom** (variant `dormitorio-grande`, Eze, 2026-12-08, `requiere` planta-alta): what was left of bedroom 2 joins bedroom 1 (the wall at z 3.1 goes), so the stair shelving and the cupboard become the bedroom's storage wall; a partition at z 4.95 in line with the stair's middle wall keeps bedroom 2's window whole inside and leaves a small vestibule (living door, foot of the stair); the second flight's open side is closed from each tread up to the ceiling (stepped `base` wall pieces at z 4.0) so the bedroom isn't open to the stair and the upper estar. Bed against the left medianera. A mueble may carry its own `pisos` (`[]` = ground floor): otherwise a variant's furniture can climb onto the floors of the variants it requires (the bed went up to the estar). **A pergola** on the kitchen terrace (`pergolas` in a proposal, `Pergola`: a convex outline, posts, wooden beams round it and rafters along z, and under them a sliding wave canopy (`lona`: all waves shrink together and hang deeper as it's drawn back, `extendida`, gathered towards `recoge`), hidden in the plan like a roof; with `mando` (a post) a switch box sits on it at 1.2 m: walking within 1.6 m shows `E · recoger la lona` (a button too, for touch) and the canvas runs in or out at a motor's pace, rebuilt each frame (`lonas`, `armar`), and keeps its state when variants change (`lonaGuardada`)), in this variant (chamfered at the corner like the terrace) and in the caracol one; it stops 0.95 from the back medianera so the parrilla and its chimney stay in the open (no canvas over the fire), and the loungers moved 45 cm forward under it. It
  `excluye` the caracol and the studio (`excluye` in a proposal: turning it on turns those off, and the other way;
  `choca` in casa.astro). Engine: `escaleras` (`Escalera`/`Tramo`: straight flights along x or z, each one extruded
  piece with the stepped profile and a smooth sloped soffit, landings, a handrail on the open side; walkable through
  `pisadas`, no ground under them) and `piso: 'hueco'` (an upper floor over a stairwell: drawn and walked as nothing,
  but it carries the roof), `placas` (free polygons you walk on, drawn with the floor's texture over a slab edge) and
  diagonal walls/railings (their collision is cut in 10 cm pieces). The structure (old walls carrying a floor) is flagged for an engineer in its note.
- **In the galaxy** (Eze, 2026-12-08: fly, find the house, go in to walk it): `CASA` in `index.astro`, a world of its
  own kind among the planets (Eze's galaxy only, placed by `placeWorlds` further from the plates since it's big, its
  card unseen and kept for hover and clicks). Its model is `maquetaCasa()` from `casa.ts` (the same engine with
  `opts.maqueta`: no renderer, controls or loop; roofs, labels and plan-only lines out; merged into one mesh per
  material, ~57 draw calls, ~9k triangles, ~0.3 s to build, the atigrado texture at 256 there), loaded with a dynamic
  import 6 s after the galaxy is up in an idle moment, or as soon as the camera comes within 420. It carries its own
  hemisphere and sun lights (the universe has none), turns slowly on its base, and has a green `La casa` sky mark
  (a link). Its panel ("a house to walk", `go in and walk it →`); piloting, it doesn't moor: near it (`nearGalaxy`,
  1.3 of its size) the HUD says to fly into it, and flying within half its size or E / ● right goes in (`enterCasa`:
  the camera dives into the model over 1.7 s, `casaDive`, then the night and `/casa/`). `/casa/` has `← al universo`
  (`/?casa=1`): after the (shortened) opening flight the camera flies to the model from above and its panel opens.
- Next (to decide with Eze): real measurements, more proposals, furniture, the real sun for the house's orientation,
  the neighbours as volumes (to see where someone could climb).

## The games room (family only, 2026-11-09)

Eze wanted to play the game of his childhood with his brother. `/sala/` (`src/pages/sala.astro`, noindex, door: `sala de juegos ↗` in `#me-menu`, so only someone signed in sees it): a shelf of **your own** games and an emulator. The emulator is EmulatorJS (GPL-3, npm `@emulatorjs/emulatorjs` + cores `snes9x`, `genesis_plus_gx`, `fbneo` for arcade), copied into `public/emulator/` (git-ignored) by `scripts/copy-emulator.mjs` on `predev`/`prebuild`, its scripts joined into `emulator.min.js` (otherwise its loader falls back to debug mode, which asks a CDN for updates); served from the VPS, never a CDN; netplay off; footer credits it with its license.

**The games are never in the repo or the web root, and never shared.** Each galaxy owner has a private locker (`apps/uploader/games.js`): `GAMES_DIR` (default `/root/cronovisor-games`) `/<owner>/index.json` + `<id>.rom`, dirs 700, files 600, ≤16 MB (arcade 64 MB), ≤30 per locker, SNES (.sfc .smc), Mega Drive (.md .gen .smd .bin) and arcade (.zip, checked to be a zip; FBNeo knows a game by the zip's set name, so an arcade zip keeps its name, letters/numbers/_/- only) by extension. Routes `GET/POST /api/frases/games`, `GET/DELETE /api/frases/games/:id`: only the owner's own password (`X-Auth`, `ownerOf`) opens their locker; anyone else, another owner included, gets 404; misses are rate-limited per IP (`gamesMiss`, 429). The file goes from the locker straight into the emulator in that browser (`EJS_gameUrl` is a `File`); `Cache-Control: private, no-store`. Owners upload their own copies themselves from the room (`save a game in my locker`); I never upload or move game files for anyone (Eze, 2026-11-09: I declined to host a downloaded copy; the locker is for copies each person owns, Lucho keeps his own). Saves stay in the browser (EmulatorJS's IndexedDB). Dev: `API_LOCAL=http://127.0.0.1:3019 npm run dev` points `/api` at a local uploader.

## Learning to fly (the tour)

Laptop visitors had nothing but the faint hint line. `TOUR` is twelve steps, each moving on when you do the thing (`done`) or after a few seconds (`wait`): drag to look, click a light, go back, take off (W), turn and speed up, hold the burner, pause the universe (E), move the frame to another memory (it waits until `pilot.sel` changes, `start` records where it was), open, fly on (Q), the gas, then words and landing. Words come in three sets (`kb`, `pad`, `touch`, `tourMode()`), `[W]` drawn as a key. Offered once: on a first visit `inviteTour()` shows "first time here? learn to fly · just look around" 3.5 s after loading (`cv-tour` in localStorage, set when offered), fading after 25 s or as soon as they open a memory or fly; again any time from the about sheet ("how to fly") or `h`. Eze chose: optional with an invitation, in English, looking before flying.

## Signing in from the universe

Eze found typing `/admin/` tiresome. The site and the admin share one session (`eze-upload-pass` in localStorage): signed in, your name sits in the top bar (`#btn-me`, pink) and opens `#me-menu` with `admin ↗` and `sign out`; the first time, the foot of the about sheet has `#signin` ("is this your galaxy? sign in", checked against `whoami`, then the page reloads so the doors, the shared sky and your balloon start as you). Wrong passwords count towards the uploader's rate limit (5 per 10 minutes per IP), as in the admin.

## Your own balloon (admin → balloon tab)

Each galaxy owner designs their envelope (Eze asked for it, in the admin rather than in flight): 2–7 colours (presets wiphala, cronovisor, night, fire, sea, or any colour) and how the panels run (`diagonal` as before, `gores`, `bands`, `checker`), with a spinning SVG preview drawn from the same `ENVELOPE` profile. `GET/PUT /api/frases/balloon` (`checkWho`; Eze's goes to `main.balloon`, anyone else's to their galaxy) stores it in the private registry and the public `galaxies.json` (`balloon` on each galaxy and on `main`), validated by `cleanBalloon`. The site paints the gores' vertex colours (`paintBody`, `lookIndex`) and the canopy seen from the basket (`paintCanopy`): visitors always fly the Wiphala, the site's own balloon, in every galaxy (Eze's call: a design belongs to whoever flies it; `houseLook` stays null), an owner logged in on the device flies their own anywhere (`myLook`, after `whoami`), and the shared sky carries each member's design (`look` in `welcome`/`room`/`in`). No design: the Wiphala in diagonals, twisted per person in the shared sky.

## Shared sky (flying together, family only)

Roadmap: `docs/vuelos-juntos.md` (stage 1 done 2026-11-04: seeing each other; next: finding each other, then spatial voice). Server `apps/uploader/sky.js`: a WebSocket at `/api/sky` (dependency `ws`, attached to the Express server) that only relays. `hello {device, auth}` → `skyMember` (a galaxy's owner, or a device let into a private galaxy; anyone else is closed with 4401 and never retries), `join {g}` → a room per galaxy if `canEnterSlug`, both re-checked every minute (turning someone away takes them out of the sky). States are small number arrays (`s`: position, quaternion, burner power, gas, mode) relayed to the room. Site (`updateSky`, `others`, `balloonBody(twist)`): the socket opens only for family (`ownerPass` or an open private door); it sends ~10/s while piloting, 2/s at a piece or paused, a "not flying" every 3 s otherwise; others' balloons are drawn 160 ms in the past between two states (`SKY_DELAY`), only while they pilot, each with its own Wiphala pattern (`twist`) and their name over the envelope (`#sky-names`), their burner, glow and tank as yours. `skyMoving` keeps the frame rate up while one is on screen. Dev: `SKY_LOCAL=ws://127.0.0.1:3010 npm run dev` points the proxy at a local uploader; otherwise `/api/sky` goes to production. nginx: `location /api/sky` with the WebSocket upgrade headers.

**Meeting in the air** (`checkBump`, `openMeet`, `onSkyEvent`): when two piloted envelopes touch (centres within 4.6, height counted ×1/1.5) the bumper is pushed softly away (`pilot.knock`, a velocity that dies away), a low thud, the other's lights blink, and a `bump` goes one to one (`to {to, e}` → `ev {from, e}` in `sky.js`, never stored) so `#meet` opens on both screens; while it's open the balloon hovers unless you burn, and it closes when you're more than 28 apart, land or open a piece. **Talk** (`c`, or the button): words go one to one, show in the panel's thread (and float over the sender's balloon for whoever isn't in the panel with them); nothing is kept anywhere. **Give gas** (`g`, ▲ on the joystick, the word button on touch, which reads `gas` while meeting): one gallon per press, only if you keep 2 and their tank isn't full; gold particles run from basket to basket (`flowGas`), and the gallon notes play on both sides by themselves. **Expedition** (`inviteTrip`, `acceptTrip`, `follow`, `crew`): from the menu (`x`) one asks the other along; they get `#meet-invite` (go along / not now; flying away declines silently). Going along, you fly in formation 10 behind and 5 beside whoever leads (`leader.dir`/`leader.vel` from their states: their pace is added, then a spring eases you into the spot), at their height; the stick looks around, only the pilot flame burns, the burner (or landing) lets go (`leave`); the follower's camera rides behind the leader as theirs does (`anchor`/`fw` in `updatePilot`), so both see the same view with the follower's balloon beside; a piece the leader opens opens for the crew too (`look {id}` with the station id, `lookSent`) and closes when they leave it; on touch the burner button reads `let go` while following (`body.following`); if the leader lands (or a window loses them) the follower hovers where they were last seen flying and waits a minute (`follow.waiting`); a mouse click that only brings the window to the front (`focusAt`, 500 ms) doesn't land, which used to break expeditions tested in two windows; no bumping between the two; `#crew-msg` in the HUD says who follows whom. If the leader crosses into a galaxy, `enterGalaxy` sends `cross {g}` to the crew and the follower crosses too if it may enter; being towed spends no gas and crosses free (Eze's first real trip left Lucho outside, most likely out of gas after the void). On the other side `cv-follow`/`cv-lead` in sessionStorage (60 s) re-link the two by name, retried every second until both are flying (the new galaxy takes a while to load), with no bumping meanwhile (`crossingTogether`); the leader calls again, and a voice the browser won't play yet starts on the next tap or key (capture-phase listeners, since the touch buttons stop their events).

**Voice on an expedition** (`call`/`setUp`, `onVoice`, `hangUp`, `#mic`): Eze wanted it simple, "everything happens with the voice", no pointing or extra buttons. When someone goes along, whoever leads calls (WebRTC, one connection per follower, signalling as `sdp`/`ice` one to one through `sky.js`, whose message cap is 12 kB for that); the microphone is asked on the tap that invites or accepts (`getMic`, echo cancellation, noise suppression), never on loading; no microphone still lets you listen. Plain audio, no spatial effect (they fly together). `#mic` (top left) says who you're talking with and mutes (`v`); letting go, `leave` or the other vanishing hangs up and the microphone is released. The relay: `POST /api/frases/sky-turn` (only for sky members) gives six-hour coturn credentials made from `TURN_SECRET` (`iceServers()` in `sky.js`, `use-auth-secret`; without it only a direct connection is tried). coturn on the VPS: `/etc/turnserver.conf`, port 3478 UDP/TCP, relays 49160–49200 UDP, private and loopback ranges denied as peers; ports open in ufw and in the IONOS firewall.

## Threads between galaxies

A memory in one galaxy tied by hand to one in another (Eze: you see something in your brother's galaxy and know it belongs with something of yours; dates proved too unreliable to match automatically, so it's manual only). At a piece in someone else's galaxy, a visitor who owns a galaxy (logged into their admin on that device: `mySlug`, `myDir` from `whoami`) sees `connect with one of mine` (`#connect-piece`), which opens `#link-sheet` ("Which of yours?"): their own archive as a searchable contact sheet; a click ties the two (`POST /api/frases/threads`). Each thread is drawn from the local piece as a gold curve across the void to the other galaxy (`drawThreads`); at a piece with threads `#thread-note` says "connected with a memory in Lucho’s galaxy" with `go there` (sails there via `goToWorld` and opens the other piece on arrival: `cv-open` in sessionStorage, `openArrivedPiece`) and `cut` for either end's owner. Server: `apps/uploader/threads.js`, private `/root/cronovisor-threads.json` (env `THREADS_JSON`), pieces by the site's stable ids; `POST /api/frases/threads/list` only returns threads whose two galaxies the visitor may enter (`canEnterSlug`); creating needs the second end to be the creator's own galaxy; `DELETE /api/frases/threads/:id` by either end's owner.

## Xibalbá (family only)

Eze's father died in 2023; in the Maya understanding the dead journey through Xibalbá, and Eze wanted him there, travelling in real time, for him and his siblings only. Under the Sun, along the **ceiba** (a thin green-gold axis through it), the nine stretches of the road as the Popol Vuh tells it (`LEVELS`: the descent, the rivers of blood and pus, the crossroads of the four roads, then the Dark, Razor, Cold, Jaguar, Fire and Bat houses), as faint rings 70 apart with their names. He travels in a **canoe of light** with two paddlers (the Classic Maya image of the dead carried into the underworld waters), spiralling down round the ceiba; where he is depends only on the day he left: four years across the nine (the length of the journey to the land of the dead in the neighbouring Mexica tradition), then he rises and stays in the sky beside the Sun (`journeyAt`). His photos travel around him; near him the balloon hovers and `#xib-panel` says how long he's been travelling, which stretch he's crossing and when he rises, shows the last words and takes new ones (`POST /api/frases/xibalba/words`). The deeper you go the darker and redder the edges (`#xib-dark`); the pilot's floor drops to the last level under the Sun (`xibBottom`), and there, once you're 90 below the Sun (at its height you can stay beside it refuelling: the two used to fight and trap you), Xibalbá pulls: without the burner the balloon sinks six times faster (`pull`); inside Xibalbá the burner never coughs, so you can always climb out, so the way down takes ~40 s with a keyboard or a stick alike; the HUD says to let go of the burner. A `✦ name` mark finds him from anywhere.

**Private by construction**: nothing is in the web root. `apps/uploader/xibalba.js` keeps `journey.json` (name, died, family, photos, words) and the photos in `/root/cronovisor-xibalba/` (env `XIBALBA_DIR`, mode 700/600). `GET /api/frases/xibalba` and the photo route answer only a device whose admin password (`eze-upload-pass` in localStorage, sent as X-Auth) is Eze's or a galaxy owner ticked as family; to anyone else 404, as if there were nothing. The site only asks if a password is there (`loadXibalba`) and builds nothing otherwise. Set up in Eze's admin **xibalbá** tab: his name, the day he left, who can go down (Lucho, Sol), photos (shrunk to 2400px, served only through the API), and the words left. Treat this part with care: it's grief, not a feature. A grandmother may join later; ask Eze, don't propose.

## The workshop (taller/, local only)

Eze's place to keep the things he designs until their time comes (2026-11-09). **On the site too** (his wish, same day): `/taller/` (`src/pages/taller.astro`, noindex, door `taller ↗` in `#me-menu`) runs the same viewer (`startTaller()` from `taller/main.ts`) once `whoami` confirms the session; anyone else gets an empty room. Unlisted, but its models are ordinary files on the server (the figure's GLB is bundled into `_astro/`): fine for designs not yet shown, not for secrets. Locally: `npm run taller` (rebuilds the figure, then a Vite viewer at `http://localhost:4350`, `taller/vite.config.mjs`: its own `cacheDir` so it never upsets `astro dev`'s, the site's `public/` as its public dir; it heats Eze's fanless Mac, so stop it when done). `taller/main.ts` lists `ELEMENTS`, one at a time on the stage (list on the left, `#id` in the URL); each is `taller/elements/<name>.ts` (an `Element`: name, a line about it, background, `open(stage)` returning `update`/`close`). To add one, write its file and add it to `ELEMENTS`.

- **Tanu** (`elements/tanu.ts`): the very same code and body as in the universe (`src/cronovisor/tanu/`, `/models/tanu-humpback.glb`), wandering a small sky, the camera riding along. Changing her there changes her here.
- **The Selk'nam figure** (`taller/selknam-figure/build.mjs` → `selknam-figure.glb`, ~700 KB, mostly its two painted textures; a few thousand triangles, ~6 draw calls): a figure in the language of the Hain spirits' body paint (a bell-shaped body in red panels with columns of white dots between white stripes edged in black, a white band at the neck, a black head shaped as a tall cone with gently swelling sides (`headR`; Eze wanted it "more triangular", not a dome) and white dots front and back, two short dark legs). Geometry from three.js lathes, textures painted pixel by pixel into PNGs, written with `@gltf-transform/core` (dev dependency). It walks: the GLB carries a looped 1.2 s animation `walk` (`walk()`: legs swing from their hip nodes, each in two parts with a knee node (Eze asked for knees): the knee bends as the leg swings through and straightens to land, staying a little soft while it bears the weight; the `torso` node rises and settles each step, leans onto the standing leg and turns a touch). Proportions, paint and gait are constants at the top of the script. Made in code (unlike Tanu's whale body) because the figure is geometric. In the workshop it walks through space like Tanu swims (Eze's wish): the universe's night and stars (`elements/space.ts`, shared), nothing under its feet but a print of light at every step that glows and fades (`leavePrint`), a wide slowly wandering course with the camera along, a warm key light and a cool rim so its paint reads in the dark. Not in the universe yet (Eze's choice); to bring it in, shrink its textures or paint it in a shader.

## Importing Instagram

`tools/instagram-import/` (local only, never deployed): `node tools/instagram-import/import.mjs <export folder>` reads an Instagram data download in **HTML** format (`your_instagram_activity/media/posts_1.html`, `archived_posts.html`, files under `media/posts/`) and serves a review page at `http://localhost:4340`: every photo grouped by year and month, ticked (archived ones unticked), with a proposed date and title, editable. Date = the day it was posted, except a post naming an earlier year in its text (a "Retrospectiva", "Cycling Cuba 2011!!") gets that year (same month/day) and a gold "year from text" badge to check: Eze wanted retrospectives in their real year. Title = first line without hashtags/emojis ("Retrospectiva Serie" header skipped). Carousels: every photo. Videos skipped. Upload goes oldest first through the import server (no CORS) to `POST /api/frases/photo` with the admin password typed in the page; `TARGET` env overrides the endpoint for testing. Uploaded ids are logged in `<export>/.cronovisor-imported.json`, so a rerun never duplicates. Instagram's `.webp` files are often JPEG inside; the uploader sniffs the bytes. Eze's export (2026-01-03): 552 photos, 2008–2024, ~86 barrios.

## Importing Facebook

`tools/facebook-import/` (local only, same idea): `node tools/facebook-import/import.mjs ~/Downloads/your_facebook_activity [instagram export folder]`, review at `http://localhost:4341`, grouped **by album**. Facebook strips EXIF from the files but keeps `taken_timestamp` in the JSON for some photos (green, "camera"); otherwise a date in the album's name earlier than the upload (gold, "Camino de Santiago 2007", "15.07.2008", "Enero 2008"), else the upload day (grey). Text mended from Facebook's UTF-8-as-Latin-1. Duplicates by picture (dHash via ffmpeg, cached in `.cronovisor-hashes.json`): twins inside Facebook and photos already imported from Instagram (its `.cronovisor-imported.json`), unticked. Nothing comes ticked: every photo is chosen by hand (the album's checkbox or `all` tick many at once). Every photo shows in full colour, the chosen ones framed in cyan. Clicking one opens it whole, uncropped and scaled to the screen (`#lb`): ← → walks the whole review, space chooses, its date and title are editable right there (kept as you type, mirrored in its card), Esc closes; it's where the sweep is done. It's swept a little at a time (Eze, 2026-11-07): what's already uploaded (its own `.cronovisor-imported.json`), and any twin of it, is left out of the review page on the next load (`gone`, `pub`), so each visit shows only what's still to go; the header counts them as "uploaded before (not shown)". `LOG` env points the log elsewhere, for testing only. Every tick, date and title is saved as you go (`.cronovisor-review.json`); "date the album" dates every photo in it without a camera date (white, "your date"). Many `.avif` files are JPEG inside; uploads are sent with their sniffed type. Eze's export (2026-11-05): 3927 photos, 98 albums, 2004–2023; ~3570 after duplicates. Upload-day dates clump into giant barrios (2008-08: 267), so dating albums matters.

## Set uploader (mini backend)

Lives in `apps/uploader/` in this repo. Express server that exposes:

- `POST /api/sets/auth` — verify password without uploading
- `GET  /api/sets/list` — list all sets (for admin UI)
- `POST /api/sets` — multipart upload (audio + optional artwork) + metadata + optional audio processing
- `PATCH /api/sets/:slug` — edit metadata, re-process audio from original, swap/remove artwork
- `DELETE /api/sets/:slug` — remove mp3, original, artwork and json entry

All require header `X-Auth: <UPLOAD_PASSWORD>`. Rate limited: 5 failed auth attempts per IP per 10min.

**Admin UI** at `https://ezeangeloni.xyz/admin/` (`public/admin/index.html`, deployed by the Action). Two tabs: "upload new" (form with all processing options) and "manage" (list of existing sets with inline edit/delete). Password stored in localStorage on first successful login.

The admin form embeds **WaveSurfer.js** (loaded from unpkg via ESM) for waveform preview, play/pause, click-to-seek and zoom. Each timing input (trim start/end, fade in/out) has a 📍 button that captures the current playback position and fills the value — for the upload form that's the raw uploaded audio; for the edit form, the math accounts for existing trim values so the saved value is in original-time. There's also a "＋ cue at current position" button that appends a line to the tracklist textarea at the current preview position.

**Audio processing** uses `ffmpeg`/`ffprobe` installed on the VPS. Every upload:
1. Saves the original (any format) to `/root/sets-originals/<slug>.<ext>` — never modified.
2. Runs ffmpeg with the requested operations: optional trim start/end, fade in/out, loudness normalization to -14 LUFS.
3. Outputs MP3 192kbps to `/var/www/.../sets/<slug>.mp3` — the file the public player loads.
4. Stores edit params in `sets.json` so PATCH can re-render from the original with new params.

Re-renders are always **from the original**, so edits are non-destructive — changing trim/fade params later does NOT compound quality loss.

**File layout on the VPS:**
- `/root/apps/eze-repo/apps/uploader/` — repo clone, server.js, .env
- `/root/sets-originals/<slug>.<ext>` — uncompressed/original uploads (kept forever for re-editing)
- `/var/www/ezeangeloni.xyz/html/sets/<slug>.mp3` — public MP3 served by nginx
- `/var/www/ezeangeloni.xyz/html/sets/artworks/<slug>.<ext>` — public artwork
- `/var/www/ezeangeloni.xyz/html/sets.json` — metadata file the landing fetches

**Runs as PM2** process `set-uploader` listening on `127.0.0.1:3010`. Updates: `cd /root/apps/eze-repo && git pull && cd apps/uploader && npm install --omit=dev && pm2 restart set-uploader`.

**Env vars** (in `apps/uploader/.env`, chmod 600):
- `UPLOAD_PASSWORD` — required
- `PORT` (3010), `SETS_DIR`, `ORIGINALS_DIR`, `ARTWORKS_DIR`, `SETS_JSON`, `PUBLIC_ROOT`, `MAX_SIZE_MB` (800) — optional overrides

**Nginx** in the `ezeangeloni.xyz` block proxies `/api/sets*` to `127.0.0.1:3010` and sets `client_max_body_size 320M;` plus `proxy_read_timeout 600s`. Detailed config in `apps/uploader/README.md`.

**Master audio processing** (applied to the whole set, non-destructively from the original on each save):
- Trim start/end
- Fade in/out
- Loudness normalization to -14 LUFS (save-only, not previewed)
- De-clipping — reconstruct saturated peaks (save-only)
- High-pass filter at 80Hz (remove rumble)
- Master limiter (prevent any final clipping)
- Compressor presets (subtle / medium / heavy)
- 3-band EQ (low shelf via `bass`, mid peak at 1.5kHz, high shelf via `treble`, ±12 dB each)
- **Reverb** (0-100%) — multi-tap echo approximation on server, ConvolverNode w/ synthesized IR in browser preview
- **Stereo width** (-100% to +100%) — `extrastereo` filter on server, mid/side matrix via ChannelSplitter/Merger in preview
- **Delay** (amount 0-100% + time 50-1000ms) — `aecho` on server, DelayNode with feedback in preview

**Effect regions** (per-time-range processing, applied via ffmpeg's `enable='between(t,start,end)'` clause and previewed live in the browser):
- `volume` — gain in dB (±30)
- `lowpass` — cutoff Hz (20–20000, log scale)
- `highpass` — cutoff Hz (20–20000, log scale)
- `eq` — single peaking band (freq + gain + Q)
- `saturation` — drive multiplier (1×–10×, server uses `aeval=tanh(K*val(0))/tanh(K)` for harmonic saturation)

Region times are stored in **original-time** (so changing master trim doesn't break alignment). Backward compat: legacy `volumeRegions[]` are auto-merged into `effectRegions[]` server-side and on UI load.

**Admin UI** (channel-strip layout above the regions zone, both inside the WaveSurfer editor div):
- **Channel strip panels**: trim · fades · cleanup · compressor · EQ · space (reverb+width) · delay
- **Custom knobs**: CSS+JS, drag vertically to adjust, double-click to reset, shift+drag for fine resolution
- **Vertical faders** for fade in/out (mixer-style)
- Real-time preview toggle "🔊 hear effects" routes audio through a Web Audio chain that mirrors the server's filter ordering
- The two save-only effects (de-clip, normalize) are flagged with a yellow ● marker

**Region UX** (multiple ways to create / select a region):
- **Drag on the waveform** with no type armed → creates a `volume` region of the dragged range
- **Click a type button (vol/LP/HP/EQ/sat) to "arm" it** (button pulses pink), then either:
  - Drag on the waveform → region of that type with the dragged range, OR
  - Click a start point → marker appears, click an end point → region created (arming auto-clears after creation; Esc cancels the pending start marker)
- **Pure click on empty waveform** = seek the play cursor (works whether or not a type is armed; click-click region uses the same clicks for both seek + marker)
- **Click on an existing region in the waveform** = highlight (pink glow) its row in the list below + scroll it into view
- **Click on a row in the list** (in the empty area, not on inputs) = same highlight + seek the play cursor to that region's start
- Drag the body of an existing region = move it; drag the edges = resize (handled natively by WaveSurfer)
- Region's `start`/`end` are stored in original-time (pre-trim); the on-screen position is `original - trimOffset`

**Coordinate notes for future work on the editor**:
- WaveSurfer 7 renders into a shadow DOM inside the first child of the container; `wsRoot.getBoundingClientRect()` is NOT reliably the wave's actual bounds
- Use `ws.renderer.wrapper` (full wave width, position shifts with scroll) for converting clientX → time. Falls back to `scrollContainer` (with `scrollLeft` + `scrollWidth` math) and then shadow-DOM probing. See `getTimeAt()` inside `installManualDragSelect` in `public/admin/index.html`
- Pointer capture is delayed until the drag-threshold (4px) is crossed — captures during pure clicks would block WaveSurfer's seek behavior
- Pure click without movement = explicit `ws.seekTo(...)` call, since pointer capture (if it had been set) blocks WaveSurfer's own click-to-seek

**Trackpad / scroll gestures on the waveform**:
- **Pinch (wheel + ctrlKey)** → smooth multiplicative zoom (`Math.exp(-deltaY * 0.012)`); also handles Safari's legacy `gesturestart/change/end` events
- **Two-finger horizontal scroll** → seeks the playhead through the audio (NOT just panning the view). Sensitivity scales with current px/sec so zoomed-in scrubbing is fine-grained while zoomed-out scrolling jumps faster. The view auto-pans to keep the playhead visible (margin 15%) when zoomed
- Zoom range clamped 0–800 px/sec; double-click on knobs resets to default

**BPM + key detection** (lazy-loaded, only when "🎯 detect" is clicked):
- **BPM**: `web-audio-beat-detector` (esm.sh, ~30KB). Calls `guess()` for `{ bpm, offset }`; falls back to `analyze()` for just the BPM. Result populates the BPM and offset fields, auto-enables the grid overlay
- **Key**: in-house chromagram + Albrecht-Shanahan (2013) profiles + bass-region weighting (2.2× for 60–260Hz). Uses `fft.js` (esm.sh, ~3KB) for FFT, then correlates against the 24 major/minor profiles. Returns the best match plus top alternatives — a `↻` button next to the key field cycles through them
- Both detections work in browser only; nothing about BPM or key is computed server-side
- BPM, offset, and key are persisted in `edits.bpm` / `edits.bpmOffset` / `edits.musicalKey` and shown in the public player overlay (e.g. `2026-05-13 · 124.0 BPM · A minor`) so a venue/festival opening a share link sees the musical context at a glance

**Beat grid overlay** (canvas on top of the waveform):
- Toggle "show grid" in the tempo bar
- Lines computed as `60 / bpm` seconds apart from the offset; every 4th line is a cyan "downbeat" (assumes 4/4)
- Re-rendered on `ws.zoom`, `ws.scroll`, `ws.redraw`, BPM/offset input change, and window resize
- It's pure math from the two inputs — accuracy depends on the user picking the right BPM + offset. For multi-tempo DJ sets the line-up drifts across the set (single-BPM assumption)

**sets.json schema:**
```json
{
  "sets": [
    {
      "slug": "set1",
      "title": "Set 1",
      "date": "2026-05-13",
      "audio": "/sets/set1.mp3",
      "duration": 1122,
      "originalExt": "wav",
      "edits": {
        "trimStart": 0, "trimEnd": 0,
        "fadeIn": 0, "fadeOut": 0,
        "normalize": true,
        "declip": false, "limiter": false, "highpass": false,
        "compressor": "",
        "eqLow": 0, "eqMid": 0, "eqHigh": 0,
        "reverb": 0, "stereoWidth": 0, "delayAmount": 0, "delayTime": 300,
        "bpm": 124.0, "bpmOffset": 0.32, "musicalKey": "A minor",
        "volumeRegions": [],
        "effectRegions": [
          { "type": "volume", "start": 30, "end": 45, "params": { "gainDb": -6 } },
          { "type": "lowpass", "start": 60, "end": 75, "params": { "cutoff": 800 } },
          { "type": "eq", "start": 100, "end": 130, "params": { "freq": 80, "gain": 6, "q": 1 } },
          { "type": "saturation", "start": 200, "end": 220, "params": { "drive": 3 } }
        ]
      },
      "artwork": "/sets/artworks/set1.jpg",
      "tracklist": [{ "at": 0, "label": "Intro" }, { "at": 330, "label": "Artist - Track" }]
    }
  ]
}
```

## Worlds: Eze's other work as planets in the galaxy (Fábrica de trapos, ila, Tinto & Soda, Salamat Clot, …)

What Eze programs, shown as small ringed planets (`buildWorlds`, `worldCard`, `placeWorlds`, `updateWorlds` at the end of `index.astro`): a disc lit in its own palette colour with the link's logo or its name in its type style (`malvinas`, `serif`, `mono`), crossed by a tilted ring. A logo on a solid ground (ila's red square) turns the whole disc that colour (sampled from the logo's corner) and is cut into the circle, so it reads as one full planet. Each has its own place in the galaxy, out among the barrios, seeded by its URL (`placeWorlds`: radius 46–116, clear of the logo, the pieces, the nebulae and each other), so it stays put between visits; it turns on a small orbit of its own (90 s, on the universe's clock, still while paused or while you're at it). They were first floating DOM labels, then a ring around the logo; both were too noisy for Eze. Hovering names one (`elsewhere · host`); clicking flies there (from the galaxy's centre side, the planet to the left) and opens `#world-info` beside it: kicker, title, description, stack tags and `visit host ↗`, the only thing that leaves for the site. On a phone the panel sits at the bottom and the planet above it. Esc, `← all`, the brand or a click elsewhere goes back (`leaveWorld`). Piloting, a planet **moors** the balloon (`pilot.dock`) only if you mean it (Eze, 2026-11-24: with four planets the old sphere of 22 stopped him in almost any direction): within 1.15 of its size, not much above or below, heading at it, and slower than `MOOR_SPEED` (14 of `TOP` 22); flying past, over, under or at full speed, it lets you by. Moored: the journey pauses (no sinking, no gas spent, no wind, the wind streaks hold still), the camera steps aside so balloon and world sit on the left and the panel reads on the right, and the HUD says how to sail on; a fresh push of the stick or the burner leaves (`dockFree`: if you were still pushing on arrival, let go first), and it won't moor at the same world again until you've left its reach (`undock`). The default descriptions come from each project's own README / CLAUDE.md (no invented facts); Eze edits them in the admin.

Edited from the admin's **links** tab (add, edit, reorder, remove, upload a logo, write the description and the stack) → `PUT /api/frases/links` writes `links.json`, `POST /api/frases/links/image` stores logos in `links/` (both on the VPS only, excluded from rsync; under `/api/frases` so the existing nginx route serves them). Until `links.json` exists, `DEFAULT_LINKS` orbit (same list in the site and the admin): Fábrica de trapos (`https://trapos.xyz`, its own MalvinasSans font, kept in `public/fonts/`, don't delete it) and the ila logo (`public/img/ila.png`, from `~/Desktop/ila-nextjs/public/ila-logo.png`, linking to `https://www.ila-web.de`), Tinto & Soda (`https://www.tintoysodabcn.com`, `public/img/tintoysoda.svg`: its red line logo on the warm cream of its light-box sign) and Salamat Clot (`https://salamatclot.com`, `public/img/salamat.svg`: its firma in cream on the red of its sign, like its favicon), added 2026-11-24; their descriptions come from each repo's CLAUDE.md / brief. (`links.json` didn't exist on the VPS then: if it's ever saved from the admin, it replaces the defaults.)

## Works: things Eze made, as pieces of the archive (2026-11-24)

A **work** (`WORKS` in `index.astro`, `kind: 'work'`, id `w-<slug>`, Eze's galaxy only like the sets, not counted in the old `#NNN` numbering) is a piece whose plate is a picture of something interactive (`cover`, with alpha, so it floats in space; 1.5× a photo) and which, opened, *becomes* it: once you've arrived, `placeWork` lays an iframe of `embed` (a page of this site) exactly over the plate, at the page's own size `W`×`H` scaled to the plate (the cover is that same page shot at that size, so the swap doesn't show), fades it in when the page posts `cvReady`, then hides the plate under it (`workLive`). What hangs below (`H` is the plate, the iframe is 1.05·`W` tall) floats under it. The page sends back the keys it doesn't use (`cvKey`, re-dispatched on `window`), so Esc and piloting work after clicking into it. `#work-visit`, a round button like `play set`, links to `url`. No remove/describe buttons on a work.

First one: **the radio of Tinto & Soda** (2026-11-12, the day it was born): the 70s radio-cassette whose dial tuned their site (carta, Soda, hours, where) and whose cassette is the carta (side A food, side B drinks; choosing a track fast-forwards the tape). The owner chose the photo version on 2026-11-17, so it lives only in tinto_soda's tag `variantes-presentacion` (`src/components/Radio.astro`). `tools/tinto-radio/build.sh` builds it alone (`radio-page.astro`: transparent, already lit, key forwarding) from that tag with the **current** carta and hours from tinto_soda's main, into `public/obras/tinto-radio/` (base `/obras/tinto-radio`, assets in `_a/`), and retakes `cover.webp` with headless Chrome. Rerun it when the bar's carta changes, if the radio should follow. Its fonts come from Google Fonts like the rest of the page. Link the iframe to `…/index.html` (astro dev doesn't serve a folder's index from `public/`). On a phone the scaled radio is small; it's built for a laptop.

Second: **the lamp of Salamat Clot** (2026-11-20, `salamat-lampara`, linked from the Salamat planet like the radio from Tinto's): the opening scene of salamatclot.com (the real brick wall, the five bulbs lighting one by one, electric rays writing «Salamat Clot», the neon, the gauge "GLUTEN · ppm" coming down to 0, then "100% sin gluten."), its `Escena.astro` alone at 1000×525 (the photo's 1772×930, uncropped). `tools/salamat-lampara/build.sh` builds it from salamat's main (its `public/` left out) into `public/obras/salamat-lampara/` and shoots the cover with `cover.mjs` (Puppeteer from the cv project and the installed Chrome, in real time: headless Chrome's virtual time stalls the animation halfway). It's `fresh`: an animation that plays once, so it loads only on arrival and is unloaded once you leave, to play from the dark wall on every visit. Third: **the shutter of La Fuerza Café** (2026-11-10, `la-fuerza-persiana`, from the La Fuerza planet, `https://lafuerzabcn.pages.dev` until the café has its domain): its whole home page at 1280×800 (narrower, the hero stacks and the logo falls out of frame), opening with the pink shutter: the brandbook's icons one by one, the mural of the woman with the lion (signed @gabobenad, as on the real shutter), "Toca la estrella"; touched (or after 15 s, as on the site) it rolls up onto the hero. `tools/la-fuerza/build.sh` builds it from fuerza's main: it removes the shutter's same-origin check (the iframe is same-origin, so the site would skip it), keeps only the home, moves the site's `/svg/ /img/ /galeria/` paths under the base, and injects `inject.html` (links open the real site in a new tab, keys back to the universe, `cvReady`); cover by `cover.mjs` (width, height and wait are arguments). `fresh`. While testing, a joystick left connected stepped through pieces and flew on by itself: suspect the pad before the code.
Fourth: **Caras** (2026-11-25, `w-caras`, on its own, tied to no planet or project): the morphing faces (see
"Morphing faces"), embedded as `/caras/?obra=1`: a transparent canvas (the faces are summed with premultiplied alpha),
so the face floats among the stars; it posts `cvReady` after its first frames and hands every key back (`cvKey`),
using none. Its cover (`public/obras/caras/cover.webp`) is the first face with its mask, in the same square framing,
written by `tools/caras/preparar.py`. As the newest piece by date, the nova shines on it.
A work's `frameH` is how tall its live page is drawn (the radio's 1050 lets its papers hang below).


A link may name a work (`work: 'tinto-radio'` on Tinto & Soda): its panel then shows `#world-work` ("La radio de Tinto & Soda · 2026·11 · Tanu takes you there →"), and moored there E / ● right does the same (`goWithTanu`). Tanu appears at once 28 ahead of the balloon, facing the way, out of a burst of star dust (`tanu.appear`: Eze didn't want to wait while she swam over), and tows it like a journey: in an arc up over the barrios and down (a straight line ran the chase camera through the plates in between), to just past the piece; she names it in `#arrival` and the piece opens from the basket. From the mouse view of the planet the balloon takes off first (`enterPilot`), so it's the same journey (~30 s from the planet).

Fábrica de trapos used to live here as `/tu-trapo`; since 2026-07-22 it's its own project (`ezecodo/trapos`, `trapos.xyz`, notes in `~/Desktop/dev/trapos/CLAUDE.md`).

## Future
- **Flying together** (shared balloons + spatial voice, family only): roadmap in `docs/vuelos-juntos.md`, decided with Eze 2026-11-04. WebSocket in the uploader for positions, WebRTC + self-hosted coturn for voice.
- Telegram bot integration (n8n workflow) calling `POST /api/sets` from the existing bot, so sets can be uploaded via Telegram like frases.
- Optional nginx tuning: dedicated `location /sets/` with `Cache-Control: public, max-age=31536000, immutable` for cleaner audio caching.
