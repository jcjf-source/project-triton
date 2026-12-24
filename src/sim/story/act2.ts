/*
 * ############################  SPOILERS  ############################
 * Act II: The Echo. It's about you. You meet copies of yourself and of
 * other people, and learn that a gate rebuilds you rather than moving
 * you. Ends with the Company noticing that you're counting.
 * ####################################################################
 */
import type { Mission } from '../campaign';
import {
  ADA, ASTRO, DACE, INES, LUSK, MIRA, MORAINE, OTHER_SORREL, PATIENCE, QUARTERMASTER, RIG_FOREMAN, SORREL, TELLER, TOMAS, VOICE, WICK,
} from './cast';
import { OFFER_MARTA, OFFER_OKON, SIDE_MARTA, SIDE_OKON } from './side';

export const ACT_2: Mission[] = [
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
          { who: INES, text: "Dace sent word about the ring piece. It said your name? Of course it did." },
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
    id: 'crew-of-nine',
    act: 2,
    title: 'Crew of Nine',
    reward: 1600,
    secret: 'When a gate makes a second Tomas Reyes, both keep his name, his memories and his family. Only one of them can keep his life.',
    objectives: [
      {
        kind: 'dock', station: 'saint-brannoc', hint: 'Moraine has one more request at Saint Brannoc.',
        say: [
          { who: MORAINE, text: "Before you go to Glasswing. Rig Seven in Corvane radioed this morning. Their shift count is wrong: nine crew reporting, eight on the roster." },
          { who: MORAINE, text: "They want someone who's seen ward six. That's you, now. Go and count them. If there's a ninth, I want to know who it is." },
        ],
      },
      {
        kind: 'hold', system: 'corvane', spot: { anchor: 'corvane-deep', offset: [6000, -1600, -8400] }, label: 'Rig Seven headcount', radius: 400, seconds: 40,
        hint: 'Hold by Rig Seven in Corvane while the foreman counts heads.',
        during: [
          { who: 'Rig Seven, automated', text: 'Shift change. Crew of nine reporting.' },
          { who: RIG_FOREMAN, text: "Count with me. Halloran, Bek, the twins, Szabo, Okafor, Little Jun, Reyes. Eight." },
          { who: 'Rig Seven, automated', text: 'Crew of nine reporting.' },
          { who: RIG_FOREMAN, text: "And Reyes. Again. In the airlock. He's been in the airlock for a month, and he goes out on shift with the rest of them." },
        ],
        say: [{ who: RIG_FOREMAN, text: "We sent the second Reyes to Grindstone, where the supply shuttles go from. He asked for you by name. Everybody seems to." }],
      },
      {
        kind: 'dock', station: 'grindstone', hint: 'Meet the ninth crewman at Grindstone.',
        say: [
          { who: TOMAS, text: "You're the pilot. Good. Sit. They won't let me have anything sharper than a spoon." },
          { who: TOMAS, text: "I'm Tomas Reyes. Six years on Rig Seven. Last month I took leave, went home through the Halden gate, kissed my wife at Corvane Deep, and came back." },
          { who: TOMAS, text: "And I never left the rig. I was in the airlock, getting ready to go. Then the shuttle was gone and so was the month." },
          { who: TOMAS, text: "He's at home. Tomas. He has my daughter's drawings on his wall. Mira doesn't know there are two of us. Do I go home, or do I go to your hospital?" },
        ],
      },
      {
        kind: 'choose', station: 'grindstone', hint: 'Decide where Tomas goes.',
        say: [{ who: TOMAS, text: "Either way it's Corvane Deep. Your doctor's tender is there, and so is my door." }],
        options: [
          {
            id: 'tomas-home', label: 'Take him home to his family', flag: 'tomas-home',
            say: [{ who: TOMAS, text: "Home, then. I'll knock. I've never knocked on my own door." }],
          },
          {
            id: 'tomas-ward', label: "Take him to Moraine's tender", flag: 'tomas-ward',
            say: [{ who: TOMAS, text: "The hospital. Right. Someone has to be the sensible one, and he's got the drawings." }],
          },
        ],
      },
      {
        kind: 'escort', system: 'corvane', from: { anchor: 'grindstone', offset: [1200, 200, 1200] }, to: { anchor: 'corvane-deep', offset: [-1500, 100, -1400] },
        label: "Tomas's shuttle", speed: 70, range: 1300, hull: 45,
        attackers: { name: 'Claim jumper', count: 4, waves: 2 },
        hint: "Escort Tomas's shuttle to Corvane Deep.",
        during: [
          { who: TOMAS, text: "Claim jumpers. They hit the supply runs. Nothing personal. Nothing's personal out here." },
          { who: TOMAS, text: "Can I ask you something? Your copy, the one in the ward. Did you ask it anything, before?" },
          { who: TOMAS, text: "No. Course not. I wouldn't either." },
        ],
        fail: [{ who: TOMAS, text: "Losing pressure. Funny. I always wondered which of us would go first." }],
        say: [{ who: TOMAS, text: "That's the Deep. I can see my window from here. Third ring, the one with the plant." }],
      },
      {
        kind: 'dock', station: 'corvane-deep', hint: 'Dock at Corvane Deep with Tomas.',
        say: [
          { who: MIRA, text: "Tomas? Tomas is in the kitchen. Tomas, there's... you're both..." , if: 'tomas-home' },
          { who: TOMAS, text: "We sat up all night, him and me. We agree on everything. That's the problem. He's going back to the rig. Says he owes me the month.", if: 'tomas-home' },
          { who: MIRA, text: "I'll know which one comes home. I'll know. Don't tell me I won't.", if: 'tomas-home' },
          { who: TOMAS, text: "Tender's here. Tell Mira... no. Don't tell her anything. He'll tell her better. He's had practice.", if: 'tomas-ward' },
          { who: MORAINE, text: "I've got him. Ward six has a new bed. Thank you for not making me ask twice.", if: 'tomas-ward' },
          { who: MORAINE, text: "Now Glasswing, please. Okon. Before I lose my nerve about the records." },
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
        kind: 'hold', system: 'glasswing', spot: { anchor: 'glasswing-hush', offset: [1800, 600, -1400] }, label: 'Observatory reading point', radius: 350, seconds: 45,
        hint: 'Hold still near the Hush Gate while the Observatory weighs you.',
        during: [
          { who: ASTRO, text: "Mirrors on. Reading. Steady... steady." },
          { who: ASTRO, text: "That's odd. The gate is ringing and nobody's in it." },
          { who: VOICE, text: "...{jumps}... {callsign}... {jumps}..." },
        ],
        say: [{ who: ASTRO, text: "Did you hear that? That came out of my instruments, not my radio. Come back in. Now, please." }],
      },
      {
        kind: 'dock', station: 'parallax-observatory', hint: 'Return to the Parallax Observatory.',
        say: [
          { who: ASTRO, text: "Your reading. You've been through the gates {jumps} times. That's {jumps} times point four grams, and that's exactly what's missing from you. It isn't lost. It's somewhere." },
          { who: ASTRO, text: "The Combine pays for this lab, and they asked me to stop publishing a year ago. Talk to someone they don't pay. Moraine says there's an old pilot at Low Harbor who flew here the long way." },
        ],
      },
      OFFER_OKON,
    ],
  },
  ...SIDE_OKON,
  {
    id: 'two-sorrels',
    act: 2,
    title: 'Two Sorrels',
    reward: 1700,
    secret: 'There are two Sorrel Vanes now. Each remembers being the only one until the night the other came out of the Brackwater gate.',
    objectives: [
      {
        kind: 'dock', station: 'rook-hollow', hint: 'The Free Captains are calling for you at Rook Hollow, in Brackwater.',
        say: [
          { who: QUARTERMASTER, text: "You're Sorrel's friend. Good. We've got a Sorrel problem." },
          { who: QUARTERMASTER, text: "One came in through the Brackwater gate last night, flying her ship. The other was already asleep in her bunk, with her ship in the bay. Same ship. Two of it." },
          { who: QUARTERMASTER, text: "She played that recorder you gave her. It was her voice. Saying: 'There's two of me, and she's got my bunk.' Dated today.", if: 'gave-recorder' },
          { who: QUARTERMASTER, text: "She keeps asking for some recorder. Says you've got it. Says you know how this ends.", if: 'kept-recorder' },
          { who: SORREL, text: "{callsign}! Outside, now. She's taken my wing and she's coming for the bay." },
        ],
      },
      {
        kind: 'destroy', system: 'brackwater', spot: { anchor: 'rook-hollow', offset: [2200, 700, -2600] }, label: "The other Sorrel's wing", name: "Sorrel's wing", count: 3,
        hint: "Drive off the Captains flying for the other Sorrel.",
        say: [
          { who: OTHER_SORREL, text: "Don't. Don't follow me. I'm not the copy. I came home, that's all. I just came home." },
          { who: SORREL, text: "She's running. Follow her. Don't let her see you. I need to know where a second me goes." },
        ],
      },
      {
        kind: 'tail', system: 'brackwater',
        path: [
          { anchor: 'rook-hollow', offset: [2600, 600, -3000] },
          { anchor: 'rook-hollow', offset: [-2400, -500, -5600] },
          { anchor: 'rook-hollow', offset: [-7600, -2200, -7400] },
          { anchor: 'saltmarsh-still', offset: [1800, 200, 1600] },
        ],
        label: 'The other Sorrel', speed: 80, near: 450, far: 2400, grace: 6,
        hint: 'Tail the other Sorrel. Not too close, not too far.',
        during: [
          { who: OTHER_SORREL, text: "Lazy roll before the turn. She flies like that. I fly like that. Of course she does." },
          { who: VOICE, text: '...Sorrel... Sorrel... two...' },
          { who: OTHER_SORREL, text: "Saltmarsh. Nobody asks questions at Saltmarsh. That's the whole point of it." },
        ],
        fail: [{ who: SORREL, text: "Lost her. Go back to the Hollow side and pick her up again. She always goes the same way. I always go the same way." }],
        say: [{ who: SORREL, text: "Saltmarsh Still. The smugglers' rock. Go in after her. I can't. If she sees my face I don't know what either of us will do." }],
      },
      {
        kind: 'dock', station: 'saltmarsh-still', hint: 'Find the other Sorrel at Saltmarsh Still.',
        say: [
          { who: OTHER_SORREL, text: "You followed me. You'd have made a good Captain." },
          { who: OTHER_SORREL, text: "I made a jump. Brackwater, last night, nothing special. Came out, flew home, found myself asleep in my bed. I watched me breathe for an hour." },
          { who: OTHER_SORREL, text: "The fence here deals in things that come out of Hush. He says the far side is full of us. Go and ask him. I need a drink and a different face." },
        ],
      },
    ],
  },
  {
    id: 'newer-than-it-should-be',
    act: 2,
    title: 'Newer Than It Should Be',
    reward: 1800,
    secret: 'Salvage smuggled out of Hush comes from ships that are still flying. One hull plate is from your ship, worn by jumps you have not made yet.',
    objectives: [
      {
        kind: 'dock', station: 'saltmarsh-still', hint: 'Talk to Wick, the fence at Saltmarsh Still.',
        say: [
          { who: WICK, text: "Sorrel's friend. Both Sorrels' friend, I suppose. Have a look at the stock. All of it out of Hush. Past the Lantern, where the Directorate pretends there's nothing." },
          { who: WICK, text: "Struts. A nav core. Hull plates with registries. Funny thing: the registries are all live. Ships still flying. Ships that have never been near Hush." },
          { who: WICK, text: "This one's yours. Your registry, stamped in the plate. I'll give it to you for nothing if you tell me how it got there." },
          { who: WICK, text: "Lumen Station has a materials lab in Glasswing. They'll tell you how old it is. I'd rather not know." },
        ],
      },
      {
        kind: 'dock', station: 'lumen-station', hint: 'Take the hull plate to the materials lab at Lumen Station, in Glasswing.',
        say: [
          { who: LUSK, text: "Hull plate, standard alloy, your registry. Out of Hush, you say. I'll need to read the wear. Take it out to the test range and hold it in the beam." },
        ],
      },
      {
        kind: 'hold', system: 'glasswing', spot: { anchor: 'lumen-station', offset: [2500, 800, -2000] }, label: 'Lumen test range', radius: 350, seconds: 45,
        hint: 'Hold the plate in the test beam off Lumen Station.',
        during: [
          { who: LUSK, text: "Beam on. Every gate transit leaves a little scar in the grain. We count scars like tree rings." },
          { who: LUSK, text: "Your hull has {jumps} transits on it. I'm scanning you as well, as a control." },
          { who: LUSK, text: "That can't be right. Hold still." },
        ],
        say: [{ who: LUSK, text: "Come in. I want to tell you this sitting down. Me, I mean. I want to be sitting down." }],
      },
      {
        kind: 'dock', station: 'lumen-station', hint: 'Get the results at Lumen Station.',
        say: [
          { who: LUSK, text: "The plate is from your hull. Same pour, same flaws. But it has more transit scars than your ship has. Thirty-one more." },
          { who: LUSK, text: "Either your ship had a life I can't see, or this plate came back from jumps you haven't made yet." },
          { who: LUSK, text: "Dr. Okon told me about an old woman at Low Harbor who never uses the gates. Go and see her. I'm going to sit here for a while." },
        ],
      },
    ],
  },
  {
    id: 'ada-wren',
    act: 2,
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
          { who: ADA, text: "Your hull plate from the future? Notes, coming back the wrong way. The gap leaks both directions." },
          { who: ADA, text: "My ship's still out there, you know. Patience. I left her drifting past the Verge lanes when I got here. Her logs heard things. Go and fetch them, and I'll tell you what they heard." },
        ],
      },
    ],
  },
  {
    id: 'long-way',
    act: 2,
    title: 'The Long Way',
    reward: 1600,
    secret: "Ada Wren's ship never jumped, but her logs heard every gate she passed counting. It counts everyone who goes through, all the time, like a turnstile.",
    objectives: [
      {
        kind: 'collect', system: 'verge', spot: { anchor: 'farrow-relay', offset: [-21000, -3500, -20000] }, label: 'Patience, adrift', item: 'Log cores', count: 5, spread: 700,
        hint: "Recover the five log cores scattered round Ada's old ship, far out in Verge.",
        between: [
          { who: PATIENCE, text: "Year one. Left Sol on reaction mass. Ada Wren, pilot, alone. Do not plan to jump. Do not plan to stop." },
          { who: PATIENCE, text: "Year three. Passed the Aurelian gate at a light-hour. Instruments picked up a voice on no band at all. Counting." },
          { who: PATIENCE, text: "Year seven. Passed the Hearth gate. The counting had got to the millions. It never lost its place." },
          { who: PATIENCE, text: "Year ten. Verge gate. It said a name I knew. A man I'd flown with, who jumped a lot. It said his name and a number, very fast, over and over." },
        ],
        say: [{ who: ADA, text: "That's all of them. Stay a minute, would you? Park by her. Somebody should, once." }],
      },
      {
        kind: 'hold', system: 'verge', spot: { anchor: 'farrow-relay', offset: [-21000, -3500, -20000] }, label: 'Beside Patience', radius: 450, seconds: 30,
        hint: "Wait beside Ada's old ship for a while.",
        during: [
          { who: PATIENCE, text: "Year eleven. Arriving Verge. Lungs bad. Ship tired. Nobody counted me. Nobody counted me at all." },
        ],
        say: [{ who: ADA, text: "Thank you. Bring the cores home. I want to hear the last one in a room with a door." }],
      },
      {
        kind: 'dock', station: 'low-harbor', hint: "Bring Patience's logs to Ada at Low Harbor.",
        say: [
          { who: ADA, text: "Three gates in eleven years, and every one of them was counting. Not me. I never went through. Everyone else." },
          { who: ADA, text: "It's not a door. It's a turnstile. Click, click, click, and every click is somebody kept." },
          { who: ADA, text: "Concourse knows. Somebody will come and see you about this conversation. Be polite. Then shoot them." },
          { who: ADA, text: "And get a proper screen fitted before you do. That civilian thing won't stop a harsh word.", if: 'weak-shield' },
        ],
      },
      OFFER_MARTA,
    ],
  },
  ...SIDE_MARTA,
  {
    id: 'company-business',
    act: 2,
    title: 'Company Business',
    reward: 2500,
    secret: "Concourse Transit, the Isolde Combine's gate franchise, knows. It has always known. Its auditors are sent after pilots who start counting.",
    objectives: [
      {
        kind: 'dock', station: 'cutters-yard', hint: "Someone from Concourse is waiting for you at Cutter's Yard.",
        say: [
          { who: TELLER, text: "{callsign}. Thank you for coming. Concourse Transit, on behalf of the Isolde Combine, values its independent haulers. You've done {jumps} jumps with us. That's loyalty." },
          { who: TELLER, text: "There's been some talk. Hospital ships, old women, relay gossip, a fence in Brackwater. We'd like it to stop. Three thousand credits, and a lifetime transit pass. All you have to do is stop asking." },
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
];
