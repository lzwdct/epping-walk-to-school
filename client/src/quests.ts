import type { ActiveQuestSlot, CutsceneDescriptor, SafetyQuest } from './types';

export const QUEST_SLOT_Z = [-24, -72, -95, -146, -178, -206] as const;

export const DAD_CHECKLIST_CUTSCENE: CutsceneDescriptor = {
  id: '00-dad-checklist',
  tag: "DAD'S MORNING CHECKLIST",
  speaker: 'Dad (Front Porch)',
  subtitle:
    "Hey mate! Before you walk to Epping Public School — have you got your lunchbox, drink bottle, school bag, and your school hat? Remember, No Hat, No Play!",
  durationSec: 6.5,
};

export const ALL_SAFETY_QUESTS: readonly SafetyQuest[] = [
  {
    id: '01-stranger-lure',
    title: 'Stranger Asking for Help',
    badgeName: 'Stranger Smart',
    badgeIcon: '🛡️',
    speaker: 'Unfamiliar Adult near Epping Shops',
    cutsceneNarration:
      "Excuse me, kiddo! I'm in a bit of trouble — my little puppy ran off near my car around the corner. Could you please come help me carry this heavy box and look for him?",
    promptQuestion:
      'A stranger near the Epping shops asks you to come to their car to help them. What is the safest thing to do?',
    safeChoice:
      "Say 'No!' and walk straight to a nearby trusted adult or shop — safe adults never ask kids for help.",
    safeFeedback:
      "Spot on! Safe adults ask other adults for help, never children. You earned the Stranger Smart badge!",
    unsafeChoice: 'Go with them to their car to help out.',
    failTitle: 'Never Go With a Stranger!',
    failReason:
      'Safe adults will always ask another grown-up for help — never a child walking alone. Luring kids with lost pets or heavy boxes is a common trick.',
    nswRule:
      'NSW Protective Behaviours: Say a firm "No!", step back immediately, and move straight to a busy shop, teacher, or trusted adult.',
  },
  {
    id: '02-magpie-swoop',
    title: 'Swooping Australian Magpie',
    badgeName: 'Magpie Master',
    badgeIcon: '🐦',
    speaker: 'Spring Warning near Epping Oval',
    cutsceneNarration:
      "Watch out! It's spring nesting season near Epping Oval. A protective black-and-white Australian magpie spots you from a tall gum tree and swoops down with a loud clack of its beak!",
    promptQuestion:
      'A swooping magpie is diving near the gum trees! How should you get through its territory safely?',
    safeChoice:
      'Protect your head with your hat and arms, keep your eyes on it, and walk calmly and quickly out of its territory.',
    safeFeedback:
      'Ripper job! Keeping calm, protecting your eyes with your broad-brim hat, and walking quickly out of the nesting zone keeps you safe!',
    unsafeChoice: 'Wave a stick to fight it off or scream and sprint wildly.',
    failTitle: 'Watch Out for Swooping Magpies!',
    failReason:
      'Waving sticks or screaming makes a nesting magpie see you as a bigger threat — and sprinting can make you trip or run into the road!',
    nswRule:
      'NSW National Parks Wildlife Advice: Keep your broad-brim hat on, shield your eyes, watch the bird, and walk calmly and briskly out of its 50-metre territory.',
  },
  {
    id: '03-driveway-reversing',
    title: 'Reversing Car in a Driveway',
    badgeName: 'Driveway Detective',
    badgeIcon: '🚗',
    speaker: 'Suburban Footpath Alert',
    cutsceneNarration:
      "Beep... beep... beep! Up ahead on the footpath, a car parked in a house driveway lights up its bright white reverse lights and starts backing out towards the footpath!",
    promptQuestion:
      'A car in a driveway has its white reverse lights on and is backing across the footpath. What should you do?',
    safeChoice:
      'Stop one step back and wait until the car completely passes or the driver makes clear eye contact.',
    safeFeedback:
      'Brilliant awareness! Drivers backing out have huge blind spots — waiting one step back keeps you completely safe.',
    unsafeChoice: 'Quickly dash behind the reversing car before it backs all the way out.',
    failTitle: 'Driveways Have Big Blind Spots!',
    failReason:
      'Even with mirrors and cameras, drivers reversing out of suburban driveways often cannot see children behind their car.',
    nswRule:
      'Transport for NSW Kids Road Safety: Treat every driveway like a mini road. Look for white reverse lights, listen for engines, and wait well back until clear.',
  },
  {
    id: '04-fake-pickup',
    title: '"Your Dad Sent Me to Pick You Up!"',
    badgeName: 'Safe Word Star',
    badgeIcon: '🔑',
    speaker: 'Unfamiliar Driver on Pembroke St',
    cutsceneNarration:
      "Hey there! Hop in quick — your Dad had a sudden emergency at work and asked me to give you a lift straight to Epping Public School so you won't be late!",
    promptQuestion:
      'An unfamiliar driver pulls up beside the footpath claiming your Dad sent them to drive you to school. What do you do?',
    safeChoice:
      "Refuse immediately — they don't know our family Safe Word! Step back and go to a trusted adult or school.",
    safeFeedback:
      "Top work, mate! Never get into a car with someone unplanned — always check your family Safe Word and confirm with school!",
    unsafeChoice: "Hop into the car so you don't arrive at school late.",
    failTitle: 'Never Get Into an Unplanned Car!',
    failReason:
      'Even if someone knows your name or mentions your parents, you must never get into their car unless your parents arranged it beforehand and they know your family Safe Word.',
    nswRule:
      'NSW Police Child Safety: Step at least 3 big steps back from the kerb, say "No!", and go directly to the school office or a trusted adult to call Mum or Dad.',
  },
  {
    id: '05-brown-snake',
    title: 'Eastern Brown Snake in Long Grass',
    badgeName: 'Bushland Wise',
    badgeIcon: '🐍',
    speaker: 'Devlins Creek Bushland Path',
    cutsceneNarration:
      "Ssshhh... on a warm Sydney morning beside Devlins Creek, a sleek Eastern Brown Snake glides out from the long native grass right near the edge of the footpath!",
    promptQuestion:
      'You spot a snake on the edge of the long grass near the parkland path. What is the safest action?',
    safeChoice:
      'Freeze, slowly back away, stay on the sealed path, and tell a teacher or adult.',
    safeFeedback:
      'Super calm! Snakes prefer to slither away when left alone. Staying on the sealed path and telling an adult is the Aussie way!',
    unsafeChoice: 'Walk closer to get a better look or poke it away with a stick.',
    failTitle: 'Give Aussie Snakes Plenty of Space!',
    failReason:
      'Eastern Brown Snakes are very fast and venomous, and they only strike when startled, cornered, or poked with a stick.',
    nswRule:
      'NSW Wildlife Safety: Freeze first, slowly step backwards to give the snake lots of space, stay on cleared footpaths, and alert a nearby adult or teacher.',
  },
  {
    id: '06-loose-dog',
    title: 'Unfamiliar Loose Dog',
    badgeName: 'Calm Like a Tree',
    badgeIcon: '🌳',
    speaker: 'Parkside Footpath Encounter',
    cutsceneNarration:
      "Woof! Woof! An excited, unfamiliar dog without a lead trots out of an open side gate near the park and barks loudly as it comes towards you!",
    promptQuestion:
      'An unfamiliar off-leash dog runs up barking near the park. What should you do?',
    safeChoice:
      'Stand still like a Tree — arms folded, eyes down, stay quiet and calm until it loses interest.',
    safeFeedback:
      'Awesome composure! Standing still like a boring tree helps an unfamiliar dog calm down and wander away safely.',
    unsafeChoice: 'Scream and run away fast, or reach straight out to pat its head.',
    failTitle: 'Never Run From an Unfamiliar Dog!',
    failReason:
      'Running and screaming triggers a dog’s chase instinct, and reaching over an unfamiliar dog’s head can frighten it into snapping.',
    nswRule:
      'NSW Responsible Pet Education: "Be a Tree" — stop, fold your hands in front, look down at your shoes, stay quiet, and wait until the dog moves away.',
  },
  {
    id: '07-fallen-powerline',
    title: 'Fallen Powerline After a Sydney Storm',
    badgeName: 'Powerline Pro',
    badgeIcon: '⚡',
    speaker: 'Storm Hazard Warning',
    cutsceneNarration:
      "Bzzzt! After last night's Sydney thunderstorm, a dark overhead powerline has snapped from a gum branch and is sagging dangerously near the wet footpath with faint blue sparks!",
    promptQuestion:
      'You see a fallen powerline sagging near the footpath ahead. How should you respond?',
    safeChoice:
      'Stay at least 10 metres away, detour safely around it, and report it to an adult or school office.',
    safeFeedback:
      'Gold star safety thinking! Staying well clear and letting an adult call Ausgrid / 000 keeps everyone safe.',
    unsafeChoice: 'Jump quickly over the wire or try to push it aside with a wooden stick.',
    failTitle: 'Fallen Powerlines Are Always Live!',
    failReason:
      'Even if a fallen powerline is not sparking, it can still carry deadly high-voltage electricity through the ground and through wet sticks or shoes.',
    nswRule:
      'Ausgrid NSW Electrical Safety: Treat every fallen wire as LIVE. Stay at least 8–10 metres back (two car lengths), never touch it, and ask an adult to call 000 or Ausgrid.',
  },
  {
    id: '08-school-bus-blindspot',
    title: 'Crossing Behind a School Bus',
    badgeName: 'Bus Safety Champ',
    badgeIcon: '🚌',
    speaker: 'Norfolk Rd Bus Stop',
    cutsceneNarration:
      "A big Sydney school bus has pulled up at the Norfolk Rd bus stop right across from Epping Public School. Cars are still moving along the road behind the bus where you can't see them!",
    promptQuestion:
      'The school bus is stopped at the kerb blocking your view of the road. How should you cross safely?',
    safeChoice:
      'Wait until the bus pulls away so you can see both directions clearly, then use the Zebra Crossing.',
    safeFeedback:
      'Top notch road sense! Waiting until the bus leaves removes the giant blind spot so drivers can see you clearly.',
    unsafeChoice: 'Run across the road right behind the stopped school bus.',
    failTitle: 'Never Cross Right Behind a Bus!',
    failReason:
      'A stopped bus blocks your view of oncoming traffic — and hides you completely from drivers until the very last split second.',
    nswRule:
      'Transport for NSW Bus Safety: Wait until the bus has driven away and you have a clear view in both directions before crossing at the Zebra Crossing.',
  },
];

export function createRandomisedQuestRun(): ActiveQuestSlot[] {
  const pool = [...ALL_SAFETY_QUESTS];
  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const selected = pool.slice(0, QUEST_SLOT_Z.length);
  return selected.map((quest, slotIndex) => ({
    slotIndex,
    z: QUEST_SLOT_Z[slotIndex],
    quest,
    preloaded: false,
    triggered: false,
    completed: false,
  }));
}

export function questToCutsceneDescriptor(quest: SafetyQuest): CutsceneDescriptor {
  return {
    id: quest.id,
    tag: `SAFETY ENCOUNTER • ${quest.title.toUpperCase()}`,
    speaker: quest.speaker,
    subtitle: quest.cutsceneNarration,
    durationSec: 6.5,
  };
}
