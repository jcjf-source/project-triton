# The gates (spoilers)

Nothing is broken. The gates are meant to be wrong, and to get worse the more you use them. This is the slow-building horror under the trading game. If you want to play it fresh, stop here.

## What the repo establishes

- **Every jump is a copy.** A gate takes a full snapshot of the ship on the way through (`JumpRecord`: callsign, paint, loadout, hull, cargo, time) and keeps every one, forever (`Pilot.jumps`). The player is the latest copy. The earlier ones are not gone.
- **The wound widens.** Each jump adds seepage to both the origin and destination systems, and a little to every system you have ever been to (`Pilot.seep`, 0 to 1, never heals on its own). Seepage drives how often things go wrong there, how far the lens distorts (`Lens.wrong`), and how loud the low drone gets.
- **It starts calm.** Nothing happens until jump `firstWrong` (5 to 10, per pilot). The first event is always a mild one. After that there are always at least two quiet jumps between events, and the chance rises with the destination's seepage.
- **The lore points at the same thing.** Bar talk at the stations: the gate company constantly replacing an inner ring "nothing touches", the relay logging more hails than ships, a sublight pilot who took eleven years rather than a gate, a hospital that only admits frequent travellers, and the first gate test at Neptune: *Project Triton*, all hands lost.

## How it shows up

`afterJump()` in `src/sim/seepage.ts` picks at most one event per jump. `Game.arrive()` and `Game.dock()` play it.

| Event | Unlocks | What the player sees |
|---|---|---|
| `twin` | from the first event | A ship in one of your old paint jobs flies past you, toward the gate you just left, and is not there any more. At dread 3 it is a queue of four. |
| `counter` | from the first event | The jump counter on the HUD ticks up on its own for a few seconds, then settles back. |
| `dock` | from the first event | Next docking, the tower already has you in a bay, or cleared you ten minutes ago, or asks your passenger to stop transmitting. |
| `bar` | after the first event | Next docking, a bar line that should not exist: you left something here last time; someone on the open channel counting your jumps. |
| `phantom` | after the first event | An invisible contact with your callsign holds station 1.4 km behind you. Turn and close on it and it is gone. |
| `long-transit` | after the first event | The tunnel slows, goes grey and quiet, and something knocks on the hull. |
| `hail` | destination seepage > 0.15 | An earlier jump calls in on comms as if it just arrived: its jump number, hull and cargo. Later: it can see your lights and asks why you went on without it. |
| `skew` | destination seepage > 0.15 | The arrival beacon corrects your clock. The gap grows with the seepage: seconds, then minutes, hours, days, years. |
| `manifest` | destination seepage > 0.2 | A cargo scan finds one crate you never bought, sealed by an earlier jump. It is added to the hold if there is room. |
| `crowd` | destination seepage > 0.5 (dread 3) | The scanner fills with 4 to 14 still contacts spread ahead of the gate, every one reading your callsign. They are gone before you reach them. A broken voice on the open channel. The crowd grows with your jump count. |
| `return` | destination seepage > 0.3 | An earlier you, in its old paint and loadout, comes out of the gate behind you and attacks. No bounty. |

### At the stations and the gate's mouth

- **Dock log.** From dread 2 the bar talk sometimes includes the station's docking log: your callsign in a bay at times that match your own jumps, when you were somewhere else entirely. At dread 3 the last entry has not happened yet ("bay 7, in 4 min").
- **Gate prompt.** From dread 2 the `F` prompt at a gate sometimes says more than it should: "(1 waiting)", "(occupancy: 23)", "(pattern on file)". At dread 3 it might just say "Go back in". It stays the same until your next jump, so it does not flicker while you decide.

### Fighting back

A returned copy announces itself on comms as it comes out ("That is my ship."). At dread 3 they come through in pairs. Destroying one **closes** its jump (`Pilot.closed`): that copy never comes back, the wound in that system narrows by 0.04, and whatever the copy was carrying on its jump is still sealed in the wreck, so as much as fits goes into your hold. At dread 3 the gate log tells you how many jumps are still open. If every copy is closed, something else still answers to their numbers.

This is the one way the player can push the seepage back without the campaign ending, and it pays.

### The gates themselves

The system's seepage is fed to every gate in it (`World.gateSeep`) and to the transit tunnel:

- **Gate swirl** shifts from clean blue to a bruised red, slows, hitches and starts turning back on itself. Past about 0.3, dark shapes press against the membrane from the far side.
- **Inner ring** fades from ice blue to raw orange and sags dimmer now and then, deeper as it worsens.
- **Tunnel** bruises the same way and sags now and then. A ship-shaped hole hangs in the light ahead of you whenever a copy is about to come through (`twin`, `return`, `phantom`, `long-transit`), and flickers in now and then once seepage passes 0.35.

### Between gates

From dread 2 the gates reach you in open space too, every few minutes (more often at dread 3):

- **Echoes.** A comms line you heard at least a minute ago comes round again, dim and italic, under a faint ghost voice. At dread 3 it is sometimes bent: it logs a jump one higher than you have made, or it is addressed to "the other" you.
- **Blips.** A contact with your callsign appears on the scanner 3 to 4 km behind you for a few seconds, then is gone.

### Safe to look at

Nothing in the gates flashes. Every dim, sag and glimpse is slow and smooth, with well under three swings a second (`src/game/comfort.ts`, checked by `tests/comfort.test.ts`). If the player's system has "reduce motion" turned on, the ring and tunnel sags stop entirely. The horror stays in the colours, sounds and words. Keep new effects to the same rule.

### What you hear

- **Jump drive.** A steel latch closes, the coils wind up and the drive fires. The tunnel pulses against the gate's low fifth. As the exit opens, the pulse accelerates and cuts out just before the arrival strike. During long transits the drive falls silent to leave room for the knocks.
- **Gate hum.** Every gate sings a low clean fifth as you approach (within 3.5 km). As its system's seepage rises the upper note sours into a slow beat, and a breathy whisper swells and fades under it. You hear it inside the tunnel too, loudest in the long quiet transits.
- **Ghost voice.** Hails and crowds come with a broken-up voice on the open channel: formant-ish noise bursts in a narrow radio band, with dropouts. Never words.

### Pacing

Measured on the real gate map over 150 pilots (locked by a test in `tests/sim.test.ts`):

| Play style | First event | Dread 2 (median) | Dread 3 (median) |
|---|---|---|---|
| Trader: mostly back and forth on one route | jump 5 to 10 | about jump 16 | about jump 39 |
| Roamer: any gate, every time | jump 5 to 10 | about jump 21 | about jump 51 |

Roughly one jump in six has an event early on, rising to one in four later. Tune with `SEEP_BASE`, `SEEP_SPREAD` and `SEEP_NETWORK` in `seepage.ts`.

To check every event end to end in a browser, run the dev server on port 5199 and `node scripts/smoke-gates.cjs`.

### Dread stages

`dread(p)` summarises how far gone things are, from the worst seepage anywhere. It only rises, unless you destroy returned copies (see below) or the campaign ends it.

| Stage | When | Effect today |
|---|---|---|
| 0 | before the first event | nothing |
| 1 | first event seen | base tower and bar lines |
| 2 | worst seepage ≥ 0.2 | tower says your transponder answers twice; a bartender passes on a message from "you"; gate techs clean the inner ring |
| 3 | worst seepage ≥ 0.45 | tower says you undocked an hour ago and never came back; the stool beside you is warm; hails turn personal |

## API for other systems (campaign, missions)

All in `src/sim/seepage.ts`, all deterministic from the pilot's own `rng`:

- `afterJump(p, rec): Wrong | null`: call once after `recordJump`. Listen for the result to trigger story beats.
- `dread(p): 0 | 1 | 2 | 3`: escalation stage, for gating campaign chapters or dialogue.
- `seepOf(p, systemId)`: seepage of one system.
- `pastSelf(p)`: an earlier `JumpRecord`, preferring one that looked different from today.
- `takeArmed(p, 'dock' | 'bar')`: consumes an event that waits for the next docking.
- Line builders: `wrongClearance`, `wrongRumor`, `hailLine`, `skewLine`.
- `echoGap(p)`, `echoLine(p, heard)`: pacing and wording for echoes between gates.
- `crowdSize(p)`, `crowdLine(p, n)`: the `crowd` event.
- `returnLine(p, was)`, `closeCopy(p, n, system)`: a returned copy's taunt, and what happens when you destroy it.
- `dockLog(p)`, `gatePrompt(p, gateId, destination)`: station log entry and gate prompt text.
- `strayCargo(p)`: plays the `manifest` event (may add one unit of cargo) and returns the scan line.

Pilot fields used: `jumps`, `seep`, `firstWrong`, `lastWrong`, `armed`, `rng`, `closed` (optional). Keep them stable; they are in players' saves.

If the campaign wants to end or cure the seepage, do it with a story flag in the campaign layer (for example after the Triton relay shutdown) rather than removing anything here.

## Ideas not built yet

- At dread 3, a `return` copy that docks at a station before you and spends your credits.
