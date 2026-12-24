# Campaign: The Ledger

**Spoilers, all of them.** The story rules live in `src/sim/campaign.ts`, and the chapters act by act in `src/sim/story/`. One playthrough is 55 or 56 chapters, depending on your choices; `tests/playtime.test.ts` models how long it takes.

## The truth, in one paragraph

Gates don't move you. They read you, end you, and build a fresh you on the far side. The record of every jump is kept, and the old you isn't deleted: it stays awake in "the gap" behind the first gate ever built, the Project Triton test gate near Neptune. Every gate in the network is a door onto that one gate. The gap is full now, and it leaks. That leak is the seep (`seepage.ts`): ships that look like you, voices counting your jumps, stations that think you've already docked. Forty crew went through 4,113 times on day one, and forty-one came back. The spare, Oren Hask, stayed out at the test site to keep count. He's still counting. The Isolde Combine, which owns the gate franchise Concourse Transit, bills the Sol Directorate for storing every pattern, so nobody can afford to switch it off.

## How the horror builds

Each act moves the gates from "odd" to "personal" to "everyone".

| Act | Feeling | What you learn |
|---|---|---|
| I. Freight | Ordinary hauling, small oddities | Gate control logs your first jump twice. A Free Captain saw you on a lane before you flew it. The inner ring wears out, and Farrow logs more hails than ships. A Sunfarm panel casts a shadow toward the sun. A recorder from next week. A thrown-away ring piece hums your name. |
| II. The Echo | It's about you | The gates show you yourself. Saint Brannoc's ward six holds pilots who arrived twice, and one of them escapes in your old paint. A miner and a Free Captain each meet their second self. A hull plate comes back from jumps you haven't made. Ada Wren explains what a gate does, and Concourse sends auditors. |
| III. The Company | Someone knows | A gate inspector traces every gate's carrier signal to Triton, and comes back from its source without having left. Gate insurance has never paid out. The Combine bills for every stored pattern except the forty-one from Triton. The Directorate has orders to destroy the first gate if it wakes. |
| IV. Triton | It's everyone | The Project files say "We are counting." The recorder buoy has the crew's voices, and the first ring's offcuts still count. Nadia has been writing to her sister for sixty years. The Directorate blows up the first gate and it grows back. Your past selves come out of it to meet you. |
| V. The Gap | Choose | Through the Triton Gate is the Lantern, where the kept copies wait, including people you know. The dead buoys point to the Ledger Core, and the oldest copies want it. You meet the you from your very first jump. Then you decide what happens to the ledger. |

## Missions

### Act I: Freight

1. **First Light** (Halden, Verge): Marta won't give freight to a pilot with zero jumps. Ride the Main Lane, take the Verge Gate and come straight back. Verge control sees you arrive twice; Halden control says the ring has to get to know you.
2. **Rations for the Yard** (Low Harbor, Cutter's Yard): ten crates for Dace. The rocks round the Yard ring every time a ship jumps.
3. **Lane Thieves** (escort): fly with Marta's convoy, Patient Margaret, up the Main Lane while Free Captains attack in two waves. Sorrel Vane hails you mid-fight and says you flew this lane yesterday. Marta has your fuel receipt from the bar.
4. **The Inner Ring**: alloy for Concourse at Farrow Relay. Ines Varga logs your hail twice.
5. **More Hails Than Ships** (hold): hold by the Halden Gate for 40 seconds while Ines records the empty ring, then jump. She plays you your own hail.
6. **Harvest Run** (timed, Hearth): twelve coolant to Haymarket inside eight minutes of flying, or the crop spoils and you try again with the north bays. Hollis Penn shows you panel eleven of the Sunfarm, which casts a second shadow toward the sun whenever a ship uses the Halden gate.
7. **Sorrel's Offer** (collect, choice, Brackwater): salvage six canisters from the Leviathan with Sorrel. One holds her flight recorder, dated next week. Give it to her or keep it.
8. **Dace's Ring** (collect): pick up eight thrown-away ring pieces by the Verge Gate. They're warm, worn like old stairs, and one of them hums your callsign and jump count.

### Act II: The Echo

9. **Something in the Gap**: keep jumping until the gates show you something (or 8 jumps pass). Ines sends you to Saint Brannoc.
10. **Frequent Traveller**: coolant for ward six. Dr. Moraine explains the second arrivals. A patient has your name. Ward six opens.
11. **Ward Six**: destroy the escaped copy of you (flies your old ship, paint and loadout). Its recorder matches yours.
12. **Crew of Nine** (hold, choice, escort, Corvane): Rig Seven reports nine crew and the roster has eight. The ninth is Tomas Reyes, left behind when Tomas went home through a gate. Take him home to his wife Mira and the other Tomas, or to Moraine's ward; claim jumpers hit the shuttle on the way.
13. **Weighing Ghosts** (hold, Glasswing): Dr. Okon weighs you at the Hush Gate for 45 seconds. Every ship leaves a gate 0.4 g lighter, and the counting voice comes through her instruments.
14. **Two Sorrels** (fight, tail, Brackwater): a second Sorrel came out of the Brackwater gate and found herself asleep in her own bunk. Drive off her wing, then tail her to Saltmarsh Still without being seen. What the Captains say depends on whether you gave Sorrel her recorder.
15. **Newer Than It Should Be** (hold, Glasswing): Wick the fence sells salvage from Hush, from ships still flying. One plate has your registry. Lumen's lab finds thirty-one more transit scars on it than your ship has.
16. **Eleven Years**: medicine for Ada Wren, who explains what a gate really does, and asks you to fetch her old ship's logs.
17. **The Long Way** (collect, hold, deep Verge): five log cores from Ada's drifting ship, Patience. In eleven years she never jumped, and every gate she passed was counting everyone else. "It's a turnstile."
18. **Company Business**: Mr. Teller from Concourse offers 3,000 cr to stop asking. Take it or refuse; the auditors come either way, and Ines, Director Vey and Hask all remember which you chose.

### Act III: The Company

19. **The Plaque**: Pell the gate inspector traces the carrier signal to Triton, and goes to listen at its source.
20. **Pell's Last Inspection** (hold, Halden): Pell has vanished. Hold inside the Old Lane ring while auditors attack, and hear Pell's voice live on the carrier. Then Pell docks at Farrow, sure he never left.
21. **The Auditor's Core** (collect, fight, Halden): cores from the auditor wrecks outside Cutter's Yard all read 904 jumps. Concourse makes its auditors by running one pilot through the Isolde gate hundreds of times and keeping the spares.
22. **Insurance** (timed collect, defend, Isolde): Ferris Dunmore, a Combine actuary, drifts the claim files out of Vellum Gardens. Gate insurance has never paid out; the first claim, filed by Nadia's sister Livia, was denied because the crew were "in storage".
23. **The Floor With No Button**: Director Vey shows you the gate records department. The claims are the business model. Enforcers outside.
24. **The Concord Mirror** (tail, hold under attack): tail a billing courier to the Combine's array and plant Pell's tap. Forty-one Triton patterns are flagged "do not bill".
25. **Mothball Line** (escort, hold, Aurelian): Commander Ilyas Brandt of the Directorate takes you to the Vigil, the Triton test's support ship. Its crew count flickers between zero and forty, then says forty-one.
26. **The Comms Officer** (deliver, hold, Aurelian): Brandt's grandmother Hester chalked the crew back in on day one, and saw Hask be the forty-first. The Vigil still lists her aboard, and says hello.
27. **Fort Aurelian** (choice): the Directorate's standing order is to destroy the first gate if it wakes. Give Brandt Ines's hail logs for a clear road to Sol, or keep them and go in as a fugitive.
28. **Blockade Run** (timed, fight): race the Combine to the Sol Gate and break the blockade. Brandt's escort joins if you sided with him, and Sorrel's Captains if you gave her the recorder.

### Act IV: Triton

29. **Customs** (Sol): with Brandt's seal you skip the six-hour queue and see his fleet massing at the Triton Gate. As a fugitive you hold in Triton's shadow while a patrol sweeps for you, then slip in.
30. **Sealed for a Hundred Years**: the archive clerk at Meridian Ring and the Triton box. The test log is one page long.
31. **Day One** (hold): a minute beside the recorder buoy above Earth. Forty went through, forty-one came back.
32. **The Foundry** (collect, Mars): the first ring was poured at Tharsis and rang for a week. Its offcuts still orbit Mars, still warm, and together they count to forty-one.
33. **Livia** (collect): Nadia's sister has letters from her, dated decades after the test. Fetch the newest from the empty hulls at the Proteus breakers, and take Livia's reply to the Memorial.
34. **Your Hull** (hold, tail, Sol): the empty hull at the breakers is yours, from thirty-one jumps in the future. Tail the tug that took its recorder to Tharsis. Last entry: "Arriving the Lantern. Lamps lit."
35. **Halvorsen Memorial**: Hask, the forty-first, who posts Nadia's letters.
36. **Forty-One Names** (hold): Hask reads the Memorial wall at the Triton Gate and every name answers. Nadia answers Livia.
37. **The Picket** (defend): the Combine sends warships to protect the first gate, its asset, from the Directorate. Help Brandt's picket hold.
38. **The Directorate's Answer** (choice): Brandt's fleet comes to destroy the gate. Fly cover on his charge, where the gate defends itself with copies of you and you race clear before it blows, or defend the Memorial from his strike group. Either way the charge goes off.
39. **The Ring Grows Back** (hold): the ring reassembles itself in an hour. "You can't blow up a record."
40. **The First Gate**: six of your past selves come out of it in three waves, the oldest last.

### Act V: The Gap

41. **The Lantern**: go through to Hush. Meet the you from your first jump, and Nadia Halvorsen, who heard you read Livia's letter.
42. **The Waiting Room** (choice): copies of Ines, Dace and Pell, each from a jump years ago, each knowing one thing their original doesn't. Pell's copy is the one who went to the Old Lane. Carry one message home.
43. **Lamps** (timed collect, defend): the Lantern's lamps are failing. Fetch spare cells before they go out, then keep the drawn copies off the bar while Nadia relights them. In the dark, copies forget whose they were.
44. **Dead Buoys** (three holds): the buoys blink in forty-one beats. Three bearings cross under the Eye.
45. **The Other Sorrel** (choice): the second Sorrel ended up at the Lantern. Take her home, escorting her past the oldest copies to the Glasswing gate, or let her stay and keep the lamps.
46. **Ward Six, Again** (choice): the copy you shot outside Saint Brannoc woke up here and wants to settle which of you was real. Fight it again (two waves of your old ship) or have a drink and see where it woke.
47. **The Eye** (defend): the first-year pilots come for the Ledger Core. Keep them off it.
48. **Your First Day** (collect): the first-day you rebuilds his ship to see Low Harbor once. The gate won't take it, so he sits in it facing home.
49. **Hask's Chair** (hold): sit by the Core and hear the count as it happens: Marta, Ines, Sorrel, you.
50. **The Ledger**: the choice, with earlier choices remembered.

## Side stories

Three optional stories, each offered as a choice at the end of a main chapter. Turn one down and the story moves on; take it and it plays before the next main chapter.

- **Okon's Scale** (after Weighing Ghosts; hold, timed collect, defend, Glasswing): calibrate on the Institute picket, recover mirror segments the Combine loosened, and hold off its wreckers. The gap weighs about three million tonnes and grows a gram a minute.
- **Marta's Husband** (after The Long Way; deliver, escort, Halden): twenty years ago two Joss Quells came out of a gate. One went home to Marta; the other went to Tam so she would never have to choose. Fly him to see her.
- **Bought and Sold** (after The Concord Mirror; tail, timed collect, Isolde): tail a sealed Combine transport. It dumps its cargo: ward six patients in cold berths, sold at Vellum Gardens to people who lost someone. Moraine closes ward six to the Combine.

## Endings

- **Close the First Gate.** The gap goes quiet and the copies stop. Concourse relights the network within a day, but every system's seep resets to zero and the gates are calm for a while.
- **Open the ledger.** Everyone the gates ever kept comes home at once. Seep goes to maximum everywhere: twins, phantoms and hostile past selves for the rest of the game.
- **Take the count.** You stay with the ledger, and a copy of you flies on. Seep settles at a low, permanent hum.

## Afterwards

Each ending gets three epilogue chapters: friends, a last flight that shows what the ending did to the gates, and a goodbye. The message you carried out of the Lantern is delivered in each.

- **Close**: *What They Kept* (the ring pieces at the Yard have gone cold; a drink with Sorrel), *Quiet Gates* (Ines records the Verge Gate again and the hum is gone; Halden logs you once), *Eleven Years of Stories* (the hail log matches, and Ada tells you the only test anyone has ever passed).
- **Open**: *Full House* (two Pells, three Daces, four Tomases), *Homecoming* (medicine for an overrun Saint Brannoc, then the nearly empty Lantern), *Last Out of the Lantern* (escort the last convoy of copies out of the gap while your angry copies attack; the first-day you finally sees Low Harbor).
- **Stay**: *Somebody Counts* (Ines hears your voice on the carrier; Marta offers freight), *The Count* (Hask has gone; fly past the gate and the you who stayed promises to count you), *The Sea* (Hask and Livia, and the first time he has stopped counting).

## Again

After an ending, the Journal offers **Go through again**. The story restarts from your first jump, but your journal and the anomalies you've seen are kept. People half remember you: Marta thinks she knows you, Ines has had this conversation before, your chart is already in Moraine's desk, the first-day you at the Lantern has company, and Hask has watched you stand there before.

## Between missions

`BEATS` are one-off moments that keep the dread building while you're off doing other things. They include gate control seeing you inbound twice, and a bartender who saw you an hour ago. There are teasers if you reach the Memorial, Hush or the Lantern before the story sends you there. Every landmark on the map also has something to say once you're in Act II or later: the Verge survey beacons are awaiting collection of a ship with your callsign, and the Proteus shipbreakers have a hull with your registry that came out of the Triton Gate empty.

## How it works in code

- `src/sim/campaign.ts`: the missions as data, plus a small state machine. The game reports `dock`, `jump`, `reach` and `kill` events, and gets back notes to show. Progress is saved on the pilot as `pilot.story`; older saves start the campaign from the beginning.
- Objective kinds: `dock`, `deliver` (takes the cargo), `jump` (into a system), `wrong` (wait for a gate anomaly from `seepage.ts`, with a patience limit), `reach` (a point near a station, gate or planet), `destroy` (spawns named ships; `mirror` ones copy an earlier you via `pastSelf`), and `choose`.
- Every place the story names is a real station, gate or system on the map: Acts IV and V play out in Sol (Meridian Ring in Earth orbit, Triton Station and Halvorsen Memorial beside Neptune, the Triton Gate) and in Hush (the Lantern).
- In game: dialogue shows in the station bar, the current objective sits under the system name on the HUD and is added to the nav list (marked ◆), the station has a Journal tab listing everything you've learned, and arrivals start whispering once you reach Act II, more often as `dread()` rises.
- `tests/campaign.test.ts` plays the whole campaign to each ending and checks every place resolves.
