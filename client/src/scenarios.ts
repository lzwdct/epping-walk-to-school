import type { ScenarioDef } from './types';

export const DAD_CHECKLIST_SCENARIO: ScenarioDef = {
  id: '00-dad-checklist',
  order: 0,
  legName: 'Home — Crandon Rd / Oxford St',
  badgeName: 'Morning Ready',
  badgeIcon: '🧢',
  title: "Dad's Morning Checklist",
  speaker: 'Dad on the Verandah',
  videoFile: '00-dad-checklist.mp4',
  subtitleLines: [
    "G'day mate! Before you head off to Epping Public School, let's do our quick safety check.",
    'Broad-brim navy hat on? Water bottle packed? Ears open — no headphones near roads!',
    'Remember: stay on the footpath and always Stop, Look, Listen, and Think before crossing.'
  ],
  narrationText:
    "G'day mate! Before you head off to Epping Public School, let's do our quick safety check. Broad-brim hat on, water bottle packed, ears open with no headphones, and remember to Stop, Look, Listen, and Think at every road. Ready to walk safely?",
  promptQuestion: 'Are you ready for a safe walk to Epping Public School?',
  choices: [
    {
      label: "Yes Dad! Hat on, ears open, and I'll Stop, Look, Listen & Think!",
      isSafe: true,
      feedbackTitle: 'Awesome Start, Mate!',
      feedbackBody:
        'Great job! Keep following the golden footpath chevrons along Oxford St, Pembroke St, Epping Oval, and Norfolk Rd.'
    },
    {
      label: "No worries Dad — I'll sprint with headphones on and race the cars!",
      isSafe: false,
      feedbackTitle: 'Hold On — Safety First!',
      feedbackBody:
        'Running near roads or wearing headphones stops you from hearing reversing cars, bike bells, and traffic. Always walk calmly with your ears and eyes alert.'
    }
  ],
  triggerPos: { x: 68, z: 64.5 },
  triggerRadius: 2.8,
  accentColor: '#f59e0b',
  storybookTheme: 'porch',
  isIntroChecklist: true
};

export const RANDOM_QUEST_POOL: ScenarioDef[] = [
  {
    id: '01-reversing-driveway',
    order: 1,
    legName: 'Leg 1 — Oxford St East',
    badgeName: 'Driveway Detective',
    badgeIcon: '🚗',
    title: 'Reversing Ute in the Driveway',
    speaker: 'Safety Alert — Oxford St',
    videoFile: '01-reversing-driveway.mp4',
    subtitleLines: [
      'Whoa! Listen to that beeping and look at those bright white lights on the ute in the driveway.',
      'The driver is reversing out towards the Oxford Street footpath and might not see a child behind the tailgate!'
    ],
    narrationText:
      'Whoa! Look at the white reversing lights and listen to the beeping on that ute in the driveway. Drivers reversing out can have big blind spots behind their car. What should you do right now?',
    promptQuestion: 'A ute has its white reversing lights on in a driveway ahead. What do you do?',
    choices: [
      {
        label: 'Stop well back on the footpath and wait until the ute finishes backing out.',
        isSafe: true,
        feedbackTitle: 'Top Driveway Detective!',
        feedbackBody:
          'Spot on! White reverse lights and engine noise mean a car is backing out. Always stop clear of the driveway until it is completely safe.'
      },
      {
        label: 'Quickly dash behind the ute before it reaches the footpath.',
        isSafe: false,
        feedbackTitle: 'Danger — Reversing Blind Spot!',
        feedbackBody:
          'Never run behind a reversing car! Drivers often cannot see children behind tall utes or SUVs. Always stop well back and wait.'
      }
    ],
    triggerPos: { x: 52, z: 62 },
    triggerRadius: 3.1,
    accentColor: '#ef4444',
    storybookTheme: 'driveway'
  },
  {
    id: '02-stranger-car',
    order: 3,
    legName: 'Leg 1 — Oxford St Shops',
    badgeName: 'Safe Space Champion',
    badgeIcon: '🛡️',
    title: 'Unfamiliar Adult by Oxford St Shops',
    speaker: 'Safety Alert — Epping Town Centre',
    videoFile: '02-stranger-car.mp4',
    subtitleLines: [
      'A car slows down near Oxford Street shops and an adult you do not know leans out the window.',
      '"Hey kiddo, your mum asked me to give you a lift to school — hop in, I have lollies!"'
    ],
    narrationText:
      'A car slows down near Oxford Street shops and an adult you do not know offers you a lift and lollies. Even if someone sounds friendly, what is the safe thing to do?',
    promptQuestion: 'An adult you do not know offers you a lift to school. What should you do?',
    choices: [
      {
        label: 'Say "NO!", step back from the kerb, and walk briskly into the busy Epping Library or shop to tell an adult.',
        isSafe: true,
        feedbackTitle: 'Brilliant Safe-Space Choice!',
        feedbackBody:
          'Never get into a car with someone unless your parents arranged it with a trusted family plan. Step away, yell NO if needed, and go straight to a safe public place.'
      },
      {
        label: 'Walk right up to the open car door to chat and see if they really know Mum.',
        isSafe: false,
        feedbackTitle: 'Keep Your Safe Distance!',
        feedbackBody:
          'Never walk close to an unfamiliar car or accept rides or treats. Step well back from the kerb and head immediately to a trusted adult or busy shop.'
      }
    ],
    triggerPos: { x: 10, z: 62 },
    triggerRadius: 3.1,
    accentColor: '#8b5cf6',
    storybookTheme: 'stranger'
  },
  {
    id: '03-unmarked-crossing',
    order: 2,
    legName: 'Leg 1 — Oxford St Side-Street',
    badgeName: 'Stop-Look-Listen Star',
    badgeIcon: '👀',
    title: 'Unmarked Side-Street Crossing',
    speaker: 'Road Safety Check',
    videoFile: '03-unmarked-crossing.mp4',
    subtitleLines: [
      'Ahead is a busy side-street off Oxford Street with NO zebra crossing or traffic lights.',
      'In Australia, cars drive on the LEFT — so the closest traffic comes from your RIGHT first!'
    ],
    narrationText:
      'Ahead is an unmarked side-street off Oxford Street with live traffic and no zebra crossing. In Australia, cars drive on the left. What is the safest way to cross?',
    promptQuestion: 'How should you cross this unmarked side-street on Oxford Street?',
    choices: [
      {
        label: 'Stop one step back from the kerb, Look Right, Look Left, Look Right again, Listen, and walk only when clear.',
        isSafe: true,
        feedbackTitle: 'Stop, Look, Listen, Think Pro!',
        feedbackBody:
          'Well done! Now watch the real cars carefully on the road ahead and cross only when both lanes are completely clear!'
      },
      {
        label: 'Jog straight across between moving cars because they will probably slow down for you.',
        isSafe: false,
        feedbackTitle: 'Never Assume Cars Will Stop!',
        feedbackBody:
          'At an unmarked road, drivers are not expecting a child to dart out. Always Stop back from the kerb, Look Right-Left-Right, Listen, and wait for a clear gap.'
      }
    ],
    triggerPos: { x: 31, z: 62 },
    triggerRadius: 3.0,
    accentColor: '#f97316',
    storybookTheme: 'unmarked'
  },
  {
    id: '04-pembroke-zebra',
    order: 4,
    legName: 'Leg 2 — Pembroke St Zebra Crossing',
    badgeName: 'Zebra Crossing Pro',
    badgeIcon: '🦓',
    title: 'Pembroke St Zebra Crossing',
    speaker: 'Safety Alert — Epping Station Plaza',
    videoFile: '04-pembroke-zebra.mp4',
    subtitleLines: [
      'You have reached the Pembroke Street Zebra Crossing near Epping Station with flashing amber beacons!',
      'Cars are approaching — remember, painted white stripes alone cannot stop a car until the driver actually brakes.'
    ],
    narrationText:
      'You have arrived at the Pembroke Street Zebra Crossing with flashing amber beacons. Cars are approaching along Pembroke Street. What should you do before stepping onto the white stripes?',
    promptQuestion: 'Before stepping onto the Pembroke Street Zebra Crossing, what must you do?',
    choices: [
      {
        label: 'Wait at the kerb, make eye contact with the drivers, and cross only after ALL cars come to a complete stop.',
        isSafe: true,
        feedbackTitle: 'Zebra Crossing Champion!',
        feedbackBody:
          'Spot on! Watch for the glowing red brake lights and wait until every car has completely stopped before walking steadily across.'
      },
      {
        label: 'Step straight out without looking because pedestrians always have right of way.',
        isSafe: false,
        feedbackTitle: 'Wait for Wheels to Stop!',
        feedbackBody:
          'Even at a zebra crossing, a distracted driver needs time to brake. Always wait at the kerb until cars stop completely and you make eye contact.'
      }
    ],
    triggerPos: { x: 0, z: 27.5 },
    triggerRadius: 3.0,
    accentColor: '#eab308',
    storybookTheme: 'zebra'
  },
  {
    id: '05-e-scooter-footpath',
    order: 5,
    legName: 'Leg 2 — Pembroke St Jacaranda Walk',
    badgeName: 'Footpath Smart',
    badgeIcon: '🔔',
    title: 'Fast Cyclist & E-Scooter Behind You',
    speaker: 'Safety Alert — Pembroke St',
    videoFile: '05-e-scooter-footpath.mp4',
    subtitleLines: [
      'Ring-ring! A fast rider zooms along the shared Jacaranda path behind you on Pembroke Street!',
      'Keeping predictable and alert on shared footpaths keeps everyone safe from collisions.'
    ],
    narrationText:
      'Ring-ring! You hear a bike bell coming fast from behind on the shared path along Pembroke Street. How should you react so nobody crashes?',
    promptQuestion: 'You hear a bell from a fast bike or e-scooter approaching behind you. What do you do?',
    choices: [
      {
        label: 'Keep calmly to the LEFT side of the footpath in a straight line so they can pass safely on your right.',
        isSafe: true,
        feedbackTitle: 'Smooth Shared-Path Skills!',
        feedbackBody:
          'Ripper choice! In Australia we keep left on footpaths too. Moving predictably to the left lets riders pass safely without sudden swerves.'
      },
      {
        label: 'Zig-zag suddenly across the footpath to dodge them while looking down at your shoes.',
        isSafe: false,
        feedbackTitle: 'Stay Predictable on Shared Paths!',
        feedbackBody:
          'Sudden zig-zags make it impossible for riders to pass safely. Always keep left, stay alert, and avoid stepping onto the road kerb.'
      }
    ],
    triggerPos: { x: 24, z: -22 },
    triggerRadius: 3.1,
    accentColor: '#06b6d4',
    storybookTheme: 'scooter'
  },
  {
    id: '06-magpie-swoop',
    order: 6,
    legName: 'Leg 3 — Epping Oval Parkland',
    badgeName: 'Magpie Whisperer',
    badgeIcon: '🐦',
    title: 'Swooping Magpie by Epping Oval',
    speaker: 'Spring Wildlife Alert',
    videoFile: '06-magpie-swoop.mp4',
    subtitleLines: [
      'Whoosh! An Australian magpie nesting near Epping Oval glides overhead during spring swooping season!',
      'It is only trying to protect its chicks — panicking or running into traffic is much more dangerous!'
    ],
    narrationText:
      'Whoosh! A nesting Australian magpie circles above the gum trees near Epping Oval. What is the safest way to get past without getting hurt?',
    promptQuestion: 'A spring magpie swoops near Epping Oval. What is the smartest move?',
    choices: [
      {
        label: 'Keep your broad-brim hat on, stay calm, keep watching it, and walk steadily out of its territory.',
        isSafe: true,
        feedbackTitle: 'True Aussie Wildlife Pro!',
        feedbackBody:
          'Awesome! Walking calmly with your hat on protects your eyes and avoids tripping or running onto the road. Magpie zones are usually only 50 metres wide.'
      },
      {
        label: 'Scream, wave sticks at the bird, and sprint blindly toward the street.',
        isSafe: false,
        feedbackTitle: 'Stay Calm Around Magpies!',
        feedbackBody:
          'Waving sticks agitates magpies even more, and sprinting blindly can cause falls or send you into traffic. Protect your eyes with your hat and walk calmly away.'
      }
    ],
    triggerPos: { x: 52, z: -46 },
    triggerRadius: 3.1,
    accentColor: '#10b981',
    storybookTheme: 'magpie'
  },
  {
    id: '07-devlins-creek-snake',
    order: 7,
    legName: 'Leg 3 — Devlins Creek Bushland',
    badgeName: 'Bushland Guardian',
    badgeIcon: '🌿',
    title: 'Long Grass Along Devlins Creek',
    speaker: 'Bushland Safety Alert',
    videoFile: '07-devlins-creek-snake.mp4',
    subtitleLines: [
      'Your handball rolls off the path into the thick long grass near Devlins Creek bushland!',
      'On warm Sydney mornings, shy native snakes like red-bellied black snakes love sunbathing in long creek grass.'
    ],
    narrationText:
      'A ball rolls into the thick long grass near Devlins Creek bushland! On warm Sydney days, native snakes can rest quietly in tall grass. What should you do?',
    promptQuestion: 'Something interesting is hidden in the thick long grass beside Devlins Creek. What do you do?',
    choices: [
      {
        label: 'Stay strictly on the paved parkland path and leave long bushland grass undisturbed.',
        isSafe: true,
        feedbackTitle: 'Smart Bushland Guardian!',
        feedbackBody:
          'Well done! Sticking to clear paved footpaths keeps both you and Sydney native wildlife completely safe.'
      },
      {
        label: 'Wade barefoot into the thick grass and poke around with a stick to look for it.',
        isSafe: false,
        feedbackTitle: 'Keep Out of Long Creek Grass!',
        feedbackBody:
          'Never reach or poke sticks into long grass, logs, or creek banks where Sydney snakes may be resting. Always stick to clear footpaths!'
      }
    ],
    triggerPos: { x: 52, z: -74 },
    triggerRadius: 3.1,
    accentColor: '#22c55e',
    storybookTheme: 'snake'
  },
  {
    id: '08-school-bus-blindspot',
    order: 8,
    legName: 'Leg 4 — Norfolk Rd 40 km/h School Zone',
    badgeName: 'School Zone Hero',
    badgeIcon: '🚌',
    title: 'Norfolk Rd School Bus Blind Spot',
    speaker: 'NSW 40 km/h School Zone',
    videoFile: '08-school-bus-blindspot.mp4',
    subtitleLines: [
      'A big blue-and-white Sydney NSW School Bus is stopped right outside Epping Public School on Norfolk Road!',
      'Its flashing lights warn drivers to slow to 40 km/h — AND the giant bus blocks drivers from seeing children darting past it.'
    ],
    narrationText:
      'A blue-and-white NSW School Bus is stopped on Norfolk Road right near Epping Public School. You want to cross to the school gate. What is the safest way?',
    promptQuestion: 'A big school bus is parked on Norfolk Road. How should you cross to Epping Public School?',
    choices: [
      {
        label: 'Walk past the bus to the supervised School Zebra Crossing and wait for the Lollipop Supervisor to signal you across.',
        isSafe: true,
        feedbackTitle: 'Norfolk Rd School Zone Hero!',
        feedbackBody:
          'Brilliant! Never cross right in front of or behind a bus. Always wait until the bus pulls away or use the supervised School Crossing!'
      },
      {
        label: 'Slip straight out into Norfolk Road right behind the parked school bus.',
        isSafe: false,
        feedbackTitle: 'Watch Out for Bus Blind Spots!',
        feedbackBody:
          'Cars passing a stopped bus cannot see you stepping out from behind it! Always walk to the supervised crossing or wait until the bus has driven off.'
      }
    ],
    triggerPos: { x: 52, z: -118 },
    triggerRadius: 3.2,
    accentColor: '#2563eb',
    storybookTheme: 'bus'
  }
];

export const ALL_SCENARIOS: ScenarioDef[] = [
  DAD_CHECKLIST_SCENARIO,
  ...RANDOM_QUEST_POOL
];

/**
 * Selects 6 random quests out of the 8 pool quests while keeping them sorted
 * in authentic geographic order along the 4 Epping legs.
 */
export function pickRunQuests(): ScenarioDef[] {
  const shuffled = [...RANDOM_QUEST_POOL];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, 6).sort((a, b) => a.order - b.order);
}
