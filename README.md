# Epping Safe Walk 🏫🇦🇺

An interactive 3D single-player educational road and child safety walking game set on a sunny morning in **Epping, Sydney NSW 2121** — walking from home to **Epping Public School (2–16 Norfolk Rd, Epping NSW 2121)**.

Built 100% in Australian English on the Google stack (**Vite + TypeScript + Three.js**, **Google Veo 3.1** cutscene pipeline, and **Firebase Hosting**).

## Features

- **Stylised Epping NSW 2121 3D World**: Red-brick Aussie federation homes, pale-bark eucalyptus gum trees, blooming purple jacarandas, Epping Station Plaza, Epping Oval parkland, Devlins Creek bushland path, Sydney bus shelter, flashing 40 km/h NSW School Zone signs, and the welcoming **Epping Public School** gate.
- **Authentic Australian Left-Hand Drive Traffic & Zebra Crossings**:
  - **Crandon Rd / Oxford St (Unmarked Local Road)**: Cars do **not** stop automatically — players must *Stop, Look Right, Left, Right, Listen, Think* and wait for a clear gap.
  - **Pembroke St (Zebra Crossing)**: Walking onto the white stripes makes oncoming vehicles smoothly decelerate and come to a full stop. Crossing away from the stripes risks oncoming traffic!
  - **Norfolk Rd (40 km/h School Zone + Zebra Crossing)**: Slower school-zone traffic with NSW dragon's teeth road markings right outside school.
- **Dad's Morning Checklist (`00-dad-checklist`)**: Step off the front porch to check off your lunchbox, drink bottle, school bag, and broad-brim sun hat (*No Hat, No Play!*).
- **8 Research-Backed Australian Child Safety Challenges (6 Randomised Each Run)**:
  1. `01-stranger-lure` — Stranger asking a child for help near Epping shops
  2. `02-magpie-swoop` — Springtime swooping Australian magpie near Epping Oval
  3. `03-driveway-reversing` — Car reversing out of a suburban driveway
  4. `04-fake-pickup` — *"Your Dad sent me to pick you up!"* (Family Safe Word)
  5. `05-brown-snake` — Eastern Brown Snake beside Devlins Creek long grass
  6. `06-loose-dog` — Unfamiliar off-leash barking dog (*Stand Still Like a Tree*)
  7. `07-fallen-powerline` — Live sagging powerline after a Sydney storm
  8. `08-school-bus-blindspot` — Waiting for a Norfolk Rd school bus to pull away before crossing
- **Hybrid Veo 3.1 + Animated Storybook Cutscene Player**:
  - Automatically plays `/assets/cutscenes/<id>.mp4` when Veo MP4 clips are present.
  - Seamlessly falls back to bespoke animated 2D Canvas storybook cutscenes with subtitles and optional `en-AU` Web Speech API narration when MP4s are not yet generated — 100% playable out of the box!
- **Mastery Loop**: Any single unsafe choice or traffic mistake opens a supportive **NSW Safety Lesson** and restarts from Home with a fresh randomised quest lineup.

## Controls

- **Keyboard**: `WASD` or `Arrow Keys` to walk along the footpath.
- **Mouse / Touch (Desktop & iPad)**: Click or tap anywhere on the ground to walk there.
- **Cutscenes**: Click **Skip (ESC)** or press `ESC` at any time; toggle Aussie voice narration or music in the top-right HUD.

## Local Development

```bash
cd client
npm install
npm run dev
```

Open the local Vite URL printed in your terminal (default `http://localhost:5173`).

### Production Build Check

```bash
cd client
npm run build
```

## Generating Veo 3.1 Cutscenes (Optional)

The game works immediately with built-in animated cutscenes. To upgrade any or all of the 9 scenes to real **Google Veo 3.1** MP4 videos:

1. **Preview prompts & estimated cost (no API calls):**
   ```bash
   python3 tools/assets/generate_veo_cutscenes.py --dry-run
   ```
2. **Generate via Gemini API:**
   ```bash
   export GEMINI_API_KEY="your-gemini-api-key"
   python3 tools/assets/generate_veo_cutscenes.py --model veo-3.1-lite-generate-001
   ```
3. **Or generate via Vertex AI:**
   ```bash
   export GCP_PROJECT_ID="your-gcp-project-id"
   python3 tools/assets/generate_veo_cutscenes.py --backend vertex --model veo-3.1-fast-generate-001
   ```
4. **Or compress clips downloaded manually from Google Flow:**
   Drop clips named `00-dad-checklist.mp4` .. `08-school-bus-blindspot.mp4` into `client/public/assets/cutscenes/` and run:
   ```bash
   ./tools/assets/optimize_video.sh
   ```

## Deploying to Firebase Hosting

```bash
cp .firebaserc.example .firebaserc
# Edit .firebaserc with your Firebase project ID
cd client && npm run build && cd ..
firebase deploy --only hosting
```

`firebase.json` is pre-configured with `public: "client/dist"`, SPA rewrites, and immutable 1-year `Cache-Control` headers for `/assets/**`.
