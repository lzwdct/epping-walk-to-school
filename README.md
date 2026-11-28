# Epping Safe Walk to School (Epping NSW 2121)

A sunlit 3D quarter-view Three.js + TypeScript educational walking-to-school road safety game set along the real multi-turn route in **Epping, Sydney NSW 2121** — from **Home (Oxford St East)** to **Epping Public School (2–16 Norfolk Rd, Epping NSW 2121)**.

## Highlights

- **Authentic Epping NSW 2121 Multi-Turn Street Geometry**:
  - **Home (Crandon Rd / Oxford St East)**: Sydney red-brick Federation house, terracotta roof, timber verandah, picket fence, gum & jacaranda garden, and 3D Dad waving on the porch (`00-dad-checklist`).
  - **Leg 1 — Oxford St Westbound**: Leafy residences, reversing driveway ute hazard, Oxford St Shops & Epping Library, live **Unmarked Side-Street Crossing** with Australian left-hand drive cars, and **Epping Station (M1 / T9)** elevated rail corridor with an animated Sydney Metro train.
  - **Leg 2 — Pembroke St**: Station plaza, blooming purple Jacarandas with drifting petals, and **Pembroke St Zebra Crossing** with flashing amber Belisha beacons, `"LOOK RIGHT / LOOK LEFT"` markings, and cars that smoothly brake with glowing red brake lights to a complete stop.
  - **Leg 3 — Epping Oval & Devlins Creek**: Mowed Epping Oval cricket pitch & pavilion on the right, swaying mottled-bark Sydney eucalyptus bushland, creek shimmer, long grass verge, and a circling 3D Australian magpie overhead.
  - **Leg 4 — Norfolk Rd 40 km/h NSW School Zone**: Flashing fluorescent `40 SCHOOL ZONE` signs, blue-and-white Sydney NSW School Bus, **Supervised School Zebra Crossing** with animated Lollipop Crossing Supervisor, and **Epping Public School** with twin Australian & NSW flags, waving teacher, and victory confetti.
- **Live Google-Maps-Style Epping Minimap HUD**: Real-time street labels, green parks, rail corridor, zebra crossings, golden vs green quest pins, moving traffic dots, and pulsing player directional arrow.
- **Cinematic `<video>` Cutscene Pipeline**: Preloads `/assets/cutscenes/<id>.mp4` with fullscreen theatre playback, subtitles, mute/unmute, progress bar, and Skip (`ESC`), strictly holding the choice modal hidden until playback ends or Skip is pressed. Automatically falls back to an animated storyboard + `en-AU` Web Speech if an MP4 is not yet installed.

## Local Development & Build

```bash
cd client
npm install
npm run dev
```

Production TypeScript check & Vite bundle:

```bash
cd client
npx tsc --noEmit
npm run build
```

## Google Flow (Veo 3) Video Cutscenes

See [GOOGLE_FLOW_PROMPTS.md](./GOOGLE_FLOW_PROMPTS.md) for Korean + English instructions and all 9 ready-to-copy Veo 3 prompts, then run:

```bash
./tools/assets/import_flow_videos.sh
```

## Firebase Hosting

Configured for Firebase project `wdct-game-studio-syd` / site `wdct-epping-safe-walk` (`firebase.json` & `.firebaserc`) with immutable 1-year caching on `/assets/**`.
