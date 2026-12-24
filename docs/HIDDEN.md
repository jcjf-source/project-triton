# Hidden systems (spoilers)

Three systems are missing from the star chart. If you want to find them yourself, stop here.

Each hangs off an ordinary system by a gate that nobody lists. The gates copy everyone who uses them, so each hidden system is an answer to that.

| System | Its gate sleeps in | What it is |
|---|---|---|
| Lammas | Halden, about 37 km out, beyond the Old Lane | The people nobody ever copied. They came by sublight ship over ninety-one years, sent one goat through their new gate, and shut it. |
| Undertow | Brackwater, high above the lanes | The copies nobody had room for. Twin suns, twin planets, and a harbour of people who came out of a gate to find themselves already home. The quiet ferry from the Brackwater survey log comes here. |
| Windfall | Glasswing, far behind Parallax | Copies of things that were never alive. The ice has heard so many jumps that it grows the ships. Row nine is all you. |

## Finding one

A gate is *unknown*, then *marked*, then *awake*.

- **Marked** puts a "Faint carrier" in Nav and a **?** on the chart. Any one of these does it:
  - finishing the survey log of the system the gate sleeps in;
  - its shortcut: scanning the Old Lane (Lammas), finishing *Two Sorrels* (Undertow), or taking on and finishing *Okon's Scale* (Windfall);
  - pulsing the scanner within range of it, with no clue at all.
- **Awake** takes a close scan (V within 600 m). The gate then works like any other, for good, and the system joins the chart. The carrier recording sells for 900 to 1,600 cr.

Bar talk at Low Harbor, Rook Hollow and Lumen Station hints at where to start.

## Rules for the code

- Hidden systems are dead ends, so no ordinary route passes through one.
- Job boards, broker tips, the freight wire and story hints use `openSystems()`, so they never give one away. The hidden stations' own boards include local work and jobs elsewhere.
- Each gate is out of scanner range of every lane, station and gate in its host system for a standard scanner.
- Progress lives in the career's `revealed` and `found` lists, so older saves and backups work unchanged.
- `tests/hidden.test.ts` checks all of this. `npm run smoke:hidden` finds and visits all three in a browser.
