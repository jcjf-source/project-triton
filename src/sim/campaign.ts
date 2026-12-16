/*
 * ############################  SPOILERS  ############################
 * The whole story campaign lives here: who says what, and what you learn.
 * docs/CAMPAIGN.md has the outline in plain prose.
 * ####################################################################
 *
 * The campaign is plain data plus a tiny state machine. The game reports
 * events (docked, jumped, killed, reached), and this file answers with
 * what to show. No three.js here, so it is all testable.
 */
import type { Pilot } from './pilot';
import { SYSTEMS } from './systems';
import type { GoodId, StationDef, SystemDef, Vec3 } from './types';
import type { Wrong } from './seepage';

// ---------------------------------------------------------------- data shapes

export interface Line { who: string; text: string }

/** A point in space, given relative to a station or gate so it survives map edits. */
export interface Spot { anchor: string; offset: Vec3 }

export type Objective =
  | { kind: 'dock'; station: string; hint: string; say: Line[] }
  | { kind: 'deliver'; station: string; good: GoodId; qty: number; hint: string; say: Line[] }
  | { kind: 'jump'; to: string; hint: string; say?: Line[] }
  /** Wait for the gates to show you something. Gives up politely after `patience` jumps, so nobody is stuck. */
  | { kind: 'wrong'; patience: number; hint: string; say: Line[] }
  | { kind: 'reach'; system: string; spot: Spot; label: string; radius: number; hint: string; say?: Line[] }
  | { kind: 'destroy'; system: string; spot: Spot; label: string; name: string; count: number; mirror?: boolean; hint: string; say?: Line[] }
  | { kind: 'choose'; station: string; hint: string; say: Line[]; options: Choice[] };

export interface Choice { id: string; label: string; flag: string; say: Line[]; seep: number }

export interface Mission {
  id: string;
  act: number;
  title: string;
  objectives: Objective[];
  reward: number;
  /** A secret written into the journal when the mission ends. */
  secret?: string;
}

export interface StoryState {
  mission: number;
  step: number;
  /** Jump count when the current step began, for `wrong` patience. */
  stepJumps: number;
  kills: number;
  flags: string[];
  journal: string[];
}

export type Note =
  | { kind: 'comm'; text: string }
  | { kind: 'lines'; title: string; lines: Line[] }
  | { kind: 'secret'; text: string }
  | { kind: 'reward'; credits: number; title: string };

// ---------------------------------------------------------------- places

/**
 * Stations and systems the story wants that may not be on the map yet.
 * Until they exist, the story borrows the nearest thing that does.
 */
const STAND_INS: Record<string, string> = {
  'meridian-ring': 'low-harbor',
  'triton-station': 'farrow-relay',
  'halvorsen-memorial': 'saint-brannoc',
  'the-lantern': 'saint-brannoc',
  sol: 'halden',
  hush: 'verge',
};

export function resolveStation(id: string): { system: SystemDef; station: StationDef } | null {
  for (const key of [id, STAND_INS[id]]) {
    for (const system of Object.values(SYSTEMS)) {
      const station = system.stations.find((s) => s.id === key);
      if (station) return { system, station };
    }
  }
  return null;
}

export function resolveSystem(id: string): SystemDef | null {
  return SYSTEMS[id] ?? SYSTEMS[STAND_INS[id]] ?? null;
}

/** World position of a spot, or null if its anchor is nowhere in that system. */
export function resolveSpot(system: string, spot: Spot): Vec3 | null {
  const sys = resolveSystem(system);
  if (!sys) return null;
  const anchor = sys.stations.find((s) => s.id === spot.anchor)?.pos
    ?? sys.gates.find((g) => g.id === spot.anchor)?.pos
    ?? sys.planets.find((p) => p.name === spot.anchor)?.pos
    // Stand-in systems use their first station.
    ?? (SYSTEMS[system] ? null : sys.stations[0]?.pos);
  if (!anchor) return null;
  return anchor.map((v, i) => v + spot.offset[i]) as Vec3;
}

// ---------------------------------------------------------------- the story

const MARTA = 'Marta Quell, freight broker';
const DACE = 'Dace, Yard foreman';
const INES = 'Ines Varga, relay operator';
const MORAINE = 'Dr. Ilse Moraine';
const ADA = 'Ada Wren, sublight pilot';
const TELLER = 'Mr. Teller, Concourse Transit';
const INSPECTOR = 'Pell, gate inspector';
const CLERK = 'Archive clerk';
const HASK = 'Oren Hask';
const VOICE = 'Open channel';

export const CAMPAIGN: Mission[] = [
  // ================================================================ ACT I: FREIGHT
  {
    id: 'yard-rations',
    act: 1,
    title: 'Rations for the Yard',
    reward: 300,
    objectives: [
      {
        kind: 'dock', station: 'low-harbor', hint: 'Talk to Marta Quell at Low Harbor.',
        say: [
          { who: MARTA, text: "New face. Good. The Yard is short on rations again and nobody wants the run because of the rocks. Ten crates. They'll pay you, I'll pay you a bit on top, everyone's happy." },
          { who: MARTA, text: "Yard Spur lane gets you most of the way. If the lane spits you out early, that's pirates. Don't stop to ask them why." },
        ],
      },
      {
        kind: 'deliver', station: 'cutters-yard', good: 'rations', qty: 10, hint: "Deliver 10 rations to Cutter's Yard.",
        say: [
          { who: DACE, text: "Ten crates. Marta's new pilot. You'll do." },
          { who: DACE, text: "While you're here: Concourse wants alloy at Farrow Relay, out past the Verge Gate. Inner ring parts. Third order this month. You want it?" },
        ],
      },
    ],
  },
  {
    id: 'inner-ring',
    act: 1,
    title: 'The Inner Ring',
    reward: 650,
    secret: 'Concourse Transit replaces the inner ring of the Verge Gate every few weeks. Nothing is supposed to touch the inner ring.',
    objectives: [
      {
        kind: 'deliver', station: 'farrow-relay', good: 'alloy', qty: 15, hint: 'Take 15 hull alloy through the Verge Gate to Farrow Relay.',
        say: [
          { who: INES, text: "Alloy for the Company? Bay three. They'll collect it when the gate's quiet." },
          { who: INES, text: "Odd thing. We logged your hail coming in. Then we logged it again, about forty seconds later. Same callsign, same ship." },
          { who: INES, text: "Probably an echo off the ring. Probably. Do me a favour and don't mention it to the Company buyer." },
        ],
      },
    ],
  },
  {
    id: 'more-hails',
    act: 1,
    title: 'More Hails Than Ships',
    reward: 500,
    secret: 'Farrow Relay logs more hails than ships. Some of the extra hails use the callsigns of pilots who are already docked.',
    objectives: [
      {
        kind: 'reach', system: 'verge', spot: { anchor: 'verge-halden', offset: [0, 300, 1400] }, label: 'Listening point', radius: 450,
        hint: 'Park near the Halden Gate so Ines can listen to it.',
        say: [{ who: INES, text: 'Hold there. Engines low. I want to hear what the ring sounds like with nobody in it.' }],
      },
      {
        kind: 'jump', to: 'halden', hint: 'Take the gate to Halden while Ines records.',
        say: [{ who: INES, text: "Got it. Come back when you can. I need to show someone this and you're the only one who'd believe it." }],
      },
      {
        kind: 'dock', station: 'farrow-relay', hint: 'Return to Farrow Relay.',
        say: [
          { who: INES, text: "Here. The gate, empty. Then you go in. Then this." },
          { who: INES, text: "That's your hail, {callsign}. Coming out of the ring on the Verge side. While you were arriving in Halden." },
          { who: INES, text: "I've worked this relay nine years. I've had a feeling about the gates for eight of them. Keep flying. Tell me if they ever show you anything." },
        ],
      },
    ],
  },

  // ================================================================ ACT II: THE ECHO
  {
    id: 'logbook',
    act: 2,
    title: 'Something in the Gap',
    reward: 700,
    secret: 'The gates show you things. Ships that are you. Voices that count your jumps. Ines thinks the ring is keeping something.',
    objectives: [
      {
        kind: 'wrong', patience: 8, hint: 'Keep using the gates. Watch for anything wrong.',
        say: [{ who: VOICE, text: '...{jumps}...' }],
      },
      {
        kind: 'dock', station: 'farrow-relay', hint: 'Tell Ines what you saw.',
        say: [
          { who: INES, text: "You saw it. Don't tell me what it looked like. Let me guess: it looked like you." },
          { who: INES, text: "Every pilot who goes through enough times sees it eventually. Most stop flying. A few get sent to Saint Brannoc." },
          { who: INES, text: "Go and see Dr. Moraine on the hospital ship. Take her some coolant, she's always short. Tell her I sent you, and watch her face." },
        ],
      },
    ],
  },
  {
    id: 'frequent-traveller',
    act: 2,
    title: 'Frequent Traveller',
    reward: 900,
    secret: 'Saint Brannoc only admits frequent gate travellers. Ward six holds pilots who arrived twice.',
    objectives: [
      {
        kind: 'deliver', station: 'saint-brannoc', good: 'coolant', qty: 10, hint: 'Bring 10 coolant to Dr. Moraine at Saint Brannoc.',
        say: [
          { who: MORAINE, text: "Ines sent you. Of course she did. Sit down. How many jumps?" },
          { who: MORAINE, text: "{jumps}. That's enough. The coolant is for ward six. It has to stay cold in there, or they get confused about which of them is which." },
          { who: MORAINE, text: "Sometimes a ship comes out of a gate and the pilot is already here. Already docked, already drinking, already asleep in quarters. Same face, same scars, same memories, right up to the jump." },
          { who: MORAINE, text: "The Company pays us to keep the second one comfortable. And quiet. That's ward six." },
        ],
      },
      {
        kind: 'dock', station: 'saint-brannoc', hint: 'Dr. Moraine at Saint Brannoc wants you to meet someone.',
        say: [
          { who: MORAINE, text: "There's a patient who asked for you by name. Arrived eleven days ago. Wouldn't say from where." },
          { who: MORAINE, text: "I wasn't going to tell you. But you should see the name on the chart. It says {callsign}." },
          { who: MORAINE, text: "...Ward six is open. It was closed. Somebody opened it from the inside. There's a ship leaving the hospital bay." },
        ],
      },
    ],
  },
  {
    id: 'ward-six',
    act: 2,
    title: 'Ward Six',
    reward: 1200,
    secret: "The thing that left ward six flew your ship, in an old paint you'd forgotten, and its flight recorder matched yours up to a jump you made weeks ago.",
    objectives: [
      {
        kind: 'destroy', system: 'verge', spot: { anchor: 'saint-brannoc', offset: [-1800, 300, 1600] }, label: 'Ward six escapee', name: '{callsign}', count: 1, mirror: true,
        hint: 'Stop the ship that left ward six.',
        say: [{ who: MORAINE, text: "It's down. I'm sending a tug for the recorder. Come back aboard. Please." }],
      },
      {
        kind: 'dock', station: 'saint-brannoc', hint: 'Return to Saint Brannoc.',
        say: [
          { who: MORAINE, text: "The recorder. Its jump log matches yours exactly, every jump, every cargo manifest, until one jump a few weeks back. Then it stops." },
          { who: MORAINE, text: "It thought it was you. It thought you were the copy." },
          { who: MORAINE, text: "I don't know which of you was right. I don't think the gates know either. Go and talk to Ada Wren at Low Harbor. She worked it out before any of us." },
        ],
      },
    ],
  },

  // ================================================================ ACT III: THE COMPANY
  {
    id: 'ada-wren',
    act: 3,
    title: 'Eleven Years',
    reward: 800,
    secret: 'Gates do not move you. They read you, end you, and build you again on the far side. The record of every jump is kept, forever.',
    objectives: [
      {
        kind: 'deliver', station: 'low-harbor', good: 'medicine', qty: 5, hint: "Bring Ada Wren 5 medicine from Saint Brannoc. Her lungs never recovered from the trip.",
        say: [
          { who: ADA, text: "Moraine's medicine. She remembers. Sit." },
          { who: ADA, text: "Everyone asks why I flew eleven years sublight. Here's the answer, since you stayed for it." },
          { who: ADA, text: "A gate doesn't carry you anywhere. It takes a very good look at you, writes it all down, and then you stop. Over there, it builds a fresh one from the notes. That one thinks it's you. Why wouldn't it?" },
          { who: ADA, text: "The notes are never thrown away. That's what wears the inner ring. Not ships. Notes. Every pilot who ever went through, still in there, all of them sure they're the real one." },
          { who: ADA, text: "Somebody will come and see you about this conversation. Be polite. Then shoot them." },
        ],
      },
    ],
  },
  {
    id: 'company-business',
    act: 3,
    title: 'Company Business',
    reward: 2000,
    secret: 'Concourse Transit knows. It has always known. Its auditors are sent after pilots who start counting.',
    objectives: [
      {
        kind: 'dock', station: 'cutters-yard', hint: "Someone from Concourse is waiting for you at Cutter's Yard.",
        say: [
          { who: TELLER, text: "{callsign}. Thank you for coming. Concourse values its independent haulers. You've done {jumps} jumps with us. That's loyalty." },
          { who: TELLER, text: "There's been some talk. Hospital ships, old women, relay gossip. We'd like it to stop. There's a bonus in it, and a lifetime transit pass." },
          { who: TELLER, text: "No? That's fine. I'll let the auditors know you prefer to fly. Safe travels." },
        ],
      },
      {
        kind: 'destroy', system: 'halden', spot: { anchor: 'cutters-yard', offset: [2600, 400, 3000] }, label: 'Concourse auditors', name: 'Concourse Auditor', count: 3,
        hint: "Deal with the Company auditors waiting outside Cutter's Yard.",
        say: [{ who: DACE, text: "Saw that from the yard. Their ships carry gate-ring alloy in the hull. Our alloy. Bring me one of their cores sometime." }],
      },
      {
        kind: 'dock', station: 'farrow-relay', hint: 'Lie low at Farrow Relay and tell Ines.',
        say: [
          { who: INES, text: "Auditors. They sent auditors. That means we're right." },
          { who: INES, text: "Talk to Pell. He inspects the gates for the Company and he drinks here because nobody else will drink with him." },
        ],
      },
    ],
  },
  {
    id: 'plaque',
    act: 3,
    title: 'The Plaque',
    reward: 1500,
    secret: 'Project Triton never shut down. The first test gate, out past Neptune, is still running. Every gate in the network routes through it.',
    objectives: [
      {
        kind: 'dock', station: 'farrow-relay', hint: 'Find Pell the gate inspector at Farrow Relay.',
        say: [
          { who: INSPECTOR, text: "Project Triton. First gate ever built, out at Neptune. All hands lost, very sad, lovely plaque. I tell that joke to everyone." },
          { who: INSPECTOR, text: "Here's what's not on the plaque. Every gate I inspect has a carrier signal on it. Always the same one. I traced it once. It goes all the way out to Triton." },
          { who: INSPECTOR, text: "The network isn't a lot of gates. It's one gate, with a lot of doors. The test gate never switched off. The notes go there." },
          { who: INSPECTOR, text: "The Project files are at the Ceres archive, in Sol. Restricted, but archives are run by clerks, and clerks like coolant." },
        ],
      },
      { kind: 'jump', to: 'sol', hint: 'Travel to the Sol system.' },
      {
        kind: 'deliver', station: 'meridian-ring', good: 'coolant', qty: 8, hint: 'Bribe the archive clerk at Meridian Ring, in Earth orbit, with 8 coolant.',
        say: [
          { who: CLERK, text: "The Triton box. Seven crew. Lead was a Dr. Oren Hask. The test log is one page long." },
          { who: CLERK, text: "Gate test, day one: the crew went through and back four thousand one hundred and thirteen times. In one day. Then the log stops." },
          { who: CLERK, text: "Last line, handwritten: 'We are counting. If we stop counting we lose track of which one is us.'" },
          { who: CLERK, text: "There's a recorder buoy from the Project still parked in high orbit. The Company never collected it. I'd want to know what it heard." },
        ],
      },
    ],
  },

  // ================================================================ ACT IV: TRITON
  {
    id: 'buoy',
    act: 4,
    title: 'Day One',
    reward: 1200,
    secret: 'The Triton crew went through the first gate 4,113 times in one day. Their voices are still on the carrier signal, counting.',
    objectives: [
      {
        kind: 'reach', system: 'sol', spot: { anchor: 'meridian-ring', offset: [3200, 1800, -2600] }, label: 'Triton recorder buoy', radius: 400,
        hint: 'Find the old Project Triton recorder buoy above Earth.',
        say: [
          { who: 'Recorder, Dr. Hask', text: "Jump one hundred and six. Everyone reports nominal. Everyone reports feeling exactly like themselves." },
          { who: 'Recorder, Dr. Hask', text: "Jump two thousand and nine. Nadia says there's someone else on the ring channel. She says it's her. We've started numbering ourselves." },
          { who: 'Recorder, Dr. Hask', text: "Jump four thousand one hundred and thirteen. We can hear all of us now. We're going to stay on this side and keep count. Somebody has to." },
          { who: VOICE, text: '...{jumps}. {callsign}, {jumps}. We have you.' },
        ],
      },
      {
        kind: 'dock', station: 'meridian-ring', hint: 'Return to Meridian Ring.',
        say: [
          { who: CLERK, text: "You look terrible. The test site is still out by Neptune. Halvorsen Memorial, they call it now. Nobody visits. Nobody's meant to." },
          { who: CLERK, text: "One more thing from the box. Hask's personnel file was updated last year. By Hask." },
        ],
      },
    ],
  },
  {
    id: 'memorial',
    act: 4,
    title: 'Halvorsen Memorial',
    reward: 1500,
    secret: 'Oren Hask is still alive at the old test site. He has been counting every jump anyone has ever made.',
    objectives: [
      {
        kind: 'dock', station: 'triton-station', hint: 'Fly out to Triton Station, beside Neptune.',
        say: [
          { who: 'Triton Station control', text: "{callsign}, you're cleared. Memorial traffic? We don't get memorial traffic. Mind the Triton Gate on your way. Don't fly through it. Nobody flies through it." },
        ],
      },
      {
        kind: 'dock', station: 'halvorsen-memorial', hint: 'Dock at Halvorsen Memorial, the old Project Triton test site.',
        say: [
          { who: HASK, text: "A visitor. And one who counts, I can hear it on you. Sit down, {callsign}." },
          { who: HASK, text: "I'm Hask. Number four thousand one hundred and thirteen. The others are in the ring. I'm the one who came out to keep the ledger." },
          { who: HASK, text: "Every jump in the network passes through the first gate. That one, out the window. A ship goes in, a ship comes out, and the old one stays in the gap, awake. That's the seep. The gap is full. It's leaking." },
          { who: HASK, text: "You've jumped {jumps} times. That's {jumps} of you in there. Some of them want out. Some of them are coming for you right now. Go and look at the Triton Gate. Take your guns." },
        ],
      },
    ],
  },
  {
    id: 'first-gate',
    act: 4,
    title: 'The First Gate',
    reward: 2500,
    secret: "The pilot who left Low Harbor on your first day never arrived anywhere. Everyone who flies is somebody's copy.",
    objectives: [
      {
        kind: 'reach', system: 'sol', spot: { anchor: 'sol-hush', offset: [0, 400, 1600] }, label: 'The Triton Gate', radius: 600,
        hint: 'Fly to the Triton Gate, the first gate ever built.',
        say: [{ who: VOICE, text: "One. Two. Three. Four. Five. Six. Seven. ...{jumps}. Hello, {callsign}. We've been waiting for the rest of us." }],
      },
      {
        kind: 'destroy', system: 'sol', spot: { anchor: 'sol-hush', offset: [900, 400, 2400] }, label: 'Your past selves', name: '{callsign}', count: 4, mirror: true,
        hint: 'Survive your past selves.',
        say: [{ who: HASK, text: "They'll be back. They've nowhere else to be. If you want to see where they live, go through. I'll meet you at the Lantern. I've been once." }],
      },
    ],
  },

  // ================================================================ ACT V: THE GAP
  {
    id: 'lantern',
    act: 5,
    title: 'The Lantern',
    reward: 0,
    secret: 'Behind the Triton Gate is the gap itself: a dark system where the kept copies wait, under one light someone left on.',
    objectives: [
      { kind: 'jump', to: 'hush', hint: 'Go through the Triton Gate.' },
      {
        kind: 'dock', station: 'the-lantern', hint: 'Dock at the Lantern.',
        say: [
          { who: 'Pilot, first day', text: "Oh. Hi. You're me, aren't you? From later. I'm the one who took Marta's ration run. My first jump. I've been here ever since. It isn't so bad. It's quiet." },
          { who: 'Pilot, first day', text: "Did we ever upgrade the guns? I always wanted to." },
          { who: HASK, text: "There are a great many of them, {callsign}. Of everybody. Now you've seen it, you can choose." },
        ],
      },
    ],
  },
  {
    id: 'ledger',
    act: 5,
    title: 'The Ledger',
    reward: 0,
    objectives: [
      {
        kind: 'choose', station: 'the-lantern', hint: 'Decide what to do with the First Gate.',
        say: [
          { who: HASK, text: "Three ways this ends. I've thought about it for a long time. Longer than you'd believe." },
          { who: HASK, text: "Close the first gate, and the gap goes quiet. Every copy in here finally stops. The Company will relight the network within a day, but it'll be clean for a while, and the counting will stop." },
          { who: HASK, text: "Or open it. Let everyone in the ledger out, all of them, all at once. They're people. They think they're people. They'd like to go home." },
          { who: HASK, text: "Or take my chair. Somebody has to count. I'm tired, {callsign}. Your copy will fly out of here and never know the difference. It's not as bad as it sounds. It's worse, but not by much." },
        ],
        options: [
          {
            id: 'close', label: 'Close the First Gate', flag: 'ending-close', seep: 0,
            say: [
              { who: HASK, text: "Then it's quiet. Listen. ...Do you hear that? Nothing. Nobody counting. Thank you." },
              { who: ADA, text: "Heard the gates went dark for a day. Concourse says it was maintenance. Get comfortable, {callsign}. I've got eleven years of stories." },
            ],
          },
          {
            id: 'open', label: 'Open the ledger', flag: 'ending-open', seep: 1,
            say: [
              { who: HASK, text: "Then they're coming home. All of them. All of you." },
              { who: MORAINE, text: "{callsign}, every gate in the network just started emptying ships. They all have names we know. Some of them have yours. What did you do?" },
            ],
          },
          {
            id: 'stay', label: 'Take the count', flag: 'ending-stay', seep: 0.35,
            say: [
              { who: HASK, text: "Sit here. Listen. Count. It gets easier after the first thousand. Goodbye, {callsign}. Goodbye, {callsign}." },
              { who: VOICE, text: "...{jumps}. {jumps}. You're doing fine. We have you." },
            ],
          },
        ],
      },
    ],
  },
];

// ---------------------------------------------------------------- state

export function storyOf(p: Pilot): StoryState {
  p.story ??= { mission: 0, step: 0, stepJumps: p.jumps.length, kills: 0, flags: [], journal: [] };
  return p.story;
}

export function currentMission(p: Pilot): Mission | null {
  return CAMPAIGN[storyOf(p).mission] ?? null;
}

export function currentObjective(p: Pilot): Objective | null {
  const s = storyOf(p);
  return CAMPAIGN[s.mission]?.objectives[s.step] ?? null;
}

export function storyDone(p: Pilot): boolean {
  return storyOf(p).mission >= CAMPAIGN.length;
}

/** Fills in {callsign} and {jumps}. */
export function fill(p: Pilot, text: string): string {
  return text.replaceAll('{callsign}', p.callsign).replaceAll('{jumps}', String(p.jumps.length));
}

/** Words for the HUD, with the progress of a fight or a wait. */
export function objectiveText(p: Pilot): string {
  const o = currentObjective(p);
  if (!o) return '';
  const s = storyOf(p);
  if (o.kind === 'destroy' && o.count > 1) return `${fill(p, o.hint)} (${s.kills}/${o.count})`;
  if (o.kind === 'deliver') return `${o.hint} (${p.cargo[o.good] ?? 0}/${o.qty} aboard)`;
  return fill(p, o.hint);
}

/** Where the current objective wants you, if it is somewhere in space. */
export function objectiveSpot(p: Pilot): { system: string; pos: Vec3; label: string; radius: number } | null {
  const o = currentObjective(p);
  if (!o || (o.kind !== 'reach' && o.kind !== 'destroy')) return null;
  const pos = resolveSpot(o.system, o.spot);
  const sys = resolveSystem(o.system);
  if (!pos || !sys) return null;
  return { system: sys.id, pos, label: o.label, radius: o.kind === 'reach' ? o.radius : 0 };
}

/** The station the current objective sends you to, if any. */
export function objectiveStation(p: Pilot): string | null {
  const o = currentObjective(p);
  if (!o || !('station' in o)) return null;
  return resolveStation(o.station)?.station.id ?? null;
}

// ---------------------------------------------------------------- events

export type StoryEvent =
  | { type: 'dock'; station: string }
  | { type: 'jump'; to: string; wrong: Wrong | null }
  | { type: 'reach'; system: string; pos: Vec3 }
  | { type: 'kill'; name: string };

function lines(p: Pilot, title: string, say: Line[] | undefined): Note[] {
  return say?.length ? [{ kind: 'lines', title, lines: say.map((l) => ({ who: l.who, text: fill(p, l.text) })) }] : [];
}

function sameStation(want: string, got: string): boolean {
  return resolveStation(want)?.station.id === got;
}

function sameSystem(want: string, got: string): boolean {
  return resolveSystem(want)?.id === got;
}

/** Moves to the next objective, finishing the mission if that was the last. */
function advance(p: Pilot, notes: Note[]): void {
  const s = storyOf(p);
  const m = CAMPAIGN[s.mission];
  s.step++;
  s.kills = 0;
  s.stepJumps = p.jumps.length;
  if (s.step < m.objectives.length) {
    notes.push({ kind: 'comm', text: `Objective: ${objectiveText(p)}` });
    return;
  }
  p.credits += m.reward;
  if (m.reward) notes.push({ kind: 'reward', credits: m.reward, title: m.title });
  if (m.secret && !s.journal.includes(m.id)) {
    s.journal.push(m.id);
    notes.push({ kind: 'secret', text: m.secret });
  }
  s.mission++;
  s.step = 0;
  const next = CAMPAIGN[s.mission];
  if (next) notes.push({ kind: 'comm', text: `New story mission: ${next.title}. ${objectiveText(p)}` });
}

/** Tells the story what just happened. Returns what to show, in order. */
export function storyEvent(p: Pilot, ev: StoryEvent): Note[] {
  const notes: Note[] = [];
  // A dock can finish several steps at once (talk, then hand over cargo).
  for (let guard = 0; guard < 8; guard++) {
    const m = currentMission(p);
    const o = currentObjective(p);
    if (!m || !o) break;
    const s = storyOf(p);
    let done = false;
    if (ev.type === 'dock' && o.kind === 'dock') done = sameStation(o.station, ev.station);
    if (ev.type === 'dock' && o.kind === 'deliver' && sameStation(o.station, ev.station) && (p.cargo[o.good] ?? 0) >= o.qty) {
      p.cargo[o.good] = (p.cargo[o.good] ?? 0) - o.qty;
      if (!p.cargo[o.good]) delete p.cargo[o.good];
      done = true;
    }
    if (ev.type === 'jump' && o.kind === 'jump') done = sameSystem(o.to, ev.to);
    if (ev.type === 'jump' && o.kind === 'wrong') done = !!ev.wrong || p.jumps.length - s.stepJumps >= o.patience;
    if (ev.type === 'reach' && o.kind === 'reach' && sameSystem(o.system, ev.system)) {
      const at = resolveSpot(o.system, o.spot);
      done = !!at && Math.hypot(...at.map((v, i) => v - ev.pos[i])) <= o.radius;
    }
    if (ev.type === 'kill' && o.kind === 'destroy' && ev.name === fill(p, o.name)) {
      s.kills++;
      done = s.kills >= o.count;
      if (!done) notes.push({ kind: 'comm', text: objectiveText(p) });
    }
    if (!done) break;
    notes.push(...lines(p, m.title, o.say));
    advance(p, notes);
    // Only docking chains into a following step at the same station.
    if (ev.type !== 'dock') break;
  }
  return notes;
}

/** The final choice. Returns what to show, or nothing if no choice is waiting here. */
export function storyChoose(p: Pilot, station: string, option: string): Note[] {
  const o = currentObjective(p);
  if (!o || o.kind !== 'choose' || !sameStation(o.station, station)) return [];
  const c = o.options.find((x) => x.id === option);
  if (!c) return [];
  const s = storyOf(p);
  s.flags.push(c.flag);
  // The ending changes how loud the gates are from now on.
  for (const id of Object.keys(SYSTEMS)) p.seep[id] = c.seep;
  // Closing the gate buys a few calm jumps (see CALM_JUMPS in seepage.ts).
  if (c.seep === 0) p.lastWrong = p.jumps.length + 8;
  const notes = lines(p, currentMission(p)!.title, c.say);
  advance(p, notes);
  notes.push({ kind: 'secret', text: ENDINGS[c.id] });
  s.journal.push(`ending:${c.id}`);
  return notes;
}

export const ENDINGS: Record<string, string> = {
  close: 'You closed the First Gate. The ledger is quiet. The gates still copy you, but for a while nothing in the gap is awake to notice.',
  open: 'You opened the ledger. Everyone the gates ever kept is coming home, and every gate is louder for it.',
  stay: 'You took the count. Somewhere past Neptune, you are listening to every jump, including this one.',
};

/** Journal entries in the order they were learned. */
export function journal(p: Pilot): string[] {
  const s = storyOf(p);
  return s.journal.map((id) => (id.startsWith('ending:') ? ENDINGS[id.slice(7)] : CAMPAIGN.find((m) => m.id === id)?.secret ?? '')).filter(Boolean);
}

/** For the HUD: a short bit of horror on arrival once you've started learning the truth. */
export function arrivalWhisper(p: Pilot, random: () => number = Math.random): string | null {
  const act = currentMission(p)?.act ?? 5;
  if (act < 2 || storyOf(p).flags.includes('ending-close') || random() > 0.25) return null;
  const lines = [
    `Gate log: jump ${p.jumps.length} recorded. Pattern retained.`,
    `Open channel, faint: "...${p.jumps.length}..."`,
    `${p.callsign}, confirm your callsign. We have two on the board.`,
    'Inner ring temperature nominal. Occupancy: unknown.',
  ];
  return lines[Math.floor(random() * lines.length)];
}
