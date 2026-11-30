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
    'Morning mate! Got your lunchbox, water bottle, school bag, and school hat?',
    'Remember — No Hat, No Play! Stay alert and walk safely to Epping Public School.'
  ],
  narrationText:
    'Morning mate! Got your lunchbox, water bottle, school bag, and school hat? Remember — No Hat, No Play!',
  promptQuestion: 'Have you got your lunchbox, water bottle, school bag, and school hat?',
  choices: [
    {
      label: "Yes Dad! Lunchbox, water bottle, school bag & hat — I'm ready!",
      isSafe: true,
      feedbackTitle: 'Awesome Start, Mate!',
      feedbackBody:
        'Great job! Follow the golden footpath arrows along Oxford St, Pembroke St, Epping Oval, and Norfolk Rd.'
    },
    {
      label: 'Oops, no — I forgot my hat and water bottle!',
      isSafe: false,
      feedbackTitle: 'No Hat, No Play!',
      feedbackBody:
        'In Sydney schools you always need your broad-brim sun hat, water bottle, lunchbox, and bag packed before stepping out the front gate!'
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
    id: '03-driveway-reversing',
    order: 1,
    legName: 'Leg 1 — Oxford St East',
    badgeName: 'Driveway Detective',
    badgeIcon: '🚗',
    title: 'Reversing Car in the Driveway',
    speaker: 'Safety Alert — Oxford St',
    videoFile: '03-driveway-reversing.mp4',
    subtitleLines: [
      'Hold on! A family car ahead just put on its white reverse lights and is backing across your footpath!',
      'Drivers reversing out of driveways have huge blind spots behind their car.'
    ],
    narrationText:
      'Hold on! A car just put on its reverse lights and is backing across your footpath. What should you do?',
    promptQuestion: 'A car has its white reversing lights on in a driveway ahead. What do you do?',
    choices: [
      {
        label: 'Stop one step back and wait until the car finishes backing out or the driver sees you.',
        isSafe: true,
        feedbackTitle: 'Top Driveway Detective!',
        feedbackBody:
          'Spot on! White reverse lights and beeping mean a car is backing out. Always stop well clear of the driveway until it is completely safe.'
      },
      {
        label: 'Quickly dash behind the reversing car before it reaches the footpath.',
        isSafe: false,
        feedbackTitle: 'Danger — Reversing Blind Spot!',
        feedbackBody:
          'Never run behind a reversing car! Drivers often cannot see children behind tall SUVs or utes. Always stop well back and wait.'
      },
      {
        label: 'Step off the footpath onto Oxford Street to walk around the back of the car.',
        isSafe: false,
        feedbackTitle: 'Stay Off the Roadway!',
        feedbackBody:
          'Stepping onto the busy road to dodge a driveway puts you in live traffic! Wait patiently on the footpath until the driveway is clear.'
      }
    ],
    triggerPos: { x: 58.6, z: 62 },
    triggerRadius: 3.2,
    accentColor: '#ef4444',
    storybookTheme: 'driveway'
  },
  {
    id: '01-stranger-lure',
    order: 2,
    legName: 'Leg 1 — Oxford St Shops',
    badgeName: 'Safe Space Champion',
    badgeIcon: '🛡️',
    title: 'Stranger Asking for Help',
    speaker: 'Safety Alert — Oxford St Shops',
    videoFile: '01-stranger-lure.mp4',
    subtitleLines: [
      'Outside the Oxford Street shops, a stranger by a parked silver car asks you to come over and help them.',
      'Remember: safe adults NEVER ask children they do not know for help!'
    ],
    narrationText:
      'Outside the Oxford Street shops, a stranger asks you to come to their car to help. What should you do?',
    promptQuestion: 'A stranger by a parked car says they are in trouble and asks for your help. What do you do?',
    choices: [
      {
        label: 'Say "NO!", keep your distance, and tell a trusted adult inside the nearby shop.',
        isSafe: true,
        feedbackTitle: 'Brilliant Safe-Space Choice!',
        feedbackBody:
          'Safe adults ask other adults for help — never kids! Stepping away and going straight to a busy shop or trusted adult keeps you safe.'
      },
      {
        label: 'Walk over to their car to see if you can help them find what they lost.',
        isSafe: false,
        feedbackTitle: 'Never Go Near a Stranger’s Car!',
        feedbackBody:
          'Even if someone says they are in trouble or lost a pet, never follow them or go near their car. Say NO and get help from a trusted adult.'
      },
      {
        label: 'Stay by the car window and chat so you don’t seem rude.',
        isSafe: false,
        feedbackTitle: 'Safety Comes Before Politeness!',
        feedbackBody:
          'You never need to stay and chat with a stranger by a car. Keep a big safe distance and go straight to a busy shop or trusted adult.'
      }
    ],
    triggerPos: { x: 10, z: 62 },
    triggerRadius: 3.2,
    accentColor: '#8b5cf6',
    storybookTheme: 'stranger'
  },
  {
    id: '04-fake-pickup',
    order: 3,
    legName: 'Leg 2 — Pembroke St South',
    badgeName: 'Safe Word Star',
    badgeIcon: '🔐',
    title: '“Your Dad Sent Me to Pick You Up!”',
    speaker: 'Safety Alert — Pembroke St',
    videoFile: '04-fake-pickup.mp4',
    subtitleLines: [
      'An unfamiliar blue car slows down along Pembroke Street and the driver says your dad asked them to drive you to school.',
      'Never get into a car with anyone unless your parents arranged it and they know your family Safe Word!'
    ],
    narrationText:
      'An unfamiliar driver claims your dad asked them to pick you up and drive you to school. What should you do?',
    promptQuestion: 'A driver you do not know says Dad sent them to drive you to school. What do you do?',
    choices: [
      {
        label: 'Refuse firmly — they do not know our family Safe Word! Step back and go to a trusted adult or school.',
        isSafe: true,
        feedbackTitle: 'Smart Safe-Word Hero!',
        feedbackBody:
          'Spot on! Never hop into a car with someone you do not know, even if they mention Mum or Dad. Keep back from the kerb and find a trusted adult.'
      },
      {
        label: 'Hop into the car quickly so you are not late for school.',
        isSafe: false,
        feedbackTitle: 'Never Accept Unplanned Rides!',
        feedbackBody:
          'NSW Police warn kids never to enter a vehicle with anyone unless parents planned it ahead of time. Step away and tell a trusted adult immediately.'
      },
      {
        label: 'Lean right up to the open car door to ask them your dad’s name.',
        isSafe: false,
        feedbackTitle: 'Keep Back From the Kerb!',
        feedbackBody:
          'Never step right up to an unfamiliar car door! Stay well back on the footpath, say NO loudly, and head straight to a trusted adult or school.'
      }
    ],
    triggerPos: { x: 0, z: 42 },
    triggerRadius: 3.2,
    accentColor: '#6366f1',
    storybookTheme: 'stranger'
  },
  {
    id: '07-fallen-powerline',
    order: 4,
    legName: 'Leg 2 — Pembroke St North',
    badgeName: 'Storm Safety Pro',
    badgeIcon: '⚡',
    title: 'Fallen Powerline After a Sydney Storm',
    speaker: 'Electrical Safety Alert',
    videoFile: '07-fallen-powerline.mp4',
    subtitleLines: [
      'Careful! After last night’s Sydney storm, a dark electrical powerline is sagging and sparking beside the wet footpath!',
      'Always treat EVERY fallen wire as live and deadly — stay at least 10 metres away.'
    ],
    narrationText:
      'Careful! A fallen electrical powerline is sparking beside the wet footpath after the storm. What should you do?',
    promptQuestion: 'You spot a fallen powerline sparking beside the wet footpath. What do you do?',
    choices: [
      {
        label: 'Stay at least 10 metres away, detour safely around it, and tell an adult or the school office.',
        isSafe: true,
        feedbackTitle: 'Top Storm Safety Pro!',
        feedbackBody:
          'Well done! Ausgrid and Endeavour Energy warn never to go within 10 metres of a fallen wire — electricity can travel through wet ground!'
      },
      {
        label: 'Take a big running jump right over the wire so your shoes don’t touch it.',
        isSafe: false,
        feedbackTitle: 'Danger — Live Powerline!',
        feedbackBody:
          'Never jump over a fallen wire! High-voltage electricity can arc through air and travel through wet ground up to 10 metres away.'
      },
      {
        label: 'Push the wire off the footpath using a dry gum-tree branch.',
        isSafe: false,
        feedbackTitle: 'Never Poke a Fallen Wire!',
        feedbackBody:
          'Even a wooden stick can conduct deadly high-voltage electricity — especially when damp! Stay 10 metres back and alert an adult immediately.'
      }
    ],
    triggerPos: { x: 0, z: 4 },
    triggerRadius: 3.2,
    accentColor: '#eab308',
    storybookTheme: 'unmarked'
  },
  {
    id: '06-loose-dog',
    order: 5,
    legName: 'Leg 2 — Pembroke St Jacaranda Walk',
    badgeName: 'Stand Like a Tree',
    badgeIcon: '🐕',
    title: 'Unfamiliar Loose Dog',
    speaker: 'Animal Safety Alert',
    videoFile: '06-loose-dog.mp4',
    subtitleLines: [
      'Near the park benches, an unfamiliar dog without a leash spots you and trots over barking excitedly!',
      'Running or screaming can trigger a dog to chase — staying still like a tree helps it calm down.'
    ],
    narrationText:
      'An unfamiliar dog without a leash trots over barking excitedly. What is the safest thing to do?',
    promptQuestion: 'An unfamiliar dog without a leash runs toward you barking. What should you do?',
    choices: [
      {
        label: 'Stand still like a Tree — fold your arms, look down, stay quiet and calm until it walks away.',
        isSafe: true,
        feedbackTitle: 'Stand-Like-a-Tree Champion!',
        feedbackBody:
          'Ripper choice! Standing still with arms folded and no direct eye contact makes you boring to a loose dog so it safely loses interest.'
      },
      {
        label: 'Scream and sprint as fast as you can down Pembroke Street.',
        isSafe: false,
        feedbackTitle: 'Never Run From a Loose Dog!',
        feedbackBody:
          'Running triggers a dog’s chase instinct — and dogs are much faster than people! Stand still like a Tree and stay quiet.'
      },
      {
        label: 'Reach your hand straight over its head to pat it and offer your lunch.',
        isSafe: false,
        feedbackTitle: 'Never Pat Unfamiliar Dogs!',
        feedbackBody:
          'Reaching toward an excited, unknown dog can startle it into nipping. Always Stand Like a Tree and only pat dogs when an owner says it’s okay.'
      }
    ],
    triggerPos: { x: 24, z: -22 },
    triggerRadius: 3.2,
    accentColor: '#06b6d4',
    storybookTheme: 'scooter'
  },
  {
    id: '02-magpie-swoop',
    order: 6,
    legName: 'Leg 3 — Epping Oval Parkland',
    badgeName: 'Magpie Whisperer',
    badgeIcon: '🐦',
    title: 'Swooping Australian Magpie',
    speaker: 'Spring Wildlife Alert',
    videoFile: '02-magpie-swoop.mp4',
    subtitleLines: [
      'Heads up! It is spring nesting season beside Epping Oval, and an Australian magpie dives down from a tall gum tree!',
      'Keep your hat on, protect your eyes, and walk steadily out of its territory.'
    ],
    narrationText:
      'Heads up! A swooping Australian magpie just dived down from the gum tree beside Epping Oval. What should you do?',
    promptQuestion: 'A spring magpie swoops near Epping Oval. What is the safest move?',
    choices: [
      {
        label: 'Protect your head with your hat and arms, watch it calmly, and walk briskly out of its zone.',
        isSafe: true,
        feedbackTitle: 'True Aussie Wildlife Pro!',
        feedbackBody:
          'Awesome! Walking calmly with your hat on protects your eyes and keeps you safe from tripping or running into traffic.'
      },
      {
        label: 'Wave a big stick at the magpie to scare it back into the gum tree.',
        isSafe: false,
        feedbackTitle: 'Don’t Wave Sticks at Magpies!',
        feedbackBody:
          'Waving sticks makes nesting magpies think you are a bigger threat so they swoop harder! Shield your head and walk calmly out of the zone.'
      },
      {
        label: 'Take off your hat, look at the ground, and sprint blindly away.',
        isSafe: false,
        feedbackTitle: 'Keep Your Hat On & Eyes Up!',
        feedbackBody:
          'Your broad-brim school hat protects your head, and sprinting blindly can make you trip or run onto a road. Walk briskly and stay calm!'
      }
    ],
    triggerPos: { x: 52, z: -46 },
    triggerRadius: 3.2,
    accentColor: '#10b981',
    storybookTheme: 'magpie'
  },
  {
    id: '05-brown-snake',
    order: 7,
    legName: 'Leg 3 — Devlins Creek Bushland',
    badgeName: 'Bushland Guardian',
    badgeIcon: '🐍',
    title: 'Eastern Brown Snake in Long Grass',
    speaker: 'Bushland Safety Alert',
    videoFile: '05-brown-snake.mp4',
    subtitleLines: [
      'Whoa, freeze! Right beside the long grass along Devlins Creek, an Eastern Brown Snake slithers near the path!',
      'Australian snakes are shy — give them plenty of space and never poke long grass.'
    ],
    narrationText:
      'Whoa, freeze! An Eastern Brown Snake just slithered out of the long grass beside Devlins Creek. What should you do?',
    promptQuestion: 'You spot an Eastern Brown Snake near the edge of the path. What do you do?',
    choices: [
      {
        label: 'Freeze, slowly back away, stay on the clear sealed footpath, and tell a teacher or adult.',
        isSafe: true,
        feedbackTitle: 'Smart Bushland Guardian!',
        feedbackBody:
          'Well done! Freezing and backing away slowly gives the snake space to slither back into the bushland safely.'
      },
      {
        label: 'Throw a small pebble or poke near it with a stick so it leaves the footpath.',
        isSafe: false,
        feedbackTitle: 'Never Poke or Throw Things at Snakes!',
        feedbackBody:
          'Snakes only defend themselves when cornered or poked. Always freeze, back away slowly, and let it move off peacefully.'
      },
      {
        label: 'Step through the long bush grass off the path to walk around it.',
        isSafe: false,
        feedbackTitle: 'Stay Out of Long Grass!',
        feedbackBody:
          'You cannot see where other snakes are hiding in long grass! Stay on the clear paved footpath, give it wide space, and tell an adult.'
      }
    ],
    triggerPos: { x: 52, z: -74 },
    triggerRadius: 3.2,
    accentColor: '#22c55e',
    storybookTheme: 'snake'
  },
  {
    id: '08-school-bus-blindspot',
    order: 8,
    legName: 'Leg 4 — Norfolk Rd 40 km/h School Zone',
    badgeName: 'School Zone Hero',
    badgeIcon: '🚌',
    title: 'Crossing Behind a School Bus',
    speaker: 'NSW 40 km/h School Zone',
    videoFile: '08-school-bus-blindspot.mp4',
    subtitleLines: [
      'Almost at Epping Public School! A big blue-and-white Sydney bus is stopped right across from the school gate on Norfolk Road.',
      'Never dash across behind or in front of a stopped bus — passing drivers cannot see you!'
    ],
    narrationText:
      'Almost at Epping Public School! A big bus just stopped right across from the school gate on Norfolk Road. What should you do?',
    promptQuestion: 'A big Sydney bus is stopped on Norfolk Road across from school. How do you cross?',
    choices: [
      {
        label: 'Wait until the bus pulls away or walk to the supervised School Zebra Crossing to cross safely.',
        isSafe: true,
        feedbackTitle: 'Norfolk Rd School Zone Hero!',
        feedbackBody:
          'Brilliant! Transport for NSW teaches kids never to cross right behind or in front of a bus — wait until it leaves and use the crossing!'
      },
      {
        label: 'Run straight across Norfolk Road right behind the stopped bus.',
        isSafe: false,
        feedbackTitle: 'Watch Out for Bus Blind Spots!',
        feedbackBody:
          'Passing drivers cannot see a child stepping out from behind a big bus! Always wait until the bus drives off and use the Zebra Crossing.'
      },
      {
        label: 'Duck quickly right in front of the bus windscreen so the bus driver sees you.',
        isSafe: false,
        feedbackTitle: 'Front of a Bus Is a Blind Spot Too!',
        feedbackBody:
          'Cars overtaking beside the bus STILL cannot see you stepping out from the front! Wait until the bus leaves and cross at the supervised Zebra Crossing.'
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
