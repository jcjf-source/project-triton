/*
 * ############################  SPOILERS  ############################
 * Act I: Freight. Ordinary work, and the gates doing small wrong things
 * you can almost explain away. Ends with a piece of the ring that knows
 * your name.
 * ####################################################################
 */
import type { Mission } from '../campaign';
import { CONVOY, DACE, HALDEN_CONTROL, HOLLIS, INES, MARTA, SORREL, VERGE_CONTROL, VOICE } from './cast';

export const ACT_1: Mission[] = [
  {
    id: 'first-light',
    act: 1,
    title: 'First Light',
    reward: 300,
    objectives: [
      {
        kind: 'dock', station: 'low-harbor', hint: 'Talk to Marta Quell at Low Harbor.',
        say: [
          { who: MARTA, text: "You're the pilot the insurer sent? Your licence says zero jumps. Zero. I've got lane drivers with more gate time than that and they're eleven.", unless: 'again' },
          { who: MARTA, text: "You're the pilot the insurer sent? ...I know you. Don't I? Same boots, same way of standing. Your licence says zero jumps. Never mind. Everyone looks familiar after a double shift.", if: 'again' },
          { who: MARTA, text: "I don't hand freight to anyone who hasn't been through a ring. Take her out. Ride the Main Lane up to the Verge Gate, go through, come straight back. Everyone's first jump is the same: you're sick, then you're fine." },
          { who: MARTA, text: "Lanes are the ring markers. Fly into one and it carries you. Lane's fast, the rest of space is slow, and the gate's the fastest thing there is. Off you go." },
        ],
      },
      {
        kind: 'reach', system: 'halden', spot: { anchor: 'halden-verge', offset: [0, 300, 2600] }, label: 'Verge Gate approach', radius: 600,
        hint: 'Fly up the Main Lane to the Verge Gate.',
        say: [
          { who: HALDEN_CONTROL, text: "Halden control. We have you, {callsign}. First transit? Line up on the ring and hold steady. It does the rest." },
          { who: HALDEN_CONTROL, text: "One more thing. Don't look at the ring when it lights. Nobody's ever said why. It's just what pilots do." },
        ],
      },
      {
        kind: 'jump', to: 'verge', hint: 'Take the Verge Gate.',
        say: [
          { who: VERGE_CONTROL, text: "Welcome to Verge, {callsign}. We show you arriving, and... disregard. Sensor echo. Welcome to Verge." },
          { who: VOICE, text: '...one.' },
        ],
      },
      {
        kind: 'jump', to: 'halden', hint: 'Turn round and take the gate home to Halden.',
        say: [{ who: HALDEN_CONTROL, text: "Welcome back. Logged out, logged in, logged in. Huh. The board says you came home twice. Happens on first jumps. The ring has to get to know you." }],
      },
      {
        kind: 'dock', station: 'low-harbor', hint: 'Dock at Low Harbor.',
        say: [
          { who: MARTA, text: "Look at you. Green as a lane light. Everyone feels it the first time: like you've left something behind on the other side. The feeling passes." },
          { who: MARTA, text: "Mostly passes. Right. Real work." },
        ],
      },
    ],
  },
  {
    id: 'yard-rations',
    act: 1,
    title: 'Rations for the Yard',
    reward: 400,
    secret: "The rocks round Cutter's Yard ring like a struck bell whenever a ship jumps anywhere in Halden. The miners have stopped hearing it.",
    objectives: [
      {
        kind: 'dock', station: 'low-harbor', hint: 'Talk to Marta Quell at Low Harbor.',
        say: [
          { who: MARTA, text: "The Yard is short on rations again and nobody wants the run because of the rocks. Ten crates. They'll pay you, I'll pay you a bit on top, everyone's happy." },
          { who: MARTA, text: "Yard Spur lane gets you most of the way. If the lane spits you out early, that's pirates. Don't stop to ask them why." },
        ],
      },
      {
        kind: 'deliver', station: 'cutters-yard', good: 'rations', qty: 10, hint: "Deliver 10 rations to Cutter's Yard.",
        say: [
          { who: DACE, text: "Ten crates. Marta's new pilot. You'll do." },
          { who: DACE, text: "Hear that? The rocks. They ring every time somebody jumps, anywhere in Halden. You stop noticing after a week. I stopped noticing after a week. Eleven years ago." },
          { who: DACE, text: "While you're here: Concourse wants alloy at Farrow Relay, out past the Verge Gate. Inner ring parts. Third order this month. Talk to Marta first, she says she's got trouble on the lanes." },
        ],
      },
    ],
  },
  {
    id: 'lane-thieves',
    act: 1,
    title: 'Lane Thieves',
    reward: 900,
    secret: 'Sorrel Vane, the best pilot the Free Captains have, swears she saw you fly Halden Main Lane the day before you ever flew it.',
    objectives: [
      {
        kind: 'dock', station: 'low-harbor', hint: 'Marta has trouble on the lanes. Talk to her at Low Harbor.',
        say: [
          { who: MARTA, text: "Free Captains. Brackwater pirates with a union card. They've hit two of my convoys on the Main Lane this month." },
          { who: MARTA, text: "Patient Margaret goes out in an hour with a full hold. She's slow, she's old and she's mine. Fly with her to the gate and keep the Captains off her." },
          { who: MARTA, text: "Get a decent gun on that thing before you go. Cutter's Yard sells them. You'll want it.", if: 'weak-guns' },
        ],
      },
      {
        kind: 'escort', system: 'halden', from: { anchor: 'low-harbor', offset: [1600, -250, -2600] }, to: { anchor: 'halden-verge', offset: [300, -250, 9000] },
        label: 'Patient Margaret', speed: 70, range: 1300, hull: 45,
        attackers: { name: 'Free Captain', count: 4, waves: 2 },
        hint: 'Escort Patient Margaret up the Main Lane toward the Verge Gate.',
        during: [
          { who: CONVOY, text: "Margaret here. Stay close, {callsign}. She handles like a hospital bed, but she gets there." },
          { who: SORREL, text: "{callsign}! You came back. Didn't think you would, after yesterday." },
          { who: SORREL, text: "Yesterday. This lane. You flew top cover on a Combine barge and you waved at me. You waved. Don't pretend you didn't." },
          { who: SORREL, text: "Fine. Keep your secrets. Same time tomorrow, then. Captains, break off. Not worth it." },
        ],
        fail: [{ who: CONVOY, text: "Hull's gone, she's breaking up, we're getting out, we're..." }],
        say: [{ who: CONVOY, text: "Gate's in sight. That's us. Tell Marta the drinks are on her." }],
      },
      {
        kind: 'dock', station: 'low-harbor', hint: 'Report to Marta at Low Harbor.',
        say: [
          { who: MARTA, text: "Margaret made it. You're officially worth something." },
          { who: MARTA, text: "Sorrel Vane said you were on that lane yesterday? You were docked here yesterday. I've got your fuel receipt. I watched you fall asleep in the bar." },
          { who: MARTA, text: "Captains lie for fun. Forget it. Dace's alloy order is still waiting: Farrow Relay, through the gate." },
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
        kind: 'hold', system: 'verge', spot: { anchor: 'verge-halden', offset: [0, 300, 1400] }, label: 'Listening point', radius: 400, seconds: 40,
        hint: 'Hold position near the Halden Gate while Ines records it.',
        during: [
          { who: INES, text: "Engines low. I want to hear what the ring sounds like with nobody in it." },
          { who: INES, text: "There's a hum under everything. There always is. Nine years and I've never found where it comes from." },
          { who: INES, text: "That's a hail. Nobody's in the gate. Keep still." },
        ],
        say: [{ who: INES, text: "Got it. Now take the gate to Halden. I want to hear it with you in it." }],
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
          { who: INES, text: "And there's a grower at Haymarket shouting on every channel for coolant. Someone should help her before she starts boarding ships." },
        ],
      },
    ],
  },
  {
    id: 'harvest-run',
    act: 1,
    title: 'Harvest Run',
    reward: 1100,
    secret: 'Panel eleven of the Hearth Sunfarm casts two shadows whenever a ship goes through the Halden gate. The second shadow falls toward the sun.',
    objectives: [
      {
        kind: 'dock', station: 'haymarket', hint: 'Answer the call for coolant at Haymarket, in Hearth.',
        say: [
          { who: HOLLIS, text: "You heard. Thank the dark. The chillers on the south ring failed at dawn and twelve hours of crop is warming up as we speak." },
          { who: HOLLIS, text: "Twelve units of coolant. Tidewater Platform has it cheap. I need it in this dock inside eight minutes of flying or the whole ring is compost. Go!" },
        ],
      },
      {
        kind: 'deliver', station: 'haymarket', good: 'coolant', qty: 12, limit: 480,
        hint: 'Get 12 coolant to Haymarket before the harvest spoils.',
        fail: [{ who: HOLLIS, text: "Too late. It's gone soft. Smell that? That's a year. ...Try again. There's a second crop in the north bays, and it's turning too." }],
        say: [
          { who: HOLLIS, text: "In the vents, quick. ...Temperature's dropping. We kept it. You kept it." },
          { who: HOLLIS, text: "Come and see something, while you're here. Out at the Sunfarm. I've never shown anyone off-world." },
        ],
      },
      {
        kind: 'hold', system: 'hearth', spot: { anchor: 'haymarket', offset: [12000, 5200, -4000] }, label: 'Sunfarm, panel eleven', radius: 450, seconds: 30,
        hint: 'Wait by panel eleven of the Sunfarm with Hollis.',
        during: [
          { who: HOLLIS, text: "Panel eleven. Watch its shadow on the one behind. A ship's due through the Halden gate any minute." },
          { who: HOLLIS, text: "There. Two shadows. One falls away from the sun, like a shadow should." },
        ],
        say: [
          { who: HOLLIS, text: "And the other falls toward it. Every time a ship goes through that gate. Only panel eleven. Only that gate." },
          { who: HOLLIS, text: "The Company sent a man to look. He said we'd mounted it wrong, and he took the logs with him. We just farm round it now." },
        ],
      },
    ],
  },
  {
    id: 'sorrels-offer',
    act: 1,
    title: "Sorrel's Offer",
    reward: 1300,
    secret: "One of the canisters in the Leviathan held Sorrel Vane's flight recorder, sealed and dated a week from now.",
    objectives: [
      {
        kind: 'dock', station: 'rook-hollow', hint: 'Sorrel Vane has sent for you. Go to Rook Hollow, in Brackwater.',
        say: [
          { who: SORREL, text: "You came. Good. I'd say no hard feelings about the convoy, but there are, so: a few hard feelings. Drink?" },
          { who: SORREL, text: "The Leviathan. Directorate cruiser, broken in half out past the Hollow. We tell everyone the Captains did it. We didn't. Nobody salvages it because of the stories. I've got a buyer for its cargo canisters and I need a second pair of hands that won't run when it starts talking." },
          { who: SORREL, text: "It doesn't talk. Obviously. Six canisters. We split it." },
        ],
      },
      {
        kind: 'collect', system: 'brackwater', spot: { anchor: 'rook-hollow', offset: [-3400, 2900, -9100] }, label: 'The Leviathan', item: 'Canisters', count: 6, spread: 800,
        hint: 'Collect six cargo canisters from round the Leviathan.',
        between: [
          { who: SORREL, text: "That's one. Hold's sealed, by the way. Inside. Somebody sealed it from the inside." },
          { who: VOICE, text: '...forty-one...' },
          { who: SORREL, text: "Did you get that? On the open channel. No? Me neither." },
          { who: SORREL, text: "You fly like me. Has anyone said? Same lazy roll before a turn." },
          { who: VOICE, text: "...Sorrel. Sorrel. You're late." },
        ],
        say: [{ who: SORREL, text: "That's all six. Back to the Hollow. Don't look at the hull on the way out. There are names on it." }],
      },
      {
        kind: 'dock', station: 'rook-hollow', hint: 'Open the canisters with Sorrel at Rook Hollow.',
        say: [
          { who: SORREL, text: "Rations. Rations. Seed stock, dead. And this one's a flight recorder." },
          { who: SORREL, text: "It's mine. My callsign, my ship's serial. Sealed at the Leviathan." },
          { who: SORREL, text: "Dated a week from now.", fx: 'knock' },
        ],
      },
      {
        kind: 'choose', station: 'rook-hollow', hint: 'Decide what to do with the recorder.',
        say: [{ who: SORREL, text: "Give it here. Or don't. I can't tell which of those I want." }],
        options: [
          {
            id: 'give-recorder', label: 'Give Sorrel the recorder', flag: 'gave-recorder',
            say: [
              { who: SORREL, text: "Thanks. I'm going to put it in a drawer and not play it. Probably for a week." },
              { who: SORREL, text: "I owe you, {callsign}. Captains pay what they owe. Eventually." },
            ],
          },
          {
            id: 'keep-recorder', label: 'Keep it', flag: 'kept-recorder',
            say: [
              { who: SORREL, text: "Right. Of course. Keep my future in your pocket. Very friendly." },
              { who: SORREL, text: "If you ever play it, don't tell me how it ends." },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'daces-ring',
    act: 1,
    title: "Dace's Ring",
    reward: 1200,
    secret: 'The worn pieces of the gate ring are warm when Concourse throws them away. One of them hums your callsign, and the number of jumps you have made.',
    objectives: [
      {
        kind: 'dock', station: 'cutters-yard', hint: "Dace wants a word at Cutter's Yard.",
        say: [
          { who: DACE, text: "Concourse swapped the inner ring on the Verge Gate again. Third time this month. They dump the old pieces just this side of it, and scrap rights in Halden are mine." },
          { who: DACE, text: "Bring me eight. They're heavy and they don't like being moved, so go slow." },
        ],
      },
      {
        kind: 'collect', system: 'halden', spot: { anchor: 'halden-verge', offset: [3200, -900, 4200] }, label: 'Ring scrap', item: 'Ring pieces', count: 8, spread: 900,
        hint: 'Collect eight worn ring pieces near the Verge Gate.',
        between: [
          { who: DACE, text: "Got one? Is it warm? It'll be warm. Don't ask me why yet." },
          { who: DACE, text: "Those pieces were new three weeks ago. Look at the wear on them. Like a stair a million people climbed." },
          { who: VOICE, text: '...{callsign}...' },
        ],
        say: [
          { who: DACE, text: "That's eight. Now get out of there. Concourse has a recovery crew on its way, and they don't think scrap rights apply to them." },
          { who: 'Concourse Recovery', text: "Unregistered vessel, you are holding Company property. Release the ring material and stand by for inspection." },
        ],
      },
      {
        kind: 'destroy', system: 'halden', spot: { anchor: 'halden-verge', offset: [3200, -900, 4200] }, label: 'Concourse recovery crew', name: 'Concourse Recovery', count: 3,
        hint: 'The Concourse recovery crew wants the ring pieces back. Drive them off.',
        say: [{ who: DACE, text: "Ha. They'll file a complaint. They always file a complaint. Bring the pieces in. Slowly." }],
      },
      {
        kind: 'dock', station: 'cutters-yard', hint: "Bring the ring pieces to Cutter's Yard.",
        say: [
          { who: DACE, text: "Warm. Every one. Ring alloy should be as cold as a debt." },
          { who: DACE, text: "Put your hand on that one. No. Your ear." },
          { who: 'Ring piece', text: '{callsign}. {callsign}. {jumps}.', fx: 'ghost' },
          { who: DACE, text: "It's saying your name. I've had a hundred of these through this yard. None of them ever said mine." },
          { who: DACE, text: "Ines at Farrow says the gates show people things, if they fly enough. Keep flying. Then go and tell her what they showed you." },
        ],
      },
    ],
  },
];
