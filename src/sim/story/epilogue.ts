/*
 * ############################  SPOILERS  ############################
 * Afterwards: three chapters for each ending. One visits the friends
 * you made, one is a last flight that shows what the ending did to the
 * gates, and one says goodbye.
 * ####################################################################
 */
import type { Mission } from '../campaign';
import {
  ADA, CURATOR, DACE, FIRST_DAY, HALDEN_CONTROL, HASK, INES, INSPECTOR, LIVIA, MARTA, MIRA, MORAINE, NADIA, SORREL, TOMAS, VOICE,
} from './cast';

/** What your friends say about the message you carried out of the Lantern. */
const MESSAGES = {
  ines: { who: INES, text: "From me? From nine years ago? ...Write them down. All of them. I can do that. I can start tonight.", if: 'message-ines' },
  pell: { who: INSPECTOR, text: "Keep the coat, he said? Well. It's a good coat. And I'll retire the plaque joke. Nobody ever laughed. Now I know why.", if: 'message-pell' },
  dace: { who: DACE, text: "Never my alloy. Eleven years I've blamed my pours. Never my alloy. Excuse me. I've got something in my eye. Ring dust.", if: 'message-dace' },
} as const;

export const EPILOGUE: Mission[] = [
  // ================================================================ close
  {
    id: 'close-friends',
    act: 6,
    title: 'What They Kept',
    reward: 1500,
    requires: 'ending-close',
    secret: 'With the gap quiet, the worn ring pieces at Cutter\'s Yard went cold overnight. None of them says anyone\'s name now.',
    objectives: [
      {
        kind: 'dock', station: 'cutters-yard', hint: "Dace wants to see you at Cutter's Yard.",
        say: [
          { who: DACE, text: "Feel that. Cold. Every piece in the yard went cold the night the gates went dark. Cold as a debt, like they should be." },
          MESSAGES.dace,
          { who: DACE, text: "Sorrel Vane sent word. She's at Rook Hollow and she wants to buy you a drink. She said the word 'drink' like a threat, so I'd go." },
        ],
      },
      {
        kind: 'dock', station: 'rook-hollow', hint: 'Have a drink with Sorrel at Rook Hollow.',
        say: [
          { who: SORREL, text: "Sit. My round. I owe you about four." },
          { who: SORREL, text: "She came home. The other me. We flip a coin for the bunk every night. She cheats. I cheat. It evens out.", if: 'sorrel-home' },
          { who: SORREL, text: "She stayed in there. I keep thinking I should feel something about that. I think she's got the lamps lit. I hope she has.", if: 'sorrel-stays' },
          { who: SORREL, text: "The recorder? I finally played it. A week late. It was me, saying I'd be fine. I was right.", if: 'gave-recorder' },
          { who: SORREL, text: "You've still got my recorder, haven't you. Don't play it. I'm fine. I'd like to stay surprised.", if: 'kept-recorder' },
        ],
      },
    ],
  },
  {
    id: 'close-calm',
    act: 6,
    title: 'Quiet Gates',
    reward: 1500,
    requires: 'ending-close',
    secret: 'After the first gate closed, a jump through the Verge Gate was logged once. Just once.',
    objectives: [
      {
        kind: 'hold', system: 'verge', spot: { anchor: 'verge-halden', offset: [0, 300, 1400] }, label: 'Listening point', radius: 400, seconds: 40,
        hint: 'Hold by the Halden Gate in Verge one more time, so Ines can record it.',
        during: [
          { who: INES, text: "Same spot as the first time. Engines low. Let's hear it." },
          { who: INES, text: "Nothing. The hum's gone. Nine years I thought the hum was the gate. It was them." },
        ],
        say: [{ who: INES, text: "Now go through. I want to hear it with you in it. Just once." }],
      },
      {
        kind: 'jump', to: 'halden', hint: 'Take the gate to Halden.',
        say: [{ who: HALDEN_CONTROL, text: "Welcome back to Halden, {callsign}. Logged in. Once. ...Huh. That's the first clean log on this board in nine years. Welcome home." }],
      },
    ],
  },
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
          MESSAGES.ines,
          MESSAGES.pell,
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

  // ================================================================ open
  {
    id: 'open-friends',
    act: 6,
    title: 'Full House',
    reward: 1500,
    requires: 'ending-open',
    secret: 'Everyone the gates ever kept is home. Corvane Deep has a waiting list for kitchen tables.',
    objectives: [
      {
        kind: 'dock', station: 'farrow-relay', hint: 'Go and see Ines at Farrow Relay.',
        say: [
          { who: INES, text: "Hail log's ten times the ship count and climbing. I've started answering them. They're mostly polite." },
          MESSAGES.ines,
          MESSAGES.pell,
          { who: INSPECTOR, text: "There are two of me drinking here now. He's got the coat. We're getting on. Nobody else will drink with us, so we have to." },
        ],
      },
      {
        kind: 'dock', station: 'cutters-yard', hint: "Call in at Cutter's Yard.",
        say: [
          { who: DACE, text: "Three of me. Three. All arguing about the right way to pour a ring. The worst part is we're all right." },
          MESSAGES.dace,
        ],
      },
      {
        kind: 'dock', station: 'corvane-deep', hint: 'Visit the Reyes family at Corvane Deep.',
        say: [
          { who: MIRA, text: "Come in. Mind the boots. There are a lot of boots." },
          { who: TOMAS, text: "There's four of me now. The ward sent the one you took them, and two more came out of the Halden gate on Tuesday. Mira gave up counting. She says she knows which one I am.", if: 'tomas-ward' },
          { who: TOMAS, text: "There's four of me now. Two more came out of the Halden gate on Tuesday. We sleep in shifts. Mira says she knows which one I am.", if: 'tomas-home' },
          { who: MIRA, text: "I do know. I'm not telling any of them. It's the only power I've got left in this house." },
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
          { who: NADIA, text: "Empty. Nearly. You did that. I stayed to turn the lamps off properly. Somebody should." },
          { who: NADIA, text: "Thirty-nine of me went home. Liv's got a kitchen full of sisters. I don't know which one I am any more. I find I don't mind." },
          { who: NADIA, text: "There's one last group who didn't dare go on their own. Take them out, would you? Then I'll put the last lamp out." },
        ],
      },
    ],
  },
  {
    id: 'open-convoy',
    act: 6,
    title: 'Last Out of the Lantern',
    reward: 3000,
    requires: 'ending-open',
    secret: 'You led the last of the kept copies out of the gap. Nadia Halvorsen turned off the final lamp behind you.',
    objectives: [
      {
        kind: 'escort', system: 'hush', from: { anchor: 'the-lantern', offset: [1400, 200, 1400] }, to: { anchor: 'hush-sol', offset: [1800, 0, 2600] },
        label: 'The last convoy', speed: 70, range: 1400, hull: 60,
        attackers: { name: '{callsign}', count: 4, waves: 2, mirror: true },
        hint: 'Lead the last convoy of kept copies out of the gap.',
        during: [
          { who: FIRST_DAY, text: "I'm in the convoy! In my own ship! I'm going to see Low Harbor. Coming in, like the first time." },
          { who: VOICE, text: "Some of you don't want to go. Some of you want your ship back. Some of you are us." },
          { who: NADIA, text: "Your copies, the angry ones. They don't want to share. Nobody does, at first." },
        ],
        fail: [{ who: NADIA, text: "We've lost the lead ship. They'll be back in the Lantern by supper. Come back for them, {callsign}. Come back for all of them." }],
        say: [
          { who: NADIA, text: "That's the gate. Out you all go. Lamps off." },
          { who: FIRST_DAY, text: "I can see it. I can see Low Harbor. It's smaller than I remember. It's perfect." },
        ],
      },
    ],
  },

  // ================================================================ stay
  {
    id: 'stay-friends',
    act: 6,
    title: 'Somebody Counts',
    reward: 1500,
    requires: 'ending-stay',
    secret: 'Ines can hear your voice on the carrier, counting. She says you never lose your place.',
    objectives: [
      {
        kind: 'dock', station: 'farrow-relay', hint: 'Go and see Ines at Farrow Relay.',
        say: [
          { who: INES, text: "I can hear you. On the carrier. Counting. You've got a nice voice for it. Calm. Hask always sounded like he was apologising." },
          MESSAGES.ines,
          MESSAGES.pell,
          { who: INES, text: "Is it strange, being out here and in there? Don't answer. I'll ask the one in there." },
        ],
      },
      {
        kind: 'dock', station: 'cutters-yard', hint: "Call in at Cutter's Yard.",
        say: [
          { who: DACE, text: "The ring pieces still hum. But they hum your name slow now. Steady. Like somebody's minding them." },
          MESSAGES.dace,
        ],
      },
      {
        kind: 'dock', station: 'low-harbor', hint: 'Go home to Low Harbor.',
        say: [
          { who: MARTA, text: "There's my pilot. Both of you, I suppose. The bartender says you've only been in once this week, which is a first." },
          { who: MARTA, text: "Zero jumps on your licence, the day you walked in. Look at it now. Want some freight? I've always got freight." },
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
          { who: CURATOR, text: "The old monitor shows someone at the controls now. Your callsign. Dr. Hask left this morning. He said he was going to see the sea." },
          { who: CURATOR, text: "There's a message for you. From you. It just says: 'Fly past the gate when you can. It helps.'" },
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
  {
    id: 'stay-sea',
    act: 6,
    title: 'The Sea',
    reward: 2000,
    requires: 'ending-stay',
    secret: 'Oren Hask went to see the sea, on Earth, with Livia Halvorsen. He had not stopped counting in a hundred years. He says he has forgotten how to start again.',
    objectives: [
      {
        kind: 'dock', station: 'meridian-ring', hint: 'Find Hask at Meridian Ring.',
        say: [
          { who: LIVIA, text: "He's here, dear. He turned up on my doorstep with a bag and a hundred years of apologies. I've accepted about half of them." },
          { who: HASK, text: "{callsign}. Thank you. You don't know... yes, you do. You know exactly. You're out there counting now." },
          { who: HASK, text: "Livia's taking me down to see the sea. I've never seen it. I was going to, after the test. Fly us down to the window, would you? The view's better from your cockpit." },
        ],
      },
      {
        kind: 'hold', system: 'sol', spot: { anchor: 'meridian-ring', offset: [-2200, 600, 1800] }, label: 'Over the sea', radius: 400, seconds: 40,
        hint: 'Hold over the Earth with Hask and Livia while they look at the sea.',
        during: [
          { who: HASK, text: "Oh. Oh, it's blue. Nobody said it moved. Why didn't anybody say it moved?" },
          { who: LIVIA, text: "Nadia always said it was the best thing about home. She wrote it in every letter. 'Is the sea still there, Liv?'" },
        ],
        say: [
          { who: HASK, text: "I've stopped counting. For the first time in a hundred years. I don't know what number we're on. I find I don't care." },
          { who: LIVIA, text: "Write and tell her, dear. Tell Nadia the sea's still there." },
        ],
      },
    ],
  },
];
