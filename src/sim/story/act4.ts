/*
 * ############################  SPOILERS  ############################
 * Act IV: Triton. It's everyone. Real time in Sol, and the cost made
 * human: a sister's letters and forty-one names. The Directorate tries
 * to destroy the first gate, and the gate grows back. Ends with your
 * past selves coming out of it.
 * ####################################################################
 */
import type { Mission } from '../campaign';
import { ABARA, BRANDT, BREAKER, CLERK, CUSTOMS, HASK, LIVIA, NADIA, TRITON_CONTROL, VEY, VOICE } from './cast';

export const ACT_4: Mission[] = [
  // Customs depends on what you told Brandt at Fort Aurelian.
  {
    id: 'customs-cleared',
    act: 4,
    title: 'Customs',
    reward: 1500,
    requires: 'sided-brandt',
    secret: 'The Directorate is massing ships at Triton. Brandt calls it a precaution. Nobody brings a fleet for a precaution.',
    objectives: [
      {
        kind: 'dock', station: 'triton-station', hint: 'Dock at Triton Station, beside Neptune. Brandt has cleared you.',
        say: [
          { who: CUSTOMS, text: "Six-hour queue, same as everyone, so... oh. Directorate clearance. Commander Brandt's own seal. Go on, then. Don't look so pleased with yourself." },
          { who: BRANDT, text: "Told you. No queue. Now come and see why I wanted you on my side." },
        ],
      },
      {
        kind: 'reach', system: 'sol', spot: { anchor: 'sol-hush', offset: [-1500, 200, 4000] }, label: 'Directorate picket', radius: 600,
        hint: "Fly out to Brandt's picket line by the Triton Gate.",
        say: [
          { who: BRANDT, text: "Twelve cruisers, three more on the way. Every one of them pointed at the first gate. The standing order is very clear." },
          { who: BRANDT, text: "Do your digging first. Meridian Ring has the Project archive. I'll have the clerk expect you. Bring coolant anyway. Clerks like coolant." },
        ],
      },
    ],
  },
  {
    id: 'customs-fugitive',
    act: 4,
    title: 'Customs',
    reward: 1500,
    requires: 'fugitive',
    secret: 'The Directorate is massing ships at Triton, every one of them pointed at the first gate. Nobody brings a fleet for a precaution.',
    objectives: [
      {
        kind: 'hold', system: 'sol', spot: { anchor: 'triton-station', offset: [-3200, 1500, -10400] }, label: "Triton's shadow", radius: 400, seconds: 45,
        attackers: { name: 'Directorate Patrol', count: 2, waves: 1 },
        hint: "You're on a Combine list. Wait in the moon's shadow until the customs patrol passes.",
        during: [
          { who: TRITON_CONTROL, text: "Patrol two, sweep the Triton shadow. Combine says there's a fugitive hauler in-system. Combine says a lot of things." },
          { who: VOICE, text: "...hide... we hid too... it doesn't help..." },
        ],
        say: [{ who: TRITON_CONTROL, text: "Patrol two, sweep complete. Nothing in the shadow but ice and the usual ghosts. Returning to the picket." }],
      },
      {
        kind: 'dock', station: 'triton-station', hint: 'Slip into Triton Station.',
        say: [
          { who: CUSTOMS, text: "You came in through the shadow? Bold. Your paperwork says you've been in the queue six hours. Look, it's stamped. Don't ask me who stamped it." },
          { who: CUSTOMS, text: "Brandt's fleet is out by the old gate, twelve cruisers and counting. Whatever you're here for, do it fast. Archive's at Meridian Ring." },
        ],
      },
    ],
  },
  {
    id: 'sealed',
    act: 4,
    title: 'Sealed for a Hundred Years',
    reward: 1500,
    secret: "The Project Triton test log is one page long. Its last line reads: 'We are counting. If we stop counting we lose track of which one is us.'",
    objectives: [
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
  {
    id: 'buoy',
    act: 4,
    title: 'Day One',
    reward: 2500,
    secret: 'Forty crew went through the first gate 4,113 times in one day, and forty-one came back. Their voices are still on the carrier signal, counting.',
    objectives: [
      {
        kind: 'hold', system: 'sol', spot: { anchor: 'meridian-ring', offset: [3200, 1800, -2600] }, label: 'Triton recorder buoy', radius: 350, seconds: 60,
        hint: 'Hold beside the old Project Triton recorder buoy above Earth while it plays.',
        during: [
          { who: 'Recorder, Dr. Hask', text: "Day one. Jump one. Crew of forty through the ring and back. Everyone reports nominal." },
          { who: 'Recorder, Dr. Hask', text: "Jump one hundred and six. Everyone reports nominal. Everyone reports feeling exactly like themselves." },
          { who: 'Recorder, Dr. Hask', text: "Jump two thousand and nine. Nadia says there's someone else on the ring channel. She says it's her. We've started numbering ourselves." },
          { who: 'Recorder, Dr. Hask', text: "Jump four thousand one hundred and thirteen. Forty of us went through. Forty-one came back. Nobody can agree which one is extra. We can hear all of us now. Somebody has to stay and keep count." },
        ],
        say: [{ who: VOICE, text: '...{jumps}. {callsign}, {jumps}. We have you.' }],
      },
      {
        kind: 'dock', station: 'meridian-ring', hint: 'Return to Meridian Ring.',
        say: [
          { who: CLERK, text: "You look terrible. One more thing from the box. Hask's personnel file was updated last year. By Hask." },
          { who: CLERK, text: "And the first ring wasn't built at Triton. It was poured at Tharsis, on Mars. The foundry's still there. Old Abara will talk your ear off about it." },
        ],
      },
    ],
  },
  {
    id: 'foundry',
    act: 4,
    title: 'The Foundry',
    reward: 2200,
    secret: 'The first gate ring was poured at Tharsis, and rang for a week after it cooled. Its offcuts still orbit Mars, and they still count.',
    objectives: [
      {
        kind: 'dock', station: 'tharsis-dock', hint: 'Visit the old foundry at Tharsis Dock, in Mars orbit.',
        say: [
          { who: ABARA, text: "The first ring. My great-grandmother poured it, right here. When it cooled it rang for a week. Rang like a bell nobody had hit." },
          { who: ABARA, text: "They threw the offcuts into orbit and forgot them. My family never forgot them. Bring me eight. I want to know what we made." },
        ],
      },
      {
        kind: 'collect', system: 'sol', spot: { anchor: 'tharsis-dock', offset: [1500, 1500, -2500] }, label: 'First ring offcuts', item: 'Offcuts', count: 8, spread: 900,
        hint: 'Collect eight offcuts of the first ring from Mars orbit.',
        between: [
          { who: ABARA, text: "Warm? It'll be warm. A century in orbit and they've never once been cold." },
          { who: VOICE, text: '...one... two... three...' },
          { who: ABARA, text: "Every time a ship jumps, anywhere, they tick. We used to set the foundry clocks by them." },
        ],
        say: [{ who: ABARA, text: "That's eight. Bring them in. Mind your instruments, they'll try to talk through them." }],
      },
      {
        kind: 'dock', station: 'tharsis-dock', hint: 'Bring the offcuts to Abara at Tharsis Dock.',
        say: [
          { who: ABARA, text: "Listen to them together. That's not ringing. That's voices, very fast, very small." },
          { who: 'Offcuts', text: 'Forty. Forty. Forty. Forty-one.', fx: 'ghost' },
          { who: ABARA, text: "We made the ring, and the ring keeps everyone. I'd like to be cremated, I've decided. Somewhere a long way from a gate." },
          { who: ABARA, text: "There's a woman at Meridian Ring who's been asking about the Triton crew for sixty years. Livia Halvorsen. She should hear about this. From someone kind." },
        ],
      },
    ],
  },
  {
    id: 'livia',
    act: 4,
    title: 'Livia',
    reward: 1800,
    secret: 'Livia Halvorsen has letters from her sister Nadia, the Triton test pilot, dated years after the test. They describe a bar with lamps.',
    objectives: [
      {
        kind: 'dock', station: 'meridian-ring', hint: 'Find Livia Halvorsen at Meridian Ring.',
        say: [
          { who: LIVIA, text: "You've been to the foundry. You've got the look. Sit down, dear. I'm Livia. Nadia was my sister." },
          { who: LIVIA, text: "I filed the insurance claim, you know. Sixty years ago. They wrote back that she wasn't lost. I thought it was cruelty. Then the letters started." },
          { who: LIVIA, text: "One a year, more or less. No stamp, no route. Just there in the post. Her handwriting. 'Dear Liv, the lamps are lit and the new ones keep coming in.'" },
          { who: LIVIA, text: "Not all of them come in the post. Some turn up at the Proteus breakers, folded into the cockpits of the empty hulls that drift out of the Triton Gate. The breakers keep them for me, when they remember." },
          { who: LIVIA, text: "There'll be new ones by now. Would you fetch them? My hands aren't good for flying any more." },
        ],
      },
      {
        kind: 'collect', system: 'sol', spot: { anchor: 'triton-station', offset: [9400, -1600, 5200] }, label: 'Proteus breakers', item: 'Letters', count: 5, spread: 800,
        hint: "Collect Nadia's letters from the empty hulls at the Proteus breakers.",
        between: [
          { who: 'Shipbreaker', text: "Letters? In the dead hulls, yes. Always in the pilot's seat, always folded the same way. We don't open them. We're not animals." },
          { who: NADIA, text: "Dear Liv. It's quiet here. A new girl came in today, a hauler. She asked if we'd ever upgraded the guns.", fx: 'ghost' },
          { who: 'Shipbreaker', text: "That hull you're near? Your registry. Came out of the gate empty last week. Don't take it personally." },
          { who: NADIA, text: "Dear Liv. Oren still posts these. He won't come in. He says somebody has to stay outside and count.", fx: 'ghost' },
        ],
        say: [{ who: LIVIA, text: "Five more. Bring them home, dear. I'll put the kettle on. I always put the kettle on for her." }],
      },
      {
        kind: 'dock', station: 'meridian-ring', hint: "Bring Nadia's letters to Livia at Meridian Ring.",
        say: [
          { who: LIVIA, text: "Her handwriting. Every one. She's never once spelt my name right, and she still hasn't." },
          { who: LIVIA, text: "I'm too old to fly to Neptune. Take this one to the Memorial. I wrote back, this time. I never dared before. Read it to them." },
        ],
      },
    ],
  },
  {
    id: 'your-hull',
    act: 4,
    title: 'Your Hull',
    reward: 2200,
    secret: "The empty hull at the Proteus breakers is yours, from thirty-one jumps in the future. Its recorder's last entry reads: 'Arriving the Lantern. Lamps lit.'",
    objectives: [
      {
        kind: 'hold', system: 'sol', spot: { anchor: 'triton-station', offset: [10300, -1800, 6300] }, label: 'Your empty hull', radius: 250, seconds: 45,
        hint: 'Before you go to the Memorial: hold beside the empty hull with your registry at the Proteus breakers.',
        during: [
          { who: BREAKER, text: "That's the one. Your registry, your paint, your coffee ring on the dash. Came out of the Triton Gate with nobody in her." },
          { who: 'Your hull, log', text: 'Jump {jumps}. Nominal.', fx: 'ghost' },
          { who: 'Your hull, log', text: 'Jump thirty-one past that. Hush. The lamps are lit.', fx: 'ghost' },
        ],
        say: [{ who: BREAKER, text: "Recorder's gone. Gristle took it, the tug. He sells black boxes at Tharsis. He's leaving now. If you follow him, don't let him see you, he's jumpy." }],
      },
      {
        kind: 'tail', system: 'sol',
        path: [
          { anchor: 'triton-station', offset: [9800, -1400, 7400] },
          { anchor: 'triton-station', offset: [6000, -200, 13000] },
          { anchor: 'triton-station', offset: [1000, 1200, 19000] },
          { anchor: 'tharsis-dock', offset: [1400, 300, -1800] },
        ],
        label: 'Gristle, breaker tug', speed: 85, near: 450, far: 2400, grace: 6,
        hint: 'Tail the breaker tug carrying your recorder to Tharsis.',
        during: [
          { who: 'Gristle, breaker tug', text: "Lovely box. Directorate pays, the Combine pays more, and the Saltmarsh lot pay in things you can't buy." },
          { who: 'Gristle, breaker tug', text: "Funny. There's a ship on my scope with the same registry as the box. Seep. Nothing but seep this side of Neptune." },
        ],
        fail: [{ who: BREAKER, text: "Gristle's spooked and gone back to the yard. He'll set out again in a minute. He always does. He's got debts." }],
        say: [{ who: ABARA, text: "Gristle's docking with me. I'll buy your box off him before anyone else can. Come in." }],
      },
      {
        kind: 'dock', station: 'tharsis-dock', hint: 'Collect your recorder from Abara at Tharsis Dock.',
        say: [
          { who: ABARA, text: "Cost me two crates of offcut alloy. Here. Your future, in a box. Don't drop it." },
          { who: 'Your hull, log', text: "Last entry. Arriving the Lantern. Lamps lit. Somebody is waving from the bar. It's me. It's me.", fx: 'ghost' },
          { who: ABARA, text: "Go to the Memorial. Give Livia's letter to whoever's there. And maybe don't fly thirty-one more jumps." },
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
        kind: 'dock', station: 'halvorsen-memorial', hint: "Take Livia's letter to Halvorsen Memorial, the old Project Triton test site.",
        say: [
          { who: HASK, text: "A visitor. And one who counts, I can hear it on you. Sit down, {callsign}." },
          { who: HASK, text: "I'm Hask. Number four thousand one hundred and thirteen. Forty went through on day one and forty-one came back. I'm the forty-first. The spare. So I stayed out here to keep the ledger." },
          { who: HASK, text: "Every jump in the network passes through the first gate. That one, out the window. A ship goes in, a ship comes out, and the old one stays in the gap, awake. That's the seep. The gap is full. It's leaking." },
          { who: HASK, text: "A letter from Livia? She writes to Nadia. Of course she does. And Nadia writes back. I post them. Somebody has to." },
          { who: HASK, text: "Read it at the gate, not here. They can hear you there. All forty of them. Forty-one, if you count me, and they do." },
        ],
      },
    ],
  },
  {
    id: 'forty-one-names',
    act: 4,
    title: 'Forty-One Names',
    reward: 2500,
    secret: "Forty-one voices answer from the first gate, one for each name on the Memorial wall. Nadia Halvorsen answered her sister's letter.",
    objectives: [
      {
        kind: 'hold', system: 'sol', spot: { anchor: 'sol-hush', offset: [0, 400, 2200] }, label: 'Before the Triton Gate', radius: 400, seconds: 90,
        hint: "Hold before the Triton Gate while Hask reads the names, then read Livia's letter.",
        during: [
          { who: HASK, text: "I'll read the wall. Abelard, Teo." },
          { who: VOICE, text: 'Here.' },
          { who: HASK, text: "Achterberg, Mila. Adeyemi, Sola. Bright, Jonah." },
          { who: VOICE, text: 'Here. Here. Here.' },
          { who: HASK, text: "...Okafor, Ben. Pasquale, Ruth. Sato, Ken. Thirty-nine, forty. Hask, Oren." },
          { who: VOICE, text: 'Here. You are not. You are here and you are not.' },
          { who: HASK, text: "And Halvorsen, Nadia. Read it, {callsign}. Read Livia's letter." },
          { who: NADIA, text: "Liv? Liv, you wrote back. You never write back. Tell her the lamps are lit. Tell her I'm keeping one for her.", fx: 'ghost' },
        ],
        say: [{ who: HASK, text: "Sixty years, and she never answered while I was listening. Come back to the Memorial. There are ships on my board, and they aren't visitors." }],
      },
    ],
  },
  {
    id: 'picket',
    act: 4,
    title: 'The Picket',
    reward: 2500,
    secret: 'The Combine sent warships to defend the first gate from the Directorate. To the Combine, the gap is an asset, and assets are protected.',
    objectives: [
      {
        kind: 'dock', station: 'halvorsen-memorial', hint: 'Return to the Memorial. Something is happening at the Triton Gate.',
        say: [
          { who: HASK, text: "Those ships on my board. They're not Directorate. They're Combine." },
          { who: VEY, text: "Director Vey, to the Directorate picket at Triton. The first gate is a registered Combine asset. Stand down, or be removed." },
          { who: BRANDT, text: "{callsign}, the Combine's sent a strike group to protect the gate from us. From us. I can't hold the picket alone. Whatever you think of me, help me hold it.", if: 'sided-brandt' },
          { who: BRANDT, text: "{callsign}, I know you've no reason to help me. The Combine's sent a strike group to guard the gate. If they win, nobody gets to decide anything. Help me hold the picket.", if: 'fugitive' },
        ],
      },
      {
        kind: 'defend', system: 'sol', spot: { anchor: 'sol-hush', offset: [-1500, 200, 4000] }, label: 'Directorate picket', name: 'Combine Strike', count: 6, waves: 3, hull: 50,
        hint: "Help Brandt's picket hold off the Combine strike group.",
        between: [
          { who: VEY, text: "Every jump you've made is on my books, {callsign}. You're defending a demolition crew from its own landlord." },
          { who: BRANDT, text: "Two cruisers down. Last wave coming in over Neptune. Hold." },
        ],
        fail: [{ who: BRANDT, text: "The picket's breaking. Fall back to the Memorial and we'll form up again. They're not done and neither are we." }],
        say: [
          { who: VEY, text: "Very well. Break the gate if you can. I'll invoice you for it." },
          { who: BRANDT, text: "Picket holds. Thank you. Now I'm afraid I have to ask you for something much worse. Meet me at the Memorial." },
        ],
      },
    ],
  },
  {
    id: 'directorates-answer',
    act: 4,
    title: "The Directorate's Answer",
    reward: 2000,
    secret: "Hask's station is the only thing that talks to the first gate. The Directorate's answer to the ledger has always been a bomb.",
    objectives: [
      {
        kind: 'dock', station: 'halvorsen-memorial', hint: 'Return to Halvorsen Memorial.',
        say: [
          { who: BRANDT, text: "{callsign}, Hask. This is Commander Brandt. The Vigil counted forty-one, the gate is answering letters, and my standing order is very clear." },
          { who: BRANDT, text: "We're putting a charge on the ring. The Memorial gets cut loose first, because it's what keeps the gate talking. Help me deliver it, or get out of the way." },
          { who: BRANDT, text: "You gave me the logs. I'm asking, not telling. Fly cover on the charge.", if: 'sided-brandt' },
          { who: BRANDT, text: "You kept the logs and ran my blockade. I'm still asking. I'm just asking less nicely.", if: 'fugitive' },
          { who: HASK, text: "If they break the ring, everyone in the gap stops. Or doesn't. Nobody knows. I don't. Do what you think is right. I'll still count you." },
        ],
      },
      {
        kind: 'choose', station: 'halvorsen-memorial', hint: "Choose between Brandt's charge and the Memorial.",
        say: [{ who: HASK, text: "Well, {callsign}?" }],
        options: [
          {
            id: 'escort-charge', label: "Fly cover on Brandt's charge", flag: 'escort-charge',
            say: [
              { who: BRANDT, text: "Thank you. The carrier launches from Triton Station. Stay close to it. The gate will defend itself, and it'll use your face to do it." },
              { who: HASK, text: "I understand. I'd want it to stop too, if I were young." },
            ],
          },
          {
            id: 'defend-memorial', label: 'Defend the Memorial', flag: 'defend-memorial',
            say: [
              { who: HASK, text: "Thank you. I'm too old to be brave, but the station isn't. Keep them off her hull." },
              { who: BRANDT, text: "Your choice. The Memorial is a legitimate target. Strike group, go." },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'charge-run',
    act: 4,
    title: 'The Charge',
    reward: 3000,
    requires: 'escort-charge',
    secret: 'When the Directorate carried a charge to the first gate, the gate defended itself with copies of the pilot flying escort.',
    objectives: [
      {
        kind: 'escort', system: 'sol', from: { anchor: 'triton-station', offset: [1500, 1200, -3000] }, to: { anchor: 'sol-hush', offset: [0, 300, 2600] },
        label: 'Directorate charge carrier', speed: 70, range: 1300, hull: 55,
        attackers: { name: '{callsign}', count: 4, waves: 2, mirror: true },
        hint: "Escort Brandt's charge carrier to the Triton Gate.",
        during: [
          { who: BRANDT, text: "Carrier's away. Twenty minutes to the ring at this speed. It's a bomb, not a racing yacht." },
          { who: VOICE, text: "Don't. Don't. We're in here. You're in here." },
          { who: BRANDT, text: "Contacts. They're... they're flying your ship, {callsign}. Your paint. Shoot them anyway." },
        ],
        fail: [{ who: BRANDT, text: "Carrier's gone. Your copies took it apart. We have a second charge. We always have a second charge." }],
        say: [{ who: BRANDT, text: "Charge is on the ring. Now get clear, {callsign}. Get to the Memorial. You've got about a minute before it goes." }],
      },
      {
        kind: 'reach', system: 'sol', spot: { anchor: 'halvorsen-memorial', offset: [0, 600, -1400] }, label: 'Safe distance', radius: 700, limit: 75,
        hint: 'Get clear of the Triton Gate before the charge goes off.',
        fail: [{ who: BRANDT, text: "Charge fault, it didn't go. Spare detonator's live, and it's another minute on the clock. Move, {callsign}!" }],
        say: [
          { who: BRANDT, text: "You're clear. Detonating in three, two..." },
          { who: VOICE, text: '...one.' },
        ],
      },
    ],
  },
  {
    id: 'memorial-defence',
    act: 4,
    title: 'Hold the Memorial',
    reward: 3000,
    requires: 'defend-memorial',
    secret: 'The Directorate tried to cut the Memorial loose before it broke the gate. You kept the station; the charge went off anyway.',
    objectives: [
      {
        kind: 'defend', system: 'sol', spot: { anchor: 'halvorsen-memorial', offset: [1200, 400, 1200] }, label: 'Halvorsen Memorial', name: 'Directorate Strike', count: 6, waves: 3, hull: 50,
        hint: "Keep the Directorate strike group off the Memorial.",
        between: [
          { who: HASK, text: "Hull's holding. The names are on the outer wall, did you know? They're shooting at the names." },
          { who: BRANDT, text: "Pull back, strike group. Never mind the Memorial. The charge goes in without it." },
        ],
        fail: [{ who: HASK, text: "They've breached the wall. I'm sealing the inner rooms. Try again, {callsign}. They'll come again. They always do." }],
        say: [
          { who: BRANDT, text: "Strike group's down. Doesn't matter. The carrier's already at the ring. Detonating." },
          { who: VOICE, text: '...one.' },
        ],
      },
    ],
  },
  {
    id: 'regrowth',
    act: 4,
    title: 'The Ring Grows Back',
    reward: 2000,
    secret: "The Directorate's charge broke the first gate's ring. Within an hour it had grown back out of nothing, in exactly the shape it had always been.",
    objectives: [
      {
        kind: 'hold', system: 'sol', spot: { anchor: 'sol-hush', offset: [-1500, 200, 4000] }, label: 'Where the ring was', radius: 500, seconds: 45,
        hint: 'Watch what is left of the Triton Gate.',
        during: [
          { who: BRANDT, text: "Ring's broken. Debris field, three kilometres across. It's done. It's..." },
          { who: BRANDT, text: "The pieces are moving. Back. They're moving back." },
          { who: VOICE, text: "We remember the shape. We remember everyone's shape. Why would we forget our own?" },
        ],
        say: [
          { who: BRANDT, text: "It's whole. It's whole again. Standing order fulfilled. God help us. Go and see Hask. I'm going to write a report nobody will believe." },
        ],
      },
      {
        kind: 'dock', station: 'halvorsen-memorial', hint: 'Return to Hask at the Memorial.',
        say: [
          { who: HASK, text: "It grew back. Of course it did. You can't blow up a record, and the ring is the record." },
          { who: HASK, text: "And now they're angry. The ones in the gap. You've jumped {jumps} times. That's {jumps} of you in there, and some of you are coming out to ask why.", fx: 'knock' },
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
];
