import type { SiteKind } from './exploration';

interface FieldNotes {
  title: string;
  /** Tile in surveys.webp, two to a row. From 10 up, a tile in uncharted.webp, one to a row. */
  art: number;
  /** In the order of the permanent site IDs, readable in any order. */
  entries: [SiteKind, string][];
  /** Unlocked by collecting all the signals, independent of selling the survey data. */
  ending: string;
}

export const FIELD_NOTES: Record<string, FieldNotes> = {
  halden: {
    title: 'The wedding run', art: 0,
    entries: [
      ['derelict', 'The cake tins are still strapped into the ferry’s galley. Someone has eaten both sugar figures.'],
      ['anomaly', 'A waltz on the distress band. Halfway through, a woman laughs and asks the pilot to take the long way home.'],
      ['derelict', 'The best man’s jacket floats in a torn airlock. Two gold bands are sewn into the lining for safekeeping.'],
      ['derelict', 'A yard tug has the ferry’s lifeboat clamped to its belly. Tin cans trail from the little boat on a length of wire.'],
    ],
    ending: 'The marriage register at Tam gives a lifeboat number for the venue. On the next page, in the same two hands, a promise to pay for the tug.',
  },
  verge: {
    title: 'Lights for Brannoc', art: 1,
    entries: [
      ['derelict', 'A clinic shuttle, stove in at the nose. Its final approach ran straight through a patch of dead beacons.'],
      ['cache', 'Six cans of lamp fuel. Each one bears the thumbprint of a different dockworker at Farrow Relay.'],
      ['cache', 'A bundle of long silver reflectors hammered out of the good cutlery from Saint Brannoc’s dining hall.'],
      ['cache', 'Someone built a winding gear out of a cargo winch. Once it starts, a single lamp can flash for a month.'],
      ['wake', 'One small engine flew the whole dark stretch in short hops. It stopped for exactly eight minutes at each dead buoy.'],
    ],
    ending: 'The new lights are too faint for a freighter’s cameras. From the front seat of a clinic shuttle they look like a string of pearls, all the way to the ward door.',
  },
  hearth: {
    title: 'Volunteer crop', art: 2,
    entries: [
      ['derelict', 'A seed drill has gone through the roof of a grain lighter. The hull is still leaking a bright ribbon of sunflower seeds.'],
      ['wake', 'The exhaust has a trace of pollen in it. A farm tug spent three days sweeping seeds out of the Sunfarm’s mirrors.'],
      ['wake', 'A second tug flew the same line backwards, with its jet trimmed low enough to push a seed without burning it.'],
      ['derelict', 'A broken solar sail holds a pocket of warm condensation. Fine white roots have stitched the tear shut.'],
    ],
    ending: 'The Sunfarm voted to leave one mirror face down. Each morning the flowers on the back turn to watch the other mirrors rise.',
  },
  corvane: {
    title: 'Third shift', art: 3,
    entries: [
      ['derelict', 'The shift board in the wreck of a mine bus still has twelve brass tags on the clock. The company roster lists eleven.'],
      ['cache', 'Sheets of pressure plate cut to fit a small cylinder. A welder has scratched a twelfth name into each one.'],
      ['derelict', 'An ore tug with its tow hook torn clean off. The strain gauge went past the red mark and stayed there for nine minutes.'],
      ['cache', 'A spare air pump and a child’s lunch tin full of bolts. A note on the lid reads “Bring Dad back the tin.”'],
      ['wake', 'A tow ran from Rig Seven to the infirmary at Corvane Deep. The driver kept the load in the tug’s shadow the entire way.'],
    ],
    ending: 'Eleven miners signed the salvage claim for one damaged pressure vessel. The twelfth signed the receipt for a lunch tin.',
  },
  brackwater: {
    title: 'The quiet ferry', art: 4,
    entries: [
      ['cache', 'Six velvet cases of perfume. The bottles are full of brine, exactly the right weight to fool a customs scale.'],
      ['wake', 'The trail of a loaded barge goes cold inside the Leviathan’s ribs. It comes out the other end a good deal lighter.'],
      ['anomaly', 'Every ping comes back twice. A second hull fits the first so neatly that the scanner needs the echo to tell them apart.'],
      ['derelict', 'The outer hull is all tanks and false bulkheads. With the engines off it looks like another old rib of the Leviathan.'],
      ['derelict', 'A narrow launch with six folding beds. On the ceiling above each bed someone painted a different view of Bracken.'],
    ],
    ending: 'The Saltmarsh customs ledger records six cases of scent lost in transit. The clinic took six patients that night. All six could walk by spring.',
  },
  isolde: {
    title: 'The third sun', art: 5,
    entries: [
      ['anomaly', 'Three shadows cross the scanner housing. The faintest one points straight at the Concord Mirror.'],
      ['beacon', 'The garden clock has a setting for a third sunrise. It lasts nineteen seconds and falls on the longest night of the year.'],
      ['anomaly', 'A shaft of gold light comes through a gap in the rings. Its spectrum matches the lamps in the old Vellum nursery.'],
      ['anomaly', 'The beam is barely warm. It carries the silhouette of a pair of hands making a bird.'],
      ['beacon', 'A message to the night gardeners asks them to turn off every light and bring the children out onto the grass.'],
      ['cache', 'A tiny brass projector with a slot for a glass slide. Inside the case are a fox, a whale and a very convincing dragon.'],
    ],
    ending: 'The maintenance manual allows nineteen seconds a year for testing the entire mirror. The gardeners have been running a shadow theatre on the rings for eighty years.',
  },
  aurelian: {
    title: 'Dress rehearsal', art: 6,
    entries: [
      ['derelict', 'The captain’s mess is stripped bare except for a case of ceremonial silver. Every piece is engraved with the same ordinary name, Len Pike.'],
      ['derelict', 'A little service skiff with a polishing wheel big enough to buff a cruiser’s nose. Len Pike worked out of this boat.'],
      ['beacon', 'A standing order to the Mothball Line. Once a year, all ships are to turn out in full dress with the rails lit.'],
      ['anomaly', 'Current flows through the running lights of nine dead ships in perfect sequence. It travels at the speed of a service skiff.'],
      ['wake', 'The last engine trail makes a slow pass down the line and a single roll at the end. The pilot used every drop in the tank.'],
    ],
    ending: 'Pike retired after forty years on the night watch. Nine crews broke into their old ships to give the cleaner a proper fleet review.',
  },
  sol: {
    title: 'Midnight on the wire', art: 7,
    entries: [
      ['cache', 'Four sleeves of old dance records, all worn through at the same song. The labels bear the stamp of a canteen on Mars.'],
      ['anomaly', 'A dry little cough at the top of every hour. The microphone picks up a chair squeaking on the studio floor.'],
      ['cache', 'A transmitter patched together from six ship radios. The tuning dial has only two marks, Mars and Neptune.'],
      ['anomaly', 'The delay between the music and a second, much fainter copy is exactly the light travel time to Mars and back.'],
      ['cache', 'A station sign folded into a box of scrap. Under the paint you can still read “Midnight requests, both ends of the line.”'],
    ],
    ending: 'The night cooks on Mars left their mic open so the first shift at Triton could hear a busy room while they ate. Someone on Triton is still calling in requests.',
  },
  glasswing: {
    title: 'The white orchard', art: 8,
    entries: [
      ['derelict', 'In the medical bay a vial of sterile water has put down roots through the glass. The tips glint when the scanner passes.'],
      ['beacon', 'The Institute left a warning for passing ships. “Keep the drive cold. Please do not wake the orchard.”'],
      ['anomaly', 'A fern of clear ice grows a new frond with every pulse. Each leaf is a little copy of the scanner’s antenna.'],
      ['anomaly', 'The branches hum at the frequency of an idling engine. A second note builds under it, just a shade higher.'],
      ['wake', 'The survey boat left under sail. Something in its slipstream tried to start a very small engine.'],
    ],
    ending: 'Parallax has a new photograph of the orchard. In the middle of the ice, framed by the old growth, a perfect little ship has begun to bud.',
  },
  hush: {
    title: 'A place at the table', art: 9,
    entries: [
      ['derelict', 'A galley set for seven. Six cups have been washed and put away. The seventh has a chip in the shape of a crescent.'],
      ['anomaly', 'Water boils in the shadow of this hull. A thin thread of steam curls towards the nearest open hatch.'],
      ['cache', 'Six metal place cards stacked face down. They are much too thick for the job. Each one weighs as much as a chair.'],
      ['derelict', 'The door counter on the galley reads six in, seven out. The seventh departure is stamped with the time of this scan.'],
      ['wake', 'A single warm trail crosses your own. The other ship stopped here and waited for you to catch up.'],
      ['beacon', 'A woman asks how you take your tea. After a pause she says she remembers, and apologises for the cup.'],
      ['cache', 'A pair of tiny speakers wrapped in a clean napkin. Through one you can hear your own engines. Through the other, someone blowing on hot tea.'],
    ],
    ending: 'The seven recordings fit together into a few seconds of sound. Six chairs scrape back. You hear your own voice asking everyone to stay.',
  },
  lammas: {
    title: 'First through', art: 10,
    entries: [
      ['cache', 'A goat pen with a brass plate reading “First Through”. The straw is fresh. Somebody still comes out here to change it.'],
      ['derelict', 'The gate company’s installation tender, left behind when its crew were walked politely to a shuttle. Every bunk has a jar of honey on it.'],
      ['anomaly', 'The gate’s first pulse is still spreading. Slowed down and played as sound, it is one goat, twice.'],
      ['anomaly', 'The echo of a vote, signalled deck to deck by lamp. Three hundred to shut the gate, forty unsure, and one mark that is clearly a paw.'],
      ['cache', 'A vet’s notes on the goat. Same weight, less a crumb. Same notch in the ear. Under temperament: “Keeps looking round for someone.”'],
      ['wake', 'One small shuttle flew out to the gate every spring, waited an hour with its hatch open, and went home again.'],
    ],
    ending: 'The last page of the warden’s book explains the spring flights. They were leaving the pen open, in case the first goat ever found her way back.',
  },
  undertow: {
    title: 'A round for two violins', art: 11,
    entries: [
      ['cache', 'A hundred and six paper lanterns in a crate stencilled with a birthday. Everyone in the harbour has signed for one.'],
      ['cache', 'Two identical violins in identical cases. One has been played every day. The other has been tuned every day and put away.'],
      ['anomaly', 'Two voices on one frequency, singing a round. The analyser insists that they are the same person.'],
      ['cache', 'Forty letters, all addressed to the woman who wrote them. The first begins, “You won’t remember this, because it happened to me.”'],
      ['anomaly', 'A cold patch the exact shape of a ferry. It sat here for nine hours with its lights off, watching the gate to see who came through.'],
      ['cache', 'An empty violin case with a return ticket tucked where the bow should go. Only the outward half has been used.'],
      ['beacon', 'An invitation on repeat, too faint to reach the gate. “Supper at six. Bring your own name.”'],
    ],
    ending: 'The registry at Likeness records two violinists with one birthday. One came by accident and one came by ferry. They have never agreed on which of them was invited.',
  },
  windfall: {
    title: 'Row nine', art: 12,
    entries: [
      ['derelict', 'A picking barge with its cradles lined in felt. The manifest is counted in ships and then, further down the page, in smaller ships.'],
      ['wake', 'The trail of an engine about the size of a thimble. It goes once round the station and sets off for the gate.'],
      ['anomaly', 'The ice is chiming from tree to tree. It is a docking clearance, passed along like gossip.'],
      ['anomaly', 'There is an engine running inside solid ice. It idles at exactly the pitch yours did when you launched.'],
      ['cache', 'Handwritten row markers. Rows one to eight give a date and a gate. Row nine gives a seat height and a favourite mug.'],
      ['beacon', 'The field station’s last report to Lumen. “Nothing to report. Please send more felt.” It goes out every month.'],
      ['cache', 'A pruning log. Every entry says “cut back” until the last. “Let this one go. It was looking at the gate.”'],
    ],
    ending: 'One tiny ship did get through. Parallax keeps it in a drawer, wrapped in felt. The night staff have asked for a drawer that does not knock.',
  },
};
