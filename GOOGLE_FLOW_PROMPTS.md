# Google Flow (Veo 3) Cutscene Generation Guide / 구글 플로우 컷씬 제작 가이드

> **Google Flow Studio:** https://labs.google/fx/tools/flow  
> **Target Output Folder:** `client/public/assets/cutscenes/`  
> **Format:** 16:9 Landscape (`1280x720`), H.264 MP4 + AAC audio (`<= 4 MB` per clip)

---

## 🇰🇷 빠른 제작 방법 (3단계)

1. **Google Flow 접속:** [https://labs.google/fx/tools/flow](https://labs.google/fx/tools/flow) 로그인 후 **New Project** 클릭 → 모델 **Veo 3 (Quality 또는 Fast)**, 화면 비율 **16:9 (Landscape)** 선택.
2. **프롬프트 복사 및 생성:** 아래 9개 영어 프롬프트를 하나씩 복사해 생성한 뒤, 다운로드한 파일 이름을 정확히 아래 파일명(`00-dad-checklist.mp4` ~ `08-school-bus-blindspot.mp4`)으로 변경하여 `client/public/assets/cutscenes/raw/` 또는 `~/Downloads/` 폴더에 저장합니다.
3. **원커맨드 자동 최적화 & 적용:** 프로젝트 루트에서 아래 명령어 1줄만 실행하면 FFmpeg가 자동으로 **720p H.264 + AAC (`faststart`, 4MB 이하)**로 변환해 게임에 바로 적용합니다!

```bash
./tools/assets/import_flow_videos.sh
# 또는 Downloads 폴더에서 바로 가져오기:
./tools/assets/import_flow_videos.sh ~/Downloads
```

## 🇦🇺 Quick Workflow (3 Steps)

1. Open [https://labs.google/fx/tools/flow](https://labs.google/fx/tools/flow), create a **New Project**, choose **Veo 3** with **16:9 Landscape** aspect ratio.
2. Generate each of the 9 clips below and save them with the exact filename (`00-dad-checklist.mp4` .. `08-school-bus-blindspot.mp4`) in `client/public/assets/cutscenes/raw/` (or `~/Downloads/`).
3. Run the 1-command importer from the project root:

```bash
./tools/assets/import_flow_videos.sh
```

> **Tip:** The game automatically preloads `/assets/cutscenes/<id>.mp4` and plays fullscreen with subtitles & sound. Any missing clip automatically falls back to the animated storyboard + Australian English narration (`en-AU`).

---

## 🎬 All 9 Ready-to-Copy Google Flow (Veo 3) Prompts

### 1. `00-dad-checklist.mp4` — Dad's Morning Checklist (Home Porch)
```text
Warm sunlit 3D Pixar-style animated family film, 16:9 widescreen, bright morning in Epping Sydney NSW Australia. On the timber front verandah of a classic Sydney red-brick Federation house with terracotta roof tiles and blooming purple jacaranda trees, a friendly Australian dad in a teal polo shirt smiles and waves enthusiastically while checking his 8-year-old child's broad-brim navy school sun hat and red backpack. Smooth gentle dolly-in camera motion, crisp natural sunlight, warm upbeat Australian morning atmosphere, friendly Australian dad voice saying: "G'day mate! Hat on, water bottle packed, ears open, and remember to Stop, Look, Listen, and Think!"
```

### 2. `01-reversing-driveway.mp4` — Reversing Ute in Driveway (Oxford St)
```text
Warm 3D Pixar-style animated educational scene, 16:9 widescreen, sunlit leafy Sydney suburban street in Epping NSW. An 8-year-old Australian primary school child in a navy-and-gold school uniform with a broad-brim navy hat stops safely back on the concrete footpath as a red Australian pickup ute slowly begins reversing down a brick house driveway, bright white reversing lights glowing and clear reversing beep-beep sound audible, gum trees swaying in the morning breeze. Smooth dynamic tracking camera showing clear depth between the child and the reversing tailgate, safe kid-friendly tone.
```

### 3. `02-stranger-car.mp4` — Unfamiliar Adult Near Oxford St Shops
```text
Warm 3D Pixar-style animated educational scene, 16:9 widescreen, bright Sydney morning outside colourful striped shopfront awnings and Epping Library on Oxford Street NSW. A dark sedan slows near the kerb while a confident 8-year-old child in a navy-and-gold school uniform and broad-brim navy hat immediately takes two calm steps back away from the road, shakes their head firmly, and turns briskly toward the bright, welcoming glass entrance of Epping Library where families and shopkeepers are visible. Smooth cinematic pan, clear reassuring educational mood, no scary visuals.
```

### 4. `03-unmarked-crossing.mp4` — Unmarked Oxford St Side-Street Crossing
```text
Warm 3D Pixar-style animated road safety scene, 16:9 widescreen, sunny Epping NSW residential side-street with NO zebra crossing and Australian left-hand drive traffic passing briskly in both lanes. An 8-year-old school child wearing a navy-and-gold Epping uniform and broad-brim navy sun hat stands safely one step back from the concrete kerb, clearly turning their head to look right, then left, then right again while listening attentively as two colourful sedans pass by. Crisp golden morning sunlight, smooth over-the-shoulder camera movement.
```

### 5. `04-pembroke-zebra.mp4` — Pembroke St Zebra Crossing & Flashing Beacons
```text
Warm 3D Pixar-style animated scene, 16:9 widescreen, blooming purple jacaranda trees lining Pembroke Street near Epping Station Sydney NSW. Bright white zebra crossing stripes across dark asphalt with flashing amber Belisha beacons on black-and-white striped poles and painted "LOOK RIGHT" road markings. An 8-year-old school child waits patiently at the kerb as an approaching blue hatchback smoothly brakes, bright red brake lights glowing, and comes to a complete stop before the white line; the smiling driver waves kindly through the windscreen. Cinematic smooth camera glide.
```

### 6. `05-e-scooter-footpath.mp4` — Fast Rider on Shared Footpath (Pembroke St)
```text
Warm 3D Pixar-style animated scene, 16:9 widescreen, sunlit purple jacaranda petals drifting gently down onto a wide concrete footpath in Epping NSW. A cheerful cyclist ringing a crisp brass bicycle bell ("ring-ring!") glides swiftly along the shared path behind an 8-year-old school child in a navy-and-gold uniform and broad-brim hat. The child hears the bell without headphones, stays calm, and walks smoothly on the left side of the footpath as the cyclist passes safely on the right with a friendly wave. Energetic smooth tracking shot.
```

### 7. `06-magpie-swoop.mp4` — Swooping Australian Magpie (Epping Oval)
```text
Warm 3D Pixar-style animated Australian nature scene, 16:9 widescreen, bright spring morning beside lush green Epping Oval cricket field and tall white-barked eucalyptus gum trees in Sydney NSW. A sleek black-and-white Australian magpie gracefully swoops down in an arc from a gum tree branch overhead with soft wing-whoosh audio. Below on the paved parkland path, an 8-year-old school child keeps their broad-brim navy sun hat securely on, stays calm without waving arms, glances up to keep an eye on the bird, and walks steadily onward out of the magpie zone. Dynamic uplifting camera sweep.
```

### 8. `07-devlins-creek-snake.mp4` — Long Grass Along Devlins Creek Bushland
```text
Warm 3D Pixar-style animated Australian bushland scene, 16:9 widescreen, sunlit Devlins Creek parkland path next to Epping Oval with tall mottled eucalyptus trees and lush thick green creek grass bordering a clean paved footpath. A bright red handball rolls off the concrete path into the tall grass verge where a glossy red-bellied black snake gently rustles away harmlessly into the undergrowth. An 8-year-old school child in a navy-and-gold uniform stops right on the paved path, keeps well back from the long grass, and walks calmly onward along the clear footpath. Smooth shallow-depth cinematic shot, educational and non-scary.
```

### 9. `08-school-bus-blindspot.mp4` — Norfolk Rd 40 km/h School Zone & Bus Blind Spot
```text
Warm 3D Pixar-style animated educational scene, 16:9 widescreen, sunny morning in a vibrant NSW 40 km/h School Zone on Norfolk Road outside heritage red-brick Epping Public School with Australian and NSW flags flying. Fluorescent yellow-green "40 SCHOOL ZONE" signs flash alternating amber wig-wag lights beside a large blue-and-white Sydney NSW School Bus stopped at the kerb with flashing amber lights. An 8-year-old child in a navy-and-gold uniform walks safely past the bus along the footpath toward a cheerful hi-vis Lollipop Crossing Supervisor holding a red STOP bat at the supervised school zebra crossing. Bright uplifting cinematic finale motion.
```
