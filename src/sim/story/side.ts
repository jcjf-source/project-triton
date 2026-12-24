/*
 * ############################  SPOILERS  ############################
 * Side stories: optional chapters, offered as a choice at the end of a
 * main chapter. Turning one down skips it; taking it plays it before the
 * story moves on.
 * ####################################################################
 */
import type { Choice, Mission, Objective } from '../campaign';
import { ASTRO, FIXER, JOSS, MARTA, MORAINE, VOICE } from './cast';

/** The choice that offers a side story, added to the end of a main chapter. */
function offer(station: string, flag: string, hint: string, take: Choice['say'], skip: Choice['say'], ask: Objective['say'] = []): Objective {
  return {
    kind: 'choose', station, hint, say: ask ?? [],
    options: [
      { id: `take-${flag}`, label: 'Take it on', flag: `side-${flag}`, say: take },
      { id: `skip-${flag}`, label: 'Not now', flag: `skipped-${flag}`, say: skip },
    ],
  };
}

// ================================================================ Okon's Scale (after Weighing Ghosts)

export const OFFER_OKON = offer(
  'parallax-observatory', 'okon', "Decide whether to help Dr. Okon weigh the gap itself.",
  [{ who: ASTRO, text: "Wonderful. Start at the Institute picket, out past Lumen. I'll aim the mirrors from here." }],
  [{ who: ASTRO, text: "Of course. Another time. The gap will still be there. That's rather the problem." }],
  [{ who: ASTRO, text: "Before you go. I could weigh more than you. I could weigh where the missing grams go, if someone would help me set the instruments. Nobody here will fly near the Hush Gate twice." }],
);

export const SIDE_OKON: Mission[] = [
  {
    id: 'okon-scale',
    act: 2,
    title: "Okon's Scale",
    reward: 1800,
    requires: 'side-okon',
    secret: 'The gap weighs what every jump ever made has left behind: about three million tonnes, and growing by a gram a minute.',
    objectives: [
      {
        kind: 'hold', system: 'glasswing', spot: { anchor: 'lumen-station', offset: [9400, 4600, 3400] }, label: 'Institute picket', radius: 350, seconds: 45,
        hint: "Hold by the Institute picket while Okon calibrates on your ship.",
        during: [
          { who: ASTRO, text: "Calibrating on you. You're a known weight now; I can measure everything else against you. That's an honour, in a way." },
          { who: 'Institute picket', text: 'Mass reading on passing ship: low by point four grams times {jumps}. Logged. Logged. Logged.' },
        ],
        say: [{ who: ASTRO, text: "Calibrated. Bad news: somebody's been in my mirror array. Half the segments are floating loose. Combine fingerprints all over it, metaphorically." }],
      },
      {
        kind: 'collect', system: 'glasswing', spot: { anchor: 'parallax-observatory', offset: [1500, 800, 1500] }, label: 'Loose mirror segments', item: 'Mirror segments', count: 7, spread: 800, limit: 360,
        hint: "Collect Okon's seven loose mirror segments before they drift into the ice.",
        between: [
          { who: ASTRO, text: "Careful, they're older than I am and considerably better behaved." },
          { who: ASTRO, text: "When the ice takes one, it rings. Do you hear it? Every segment lost is a note." },
        ],
        fail: [{ who: ASTRO, text: "The ice has them. Don't worry, it gives them back eventually. Usually. I've released the spares. Again, please." }],
        say: [{ who: ASTRO, text: "All seven. And here come the people who loosened them. Combine wreckers. Please don't let them near the dome." }],
      },
      {
        kind: 'defend', system: 'glasswing', spot: { anchor: 'parallax-observatory', offset: [1500, 800, 1500] }, label: 'Parallax Observatory', name: 'Combine Wrecker', count: 4, waves: 2, hull: 40,
        hint: 'Keep the Combine wreckers off the Observatory.',
        fail: [{ who: ASTRO, text: "They've cracked the dome. It's cold in here. I'll patch it. Try again, please, I'm nearly finished." }],
        say: [{ who: ASTRO, text: "Gone. The mirrors are up. Come inside and see what the gap weighs." }],
      },
      {
        kind: 'dock', station: 'parallax-observatory', hint: 'See the result at the Parallax Observatory.',
        say: [
          { who: ASTRO, text: "Three million tonnes. Give or take a moon. Every jump anyone ever made, point four grams at a time, sitting behind the gates." },
          { who: ASTRO, text: "And it's growing. A gram a minute, all day, all night. Somewhere a ship jumps, and the gap gets heavier." },
          { who: ASTRO, text: "I'm going to publish. They'll fire me. I'll weigh that too." },
        ],
      },
    ],
  },
];

// ================================================================ Marta's Husband (after The Long Way)

export const OFFER_MARTA = offer(
  'low-harbor', 'marta', "Decide whether to help Marta find her husband's other half.",
  [{ who: MARTA, text: "Thank you. Tam Outpost, at the far end of Halden. He's mining there. Take rations, they're always short. Tell him... no, don't tell him anything. Just see if it's him." }],
  [{ who: MARTA, text: "No, you're right. It's been twenty years. It can keep." }],
  [
    { who: MARTA, text: "Ada told me what you've been finding out. I need to tell you something. I've never told anyone." },
    { who: MARTA, text: "Twenty years ago my husband Joss jumped from Verge to Halden. Two Josses came out. One came home to me. The other walked away and I never saw him again." },
    { who: MARTA, text: "I hear he's on Tam. Will you go and look at him for me? I can't. I'm a coward about exactly one thing." },
  ],
);

export const SIDE_MARTA: Mission[] = [
  {
    id: 'marta-joss',
    act: 2,
    title: "Marta's Husband",
    reward: 1800,
    requires: 'side-marta',
    secret: "Two Joss Quells came out of the Halden gate twenty years ago. One went home to Marta; the other went to Tam so that she would never have to choose.",
    objectives: [
      {
        kind: 'deliver', station: 'tam-outpost', good: 'rations', qty: 10, hint: 'Take 10 rations to Tam Outpost, and find Joss Quell.',
        say: [
          { who: JOSS, text: "Rations. Marta's labels. She always did use too much tape. Sit down. You're her pilot." },
          { who: JOSS, text: "I came out of that gate and there I was, already walking up the dock to her. Same coat. Same limp. I watched myself hug my wife." },
          { who: JOSS, text: "So I left. Somebody had to. I thought if one of us vanished she'd never have to wonder which." },
          { who: JOSS, text: "He died, didn't he? Three years back. I felt it, somehow. ...Will you fly me to the Yard? I'd like to see her. Once. From a distance." },
        ],
      },
      {
        kind: 'escort', system: 'halden', from: { anchor: 'tam-outpost', offset: [1500, 0, 1500] }, to: { anchor: 'cutters-yard', offset: [-1400, 100, -1300] },
        label: "Joss's ore hauler", speed: 70, range: 1300, hull: 45,
        attackers: { name: 'Tam claim jumper', count: 4, waves: 2 },
        hint: "Escort Joss's old hauler to Cutter's Yard.",
        during: [
          { who: JOSS, text: "Twenty years I've flown this rock to the Yard and back and never once gone further. She was always further." },
          { who: JOSS, text: "Claim jumpers. They know my hauler. They think I'm worth robbing. I'm really not." },
          { who: VOICE, text: '...Quell, Joss. Quell, Joss. Two. Two.' },
        ],
        fail: [{ who: JOSS, text: "Engines gone. I'll limp back to Tam. Funny. I always do end up back there." }],
        say: [{ who: JOSS, text: "There's the Yard. I can see her shuttle. She came. She actually came." }],
      },
      {
        kind: 'dock', station: 'cutters-yard', hint: "Dock at Cutter's Yard, where Marta is waiting.",
        say: [
          { who: MARTA, text: "Joss. You've got his limp. You've got his stupid coat." },
          { who: JOSS, text: "I've got my coat, Marta. He had his. We just had the same one." },
          { who: MARTA, text: "Twenty years I wondered if I'd married the right one. And it turns out the right one walked away so I'd never have to wonder." },
          { who: MARTA, text: "Get your bag. You're coming to Low Harbor. Don't argue. {callsign}, I'll never be able to pay you for this, so I'm not going to try." },
        ],
      },
    ],
  },
];

// ================================================================ Bought and Sold (after The Concord Mirror)

export const OFFER_TRADE = offer(
  'ringside', 'trade', "Decide whether to follow the Combine's medical transport.",
  [{ who: FIXER, text: "Good. It leaves within the hour. Don't get seen, and if you do, don't get dead." }],
  [{ who: FIXER, text: "Your call. It'll run again next week. It always runs again next week." }],
  [
    { who: FIXER, text: "One more thing, since you're the sort who wants to know. Every week a Combine medical transport docks here from Verge, sealed, and goes on to Vellum Gardens." },
    { who: FIXER, text: "The manifest says 'cold storage'. The crew say it's from Saint Brannoc. Ward six, if you follow me. Want to see where it goes?" },
  ],
);

export const SIDE_TRADE: Mission[] = [
  {
    id: 'bought-and-sold',
    act: 3,
    title: 'Bought and Sold',
    reward: 2500,
    secret: "The Combine buys ward six patients from Saint Brannoc in cold berths, and sells them at Vellum Gardens to people who want a spare of someone they lost.",
    objectives: [
      {
        kind: 'tail', system: 'isolde',
        path: [
          { anchor: 'ringside', offset: [-1500, 500, 1800] },
          { anchor: 'ringside', offset: [-8000, 1500, 2200] },
          { anchor: 'concord-spire', offset: [-9000, 2200, -5500] },
          { anchor: 'vellum-gardens', offset: [3200, 300, 1200] },
        ],
        label: 'Combine medical transport', speed: 80, near: 450, far: 2400, grace: 6,
        hint: 'Tail the sealed Combine medical transport from Ringside.',
        during: [
          { who: 'Medical transport', text: "Transport nine, cold cargo, six berths, all stable. Buyers waiting at Vellum. Good prices this week. Two pilots and a schoolteacher." },
          { who: 'Medical transport', text: "Nine to Vellum. I've got a shadow. Dumping cargo to make speed, they can fish it out later." },
        ],
        fail: [{ who: FIXER, text: "It's turned back to Ringside. It'll set out again, it's got buyers waiting. Try again." }],
        say: [{ who: FIXER, text: "It's dumped the berths and run. Six cold berths, drifting. There are people in those. Pick them up before they freeze properly." }],
      },
      {
        kind: 'collect', system: 'isolde', spot: { anchor: 'vellum-gardens', offset: [3200, 300, 1200] }, label: 'Drifting cold berths', item: 'Cold berths', count: 6, spread: 700, limit: 300,
        hint: 'Collect the six cold berths before they freeze.',
        between: [
          { who: 'Cold berth', text: "Patient: Okafor, B. Second arrival. Saint Brannoc, ward six. Sold.", fx: 'ghost' },
          { who: MORAINE, text: "{callsign}? The fixer patched me in. Those are my patients. I signed them out to a Combine clinic. They said it was a clinic." },
          { who: 'Cold berth', text: "Patient: Reyes, T. Second arrival. Sold.", fx: 'ghost' },
        ],
        fail: [{ who: MORAINE, text: "The berths are failing in this cold. I'm boosting their power from here. It buys you another few minutes. Please." }],
        say: [{ who: MORAINE, text: "You have them all. My tender's at Ringside. Bring them there. Gently." }],
      },
      {
        kind: 'dock', station: 'ringside', hint: "Bring the cold berths to Moraine's tender at Ringside.",
        say: [
          { who: MORAINE, text: "Six. All alive. I've been selling my patients and calling it a transfer. Twelve years." },
          { who: MORAINE, text: "The buyers are people who lost someone. A wife who wants her husband's spare. A father. The Combine sends a catalogue." },
          { who: MORAINE, text: "Ward six is closed to the Combine as of tonight. Let them audit me. I'll be in the ward, with my patients, where I should have been." },
        ],
      },
    ],
  },
];
