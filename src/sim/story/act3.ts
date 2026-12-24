/*
 * ############################  SPOILERS  ############################
 * Act III: The Company. Someone knows. Follow the money and the
 * cover-up: the Combine profits from storing every copy, and the
 * Directorate has known since the Triton test. Ends with a run through
 * the blockade into Sol.
 * ####################################################################
 */
import type { Mission } from '../campaign';
import { BRANDT, DACE, DUNMORE, HESTER, INES, INSPECTOR, SORREL, VEY, VIGIL, VOICE } from './cast';
import { OFFER_TRADE, SIDE_TRADE } from './side';

export const ACT_3: Mission[] = [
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
          { who: INSPECTOR, text: "There's one place the carrier comes up out of the noise: the Old Lane in Halden, the first ring they ever laid. I'm going to go and listen to it properly. Tonight, when the Company's asleep." },
        ],
      },
    ],
  },
  {
    id: 'pells-inspection',
    act: 3,
    title: "Pell's Last Inspection",
    reward: 2200,
    secret: "Pell went to the Old Lane to find the source of the carrier, and came back with no memory of going. The ship he came back in had never left Verge.",
    objectives: [
      {
        kind: 'dock', station: 'farrow-relay', hint: 'Ines wants you at Farrow Relay.',
        say: [
          { who: INES, text: "Pell didn't come in last night. He never misses. Twelve years, he's never missed a night of drinking with nobody." },
          { who: INES, text: "His last log says two words: 'Old Lane. Source.' Then nothing. Go and finish his inspection, before the Company tidies it away." },
        ],
      },
      {
        kind: 'hold', system: 'halden', spot: { anchor: 'low-harbor', offset: [8000, -1100, 8400] }, label: 'The Old Lane', radius: 350, seconds: 50,
        attackers: { name: 'Concourse Auditor', count: 4, waves: 2 },
        hint: "Hold inside the Old Lane ring and record the carrier, where Pell meant to.",
        during: [
          { who: INES, text: "I've got your feed. There's the carrier. Stronger than I've ever heard it." },
          { who: VOICE, text: "Inspector Pell. Inspection four hundred and four. The carrier is strongest at the old ring. The old ring was the first relay. I am standing in the doorway." },
          { who: INES, text: "That's Pell's voice. On the carrier. Recorded... no. Live." },
          { who: VOICE, text: "Inspector Pell. Inspection four hundred and four. I am standing in the doorway. I am standing in the doorway." },
        ],
        say: [{ who: INES, text: "Got it all. And {callsign}? Pell just docked here. Come back. Come back now." }],
      },
      {
        kind: 'dock', station: 'farrow-relay', hint: 'Return to Farrow Relay.',
        say: [
          { who: INSPECTOR, text: "What's everyone staring at? I've been here all night. Ines. Tell them." },
          { who: INES, text: "He came through the Halden gate an hour ago. His ship's log says it never left this dock." },
          { who: INSPECTOR, text: "Then I never left. Which means somebody else went to the Old Lane in my ship and my coat. I'd quite like my coat back." },
          { who: INSPECTOR, text: "The money's in Isolde. An actuary at Vellum Gardens has been trying to reach me for a month. Go and hear him, before he stops trying." },
        ],
      },
    ],
  },
  {
    id: 'auditor-cores',
    act: 3,
    title: "The Auditor's Core",
    reward: 2200,
    secret: "Concourse makes its auditors by jumping one pilot back and forth hundreds of times. Every auditor you've shot was a copy someone made on purpose, to throw away.",
    objectives: [
      {
        kind: 'dock', station: 'cutters-yard', hint: "Dace has a job for you at Cutter's Yard.",
        say: [
          { who: DACE, text: "Remember I asked for an auditor's core? The wrecks from your little fight are still out there. Concourse never collects its dead. Bring me four cores." },
          { who: DACE, text: "And if they've sent someone to tidy up, don't let them." },
        ],
      },
      {
        kind: 'collect', system: 'halden', spot: { anchor: 'cutters-yard', offset: [2600, 400, 3000] }, label: 'Auditor wrecks', item: 'Auditor cores', count: 4, spread: 600,
        hint: "Collect four flight cores from the auditor wrecks outside Cutter's Yard.",
        between: [
          { who: DACE, text: "One. Feel the casing. Ring alloy, like I said. Our alloy." },
          { who: VOICE, text: '...audit... audit... audit...' },
        ],
        say: [{ who: DACE, text: "That's four. And there's the tidying crew. Same ships. Same pilots, I'd bet." }],
      },
      {
        kind: 'destroy', system: 'halden', spot: { anchor: 'cutters-yard', offset: [2600, 400, 3000] }, label: 'Concourse clean-up crew', name: 'Concourse Auditor', count: 3,
        hint: 'Drive off the Concourse clean-up crew.',
        say: [{ who: DACE, text: "Bring the cores in. I want to read them before they go cold." }],
      },
      {
        kind: 'dock', station: 'cutters-yard', hint: "Bring the auditor cores to Dace at Cutter's Yard.",
        say: [
          { who: DACE, text: "Jump counts. This one: nine hundred and four. This one: nine hundred and four. All four. Same pilot, same count." },
          { who: DACE, text: "They take one auditor and run him back and forth through the Isolde gate nine hundred times. Every pass leaves a spare. The spares fly the Company's ships." },
          { who: DACE, text: "They know exactly what the gates do. They use it as a factory. I'm going to be sick in the alloy bin. Go and find that actuary Pell mentioned." },
        ],
      },
    ],
  },
  {
    id: 'insurance',
    act: 3,
    title: 'Insurance',
    reward: 2500,
    secret: 'Gate insurance has never paid a claim. The very first one, for the Triton crew, was denied: the crew were not lost, only stored.',
    objectives: [
      {
        kind: 'dock', station: 'vellum-gardens', hint: 'Meet the actuary at Vellum Gardens, in Isolde.',
        say: [
          { who: DUNMORE, text: "Pell's friend. Thank you. Don't sit near the window, they read lips here." },
          { who: DUNMORE, text: "I price gate insurance for the Combine. Ninety years of transits, and not one claim paid. Not one ship lost, not one pilot dead in a gate. That's not safe. That's impossible." },
          { who: DUNMORE, text: "I've put the claim files in canisters outside the gardens, set to drift. Collect them, quickly. I'll keep my shuttle with them. If the Combine sees, they'll come." },
        ],
      },
      {
        kind: 'collect', system: 'isolde', spot: { anchor: 'vellum-gardens', offset: [2500, 1500, 2500] }, label: 'Drifting claim files', item: 'Claim files', count: 6, spread: 700,
        hint: "Collect the actuary's six claim files outside Vellum Gardens.",
        limit: 300,
        between: [
          { who: DUNMORE, text: "Claim one. Freighter Abel, lost with all hands in the Hearth gate, year nine. Denied. Reason: vessel not lost." },
          { who: DUNMORE, text: "Claim two hundred. A pilot's widow. Denied. Reason: pilot not deceased. Pilot in storage." },
          { who: DUNMORE, text: "Faster, please. That's a Combine patrol on my board." },
        ],
        fail: [{ who: DUNMORE, text: "Too slow. The canisters have drifted into the traffic lane and they're shredding themselves. I've got duplicates. I always have duplicates. Again." }],
        say: [{ who: DUNMORE, text: "That's all of them. And here they come. Don't let them reach my shuttle." }],
      },
      {
        kind: 'defend', system: 'isolde', spot: { anchor: 'vellum-gardens', offset: [2500, 1500, 2500] }, label: "Dunmore's shuttle", name: 'Combine Enforcer', count: 4, waves: 2, hull: 40,
        hint: "Keep the Combine enforcers off Dunmore's shuttle.",
        between: [{ who: DUNMORE, text: "Two more coming in high. I'm an actuary. I know exactly what my odds are, and I'd like you to change them." }],
        fail: [{ who: DUNMORE, text: "They're on me. I'm ejecting the files. Get them again, please, before they..." }],
        say: [{ who: DUNMORE, text: "Clear. Clear! I've never been shot at. I'd price it very high." }],
      },
      {
        kind: 'dock', station: 'vellum-gardens', hint: 'Read the claim files with Dunmore at Vellum Gardens.',
        say: [
          { who: DUNMORE, text: "The first claim ever filed. Project Triton, forty crew. Filed by a Livia Halvorsen, the pilot's sister." },
          { who: DUNMORE, text: "Denied. Reason, in the Director's own hand: 'Crew not lost. Crew in storage. Storage billable.'" },
          { who: DUNMORE, text: "Director Vey. Concord Spire. Of course you're going. Everyone who reads these goes." },
        ],
      },
    ],
  },
  {
    id: 'concord',
    act: 3,
    title: 'The Floor With No Button',
    reward: 2500,
    secret: 'The Combine bills for storage. Every jump anyone has ever made is a line item in the gate records department of Concord Spire.',
    objectives: [
      {
        kind: 'dock', station: 'concord-spire', hint: 'Go up Concord Spire to see Director Vey.',
        say: [
          { who: VEY, text: "{callsign}. Come up. Not that lift. This one. It has no buttons. It knows where you're going." },
          { who: VEY, text: "Teller was clumsy, and I apologise for the auditors. Let me be clearer than he was. This is the gate records department.", unless: 'took-bribe' },
          { who: VEY, text: "You took Teller's money and kept asking anyway. I almost admire it. Let me show you what you were paid not to see. This is the gate records department.", if: 'took-bribe' },
          { who: VEY, text: "Every jump ever made, filed. Yours too: {jumps} entries. We bill the Directorate for storage, per pattern, per year. Do you know what that's worth? Nobody can afford to switch it off. Nobody." },
          { who: VEY, text: "Poor Dunmore. He thinks the claims are the scandal. The claims are the business model." },
          { who: VEY, text: "Now go. My enforcers are outside, and they've read your file." },
        ],
      },
      {
        kind: 'destroy', system: 'isolde', spot: { anchor: 'concord-spire', offset: [2400, 600, 2600] }, label: 'Combine enforcers', name: 'Combine Enforcer', count: 3,
        hint: 'Get past the Combine enforcers outside Concord Spire.',
        say: [{ who: INSPECTOR, text: "Heard that from Verge. Listen. The Combine bills from the Concord Mirror, the big array above the spire. Get a tap on it and we'll see the invoice. Ringside has a man who sells taps." }],
      },
    ],
  },
  {
    id: 'concord-mirror',
    act: 3,
    title: 'The Concord Mirror',
    reward: 2800,
    secret: "The Concord Mirror bills for every pattern in the gap except forty-one. The Triton crew are flagged 'do not bill'. Somebody at the Combine is sentimental, or afraid.",
    objectives: [
      {
        kind: 'dock', station: 'ringside', hint: 'Pick up a data tap at Ringside, in Isolde.',
        say: [
          { who: 'Ringside fixer', text: "Pell's tap. Paid for. You plug it into the Mirror's maintenance spine and sit still for a minute. The patrols fly a loop. Don't be on it." },
        ],
      },
      {
        kind: 'tail', system: 'isolde',
        path: [
          { anchor: 'concord-spire', offset: [1800, 900, 2200] },
          { anchor: 'concord-spire', offset: [-1200, 3400, 6800] },
          { anchor: 'concord-spire', offset: [-4200, 5200, 10400] },
          { anchor: 'concord-spire', offset: [-3600, 6400, 12700] },
        ],
        label: 'Combine courier', speed: 85, near: 450, far: 2300, grace: 6,
        hint: "Tail the Combine billing courier to the Mirror's maintenance spine.",
        during: [
          { who: 'Ringside fixer', text: "The courier carries the day's invoices up to the Mirror by hand. They don't trust the lanes with money. Follow it and it'll show you the way in past the patrol loop." },
          { who: 'Combine courier', text: "Courier six to Mirror. Billing run, forty million line items. Nothing to report. There's never anything to report." },
          { who: 'Combine courier', text: "Courier six. Mirror, I'm reading a ship behind me with my own transponder. Disregard. Seep. It's always seep, up here." },
        ],
        fail: [{ who: 'Ringside fixer', text: "It saw you, or you lost it. Either way it's gone back to the Spire. It'll go up again. They always go up again." }],
        say: [{ who: 'Ringside fixer', text: "That's the spine. Courier's gone in. Now park and plug in the tap." }],
      },
      {
        kind: 'hold', system: 'isolde', spot: { anchor: 'concord-spire', offset: [-3400, 6600, 13300] }, label: 'Concord Mirror spine', radius: 300, seconds: 60,
        attackers: { name: 'Combine Patrol', count: 4, waves: 2 },
        hint: 'Hold by the Concord Mirror while the tap copies the billing records.',
        during: [
          { who: 'Concord Mirror', text: 'Billing event. Pattern {callsign}, entries {jumps}. Storage renewed. Thank you for travelling with Concourse.', fx: 'ghost' },
          { who: INSPECTOR, text: "Data's coming. Invoices. Millions. Billions. Every pilot I've ever drunk with." },
          { who: INSPECTOR, text: "Hang on. A block of forty-one, never billed. Origin: Triton test. Flag: do not bill." },
        ],
        say: [{ who: INSPECTOR, text: "That's the lot. Get out of there. Aurelian, then Sol. A Directorate officer has been asking after you, and I'd rather it was him than Vey's people." }],
      },
      {
        kind: 'dock', station: 'ringside', hint: 'Bring the tap back to Ringside.',
        say: [
          { who: 'Ringside fixer', text: "Forty-one unbilled? Nobody gives anything away in Isolde. Either somebody loves them, or somebody's scared of what happens if they get an invoice." },
          { who: 'Ringside fixer', text: "Your Directorate friend left a message. Commander Brandt, Fort Aurelian. He says come alone, which I'd take personally." },
        ],
      },
      OFFER_TRADE,
    ],
  },
  ...SIDE_TRADE,
  {
    id: 'mothball-line',
    act: 3,
    title: 'Mothball Line',
    reward: 2800,
    secret: 'A mothballed cruiser in Aurelian, the Vigil, was the Triton test\'s support ship. Its crew count still flickers between zero and forty.',
    objectives: [
      {
        kind: 'dock', station: 'fort-aurelian', hint: 'Meet Commander Brandt at Fort Aurelian.',
        say: [
          { who: BRANDT, text: "{callsign}. The Combine's been shouting your callsign across three systems. You've annoyed the right people. Walk with me." },
          { who: BRANDT, text: "I'm Directorate. We have half the story; the Combine has the other half and the invoices. I'd like to show you our half. Fly with my cutter to the Mothball Line. Vey's people will try to stop us." },
        ],
      },
      {
        kind: 'escort', system: 'aurelian', from: { anchor: 'fort-aurelian', offset: [1200, 0, -1200] }, to: { anchor: 'fort-aurelian', offset: [-5400, -2600, -8200] },
        label: "Brandt's cutter", speed: 75, range: 1300, hull: 50,
        attackers: { name: 'Combine Enforcer', count: 4, waves: 2 },
        hint: "Escort Brandt's cutter to the Mothball Line.",
        during: [
          { who: BRANDT, text: "The Directorate built the first gate. Then it moved every gate out past the planets and told everyone it was gravity." },
          { who: BRANDT, text: "Enforcers, high and left. They want me dead more than you. I'm flattered." },
          { who: BRANDT, text: "My grandmother served on the ship we're going to see. She used to say it was haunted. She wasn't joking." },
        ],
        fail: [{ who: BRANDT, text: "I'm hit, punching out. Pick me up at the Fort and we'll try that again. Less politely." }],
        say: [{ who: BRANDT, text: "There she is. The Vigil. Hold beside her and listen to her crew report." }],
      },
      {
        kind: 'hold', system: 'aurelian', spot: { anchor: 'fort-aurelian', offset: [-5400, -2600, -8200] }, label: 'Beside the Vigil', radius: 450, seconds: 40,
        hint: "Hold beside the mothballed cruiser while Brandt reads her logs.",
        during: [
          { who: VIGIL, text: 'Crew aboard: zero.' },
          { who: VIGIL, text: 'Crew aboard: forty.' },
          { who: BRANDT, text: "The Vigil was the Triton test's support ship. She watched the crew go through four thousand times. Then they sealed her and parked her here." },
          { who: VIGIL, text: 'Crew aboard: zero. Crew aboard: forty. Crew aboard: forty-one.', fx: 'knock' },
        ],
        say: [{ who: BRANDT, text: "Forty-one. She's never said forty-one before. Back to the Fort. We need to talk about what you're carrying." }],
      },
    ],
  },
  {
    id: 'hester',
    act: 3,
    title: 'The Comms Officer',
    reward: 2200,
    secret: "Hester Brandt, the Vigil's comms officer on the day of the Triton test, is alive at Anvil Yards. The Vigil still lists her aboard.",
    objectives: [
      {
        kind: 'deliver', station: 'anvil-yards', good: 'medicine', qty: 6, hint: "Brandt's grandmother wants to meet you. Bring her 6 medicine at Anvil Yards.",
        say: [
          { who: HESTER, text: "Ilyas said you'd come, and you'd bring my pills, and you did both. Sit. I was the Vigil's comms officer on day one." },
          { who: HESTER, text: "I counted them back. Forty went, forty came, over and over, four thousand times. I had a tally board. Chalk." },
          { who: HESTER, text: "The last time, forty-one came back. I chalked it and rubbed it out and chalked it again. Oren Hask was the extra one. He knew it before any of us. He just stood in the airlock, waiting to be told." },
          { who: HESTER, text: "Fly past the Vigil for me. Tell her Hester says hello. I'd like to know if she still remembers me." },
        ],
      },
      {
        kind: 'hold', system: 'aurelian', spot: { anchor: 'fort-aurelian', offset: [-5400, -2600, -8200] }, label: 'Beside the Vigil', radius: 450, seconds: 30,
        hint: "Hold beside the Vigil and pass on Hester's hello.",
        during: [
          { who: VIGIL, text: 'Crew aboard: forty. Comms: Brandt, H. Comms: Brandt, H.' },
          { who: VIGIL, text: 'Comms officer Brandt, H., on station. Hello, Hester.', fx: 'ghost' },
        ],
        say: [{ who: BRANDT, text: "She's aboard. My grandmother is in a chair at Anvil Yards and she's aboard the Vigil. Come to the Fort. I've stopped pretending I have a choice about any of this." }],
      },
    ],
  },
  {
    id: 'fort-aurelian',
    act: 3,
    title: 'Fort Aurelian',
    reward: 2000,
    secret: 'The Directorate has had a standing order since the day of the Triton test: if the first gate ever wakes up, destroy it.',
    objectives: [
      {
        kind: 'dock', station: 'fort-aurelian', hint: 'Talk to Brandt at Fort Aurelian.',
        say: [
          { who: BRANDT, text: "There's an order older than me in our safe. If the first gate ever wakes, destroy it. Forty-one on the Vigil's count says it's waking." },
          { who: BRANDT, text: "Your friend at Farrow Relay has nine years of hail logs. The best record anyone has of the seep. Give me those, and I'll open the road to Sol for you: no customs, no questions, an escort." },
          { who: BRANDT, text: "Or keep them, and go in as what the Combine says you are. A fugitive. Your choice. I'd make the same one either way, I think." },
        ],
      },
      {
        kind: 'choose', station: 'fort-aurelian', hint: "Decide whether to give Brandt Ines's logs.",
        say: [{ who: BRANDT, text: "Well?" }],
        options: [
          {
            id: 'give-logs', label: "Give him Ines's logs", flag: 'sided-brandt',
            say: [
              { who: BRANDT, text: "Thank you. I'll tell her myself. She'll hate me, and she'll be right to." },
              { who: INES, text: "You gave him my logs. ...No. It's fine. Somebody with guns should read them. Just make sure he reads all of them." },
            ],
          },
          {
            id: 'keep-logs', label: 'Keep them', flag: 'fugitive',
            say: [
              { who: BRANDT, text: "Understood. Then I never saw you, and the Combine will shut the road to Sol within the hour. Fly fast." },
              { who: INES, text: "You kept them. Thank you. Nobody's ever kept anything for me before." },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'blockade-run',
    act: 3,
    title: 'Blockade Run',
    reward: 3500,
    secret: 'The Combine shut the only road to Sol to keep one hauler away from Triton. Whatever is out there, it is worth a war to them.',
    objectives: [
      {
        kind: 'reach', system: 'aurelian', spot: { anchor: 'aurelian-sol', offset: [0, 300, 3000] }, label: 'Sol Gate approach', radius: 700, limit: 180,
        hint: 'Run for the Sol Gate before the Combine closes it.',
        fail: [
          { who: 'Combine blockade', text: "Sol Gate is closed to traffic by order of the Isolde Combine. ...And reopening for scheduled freight. Try your luck again, {callsign}." },
        ],
        say: [
          { who: 'Combine blockade', text: "Unregistered vessel {callsign}, the Sol Gate is closed by order of the Isolde Combine. Turn back or be stored." },
          { who: BRANDT, text: "Directorate escort, weapons free. The gate's yours, {callsign}. Mostly yours.", if: 'sided-brandt' },
          { who: SORREL, text: "Captains, on me! Someone gave me a recorder once and I said I'd pay it back. This is me paying it back.", if: 'gave-recorder' },
        ],
      },
      {
        kind: 'destroy', system: 'aurelian', spot: { anchor: 'aurelian-sol', offset: [800, 400, 2200] }, label: 'Combine blockade', name: 'Combine Blockade', count: 6, waves: 3,
        hint: 'Break the Combine blockade at the Sol Gate.',
        between: [
          { who: VEY, text: "You're very determined to see Triton. Everyone is, the first time." },
          { who: SORREL, text: "Two left on your tail. Got one. You're welcome.", if: 'gave-recorder' },
        ],
        say: [{ who: VEY, text: "Go on, then. Give my regards to Dr. Hask. Tell him the invoice is in the post." }],
      },
      {
        kind: 'jump', to: 'sol', hint: 'Take the gate to Sol.',
        say: [
          { who: 'Triton Station control', text: "Welcome to Sol, {callsign}. Directorate clearance confirmed. You skip the queue. Lucky you.", if: 'sided-brandt' },
          { who: 'Triton Station control', text: "Welcome to Sol, {callsign}. You're on a Combine list. We don't love the Combine. Join the customs queue and keep your head down.", if: 'fugitive' },
          { who: VOICE, text: '...home...' },
        ],
      },
    ],
  },
];
