/*
 * Smoke test for every gate event in a real browser. Start the dev server first:
 *   npx vite --port 5199
 *   node scripts/smoke-gates.cjs
 * Forces each Wrong through Game.arrive(), steps frames, then checks docking events and echoes.
 * Prints what each event said and any page errors. Uses Playwright and software WebGL, so it is slow.
 */
const { chromium } = require('playwright');
const URL = process.env.TRITON_URL ?? 'http://localhost:5199/';
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 400, height: 240 } });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto(URL, { waitUntil: 'commit' });
  await pg.waitForFunction(() => window.triton && window.triton.world, null, { timeout: 150000 });
  const r = await pg.evaluate(async () => {
    const g = window.triton; g.renderer.setAnimationLoop(null);
    const out = {};
    const step = (n) => { for (let i = 0; i < n; i++) { try { g.frame(0.05); } catch (e) { return e.message; } } return null; };
    g.sound.start();
    g.options.scenes = 'off'; // smoke-docking covers the scenes.
    const st = g.world.def.stations[0];
    g.dock(st, true); g.launch(st);
    g.pilot.cargo = { rations: 3 };
    for (let i = 0; i < 6; i++) g.pilot.jumps.push({ n: i + 1, from: 'halden', to: 'verge', at: i, callsign: g.pilot.callsign || 'Wayward', paint: i % 2 ? '#3366ff' : '#ff0000', ship: 'wren', loadout: { gun: 1, shield: 1, hold: 1 }, hull: 90, cargo: { alloy: 2 } });
    for (const k of Object.keys(g.pilot.seep)) g.pilot.seep[k] = 0.7;
    g.pilot.lastWrong = 3;
    for (const w of ['phantom', 'twin', 'long-transit', 'dock', 'bar', 'counter', 'return', 'hail', 'skew', 'manifest', 'crowd']) {
      try {
        const gate = g.world.def.gates[0];
        g.enterGate(gate);
        g.transit.wrong = w;
        let e = step(5);
        g.arrive();
        e = e || step(40);
        if (w === 'return') { const c = [...g.copies.keys()][0]; if (c) { c.hull = 0; g.killed(c); } }
        out[w] = { err: e, npcs: g.npcs.length, comms: [...document.querySelectorAll('.comms p')].slice(-2).map(x => x.textContent) };
      } catch (e) { out[w] = { err: String(e.stack || e) }; }
    }
    // dock events
    try { g.pilot.armed = ['dock', 'bar']; g.dock(g.world.def.stations[0]); out.dockArmed = [...document.querySelectorAll('.comms p')].slice(-1).map(x => x.textContent); } catch (e) { out.dockArmed = String(e); }
    // echo path
    try { g.launch(g.world.def.stations[0]); g.hud.heard.push({ text: 'Verge system. Jump 3 logged.', at: performance.now() - 120000 }); g.echoT = 0.01; out.echo = step(3); } catch (e) { out.echo = String(e); }
    out.closed = g.pilot.closed;
    return out;
  });
  console.log(JSON.stringify(r, null, 1));
  console.log('ERRORS', JSON.stringify(errs.slice(0, 10)));
  process.exitCode = errs.length || typeof r.dockArmed === 'string' || !!r.echo || Object.values(r).some((v) => v && typeof v === 'object' && v.err) ? 1 : 0;
  await b.close();
})();
