/*
 * ############################  SPOILERS  ############################
 * Act V: The Gap. Spent inside it. Copies of people you know, the dead
 * buoys, the oldest copies at the Ledger Core, and the you from your
 * very first jump. Then the choice.
 * ####################################################################
 */
import type { Mission } from '../campaign';
import { ADA, FIRST_DAY, HASK, INES, MARTA, MORAINE, NADIA, OLD_DACE, OLD_INES, OLD_PELL, OTHER_SORREL, SORREL, VOICE, WARD_COPY } from './cast';

export const ACT_5: Mission[] = [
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
          { who: FIRST_DAY, fx: 'ghost', text: "There are two of us here now. Me, and the one from last time round. He says you'll come again. He says you always do.", if: 'again' },
          { who: FIRST_DAY, fx: 'ghost', text: "Oh. Hi. You're me, aren't you? From later. I'm the one who took the first jump, Halden to Verge. Marta said I'd be sick and then fine. I've been here ever since. It isn't so bad. It's quiet." },
          { who: FIRST_DAY, text: "Did we ever upgrade the guns? I always wanted to." },
          { who: NADIA, text: "Don't mind him, he's new. Well. He's old. You know what I mean. What year is it? No, don't tell me." },
          { who: NADIA, text: "Nadia Halvorsen. I flew the first test. Every one of me flew it. I keep the lamps lit here so the new ones can find the bar." },
          { who: NADIA, text: "You read Liv's letter at the gate. I heard every word. She still can't spell my name. Thank you." },
          { who: HASK, text: "There are a great many of them, {callsign}. Of everybody. Have a look round before you decide anything. Start with the back room." },
        ],
      },
    ],
  },
  {
    id: 'waiting-room',
    act: 5,
    title: 'The Waiting Room',
    reward: 0,
    secret: "The Lantern keeps copies of people you know, each from a jump years ago. Pell's copy is the one who went to the Old Lane. He is still standing in the doorway.",
    objectives: [
      {
        kind: 'dock', station: 'the-lantern', hint: 'Go into the back room of the Lantern.',
        say: [
          { who: OLD_INES, text: "{callsign}. You know me, but you know her better. I'm Ines from my first night at Farrow, the night I heard the first extra hail. I came through to fetch spares and stayed." },
          { who: OLD_INES, text: "She stopped writing the extra hails down after a year. I never did. They're us, the extra hails. Asking to be let back in." },
          { who: OLD_DACE, text: "Eleven years ago I delivered my first inner ring to the Verge Gate. Then I came here. The rings don't wear from ships. They wear from us, leaning on the door from inside. Tell him that. He'd like to know it's not his alloy." },
          { who: OLD_PELL, text: "Inspector Pell. The one who went to the Old Lane. I am standing in the doorway. I'll always be standing in the doorway. Is he wearing my coat?" },
          { who: OLD_PELL, text: "The carrier comes from the Ledger Core, under the planet they call the Eye. The dead buoys know the way. They blink it, if you hold still long enough." },
          { who: NADIA, text: "They'll each want you to carry something home. You can only carry one. Pockets are small, out here." },
        ],
      },
      {
        kind: 'choose', station: 'the-lantern', hint: 'Choose whose message to carry home.',
        say: [{ who: HASK, text: "Choose. They won't hold it against you. They've had a lot of practice waiting." }],
        options: [
          {
            id: 'message-ines', label: "Carry Ines's message", flag: 'message-ines',
            say: [{ who: OLD_INES, text: "Tell her: write them down. All of them. Somebody should, and she was always better at it than she thinks." }],
          },
          {
            id: 'message-dace', label: "Carry Dace's message", flag: 'message-dace',
            say: [{ who: OLD_DACE, text: "Tell him it was never his alloy. And that the first ring he made was a good one. I remember it. It's the last thing I remember out there." }],
          },
          {
            id: 'message-pell', label: "Carry Pell's message", flag: 'message-pell',
            say: [{ who: OLD_PELL, text: "Tell him to keep the coat. And to stop telling the joke about the plaque. Nobody laughs. They're all in here, and nobody laughs." }],
          },
        ],
      },
    ],
  },
  {
    id: 'lamps',
    act: 5,
    title: 'Lamps',
    reward: 0,
    secret: "The Lantern's lamps are how new copies tell themselves from the old ones. In the dark, the copies drift toward anything warm, and they forget whose they were.",
    objectives: [
      {
        kind: 'dock', station: 'the-lantern', hint: 'Nadia needs help at the Lantern.',
        say: [
          { who: NADIA, text: "The lamps are failing. Too many new ones coming in; the cells burn out faster than I can swap them. There are spares drifting outside. Oren used to fetch them." },
          { who: NADIA, text: "Be quick. When the lamps go out, the old ones come in from the dark. They don't mean harm. They just want to be warm, and they don't know they're not." },
        ],
      },
      {
        kind: 'collect', system: 'hush', spot: { anchor: 'the-lantern', offset: [2200, 600, -1800] }, label: 'Drifting lamp cells', item: 'Lamp cells', count: 6, spread: 800, limit: 300,
        hint: 'Collect six lamp cells from round the Lantern before the lamps go out.',
        between: [
          { who: NADIA, text: "That's one. Second floor's dark already. Somebody's crying up there. Probably me." },
          { who: VOICE, text: '...cold... cold... where are the lamps...' },
          { who: NADIA, text: "Three left on the board. Hurry, love." },
        ],
        fail: [{ who: NADIA, text: "Gone dark. I've lit candles. They'll do for a few minutes. The cells drifted further out; start again." }],
        say: [{ who: NADIA, text: "Got them. Now I need a minute to swap them in, and they're already coming. Keep them off the bar." }],
      },
      {
        kind: 'defend', system: 'hush', spot: { anchor: 'the-lantern', offset: [1500, 300, 1500] }, label: 'The Lantern', name: 'Drawn copy', count: 6, waves: 3, hull: 50,
        hint: 'Keep the drawn copies off the Lantern while Nadia relights the lamps.',
        between: [
          { who: NADIA, text: "Ground floor lit. They're turning away. Some of them." },
          { who: VOICE, text: "Warm. Warm. Let us be somebody again." },
        ],
        fail: [{ who: NADIA, text: "They're in the corridors. They just stand there, warming their hands. Clear them out and we'll try again." }],
        say: [{ who: NADIA, text: "All lit. Look at them out there. They've remembered whose they are. Most of them. Thank you." }],
      },
    ],
  },
  {
    id: 'dead-buoys',
    act: 5,
    title: 'Dead Buoys',
    reward: 0,
    secret: 'The dead buoys in Hush blink in forty-one beats. Held long enough, they give a bearing to the Ledger Core, under the planet called the Eye.',
    objectives: [
      {
        kind: 'hold', system: 'hush', spot: { anchor: 'the-lantern', offset: [7300, 3000, -7200] }, label: 'First dead buoy', radius: 250, seconds: 30,
        hint: 'Hold beside the first of the dead buoys until it gives up its bearing.',
        during: [
          { who: OLD_PELL, text: "Count the blinks. I always lose count at thirty. Everybody loses count at thirty." },
          { who: VOICE, text: '...thirty-nine. Forty. Forty-one.' },
        ],
        say: [{ who: OLD_PELL, text: "One bearing. Two more buoys. They never agree on their own. Very Directorate." }],
      },
      {
        kind: 'hold', system: 'hush', spot: { anchor: 'the-lantern', offset: [8900, 3400, -8500] }, label: 'Second dead buoy', radius: 250, seconds: 30,
        hint: 'Hold beside the second dead buoy.',
        during: [
          { who: 'Dead buoy', text: 'Survey buoy nine. Pattern count exceeded. Pattern count exceeded. Pattern count exceeded.' },
          { who: VOICE, text: '...forty-one. Forty-one. Forty-one.' },
        ],
        say: [{ who: OLD_PELL, text: "Two. The bearings cross under the Eye, like I said. One more to be sure." }],
      },
      {
        kind: 'hold', system: 'hush', spot: { anchor: 'the-lantern', offset: [7900, 2300, -9300] }, label: 'Third dead buoy', radius: 250, seconds: 30,
        hint: 'Hold beside the third dead buoy.',
        during: [
          { who: 'Dead buoy', text: 'Bearing to source. Bearing to source. Bring them home. Bring them home.' },
        ],
        say: [
          { who: OLD_PELL, text: "There. Three bearings, one point, straight down under the Eye. The Ledger Core." },
          { who: HASK, text: "Come back to the Lantern first. Somebody else is here who wants to see you." },
        ],
      },
    ],
  },
  {
    id: 'other-sorrel',
    act: 5,
    title: 'The Other Sorrel',
    reward: 0,
    secret: 'The second Sorrel Vane ended up at the Lantern, because the gap is the only place where nobody asks which one you are.',
    objectives: [
      {
        kind: 'dock', station: 'the-lantern', hint: 'Return to the Lantern.',
        say: [
          { who: OTHER_SORREL, text: "{callsign}. You followed me once. Now I've followed you. The Saltmarsh smugglers brought me through. Said I'd fit in." },
          { who: OTHER_SORREL, text: "I do fit in. That's the worst of it. Nobody here asks which one I am." },
          { who: OTHER_SORREL, text: "She sent a message through the fence. She wants me home. She says we'll take turns with the bunk. I can't tell if she means it." },
        ],
      },
      {
        kind: 'choose', station: 'the-lantern', hint: 'Decide whether to take the other Sorrel home.',
        say: [{ who: OTHER_SORREL, text: "Your call. I've made all mine already. Twice." }],
        options: [
          {
            id: 'sorrel-home', label: 'Take her home', flag: 'sorrel-home',
            say: [{ who: OTHER_SORREL, text: "Home, then. The Glasswing gate's the long way out, but it's the way nobody watches. Stay close. The old ones don't like people leaving." }],
          },
          {
            id: 'sorrel-stays', label: 'Let her stay', flag: 'sorrel-stays',
            say: [
              { who: OTHER_SORREL, text: "Thanks. I mean that. Nadia needs someone on the lamps who can reach the high ones." },
              { who: NADIA, text: "She's tall. It's very useful. Off you go, {callsign}. The Core." },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'sorrel-home',
    act: 5,
    title: 'The Long Way Out',
    reward: 0,
    requires: 'sorrel-home',
    secret: 'You took the second Sorrel out of the gap through the Glasswing gate. The oldest copies tried to stop her leaving.',
    objectives: [
      {
        kind: 'escort', system: 'hush', from: { anchor: 'the-lantern', offset: [1400, 200, 1400] }, to: { anchor: 'hush-glasswing', offset: [-1800, 0, -2600] },
        label: 'The other Sorrel', speed: 75, range: 1300, hull: 50,
        attackers: { name: 'Old copy', count: 4, waves: 2 },
        hint: 'Escort the other Sorrel to the Glasswing gate.',
        during: [
          { who: OTHER_SORREL, text: "Do you think she'll know me? Course she will. She'll hate it. I'd hate it." },
          { who: VOICE, text: "Nobody leaves. Nobody leaves. We were here first." },
          { who: OTHER_SORREL, text: "Old ones. Pilots from before the lanes. They've forgotten everything except wanting." },
        ],
        fail: [{ who: OTHER_SORREL, text: "They've got me. Funny. I'll just come out of the Lantern again. I always do. Come and get me." }],
        say: [
          { who: OTHER_SORREL, text: "That's the gate. Tell her... no. I'll tell her. Lazy roll before the turn, {callsign}. See you on the lanes." },
          { who: HASK, text: "Well done. Now the Core, please. The old ones are awake, and they've noticed you." },
        ],
      },
    ],
  },
  {
    id: 'ward-six-again',
    act: 5,
    title: 'Ward Six, Again',
    reward: 0,
    secret: 'The copy you shot down outside Saint Brannoc woke up in the gap. It has been waiting to ask you which of you was real.',
    objectives: [
      {
        kind: 'dock', station: 'the-lantern', hint: 'Someone at the Lantern has been asking for you.',
        say: [
          { who: WARD_COPY, text: "Hello again. You shot me outside Saint Brannoc. I woke up here, in your old paint. I've had time to think." },
          { who: WARD_COPY, text: "I was sure I was you. You were sure you were you. One of us was right. I've been waiting to settle it." },
          { who: NADIA, text: "Take it outside, both of you. Or have a drink. Those are the only two ways it ever goes." },
        ],
      },
      {
        kind: 'choose', station: 'the-lantern', hint: 'Decide how to settle it with your ward six copy.',
        say: [{ who: WARD_COPY, text: "Well? Guns, or the bar?" }],
        options: [
          {
            id: 'fight-copy', label: 'Settle it outside', flag: 'fight-copy',
            say: [{ who: WARD_COPY, text: "Guns, then. I upgraded mine. Did you upgrade yours?" }],
          },
          {
            id: 'hear-copy', label: 'Have a drink with it', flag: 'hear-copy',
            say: [{ who: WARD_COPY, text: "The bar. Good. I was hoping. Come outside after, though. I want to show you where I woke up." }],
          },
        ],
      },
    ],
  },
  {
    id: 'rematch',
    act: 5,
    title: 'Rematch',
    reward: 0,
    requires: 'fight-copy',
    secret: 'You shot your ward six copy down a second time. It will wake up again in the gap. It said it would see you next time.',
    objectives: [
      {
        kind: 'destroy', system: 'hush', spot: { anchor: 'the-lantern', offset: [-2000, 400, 2200] }, label: 'Your ward six copy', name: '{callsign}', count: 2, mirror: true, waves: 2,
        between: [{ who: WARD_COPY, text: "Again. I'm here as often as you shoot me. That's the thing about this place." }],
        hint: 'Settle it with your ward six copy.',
        say: [{ who: WARD_COPY, text: "Fine. You win. You always win, out there. In here it's a draw. See you next time, {callsign}." }],
      },
    ],
  },
  {
    id: 'where-it-woke',
    act: 5,
    title: 'Where It Woke',
    reward: 0,
    requires: 'hear-copy',
    secret: 'Your ward six copy woke in the gap in the cockpit it died in, still holding the controls. It has decided to stay a copy of you, on purpose.',
    objectives: [
      {
        kind: 'hold', system: 'hush', spot: { anchor: 'the-lantern', offset: [-2000, 400, 2200] }, label: 'Where it woke', radius: 350, seconds: 45,
        hint: 'Hold beside your ward six copy where it woke up.',
        during: [
          { who: WARD_COPY, text: "Here. Hands on the controls, still banking away from your shots. I thought I'd won, for a second." },
          { who: WARD_COPY, text: "I used to hate you. Then I realised we'd been through all the same jumps, right up to one. That's not an enemy. That's a twin who took a wrong turn." },
          { who: WARD_COPY, text: "I'm going to stay. Somebody here should remember being you on purpose." },
        ],
        say: [{ who: WARD_COPY, text: "Go on. The Core. Tell the old ones we said hello." }],
      },
    ],
  },
  {
    id: 'the-eye',
    act: 5,
    title: 'The Eye',
    reward: 0,
    secret: 'The oldest copies in the gap are pilots from the first years of the gates. They remember the least, and they want the Core the most.',
    objectives: [
      {
        kind: 'reach', system: 'hush', spot: { anchor: 'the-lantern', offset: [10000, -17200, -25000] }, label: 'The Ledger Core', radius: 700,
        hint: 'Fly down under the Eye to the Ledger Core.',
        say: [
          { who: HASK, text: "That's it. The Core. Every jump anyone ever made, in a lump the size of a station, humming." },
          { who: VOICE, text: "Ours. Ours. We were first. We get to go first." },
          { who: HASK, text: "And there they come. The first-year pilots. Keep them off the Core, {callsign}. If they reach it, nobody gets to choose anything." },
        ],
      },
      {
        kind: 'defend', system: 'hush', spot: { anchor: 'the-lantern', offset: [10000, -17200, -25000] }, label: 'The Ledger Core', name: 'First-year pilot', count: 8, waves: 4, hull: 60,
        hint: 'Defend the Ledger Core from the oldest copies.',
        between: [
          { who: VOICE, text: "We flew the first lanes. We flew them before there were lanes. Let us in." },
          { who: NADIA, text: "Some of those were my friends. Shoot anyway. They'd tell you to." },
          { who: HASK, text: "Last ones. The very first commercial transit. A hauler and his dog. I'm sorry." },
        ],
        fail: [{ who: HASK, text: "They're on the Core. It's shrugging them off, for now. Again, {callsign}. Please." }],
        say: [{ who: HASK, text: "Quiet. Thank you. Someone wants a word before you choose. You'll know him. You know him better than anyone." }],
      },
    ],
  },
  {
    id: 'first-day',
    act: 5,
    title: 'Your First Day',
    reward: 0,
    secret: 'The you from your first jump rebuilt his ship to see Low Harbor once. He cannot leave the gap. He sat in it facing home anyway.',
    objectives: [
      {
        kind: 'collect', system: 'hush', spot: { anchor: 'the-lantern', offset: [10000, -17800, -23500] }, label: 'Your first ship', item: 'Pieces of your first ship', count: 6, spread: 700,
        hint: 'Collect the pieces of your first ship from round the Core.',
        between: [
          { who: FIRST_DAY, text: "That's the canopy. I had a sticker on it. Marta's logo. Is it still there? It's still there." },
          { who: FIRST_DAY, text: "I just want to see Low Harbor once. Not go. See it. From the outside, coming in, like the first time." },
          { who: FIRST_DAY, text: "You've done {jumps} jumps. I did one. Do you remember mine? You must. It's the first thing we remember." },
        ],
        say: [{ who: FIRST_DAY, text: "That's all of her. Bring her to the Lantern. I'll put her together. I've had a long time to practise." }],
      },
      {
        kind: 'dock', station: 'the-lantern', hint: 'Bring the pieces to the Lantern.',
        say: [
          { who: FIRST_DAY, text: "She flies. Look at her. She actually..." },
          { who: FIRST_DAY, text: "She won't go through. The gate won't take her. It knows she's already been through, once, the first time." },
          { who: FIRST_DAY, text: "That's all right. I'll sit in her. Facing that way. Halden's that way, isn't it? I'll just sit facing home." },
          { who: HASK, text: "It's time, {callsign}." },
        ],
      },
    ],
  },
  {
    id: 'hasks-chair',
    act: 5,
    title: "Hask's Chair",
    reward: 0,
    secret: "Hask's chair at the Core hears every jump as it happens: every friend you've made, still flying, still counted.",
    objectives: [
      {
        kind: 'hold', system: 'hush', spot: { anchor: 'the-lantern', offset: [10000, -17200, -25000] }, label: "Hask's chair", radius: 400, seconds: 60,
        hint: "Sit by the Core where Hask counts, and listen, before you choose.",
        during: [
          { who: HASK, text: "Listen. This is what I hear all day. Every jump, as it happens." },
          { who: VOICE, text: "Quell, Marta. Thirty-one. Three hundred and twelve. Quell, Marta." },
          { who: MARTA, text: "...Yard run, back by supper. Tell the bar to keep my seat.", fx: 'ghost' },
          { who: VOICE, text: "Varga, Ines. Six. She hardly ever flies. Six." },
          { who: INES, text: "...hail log, one ship, two hails. Writing it down.", fx: 'ghost' },
          { who: VOICE, text: "Vane, Sorrel. Vane, Sorrel. Eight hundred. Eight hundred." },
          { who: SORREL, text: "...lazy roll before the turn...", fx: 'ghost' },
          { who: VOICE, text: '{callsign}. {jumps}. {callsign}. {jumps}.' },
        ],
        say: [{ who: HASK, text: "That's everyone you love, being kept. Now you know what you're choosing about. Come back to the Lantern." }],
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
          { who: HASK, text: "You flew cover on the Directorate's bomb. I don't blame you. I'd have done it too, at your age. It grew back. Everything here grows back.", if: 'escort-charge' },
          { who: OTHER_SORREL, text: "Whatever you pick, I'll keep the lamps lit. That's my job now.", if: 'sorrel-stays' },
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
];
