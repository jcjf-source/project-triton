# Campaign: The Ledger

**Spoilers, all of them.** The story data lives in `src/sim/campaign.ts`.

## The truth, in one paragraph

Gates don't move you. They read you, end you, and build a fresh you on the far side. The record of every jump is kept, and the old you isn't deleted: it stays awake in "the gap" behind the first gate ever built, the Project Triton test gate near Neptune. Every gate in the network is a door onto that one gate. The gap is full now, and it leaks. That leak is the seep (`seepage.ts`): ships that look like you, voices counting your jumps, stations that think you've already docked. The Triton crew went through 4,113 times on day one. One of them, Oren Hask, came out to keep count. He's still counting.

## How the horror builds

Each act moves the gates from "odd" to "personal" to "everyone".

| Act | Feeling | What you learn |
|---|---|---|
| I. Freight | Ordinary hauling, small oddities | The inner ring wears out. Farrow logs more hails than ships. Your own hail came out of the gate while you were arriving somewhere else. |
| II. The Echo | It's about you | The gates show you yourself. Saint Brannoc's ward six holds pilots who arrived twice. One of them has your callsign, and it escapes in your old paint. |
| III. The Company | Someone knows | Ada Wren explains what a gate does. Concourse Transit sends auditors after you. A gate inspector traces every gate's carrier signal to Triton. The Project files say "We are counting." |
| IV. Triton | It's everyone | The recorder buoy has the crew's voices. Hask is alive at the test site. Your past selves come out of the Triton Gate to meet you. |
| V. The Gap | Choose | Through the Triton Gate is the Lantern, where the kept copies wait. You meet the you from your very first jump. Then you decide what happens to the ledger. |

## Missions

1. **Rations for the Yard** (Low Harbor, Cutter's Yard): the tutorial run, with Marta Quell and the foreman Dace.
2. **The Inner Ring**: alloy for Concourse at Farrow Relay. Ines Varga logs your hail twice.
3. **More Hails Than Ships**: park near the Halden Gate so Ines can record it, jump, come back. She plays you your own hail.
4. **Something in the Gap**: keep jumping until the gates show you something (or 8 jumps pass). Ines sends you to Saint Brannoc.
5. **Frequent Traveller**: coolant for ward six. Dr. Moraine explains the second arrivals. A patient has your name. Ward six opens.
6. **Ward Six**: destroy the escaped copy of you (flies your old paint and loadout). Its recorder matches yours.
7. **Eleven Years**: medicine for Ada Wren, who explains what a gate really does.
8. **Company Business**: Mr. Teller from Concourse offers a bribe. You refuse. Three Concourse auditors.
9. **The Plaque**: Pell the gate inspector traces the carrier signal. Jump to Sol, bribe the archive clerk at Meridian Ring.
10. **Day One**: the recorder buoy above Earth. Hask's log of the day the crew went through 4,113 times.
11. **Halvorsen Memorial**: Triton Station, then the old test site, where Hask (number 4,113) is waiting.
12. **The First Gate**: fly to the Triton Gate. Four of your past selves come out of it.
13. **The Lantern**: go through. Meet the you from your first jump.
14. **The Ledger**: the choice.

## Endings

- **Close the First Gate.** The gap goes quiet and the copies stop. Concourse relights the network within a day, but every system's seep resets to zero and the gates are calm for a while.
- **Open the ledger.** Everyone the gates ever kept comes home at once. Seep goes to maximum everywhere: twins, phantoms and hostile past selves for the rest of the game.
- **Take the count.** You stay with the ledger, and a copy of you flies on. Seep settles at a low, permanent hum.

## How it works in code

- `src/sim/campaign.ts`: the missions as data, plus a small state machine. The game reports `dock`, `jump`, `reach` and `kill` events, and gets back notes to show. Progress is saved on the pilot as `pilot.story`; older saves start the campaign from the beginning.
- Objective kinds: `dock`, `deliver` (takes the cargo), `jump` (into a system), `wrong` (wait for a gate anomaly from `seepage.ts`, with a patience limit), `reach` (a point near a station, gate or planet), `destroy` (spawns named ships; `mirror` ones copy an earlier you via `pastSelf`), and `choose`.
- Places that aren't on the map yet (Sol's `meridian-ring`, `triton-station`, `halvorsen-memorial`, the `sol-hush` Triton Gate, and Hush's `the-lantern`) fall back to Halden and Verge stand-ins in `STAND_INS`, so the whole campaign is playable today and moves to the real places as soon as those systems exist.
- In game: dialogue shows in the station bar, the current objective sits under the system name on the HUD and is added to the nav list (marked ◆), the station has a Journal tab listing everything you've learned, and arrivals start whispering once you reach Act II.
- `tests/campaign.test.ts` plays the whole campaign to each ending and checks every place resolves.
