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
import { baseMult, GOODS } from './trade';
import type { GateDef, GoodId, StationDef, SystemDef, Vec3 } from './types';
import { dread, type Wrong } from './seepage';

// ---------------------------------------------------------------- data shapes

export interface Line {
  who: string;
  text: string;
  /** A sound and a shiver on the lens when this line plays. Lines from the open channel always get 'ghost'. */
  fx?: 'ghost' | 'knock';
  /** Only said if this story flag is set (`if`) or not set (`unless`), for lines that depend on an earlier choice. */
  if?: string;
  unless?: string;
}

/** A point in space, given relative to a station or gate so it survives map edits. */
export interface Spot { anchor: string; offset: Vec3 }

/** Enemies that turn up partway through a hold or an escort, a wave at a time. */
export interface Attackers { name: string; count: number; waves: number; mirror?: boolean }

export type Objective = (
  | { kind: 'dock'; station: string; hint: string; say: Line[] }
  | { kind: 'deliver'; station: string; good: GoodId; qty: number; hint: string; say: Line[] }
  | { kind: 'jump'; to: string; hint: string; say?: Line[] }
  /** Wait for the gates to show you something. Gives up politely after `patience` jumps, so nobody is stuck. */
  | { kind: 'wrong'; patience: number; hint: string; say: Line[] }
  | { kind: 'reach'; system: string; spot: Spot; label: string; radius: number; hint: string; say?: Line[] }
  /**
   * Spawns `count` named ships at the spot. With `waves`, they come a few at a time and `between`
   * lines play as each wave falls.
   */
  | { kind: 'destroy'; system: string; spot: Spot; label: string; name: string; count: number; mirror?: boolean; waves?: number; between?: Line[]; hint: string; say?: Line[] }
  | { kind: 'choose'; station: string; hint: string; say: Line[]; options: Choice[] }
  /**
   * Stay inside the circle for `seconds` while something listens, records or charges. Leaving
   * pauses the count. `during` lines play as the count goes up.
   */
  | { kind: 'hold'; system: string; spot: Spot; label: string; radius: number; seconds: number; attackers?: Attackers; during?: Line[]; hint: string; say?: Line[] }
  /**
   * A ship flies from `from` to `to` at `speed`, but only while you're within `range` of it.
   * Attackers hurt it while they live; it can take `hull` seconds of one attacker's fire.
   */
  | { kind: 'escort'; system: string; from: Spot; to: Spot; label: string; speed: number; range: number; hull: number; attackers?: Attackers; during?: Line[]; hint: string; say?: Line[] }
  /**
   * A ship flies `path` at `speed` once you're close. Keep between `near` and `far` of it; out of
   * that band for `grace` seconds and you're spotted or you've lost it.
   */
  | { kind: 'tail'; system: string; path: Spot[]; label: string; speed: number; near: number; far: number; grace: number; during?: Line[]; hint: string; say?: Line[] }
  /** A fight like `destroy`, but the thing at the spot can take only `hull` seconds of one attacker's fire. */
  | { kind: 'defend'; system: string; spot: Spot; label: string; name: string; count: number; waves: number; hull: number; mirror?: boolean; between?: Line[]; hint: string; say?: Line[] }
  /** Pick up `count` things scattered within `spread` of the spot by flying through them. */
  | { kind: 'collect'; system: string; spot: Spot; label: string; item: string; count: number; spread: number; between?: Line[]; hint: string; say?: Line[] }
) & {
  /** Seconds to finish this step in. Running out restarts it. */
  limit?: number;
  /** Said when the step fails and starts again. */
  fail?: Line[];
};

/** Objectives that happen at a point in space. */
export type SpaceObjective = Extract<Objective, { system: string }>;

export interface Choice {
  id: string;
  label: string;
  flag: string;
  say: Line[];
  /** Credits paid when you choose it. */
  credits?: number;
  /** An ending sets every system's seepage to this, and writes its ending into the journal. */
  ending?: { seep: number };
}

export interface Mission {
  id: string;
  act: number;
  title: string;
  objectives: Objective[];
  reward: number;
  /** A secret written into the journal when the mission ends. */
  secret?: string;
  /** Only happens if this story flag is set, such as the ending you chose. */
  requires?: string;
}

export const ACTS: Record<number, string> = {
  1: 'Freight',
  2: 'The Echo',
  3: 'The Company',
  4: 'Triton',
  5: 'The Gap',
  6: 'Afterwards',
};

export interface StoryState {
  mission: number;
  step: number;
  /** Jump count when the current step began, for `wrong` patience. */
  stepJumps: number;
  kills: number;
  flags: string[];
  journal: string[];
  /** Kinds of gate anomaly you have seen at least once. Missing in older saves. */
  seen?: Wrong[];
  /**
   * Id of the current mission, so a save still points at the right chapter after
   * missions are added or reordered. Missing until the first mission is finished.
   */
  missionId?: string;
  /** One-off beats that have played (see BEATS). Missing in older saves. */
  beats?: string[];
  /** How many times you've been through the story. Missing means once. */
  times?: number;
  /** How far along the current step is, for objectives that take time. Missing until one starts. */
  prog?: Progress;
  /** How many times a step has failed and started again, so the game can clear its fight. */
  tries?: number;
}

export interface Progress {
  /** Seconds since the step began, for `limit`. */
  t: number;
  /** Seconds held inside a hold circle. */
  held: number;
  /** Metres an escort or tail target has flown. */
  along: number;
  /** Whether the escort or tail target has set off. */
  go: boolean;
  /** Damage to whatever you're protecting, 0 to 1. */
  hurt: number;
  /** Seconds spent too close or too far from a tail target. */
  off: number;
  /** Which of a collect objective's pieces you have. */
  got: number[];
  /** How many `during` lines have played. */
  said: number;
}

export type Note =
  | { kind: 'comm'; text: string }
  | { kind: 'lines'; title: string; lines: Line[] }
  | { kind: 'secret'; text: string }
  | { kind: 'reward'; credits: number; title: string }
  | { kind: 'act'; act: number; name: string };

// ---------------------------------------------------------------- places

export function resolveStation(id: string): { system: SystemDef; station: StationDef } | null {
  for (const system of Object.values(SYSTEMS)) {
    const station = system.stations.find((s) => s.id === id);
    if (station) return { system, station };
  }
  return null;
}

export function resolveSystem(id: string): SystemDef | null {
  return SYSTEMS[id] ?? null;
}

/** World position of a spot, or null if its anchor is nowhere in that system. */
export function resolveSpot(system: string, spot: Spot): Vec3 | null {
  const sys = resolveSystem(system);
  if (!sys) return null;
  const anchor = sys.stations.find((s) => s.id === spot.anchor)?.pos
    ?? sys.gates.find((g) => g.id === spot.anchor)?.pos
    ?? sys.planets.find((p) => p.name === spot.anchor)?.pos;
  if (!anchor) return null;
  return anchor.map((v, i) => v + spot.offset[i]) as Vec3;
}

/** Gates to take, in order, to get from one system to another. Empty if already there or unreachable. */
export function route(from: string, to: string): GateDef[] {
  if (from === to || !SYSTEMS[from] || !SYSTEMS[to]) return [];
  const via = new Map<string, { gate: GateDef; from: string }>();
  const seen = new Set([from]);
  let edge = [from];
  while (edge.length && !seen.has(to)) {
    const next: string[] = [];
    for (const id of edge) {
      for (const g of SYSTEMS[id].gates) {
        if (seen.has(g.to) || !SYSTEMS[g.to]) continue;
        seen.add(g.to);
        via.set(g.to, { gate: g, from: id });
        next.push(g.to);
      }
    }
    edge = next;
  }
  const path: GateDef[] = [];
  for (let at = to; at !== from; ) {
    const step = via.get(at);
    if (!step) return [];
    path.unshift(step.gate);
    at = step.from;
  }
  return path;
}

// ---------------------------------------------------------------- the story

const MARTA = 'Marta Quell, freight broker';
const DACE = 'Dace, Yard foreman';
const INES = 'Ines Varga, relay operator';
const MORAINE = 'Dr. Ilse Moraine';
const ADA = 'Ada Wren, sublight pilot';
const TELLER = 'Mr. Teller, Concourse Transit';
const VEY = 'Director Vey, Isolde Combine';
const ASTRO = 'Dr. Sefa Okon, Parallax Observatory';
const NADIA = 'Woman in a Directorate flight suit';
const INSPECTOR = 'Pell, gate inspector';
const CLERK = 'Archive clerk';
const HASK = 'Oren Hask';
export const VOICE = 'Open channel';

export const CAMPAIGN: Mission[] = [
  // ================================================================ ACT I: FREIGHT
  {
    id: 'yard-rations',
    act: 1,
    title: 'Rations for the Yard',
    reward: 400,
    objectives: [
      {
        kind: 'dock', station: 'low-harbor', hint: 'Talk to Marta Quell at Low Harbor.',
        say: [
          { who: MARTA, text: "New face? ...No. I know you. Don't I? Never mind, everyone looks familiar after a double shift. The Yard is short on rations again. Ten crates. You know the drill. Somehow I think you know the drill.", if: 'again' },
          { who: MARTA, text: "New face. Good. The Yard is short on rations again and nobody wants the run because of the rocks. Ten crates. They'll pay you, I'll pay you a bit on top, everyone's happy.", unless: 'again' },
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
    reward: 800,
    secret: 'Concourse Transit replaces the inner ring of the Verge Gate every few weeks. Nothing is supposed to touch the inner ring.',
    objectives: [
      {
        kind: 'deliver', station: 'farrow-relay', good: 'alloy', qty: 15, hint: 'Take 15 hull alloy through the Verge Gate to Farrow Relay.',
        say: [
          { who: INES, text: "Alloy for the Company? Bay three. They'll collect it when the gate's quiet." },
          { who: INES, text: "Odd thing. We logged your hail coming in. Then we logged it again, about forty seconds later. Same callsign, same ship." },
          { who: INES, text: "And this is going to sound mad, but I've had this exact conversation before. With you. Word for word.", if: 'again' },
          { who: INES, text: "Probably an echo off the ring. Probably. Do me a favour and don't mention it to the Company buyer." },
        ],
      },
    ],
  },
  {
    id: 'more-hails',
    act: 1,
    title: 'More Hails Than Ships',
    reward: 700,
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
          { who: INES, text: "That's your hail, {callsign}. Coming out of the ring on the Verge side. While you were arriving in Halden.", fx: 'ghost' },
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
    reward: 900,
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
    reward: 1200,
    secret: 'Saint Brannoc only admits frequent gate travellers. Ward six holds pilots who arrived twice.',
    objectives: [
      {
        kind: 'deliver', station: 'saint-brannoc', good: 'coolant', qty: 10, hint: 'Bring 10 coolant to Dr. Moraine at Saint Brannoc.',
        say: [
          { who: MORAINE, text: "Ines sent you. Of course she did. Sit down. How many jumps?" },
          { who: MORAINE, text: "Your chart's already in my desk. I don't remember writing it. It's my handwriting.", if: 'again' },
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
          { who: MORAINE, text: "...Ward six is open. It was closed. Somebody opened it from the inside. There's a ship leaving the hospital bay.", fx: 'knock' },
        ],
      },
    ],
  },
  {
    id: 'ward-six',
    act: 2,
    title: 'Ward Six',
    reward: 1800,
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
          { who: MORAINE, text: "I don't know which of you was right. I don't think the gates know either." },
          { who: MORAINE, text: "The Institute in Glasswing has been asking for our arrival records for a year. I always said no. Take them to Dr. Okon at the Parallax Observatory, and ask her what she's been measuring." },
        ],
      },
    ],
  },
  {
    id: 'parallax',
    act: 2,
    title: 'Weighing Ghosts',
    reward: 1800,
    secret: 'Every ship comes out of a gate a fraction of a gram lighter than it went in. The Glasswing Institute has been weighing what stays behind.',
    objectives: [
      {
        kind: 'dock', station: 'parallax-observatory', hint: "Take Saint Brannoc's arrival records to the Parallax Observatory in Glasswing.",
        say: [
          { who: ASTRO, text: "Moraine finally let them go. Thank you. Sit, if you can find a chair under the printouts." },
          { who: ASTRO, text: "The ice out here rings every time a ship jumps, anywhere in the lanes. We time it. We weigh the ship on the way in by how the ice rings, and again on the way out." },
          { who: ASTRO, text: "Every ship leaves a gate lighter than it entered. Point four of a gram, give or take. Always." },
          { who: ASTRO, text: "I need one clean reading with a pilot I can name. Fly out to the Hush Gate and hold still while my mirrors are on you. Don't go through it." },
        ],
      },
      {
        kind: 'reach', system: 'glasswing', spot: { anchor: 'glasswing-hush', offset: [1800, 600, -1400] }, label: 'Observatory reading point', radius: 450,
        hint: 'Hold still near the Hush Gate for the Observatory.',
        say: [
          { who: ASTRO, text: "Reading. Steady. ...That's odd. The gate is ringing and nobody's in it." },
          { who: VOICE, text: "...{jumps}... {callsign}... {jumps}..." },
          { who: ASTRO, text: "Did you hear that? That came out of my instruments, not my radio. Come back in. Now, please." },
        ],
      },
      {
        kind: 'dock', station: 'parallax-observatory', hint: 'Return to the Parallax Observatory.',
        say: [
          { who: ASTRO, text: "Your reading. You've been through the gates {jumps} times. That's {jumps} times point four grams, and that's exactly what's missing from you. It isn't lost. It's somewhere." },
          { who: ASTRO, text: "The Combine pays for this lab, and they asked me to stop publishing a year ago. Talk to someone they don't pay. Moraine says there's an old pilot at Low Harbor who flew here the long way." },
        ],
      },
    ],
  },

  // ================================================================ ACT III: THE COMPANY
  {
    id: 'ada-wren',
    act: 3,
    title: 'Eleven Years',
    reward: 1500,
    secret: 'Gates do not move you. They read you, end you, and build you again on the far side. The record of every jump is kept, forever.',
    objectives: [
      {
        kind: 'deliver', station: 'low-harbor', good: 'medicine', qty: 5, hint: "Bring Ada Wren at Low Harbor 5 medicine. Her lungs never recovered from the trip.",
        say: [
          { who: ADA, text: "Moraine's medicine. She remembers. Sit." },
          { who: ADA, text: "Everyone asks why I flew eleven years sublight. Here's the answer, since you stayed for it." },
          { who: ADA, text: "A gate doesn't carry you anywhere. It takes a very good look at you, writes it all down, and then you stop. Over there, it builds a fresh one from the notes. That one thinks it's you. Why wouldn't it?" },
          { who: ADA, text: "The notes are never thrown away. That's what wears the inner ring. Not ships. Notes. Every pilot who ever went through, still in there, all of them sure they're the real one." },
          { who: ADA, text: "Concourse runs the gates for the Isolde Combine, and the Combine owns everything else. Somebody will come and see you about this conversation. Be polite. Then shoot them." },
          { who: ADA, text: "And get a proper screen fitted before you do. That civilian thing won't stop a harsh word.", if: 'weak-shield' },
        ],
      },
    ],
  },
  {
    id: 'company-business',
    act: 3,
    title: 'Company Business',
    reward: 2500,
    secret: "Concourse Transit, the Isolde Combine's gate franchise, knows. It has always known. Its auditors are sent after pilots who start counting.",
    objectives: [
      {
        kind: 'dock', station: 'cutters-yard', hint: "Someone from Concourse is waiting for you at Cutter's Yard.",
        say: [
          { who: TELLER, text: "{callsign}. Thank you for coming. Concourse Transit, on behalf of the Isolde Combine, values its independent haulers. You've done {jumps} jumps with us. That's loyalty." },
          { who: TELLER, text: "There's been some talk. Hospital ships, old women, relay gossip. We'd like it to stop. Three thousand credits, and a lifetime transit pass. All you have to do is stop asking." },
        ],
      },
      {
        kind: 'choose', station: 'cutters-yard', hint: "Answer Mr. Teller's offer at Cutter's Yard.",
        say: [],
        options: [
          {
            id: 'refuse', label: 'Refuse', flag: 'refused-teller',
            say: [{ who: TELLER, text: "No? That's fine. I'll let the auditors know you prefer to fly. Safe travels." }],
          },
          {
            id: 'take', label: 'Take the money (3,000 cr)', flag: 'took-bribe', credits: 3000,
            say: [
              { who: TELLER, text: "Wise. Here's the pass. Concourse thanks you for your discretion." },
              { who: TELLER, text: "Of course, the auditors will still want a word. Purely procedural. Everyone gets audited eventually, {callsign}. Especially people who count." },
            ],
          },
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
          { who: INES, text: "You took their money? ...Keep it. Buy better guns. You'll need them more than the Company needs its money back.", if: 'took-bribe' },
          { who: INES, text: "Talk to Pell. He inspects the gates for the Company and he drinks here because nobody else will drink with him." },
        ],
      },
    ],
  },
  {
    id: 'plaque',
    act: 3,
    title: 'The Plaque',
    reward: 2000,
    secret: 'Project Triton never shut down. The first test gate, out past Neptune, is still running. Every gate in the network routes through it.',
    objectives: [
      {
        kind: 'dock', station: 'farrow-relay', hint: 'Find Pell the gate inspector at Farrow Relay.',
        say: [
          { who: INSPECTOR, text: "Project Triton. First gate ever built, out at Neptune. All hands lost, very sad, lovely plaque. I tell that joke to everyone." },
          { who: INSPECTOR, text: "Here's what's not on the plaque. Every gate I inspect has a carrier signal on it. Always the same one. I traced it once. It goes all the way out to Triton." },
          { who: INSPECTOR, text: "The network isn't a lot of gates. It's one gate, with a lot of doors. The test gate never switched off. The notes go there." },
          { who: INSPECTOR, text: "The Project files are in the archive at Meridian Ring, in Sol. Sealed, but archives are run by clerks, and clerks like coolant. Bring some." },
          { who: INSPECTOR, text: "The road to Sol runs through Isolde. The Combine will know you're coming. They always know who's coming. They're their gates." },
        ],
      },
    ],
  },
  {
    id: 'concord',
    act: 3,
    title: 'The Floor With No Button',
    reward: 3000,
    secret: 'The Combine bills for storage. Every jump anyone has ever made is a line item in the gate records department of Concord Spire.',
    objectives: [
      {
        kind: 'dock', station: 'concord-spire', hint: 'Stop at Concord Spire in Isolde, on the way to Sol.',
        say: [
          { who: VEY, text: "{callsign}. Come up. Not that lift. This one. It has no buttons. It knows where you're going." },
          { who: VEY, text: "Teller was clumsy, and I apologise for the auditors. Let me be clearer than he was. This is the gate records department.", unless: 'took-bribe' },
          { who: VEY, text: "You took Teller's money and kept asking anyway. I almost admire it. Let me show you what you were paid not to see. This is the gate records department.", if: 'took-bribe' },
          { who: VEY, text: "Every jump ever made, filed. Yours too: {jumps} entries. We bill the Directorate for storage, per pattern, per year. Do you know what that's worth? Nobody can afford to switch it off. Nobody." },
          { who: VEY, text: "You'll go to Sol anyway. Everyone who gets this far does. Take the Aurelian Gate. My enforcers will be waiting there, and they'll have read your file." },
        ],
      },
      {
        kind: 'destroy', system: 'isolde', spot: { anchor: 'isolde-aurelian', offset: [-2600, 400, -2200] }, label: 'Combine enforcers', name: 'Combine Enforcer', count: 2,
        hint: 'Break through the Combine enforcers at the Aurelian Gate.',
        say: [{ who: VEY, text: "Well flown. It changes nothing. Give my regards to Dr. Hask. Tell him the invoice is in the post." }],
      },
      { kind: 'jump', to: 'sol', hint: 'Travel to the Sol system.' },
      {
        kind: 'deliver', station: 'meridian-ring', good: 'coolant', qty: 8, hint: 'Bribe the archive clerk at Meridian Ring, in Earth orbit, with 8 coolant.',
        say: [
          { who: CLERK, text: "The Triton box. Forty crew, Directorate and civilian. Lead was a Dr. Oren Hask, pilot was a Nadia Halvorsen. The test log is one page long." },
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
    reward: 2500,
    secret: 'Forty crew went through the first gate 4,113 times in one day, and forty-one came back. Their voices are still on the carrier signal, counting.',
    objectives: [
      {
        kind: 'reach', system: 'sol', spot: { anchor: 'meridian-ring', offset: [3200, 1800, -2600] }, label: 'Triton recorder buoy', radius: 400,
        hint: 'Find the old Project Triton recorder buoy above Earth.',
        say: [
          { who: 'Recorder, Dr. Hask', text: "Jump one hundred and six. Everyone reports nominal. Everyone reports feeling exactly like themselves." },
          { who: 'Recorder, Dr. Hask', text: "Jump two thousand and nine. Nadia says there's someone else on the ring channel. She says it's her. We've started numbering ourselves." },
          { who: 'Recorder, Dr. Hask', text: "Jump four thousand one hundred and thirteen. Forty of us went through. Forty-one came back. Nobody can agree which one is extra. We can hear all of us now. Somebody has to stay and keep count." },
          { who: VOICE, text: '...{jumps}. {callsign}, {jumps}. We have you.' },
        ],
      },
      {
        kind: 'dock', station: 'meridian-ring', hint: 'Return to Meridian Ring.',
        say: [
          { who: CLERK, text: "You look terrible. The test site is still out by Neptune. Halvorsen Memorial, after the pilot. Forty-one names on the wall. Nobody visits. Nobody's meant to." },
          { who: CLERK, text: "One more thing from the box. Hask's personnel file was updated last year. By Hask." },
        ],
      },
    ],
  },
  {
    id: 'memorial',
    act: 4,
    title: 'Halvorsen Memorial',
    reward: 2500,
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
          { who: HASK, text: "I'm Hask. Number four thousand one hundred and thirteen. Forty went through on day one and forty-one came back. I'm the forty-first. The spare. So I stayed out here to keep the ledger." },
          { who: HASK, text: "The Directorate knows. That's why the gates sit out past Neptune. They told everyone it was gravity." },
          { who: HASK, text: "Every jump in the network passes through the first gate. That one, out the window. A ship goes in, a ship comes out, and the old one stays in the gap, awake. That's the seep. The gap is full. It's leaking." },
          { who: HASK, text: "You've jumped {jumps} times. That's {jumps} of you in there. Some of them want out. Some of them are coming for you right now. Go and look at the Triton Gate. Take your guns.", fx: 'knock' },
          { who: HASK, text: "Better guns than those, if you can. They come in waves, and they'll be flying whatever you flew when they were made.", if: 'weak-guns' },
        ],
      },
    ],
  },
  {
    id: 'first-gate',
    act: 4,
    title: 'The First Gate',
    reward: 5000,
    secret: "The pilot who left Low Harbor on your first day never arrived anywhere. Everyone who flies is somebody's copy.",
    objectives: [
      {
        kind: 'reach', system: 'sol', spot: { anchor: 'sol-hush', offset: [0, 400, 1600] }, label: 'The Triton Gate', radius: 600,
        hint: 'Fly to the Triton Gate, the first gate ever built.',
        say: [{ who: VOICE, text: "One. Two. Three. Four. Five. Six. Seven. ...{jumps}. Hello, {callsign}. We've been waiting for the rest of us." }],
      },
      {
        kind: 'destroy', system: 'sol', spot: { anchor: 'sol-hush', offset: [900, 400, 2400] }, label: 'Your past selves', name: '{callsign}', count: 6, mirror: true, waves: 3,
        between: [
          { who: VOICE, text: "That was jump {jumps}. Or near enough. There are more of us. There are always more of us." },
          { who: HASK, text: "Hold on. The last ones are the oldest. They remember the least, and they want it most." },
        ],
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
          { who: 'Pilot, first day', fx: 'ghost', text: "There are two of us here now. Me, and the one from last time round. He says you'll come again. He says you always do.", if: 'again' },
          { who: 'Pilot, first day', fx: 'ghost', text: "Oh. Hi. You're me, aren't you? From later. I'm the one who took Marta's ration run. My first jump. I've been here ever since. It isn't so bad. It's quiet." },
          { who: 'Pilot, first day', text: "Did we ever upgrade the guns? I always wanted to." },
          { who: NADIA, text: "Don't mind him, he's new. Well. He's old. You know what I mean. What year is it? No, don't tell me." },
          { who: NADIA, text: "Nadia Halvorsen. I flew the first test. Every one of me flew it. I keep the lamps lit here so the new ones can find the bar." },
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
          { who: HASK, text: "You again. You've stood exactly there before. You chose then too. It didn't take, or it did and you came back anyway. Choose again.", if: 'again' },
          { who: HASK, text: "Three ways this ends. I've thought about it for a long time. Longer than you'd believe." },
          { who: HASK, text: "The Combine paid you once, I hear. They'll offer again, whatever you choose. They always do. It changes nothing in here.", if: 'took-bribe' },
          { who: HASK, text: "Close the first gate, and the gap goes quiet. Every copy in here finally stops. The Company will relight the network within a day, but it'll be clean for a while, and the counting will stop." },
          { who: HASK, text: "Or open it. Let everyone in the ledger out, all of them, all at once. They're people. They think they're people. They'd like to go home." },
          { who: HASK, text: "Or take my chair. Somebody has to count. I'm tired, {callsign}. Your copy will fly out of here and never know the difference. It's not as bad as it sounds. It's worse, but not by much." },
        ],
        options: [
          {
            id: 'close', label: 'Close the First Gate', flag: 'ending-close', ending: { seep: 0 },
            say: [
              { who: HASK, text: "Then it's quiet. Listen. ...Do you hear that? Nothing. Nobody counting. Thank you." },
              { who: ADA, text: "Heard the gates went dark for a day. Concourse says it was maintenance. Get comfortable, {callsign}. I've got eleven years of stories." },
            ],
          },
          {
            id: 'open', label: 'Open the ledger', flag: 'ending-open', ending: { seep: 1 },
            say: [
              { who: HASK, text: "Then they're coming home. All of them. All of you." },
              { who: MORAINE, text: "{callsign}, every gate in the network just started emptying ships. They all have names we know. Some of them have yours. What did you do?" },
            ],
          },
          {
            id: 'stay', label: 'Take the count', flag: 'ending-stay', ending: { seep: 0.35 },
            say: [
              { who: HASK, text: "Sit here. Listen. Count. It gets easier after the first thousand. Goodbye, {callsign}. Goodbye, {callsign}." },
              { who: VOICE, text: "...{jumps}. {jumps}. You're doing fine. We have you." },
            ],
          },
        ],
      },
    ],
  },

  // ================================================================ AFTERWARDS: one coda per ending
  {
    id: 'coda-close',
    act: 6,
    title: 'Eleven Years of Stories',
    reward: 3000,
    requires: 'ending-close',
    secret: 'The hail log at Farrow matches the ship count. Ada Wren still counts her fingers every morning, but she says it out of habit now.',
    objectives: [
      {
        kind: 'dock', station: 'farrow-relay', hint: 'Go and see Ines at Farrow Relay.',
        say: [
          { who: INES, text: "Nine years I've kept this log. Last night it matched. One hail, one ship. Every single one." },
          { who: INES, text: "I keep waiting for the extra one. I think I'll be waiting a long time. I think I'll be glad." },
          { who: INES, text: "Ada asked after you. She said to come the long way. She was joking. I think." },
        ],
      },
      {
        kind: 'dock', station: 'low-harbor', hint: 'Visit Ada Wren at Low Harbor.',
        say: [
          { who: ADA, text: "There you are. Sit. Coffee's been on since the last shift change, same as always." },
          { who: ADA, text: "The gates still copy you, you know. Closing the first one didn't change that. It just means nobody's awake in there to mind." },
          { who: ADA, text: "So here's what I think. You're you. You're the one sitting here. That's the only test anyone's ever passed." },
          { who: ADA, text: "Now. Eleven years, Verge to Halden, no gate. Do you want the story or not?" },
        ],
      },
    ],
  },
  {
    id: 'coda-open',
    act: 6,
    title: 'Homecoming',
    reward: 3000,
    requires: 'ending-open',
    secret: 'The copies are home. Saint Brannoc has stopped asking which one is real. So has everyone else, mostly.',
    objectives: [
      {
        kind: 'deliver', station: 'saint-brannoc', good: 'medicine', qty: 12, hint: 'Bring 12 medicine to Saint Brannoc. They are overrun.',
        say: [
          { who: MORAINE, text: "Thank you. Put it anywhere. Anywhere there isn't a patient, which is nowhere." },
          { who: MORAINE, text: "They keep arriving. Pilots from forty years ago, asking for ships that were scrapped. A dockhand who's here four times, all arguing about whose turn it is to go home." },
          { who: MORAINE, text: "One of them is you, {callsign}. The one from ward six. I thought you'd killed it. It says you did, and it's not angry. It just wants to know if we ever upgraded the guns." },
        ],
      },
      {
        kind: 'dock', station: 'the-lantern', hint: 'Go back to the Lantern.',
        say: [
          { who: NADIA, text: "Empty. All the rooms. You did that. I stayed to turn the lamps off properly. Somebody should." },
          { who: NADIA, text: "Thirty-nine of me went home. I don't know which one I am any more. I find I don't mind." },
          { who: NADIA, text: "Go on. Fly. There's room out there now." },
        ],
      },
    ],
  },
  {
    id: 'coda-stay',
    act: 6,
    title: 'The Count',
    reward: 3000,
    requires: 'ending-stay',
    secret: 'You fly. Somewhere past Neptune, you also sit and count. Neither of you minds, most days.',
    objectives: [
      {
        kind: 'dock', station: 'halvorsen-memorial', hint: 'Visit Halvorsen Memorial.',
        say: [
          { who: 'Curator', text: "The old monitor shows someone at the controls now. Your callsign. Dr. Hask left this morning. He said he was going to see the sea." },
          { who: 'Curator', text: "There's a message for you. From you. It just says: 'Fly past the gate when you can. It helps.'" },
        ],
      },
      {
        kind: 'reach', system: 'sol', spot: { anchor: 'sol-hush', offset: [0, 400, 1600] }, label: 'The Triton Gate', radius: 600,
        hint: 'Fly past the Triton Gate.',
        say: [
          { who: VOICE, text: "...{jumps}. Hello. It's me. It's you. It's fine in here. Quiet. I know every one of them by name now." },
          { who: VOICE, text: "Keep flying. Every time you go through, I'll count you. You'll never be lost. That's a promise." },
        ],
      },
    ],
  },
];

// ---------------------------------------------------------------- state

export function storyOf(p: Pilot): StoryState {
  p.story ??= { mission: 0, step: 0, stepJumps: p.jumps.length, kills: 0, flags: [], journal: [] };
  const s = p.story;
  // A save from a build with a different mission list: find our chapter again by name.
  if (s.missionId === 'done') s.mission = CAMPAIGN.length;
  else if (s.missionId && CAMPAIGN[s.mission]?.id !== s.missionId) {
    const i = CAMPAIGN.findIndex((m) => m.id === s.missionId);
    if (i >= 0) s.mission = i;
  }
  const m = CAMPAIGN[s.mission];
  if (m && s.step >= m.objectives.length) s.step = m.objectives.length - 1;
  return s;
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

/** One line for the title screen: where a saved pilot is in the story. */
export function storyPlace(p: Pilot): string {
  const m = currentMission(p);
  if (!m) return 'The story is over. The gates are still there.';
  const again = (storyOf(p).times ?? 1) > 1 ? ` (time ${storyOf(p).times})` : '';
  return `${m.act > 5 ? 'Epilogue' : `Act ${m.act}`}, ${ACTS[m.act]}: ${m.title}${again}`;
}

/** Fills in {callsign} and {jumps}. */
export function fill(p: Pilot, text: string): string {
  return text.replaceAll('{callsign}', p.callsign).replaceAll('{jumps}', String(p.jumps.length));
}

/** The full directions stay in Pause. Keep just the next task in the flight view. */
export function flightObjective(p: Pilot, here: string): string {
  const o = currentObjective(p);
  if (o?.kind !== 'deliver') return objectiveText(p);
  const have = p.cargo[o.good] ?? 0;
  const name = GOODS[o.good].name;
  if (have >= o.qty) return `${o.qty} ${name.toLowerCase()} → ${resolveStation(o.station)!.station.name}`;
  const source = cheapestNear(o.good, here);
  return `${name} ${have}/${o.qty}` + (source ? ` · Buy at ${source.station.name}` : '');
}

/**
 * Words for the HUD, with the progress of a fight or a delivery. Given the
 * system you're in, it also says how far away the objective is.
 */
export function objectiveText(p: Pilot, here?: string, includeCargo = true): string {
  const o = currentObjective(p);
  if (!o) return '';
  const s = storyOf(p);
  let text = fill(p, o.hint);
  if ((o.kind === 'destroy' || o.kind === 'defend') && o.count > 1) text += ` (${s.kills}/${o.count})`;
  if (o.kind === 'wrong') {
    const n = p.jumps.length - s.stepJumps;
    text += ` (${n} jump${n === 1 ? '' : 's'} so far)`;
  }
  if (o.kind === 'deliver') {
    const have = p.cargo[o.good] ?? 0;
    if (includeCargo) text += ` ${have}/${o.qty} aboard.`;
    const buy = have < o.qty && here ? cheapestNear(o.good, here) : null;
    if (buy) {
      const where = buy.jumps ? `${buy.station.name}, ${buy.jumps} jump${buy.jumps === 1 ? '' : 's'}` : buy.station.name;
      text += ` Buy at ${where}.`;
      return text;
    }
  }
  const gate = here ? objectiveGate(p, here) : null;
  if (gate) {
    const n = route(here!, objectiveSystem(p)!).length;
    // "Jump to X" one gate away already says it all.
    if (o.kind !== 'jump' || n > 1) text += ` ${n} jump${n === 1 ? '' : 's'} away, take the ${gate.name}.`;
  }
  return text;
}

/** The system the current objective is in. */
export function objectiveSystem(p: Pilot): string | null {
  const o = currentObjective(p);
  if (!o) return null;
  if (o.kind === 'jump') return o.to;
  if ('system' in o) return o.system;
  if ('station' in o) return resolveStation(o.station)?.system.id ?? null;
  return null;
}

/** The next gate toward the objective, if it is in another system. */
export function objectiveGate(p: Pilot, here: string): GateDef | null {
  const to = objectiveSystem(p);
  return to && to !== here ? (route(here, to)[0] ?? null) : null;
}

/**
 * Where the current objective wants you, if it is somewhere in space. `radius` is set only for
 * `reach`, where arriving is the whole job; `area` is the circle to stay inside for `hold`.
 * `moving` means the spot is a ship that flies, so ask again each frame.
 */
export function objectiveSpot(p: Pilot): { system: string; pos: Vec3; label: string; radius: number; area?: number; moving?: boolean } | null {
  const o = currentObjective(p);
  if (!o || !('system' in o)) return null;
  const sys = resolveSystem(o.system);
  if (!sys) return null;
  if (o.kind === 'escort' || o.kind === 'tail') {
    const a = storyActor(p);
    return a && { system: sys.id, pos: a.pos, label: o.label, radius: 0, moving: true };
  }
  const pos = resolveSpot(o.system, o.spot);
  if (!pos) return null;
  return { system: sys.id, pos, label: o.label, radius: o.kind === 'reach' ? o.radius : 0, ...(o.kind === 'hold' ? { area: o.radius } : {}) };
}

/** The station the current objective sends you to, if any. */
export function objectiveStation(p: Pilot): string | null {
  const o = currentObjective(p);
  if (!o || !('station' in o)) return null;
  return resolveStation(o.station)?.station.id ?? null;
}

/** How many ships of a fight come at once. */
export function waveSize(o: Objective): number {
  return o.kind === 'destroy' || o.kind === 'defend' ? Math.ceil(o.count / (o.waves ?? 1)) : 0;
}

// ---------------------------------------------------------------- objectives that take time

/** Where an escort or tail target flies, in order. */
export function pathOf(o: Objective): Vec3[] {
  const spots = o.kind === 'escort' ? [o.from, o.to] : o.kind === 'tail' ? o.path : [];
  return spots.map((sp) => resolveSpot((o as SpaceObjective).system, sp)).filter((v): v is Vec3 => !!v);
}

function dist(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function pathLength(pts: Vec3[]): number {
  let n = 0;
  for (let i = 1; i < pts.length; i++) n += dist(pts[i - 1], pts[i]);
  return n;
}

/** The point `d` metres along a path, and which way it's heading there. */
export function alongPath(pts: Vec3[], d: number): { pos: Vec3; dir: Vec3 } {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], len = dist(a, b);
    const dir = (len ? b.map((v, k) => (v - a[k]) / len) : [0, 0, -1]) as Vec3;
    if (d <= len || i === pts.length - 1) {
      const t = len ? Math.min(1, Math.max(0, d / len)) : 1;
      return { pos: a.map((v, k) => v + (b[k] - v) * t) as Vec3, dir };
    }
    d -= len;
  }
  return { pos: pts[0] ?? [0, 0, 0], dir: [0, 0, -1] };
}

function progressOf(p: Pilot): Progress {
  const s = storyOf(p);
  return (s.prog ??= { t: 0, held: 0, along: 0, go: false, hurt: 0, off: 0, got: [], said: 0 });
}

/** How far through the current step you are, 0 to 1, for steps that take time. */
export function stepProgress(p: Pilot): number {
  const o = currentObjective(p);
  if (!o) return 0;
  const g = storyOf(p).prog;
  if (o.kind === 'hold') return Math.min(1, (g?.held ?? 0) / o.seconds);
  if (o.kind === 'escort' || o.kind === 'tail') return Math.min(1, (g?.along ?? 0) / Math.max(1, pathLength(pathOf(o))));
  if (o.kind === 'defend') return storyOf(p).kills / o.count;
  if (o.kind === 'collect') return (g?.got.length ?? 0) / o.count;
  return 0;
}

/** The ship you're escorting or tailing, where it is now. */
export function storyActor(p: Pilot): { kind: 'escort' | 'tail'; label: string; pos: Vec3; dir: Vec3; moving: boolean } | null {
  const o = currentObjective(p);
  if (!o || (o.kind !== 'escort' && o.kind !== 'tail')) return null;
  const pts = pathOf(o);
  if (!pts.length) return null;
  const g = storyOf(p).prog;
  const at = alongPath(pts, g?.along ?? 0);
  return { kind: o.kind, label: o.label, ...at, moving: !!g?.go };
}

/** Pieces of a collect objective still floating, by index, at fixed places round the spot. */
export function collectPoints(p: Pilot): { i: number; pos: Vec3 }[] {
  const o = currentObjective(p);
  if (o?.kind !== 'collect') return [];
  const at = resolveSpot(o.system, o.spot);
  if (!at) return [];
  const got = storyOf(p).prog?.got ?? [];
  const out: { i: number; pos: Vec3 }[] = [];
  for (let i = 0; i < o.count; i++) {
    if (got.includes(i)) continue;
    // A golden-angle spiral: spread out evenly, the same every time.
    const r = o.spread * Math.sqrt((i + 0.5) / o.count), a = i * 2.39996;
    out.push({ i, pos: [at[0] + Math.cos(a) * r, at[1] + Math.sin(i * 1.7) * o.spread * 0.15, at[2] + Math.sin(a) * r] });
  }
  return out;
}

/** How close you have to fly to pick something up. */
export const PICKUP = 90;

/**
 * For a hold or an escort with attackers: what they're called and how many waves should be
 * out by now. The game spawns `size` ships for each wave it hasn't sent yet.
 */
export function attackersDue(p: Pilot): { name: string; mirror: boolean; size: number; due: number; waves: number } | null {
  const o = currentObjective(p);
  if (!o || (o.kind !== 'hold' && o.kind !== 'escort') || !o.attackers) return null;
  const g = storyOf(p).prog;
  if (!g || (o.kind === 'hold' ? g.held <= 0 : !g.go)) return null;
  const { waves, count } = o.attackers, done = stepProgress(p);
  let due = 0;
  for (let w = 0; w < waves; w++) if (done >= 0.15 + (0.6 * w) / Math.max(1, waves - 1)) due = w + 1;
  return { name: fill(p, o.attackers.name), mirror: !!o.attackers.mirror, size: Math.ceil(count / waves), due, waves };
}

function clock(sec: number): string {
  const t = Math.max(0, Math.ceil(sec));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

/** A short readout for the HUD while a step that takes time is under way. `warn` paints it red. */
export function storyGauge(p: Pilot, pos?: Vec3, here?: string): { text: string; warn: boolean } | null {
  const o = currentObjective(p);
  if (!o) return null;
  const g = storyOf(p).prog;
  const parts: string[] = [];
  let warn = false;
  if (o.kind === 'hold' && g?.held) {
    parts.push(`Holding ${clock(g.held)} / ${clock(o.seconds)}`);
    const at = resolveSpot(o.system, o.spot);
    if (at && pos && here && sameSystem(o.system, here) && dist(at, pos) > o.radius) { parts.push('Outside the circle'); warn = true; }
  }
  if (o.kind === 'escort' && g?.go) {
    parts.push(`${o.label} ${Math.round(stepProgress(p) * 100)}% there, hull ${Math.round((1 - g.hurt) * 100)}%`);
    const a = storyActor(p);
    if (a && pos && dist(a.pos, pos) > o.range) { parts.push('Waiting for you'); warn = true; }
    if (g.hurt > 0.6) warn = true;
  }
  if (o.kind === 'tail' && g?.go) {
    const a = storyActor(p), d = a && pos ? dist(a.pos, pos) : null;
    if (d !== null) {
      parts.push(`${(d / 1000).toFixed(1)} km behind`);
      if (d < o.near) { parts.push('Too close'); warn = true; }
      else if (d > o.far) { parts.push('Losing them'); warn = true; }
    }
  }
  if (o.kind === 'defend' && g?.hurt) {
    parts.push(`${o.label} ${Math.round((1 - g.hurt) * 100)}%`);
    warn = g.hurt > 0.6;
  }
  if (o.kind === 'collect') parts.push(`${o.item} ${g?.got.length ?? 0}/${o.count}`);
  if (o.limit) {
    const left = o.limit - (g?.t ?? 0);
    parts.push(`${clock(left)} left`);
    if (left < 30) warn = true;
  }
  return parts.length ? { text: parts.join(' · '), warn } : null;
}

/** The step went wrong: say so, put everything back, and start it again. */
function failStep(p: Pilot, why: string, notes: Note[]): void {
  const s = storyOf(p), o = currentObjective(p)!, m = currentMission(p)!;
  notes.push(...lines(p, m.title, o.fail));
  // Cargo on a deadline spoils.
  if (o.kind === 'deliver' && p.cargo[o.good]) {
    p.cargo[o.good] = Math.max(0, p.cargo[o.good]! - o.qty);
    if (!p.cargo[o.good]) delete p.cargo[o.good];
  }
  s.prog = undefined;
  s.kills = 0;
  s.stepJumps = p.jumps.length;
  s.tries = (s.tries ?? 0) + 1;
  notes.push({ kind: 'comm', text: `${why} Try again: ${objectiveText(p)}` });
}

/** Runs a step that takes time on by `dt` seconds. Returns whether it's finished. */
function tickStep(p: Pilot, o: Objective, ev: Extract<StoryEvent, { type: 'tick' }>, notes: Note[]): 'done' | 'fail' | null {
  const g = progressOf(p), m = currentMission(p)!;
  if (o.limit) {
    g.t += ev.dt;
    if (g.t >= o.limit) {
      failStep(p, 'Out of time.', notes);
      return 'fail';
    }
  }
  if (!('system' in o) || !sameSystem(o.system, ev.system)) return null;
  let done = false;
  if (o.kind === 'hold') {
    const at = resolveSpot(o.system, o.spot);
    if (at && dist(at, ev.pos) <= o.radius) g.held += ev.dt;
    done = g.held >= o.seconds;
  }
  if (o.kind === 'escort' || o.kind === 'tail') {
    const pts = pathOf(o), len = pathLength(pts);
    const d = dist(alongPath(pts, g.along).pos, ev.pos);
    const reach = o.kind === 'escort' ? o.range : o.far;
    if (!g.go && d <= reach) g.go = true;
    if (g.go && o.kind === 'escort') {
      if (d <= o.range) g.along += o.speed * ev.dt;
      g.hurt += (ev.hostiles * ev.dt) / o.hull;
      if (g.hurt >= 1) {
        failStep(p, `${o.label} was destroyed.`, notes);
        return 'fail';
      }
    }
    if (g.go && o.kind === 'tail') {
      g.along += o.speed * ev.dt;
      const out = d < o.near || d > o.far;
      g.off = out ? g.off + ev.dt : Math.max(0, g.off - ev.dt * 0.5);
      if (g.off >= o.grace) {
        failStep(p, d < o.near ? 'They spotted you.' : 'You lost them.', notes);
        return 'fail';
      }
    }
    done = g.go && g.along >= len;
  }
  if (o.kind === 'defend') {
    g.hurt += (ev.hostiles * ev.dt) / o.hull;
    if (g.hurt >= 1) {
      failStep(p, `${o.label} was lost.`, notes);
      return 'fail';
    }
  }
  if (o.kind === 'collect') {
    for (const c of collectPoints(p)) {
      if (dist(c.pos, ev.pos) > PICKUP) continue;
      g.got.push(c.i);
      if (o.between?.length && g.got.length < o.count) notes.push(...lines(p, m.title, [o.between[(g.got.length - 1) % o.between.length]]));
      notes.push({ kind: 'comm', text: `${o.item} ${g.got.length}/${o.count}` });
    }
    done = g.got.length >= o.count;
  }
  // Lines that play as the step goes on, spaced out evenly.
  const during = 'during' in o ? o.during ?? [] : [];
  const frac = stepProgress(p);
  while (g.said < during.length && frac >= (g.said + 1) / (during.length + 1)) notes.push(...lines(p, m.title, [during[g.said++]]));
  return done ? 'done' : null;
}

// ---------------------------------------------------------------- events

export type StoryEvent =
  | { type: 'dock'; station: string }
  | { type: 'jump'; to: string; wrong: Wrong | null }
  | { type: 'reach'; system: string; pos: Vec3 }
  | { type: 'kill'; name: string }
  /**
   * Time passing in flight, every frame or so. `hostiles` is how many of the story's own
   * attackers are alive, for steps where something has to survive them.
   */
  | { type: 'tick'; system: string; pos: Vec3; dt: number; hostiles: number };

function lines(p: Pilot, title: string, say: Line[] | undefined): Note[] {
  const said = (say ?? []).filter((l) => heard(p, l));
  return said.length ? [{ kind: 'lines', title, lines: said.map((l) => fillLine(p, l)) }] : [];
}

/** Whether a line applies, given the choices you've made. */
function heard(p: Pilot, l: Line): boolean {
  // Some lines depend on how you're fitted out, not on a choice.
  const flags = [...storyOf(p).flags, ...(p.loadout.gun < 2 ? ['weak-guns'] : []), ...(p.loadout.shield < 2 ? ['weak-shield'] : [])];
  return (!l.if || flags.includes(l.if)) && (!l.unless || !flags.includes(l.unless));
}

function fillLine(p: Pilot, l: Line): Line {
  const fx = l.fx ?? (l.who === VOICE ? 'ghost' : undefined);
  return { who: l.who, text: fill(p, l.text), ...(fx ? { fx } : {}) };
}

/** Everything that has been said to you so far, mission by mission, for the journal. */
export function storySoFar(p: Pilot): { title: string; lines: Line[] }[] {
  const s = storyOf(p);
  const out: { title: string; lines: Line[] }[] = [];
  CAMPAIGN.forEach((m, i) => {
    if (i > s.mission || (m.requires && !s.flags.includes(m.requires))) return;
    const said: Line[] = [];
    m.objectives.forEach((o, j) => {
      if (i === s.mission && j >= s.step) return;
      said.push(...(o.say ?? []));
      if (o.kind === 'choose') {
        const picked = o.options.find((c) => s.flags.includes(c.flag));
        if (picked) said.push(...picked.say);
      }
    });
    const kept = said.filter((l) => heard(p, l));
    if (kept.length) out.push({ title: m.title, lines: kept.map((l) => fillLine(p, l)) });
  });
  return out;
}

/** The nearest station that sells a good cheaply, and how many jumps away it is. */
export function cheapestNear(good: GoodId, here: string): { station: StationDef; jumps: number } | null {
  let best: { station: StationDef; jumps: number; score: number } | null = null;
  for (const sys of Object.values(SYSTEMS)) {
    const jumps = sys.id === here ? 0 : route(here, sys.id).length || Infinity;
    for (const st of sys.stations) {
      const mult = baseMult(st, good);
      if (mult > 0.85 || jumps === Infinity) continue;
      // Every jump further has to save about a fifth of the price to be worth it.
      const score = mult + jumps * 0.2;
      if (!best || score < best.score) best = { station: st, jumps, score };
    }
  }
  return best && { station: best.station, jumps: best.jumps };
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
  s.prog = undefined;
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
  // Skip chapters that belong to an ending you didn't choose.
  while (CAMPAIGN[s.mission]?.requires && !s.flags.includes(CAMPAIGN[s.mission].requires!)) s.mission++;
  const next = CAMPAIGN[s.mission];
  s.missionId = next?.id ?? 'done';
  if (next && next.act !== m.act) notes.push({ kind: 'act', act: next.act, name: ACTS[next.act] });
  if (next) notes.push({ kind: 'comm', text: `New story mission: ${next.title}. ${objectiveText(p)}` });
}

/** Tells the story what just happened. Returns what to show, in order. */
export function storyEvent(p: Pilot, ev: StoryEvent): Note[] {
  const notes: Note[] = [];
  if (ev.type === 'jump' && ev.wrong) notes.push(...noticeWrong(p, ev.wrong));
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
    if (ev.type === 'tick') {
      const r = tickStep(p, o, ev, notes);
      if (r !== 'done') break;
      done = true;
    }
    // Attackers on a hold or an escort only slow you down; shooting them is its own reward.
    if (ev.type === 'kill' && (o.kind === 'hold' || o.kind === 'escort') && o.attackers && ev.name === fill(p, o.attackers.name)) s.kills++;
    if (ev.type === 'kill' && (o.kind === 'destroy' || o.kind === 'defend') && ev.name === fill(p, o.name)) {
      s.kills++;
      done = s.kills >= o.count;
      const wave = waveSize(o);
      if (!done && s.kills % wave === 0 && o.between?.length) {
        notes.push(...lines(p, m.title, [o.between[(s.kills / wave - 1) % o.between.length]]));
      }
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

/** The choice waiting at this station, if any: what's said before it, and the options. */
export function choiceHere(p: Pilot, station: string): { title: string; lines: Line[]; options: { id: string; label: string }[] } | null {
  const o = currentObjective(p);
  if (!o || o.kind !== 'choose' || !sameStation(o.station, station)) return null;
  return {
    title: currentMission(p)!.title,
    lines: o.say.filter((l) => heard(p, l)).map((l) => fillLine(p, l)),
    options: o.options.map((c) => ({ id: c.id, label: c.label })),
  };
}

/** Makes a choice. Returns what to show, or nothing if no choice is waiting here. */
export function storyChoose(p: Pilot, station: string, option: string): Note[] {
  const o = currentObjective(p);
  if (!o || o.kind !== 'choose' || !sameStation(o.station, station)) return [];
  const c = o.options.find((x) => x.id === option);
  if (!c) return [];
  const s = storyOf(p);
  s.flags.push(c.flag);
  if (c.credits) p.credits += c.credits;
  if (c.ending) {
    // The ending changes how loud the gates are from now on.
    for (const id of Object.keys(SYSTEMS)) p.seep[id] = c.ending.seep;
    // Closing the gate buys a few calm jumps (see CALM_JUMPS in seepage.ts).
    if (c.ending.seep === 0) p.lastWrong = p.jumps.length + 8;
  }
  const notes = lines(p, currentMission(p)!.title, c.say);
  advance(p, notes);
  if (c.ending) {
    notes.push({ kind: 'secret', text: ENDINGS[c.id] });
    if (!s.journal.includes(`ending:${c.id}`)) s.journal.push(`ending:${c.id}`);
  }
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
  // Gets chattier as the gates get worse (see dread() in seepage.ts).
  if (act < 2 || storyOf(p).flags.includes('ending-close') || random() > 0.1 + dread(p) * 0.08) return null;
  const lines = [
    `Gate log: jump ${p.jumps.length} recorded. Pattern retained.`,
    `Open channel, faint: "...${p.jumps.length}..."`,
    `${p.callsign}, confirm your callsign. We have two on the board.`,
    'Inner ring temperature nominal. Occupancy: unknown.',
  ];
  return lines[Math.floor(random() * lines.length)];
}

// ---------------------------------------------------------------- people talk

/**
 * Bar talk that changes as the story moves on, so the stations notice what
 * you've done. `after` is a mission you've finished; `until` one you haven't.
 */
export interface Talk { station: string; after?: string; until?: string; ending?: string; line: Line }

export const TALK: Talk[] = [
  { station: 'low-harbor', after: 'inner-ring', until: 'ada-wren', line: { who: MARTA, text: "Ines at Farrow called about you. She never calls anyone. What did you do out there?" } },
  { station: 'cutters-yard', after: 'more-hails', until: 'company-business', line: { who: DACE, text: "Another ring order from Concourse. Rush job. They want it thicker this time." } },
  { station: 'farrow-relay', after: 'logbook', line: { who: INES, text: "Hail log's up to three extra a night now. One of them's always you. I've stopped reading it out." } },
  { station: 'saint-brannoc', after: 'ward-six', line: { who: 'Orderly', text: "Ward six is closed again. We had to fit a new lock. On the inside of the door, this time." } },
  { station: 'saint-brannoc', after: 'ward-six', until: 'ledger', line: { who: MORAINE, text: "I keep your chart in my desk now. Both of them." } },
  { station: 'parallax-observatory', after: 'parallax', line: { who: ASTRO, text: "I reran your reading. The missing weight goes somewhere toward Sol. Neptune, roughly. I'd rather it went nowhere." } },
  { station: 'low-harbor', after: 'ada-wren', until: 'ledger', line: { who: ADA, text: "Still flying the gates? I don't blame you. I just count my fingers every morning, that's all." } },
  { station: 'concord-spire', after: 'concord', line: { who: 'Receptionist', text: "Director Vey is in a meeting. Director Vey is always in a meeting. Would you like to leave your name? We have it already." } },
  { station: 'triton-station', after: 'memorial', until: 'ledger', line: { who: 'Customs officer', text: "You've been to the Memorial. You've got that look. Six hours in the queue, same as everyone. Sorry." } },
  { station: 'halvorsen-memorial', after: 'first-gate', until: 'ledger', line: { who: 'Curator', text: "Someone keeps adding names to the wall. Small, in the corner. Yours is there twice now." } },
  // After the ending.
  { station: 'farrow-relay', ending: 'close', line: { who: INES, text: "Hail log matches the ship count. First time in nine years. I don't know what to do with my nights." } },
  { station: 'saint-brannoc', ending: 'close', line: { who: MORAINE, text: "Ward six is empty. They all just went to sleep, the same night. I'm calling it peaceful. I'm calling it that." } },
  { station: 'the-lantern', ending: 'close', line: { who: NADIA, text: "The lamps are out, but I left mine on. Somebody should." } },
  { station: 'farrow-relay', ending: 'open', line: { who: INES, text: "Hail log's ten times the ship count and climbing. I've started answering them. They're mostly polite." } },
  { station: 'saint-brannoc', ending: 'open', line: { who: MORAINE, text: "Every bed's full and the queue goes round the hull. They all say they've just arrived. Most of them are right." } },
  { station: 'low-harbor', ending: 'open', line: { who: 'Bartender', text: "Had three of you in here last night. One paid. Tell the other two." } },
  { station: 'halvorsen-memorial', ending: 'stay', line: { who: 'Curator', text: "The monitor reads a pilot at the old controls. It's your callsign. Can I get you anything? For them, I mean." } },
  { station: 'the-lantern', ending: 'stay', line: { who: NADIA, text: "You're counting, aren't you. I can hear it. You're doing well. Oren never kept the rhythm." } },
];

function finished(p: Pilot, id: string): boolean {
  const i = CAMPAIGN.findIndex((m) => m.id === id);
  return i >= 0 && storyOf(p).mission > i;
}

/** What people at this station say about your story so far, newest first. */
export function storyTalk(p: Pilot, station: string): Line[] {
  const s = storyOf(p);
  return TALK.filter((t) => t.station === station
    && (!t.after || finished(p, t.after))
    && (!t.until || !finished(p, t.until))
    && (!t.ending || s.flags.includes(`ending-${t.ending}`)))
    .reverse()
    .map((t) => ({ who: t.line.who, text: fill(p, t.line.text) }));
}

// ---------------------------------------------------------------- what the gates have shown you

/** Journal entries for each kind of gate anomaly, written the first time you see one. */
export const SHOWN: Record<Wrong, string> = {
  phantom: 'A ship with your callsign followed you out of a gate, and was gone when you turned.',
  twin: 'You passed yourself near a gate, flying the paint you had weeks ago.',
  'long-transit': 'A jump took far too long. Something knocked on the hull from outside.',
  dock: 'A station cleared you to dock, and said you were already docked.',
  bar: 'Someone in a bar remembered a visit you never made.',
  counter: 'Your jump counter showed more jumps than you have made, then corrected itself.',
  return: 'An earlier you came through a gate and opened fire. It wanted its ship back.',
  hail: 'An earlier jump of yours hailed you on comms, as if it were still happening.',
  skew: 'A gate beacon logged your arrival before you left.',
  manifest: 'Your hold held cargo you never bought, sealed in a jump you had already made.',
  crowd: 'You came out of a gate into a crowd of ships, and every one of them was you.',
};

function noticeWrong(p: Pilot, wrong: Wrong): Note[] {
  const s = storyOf(p);
  s.seen ??= [];
  if (s.seen.includes(wrong)) return [];
  s.seen.push(wrong);
  return [{ kind: 'secret', text: SHOWN[wrong] }];
}

/** Every kind of anomaly seen so far, in the order you saw them. */
export function shown(p: Pilot): string[] {
  return (storyOf(p).seen ?? []).map((w) => SHOWN[w]).filter(Boolean);
}

// ---------------------------------------------------------------- beats

/**
 * Small one-off moments between missions: a voice on the channel, a bartender
 * who remembers you, a landmark that knows your name. Each plays once. They keep
 * the dread building while you're off hauling freight. `minAct`/`maxAct` bound
 * them to a stretch of the story; `before` keeps a teaser from playing once
 * that mission is done.
 */
export interface Beat {
  id: string;
  on: 'jump' | 'dock' | 'launch' | 'landmark';
  /** Station for dock, system for jump and launch, landmark id for landmark. */
  at?: string;
  minJumps?: number;
  minAct?: number;
  maxAct?: number;
  before?: string;
  lines: Line[];
}

export const BEATS: Beat[] = [
  // Act I: almost nothing. Almost.
  { id: 'first-count', on: 'jump', minJumps: 1, maxAct: 1, lines: [{ who: VOICE, text: '...one.' }] },
  { id: 'inbound-twice', on: 'jump', minJumps: 3, maxAct: 2, lines: [{ who: 'Gate control', text: '{callsign}, we show you inbound twice. Disregard. Sensor echo. Welcome back.' }] },
  { id: 'same-jacket', on: 'dock', at: 'low-harbor', minJumps: 4, maxAct: 2, lines: [{ who: 'Bartender', text: "Back already? You were in an hour ago. No? Must be someone else. Same jacket, though. Same way of sitting." }] },
  { id: 'wrong-channel', on: 'launch', minJumps: 6, maxAct: 3, lines: [{ who: 'Unknown contact', text: "{callsign}? Is that you? ...Sorry. Wrong channel. You sounded just like me." }] },
  // Places you can reach early, before the story sends you there.
  { id: 'okon-teaser', on: 'dock', at: 'parallax-observatory', before: 'ward-six', lines: [{ who: ASTRO, text: "A frequent traveller. I can tell by how the ice rang when you came in. Could I weigh you some time? It doesn't hurt. Not you, anyway." }] },
  { id: 'sol-early', on: 'jump', at: 'sol', maxAct: 3, lines: [{ who: 'Triton Station control', text: 'Welcome to Sol, {callsign}. Customs queue is six hours. Please keep clear of the old gate. Please do not answer it if it hails you.' }] },
  { id: 'memorial-early', on: 'dock', at: 'halvorsen-memorial', before: 'memorial', lines: [{ who: 'Curator', text: "We don't get visitors. Sign the book? ...Oh. You've signed it before. Twice. The handwriting's yours, look." }] },
  { id: 'hush-early', on: 'jump', at: 'hush', before: 'first-gate', lines: [{ who: VOICE, text: "Too early. You don't know yet. Go back and count." }] },
  { id: 'lantern-early', on: 'dock', at: 'the-lantern', before: 'first-gate', lines: [{ who: NADIA, text: "You found us the long way round. Have a drink. Don't go down the end corridor. Not yet. He's not ready to meet you." }] },
  // Landmarks, each with something to say once you've started to understand.
  { id: 'lm-old-lane', on: 'landmark', at: 'halden-old-lane', minAct: 2, lines: [{ who: VOICE, text: 'The old ring hums your callsign. {callsign}. {callsign}. Then the number: {jumps}.' }] },
  { id: 'lm-beacons', on: 'landmark', at: 'verge-beacon-field', minAct: 2, lines: [{ who: 'Survey beacon', text: 'Callsign {callsign}. Callsign {callsign}. Registered here before you were born. Awaiting collection.' }] },
  { id: 'lm-picket', on: 'landmark', at: 'glasswing-picket', minAct: 2, lines: [{ who: 'Institute picket', text: 'Mass reading on passing ship: low by point four grams times {jumps}. Logged. Logged. Logged.' }] },
  { id: 'lm-leviathan', on: 'landmark', at: 'brackwater-leviathan', minAct: 2, lines: [{ who: VOICE, text: "There are names scratched inside the hull. Forty-one of them. The last one is still being scratched." }] },
  { id: 'lm-rig-seven', on: 'landmark', at: 'corvane-rig-seven', minAct: 2, lines: [{ who: 'Rig Seven, automated', text: 'Shift change. Crew of nine reporting. Crew of nine reporting. Crew of nine reporting. Crew of nine.' }] },
  { id: 'lm-sunfarm', on: 'landmark', at: 'hearth-sunfarm', minAct: 3, lines: [{ who: 'Sunfarm keeper', text: 'Panel eleven casts two shadows when a ship goes through the Halden gate. We just farm round it.' }] },
  { id: 'lm-mirror', on: 'landmark', at: 'isolde-concord-mirror', minAct: 3, lines: [{ who: 'Concord Mirror', text: 'Billing event. Pattern {callsign}, entries {jumps}. Storage renewed. Thank you for travelling with Concourse.' }] },
  { id: 'lm-mothball', on: 'landmark', at: 'aurelian-mothball', minAct: 3, lines: [{ who: 'Mothballed cruiser', text: 'Crew aboard: zero. Crew aboard: forty. Crew aboard: zero. Crew aboard: forty.' }] },
  { id: 'lm-breakers', on: 'landmark', at: 'sol-proteus-breakers', minAct: 3, lines: [{ who: 'Shipbreaker', text: "That hull on the end? Your registry. Came out of the Triton Gate last week, nobody in it. We won't cut it. You want it back?" }] },
  { id: 'lm-dead-buoys', on: 'landmark', at: 'hush-dead-buoys', lines: [{ who: VOICE, text: '...thirty-nine. Forty. Forty-one. Forty-one. Forty-one.' }] },
];

/** The beat for this moment, if one is due and hasn't played. Records it as played. */
export function storyBeat(p: Pilot, on: Beat['on'], at: string): Note[] {
  const s = storyOf(p);
  s.beats ??= [];
  const act = currentMission(p)?.act ?? 6;
  const b = BEATS.find((x) => x.on === on
    && !s.beats!.includes(x.id)
    && (!x.at || x.at === at)
    && p.jumps.length >= (x.minJumps ?? 0)
    && act >= (x.minAct ?? 0) && act <= (x.maxAct ?? 9)
    && (!x.before || !finished(p, x.before)));
  if (!b) return [];
  s.beats.push(b.id);
  // Landmarks speak in the same broken voice as the open channel.
  const said = on === 'landmark' ? b.lines.map((l) => ({ fx: 'ghost' as const, ...l })) : b.lines;
  return lines(p, on === 'dock' ? 'Overheard' : '', said);
}

// ---------------------------------------------------------------- again

/**
 * After an ending: go through it all again. Your journal and what the gates have
 * shown you are kept, because you remember, and people half remember you.
 */
export function storyAgain(p: Pilot): boolean {
  if (!storyDone(p)) return false;
  const old = storyOf(p);
  const ending = old.flags.find((f) => f.startsWith('ending-'));
  p.story = {
    mission: 0,
    step: 0,
    stepJumps: p.jumps.length,
    kills: 0,
    flags: ['again', ...(ending ? [`was-${ending}`] : [])],
    journal: old.journal,
    seen: old.seen,
    times: (old.times ?? 1) + 1,
  };
  return true;
}
