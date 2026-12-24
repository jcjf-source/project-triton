// Find each hidden system the way a player does: follow the clue or pulse for the carrier,
// scan the sleeping gate, jump through, dock, and come back. Spoilers.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

async function check() {
  const shots = process.env.TRITON_SHOTS;
  if (shots) await fs.mkdir(shots, {recursive:true});
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
    page.setDefaultTimeout(180000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' || /WebGL: INVALID/.test(m.text())) errors.push(m.text()); });
    const url = process.env.TRITON_URL ?? 'http://localhost:5199/';
    await page.goto(url + '?quality=' + (process.env.QUALITY ?? 'low'), {waitUntil:'commit'});
    await page.waitForFunction(() => window.triton?.world);
    const gates = await page.evaluate(async () => {
      const g = window.triton;
      g.renderer.setAnimationLoop(null);
      g.options.scenes = 'off';
      // Run the game for a while and draw only the last frame. Software WebGL is slow.
      window.run = (n, go = () => true) => {
        const draw = g.post.draw;
        g.post.draw = () => {};
        for (let i = 0; i < n && go(); i++) g.frame(.1);
        g.post.draw = draw;
        g.frame(.01);
      };
      document.querySelector('.title form').requestSubmit();
      const { HIDDEN_GATES } = await import('/src/sim/hidden.ts');
      return HIDDEN_GATES.map(o => o.id);
    });
    const shot = async name => { if (shots) await page.screenshot({path:path.join(shots, name + '.png')}); };
    for (const id of gates) {
      const found = await page.evaluate(async id => {
        const g = window.triton;
        const { hiddenGate } = await import('/src/sim/hidden.ts');
        const { landmarkSurveys, sitesIn } = await import('/src/sim/exploration.ts');
        const { SYSTEMS } = await import('/src/sim/systems.ts');
        const { Vector3 } = await import('/node_modules/.vite/deps/three.js');
        const gate = hiddenGate(id), host = SYSTEMS[gate.host], port = host.stations[0];
        g.enterSystem(gate.host);
        g.dock(port, true);
        g.launch(port);
        const listed = () => g.navs.map(n => n.name);
        const out = { before: listed(), onChart: g.chartOptions().systems.some(s => s.id === gate.to) };
        const put = (pos, look) => {
          const b = g.player.body;
          b.pos.set(...pos);
          b.vel.set(0, 0, 0);
          b.throttle = 0;
          b.face(look.clone().sub(b.pos));
          g.camQuat.copy(b.quat);
        };
        const at = new Vector3(...gate.pos), inward = new Vector3(...port.pos).sub(at).normalize();
        // The first is found by its landmark, the second by pulse alone, the third by finishing the survey.
        const scan = () => { g.key('KeyV'); run(70, () => { g.player.body.vel.set(0, 0, 0); return g.career.scan; }); };
        if (id === 'halden-lammas') {
          const s = landmarkSurveys(host)[0];
          put([s.pos[0], s.pos[1] + 900, s.pos[2]], new Vector3(...s.pos));
          scan();
        } else if (id === 'glasswing-windfall') {
          for (const s of sitesIn(host)) { put([s.pos[0], s.pos[1] + 300, s.pos[2]], new Vector3(...s.pos)); scan(); }
        } else {
          put(at.clone().addScaledVector(inward, 9000).toArray(), at);
          g.key('KeyV');
        }
        g.frame(.05);
        out.marked = listed();
        put(at.clone().addScaledVector(inward, 580).toArray(), at);
        run(25, () => g.player.body.vel.set(0, 0, 0));
        out.asleep = g.findUse()?.label ?? null;
        g.key('KeyV');
        return out;
      }, id);
      const to = id.split('-')[1];
      assert(!found.before.some(n => /Faint carrier|Lammas|Undertow|Windfall/.test(n)), id + ' was listed too early');
      assert(!found.onChart, to + ' was charted too early');
      assert(found.marked.includes('Faint carrier'), id + ' was not marked');
      assert.equal(found.asleep, null, 'A sleeping gate offered a jump');
      await shot(to + '-1-asleep');
      const woken = await page.evaluate(async () => {
        const g = window.triton;
        run(120, () => g.player.body.vel.set(0, 0, 0));
        return { nav: g.navs[g.nav].name, use: g.findUse()?.label ?? '', onChart: g.chartOptions().systems.map(s => s.id), text: document.querySelector('#ui').textContent };
      });
      assert.match(woken.nav, new RegExp(to, 'i'));
      assert(woken.use.startsWith('F  '), 'No jump offered at ' + id);
      assert(woken.onChart.includes(to));
      await shot(to + '-2-awake');
      const there = await page.evaluate(async () => {
        const g = window.triton;
        g.findUse().go();
        run(350, () => g.mode === 'transit');
        const { pumpBakes } = await import('/src/game/render/planet.ts');
        for (let i = 0; i < 400 && pumpBakes(g.renderer, 500000); i++);
        run(15);
        return { system: g.world.def.id, mode: g.mode, gates: [...g.gateNavs.values()].map(x => x.id) };
      });
      assert.equal(there.system, to);
      assert.equal(there.mode, 'flying');
      assert.equal(there.gates.length, 1);
      await shot(to + '-3-arrival');
      const back = await page.evaluate(async () => {
        const g = window.triton;
        const docked = [];
        // Leave each port through its hangar, scene and all.
        g.options.scenes = 'full';
        for (const st of g.world.def.stations) { g.dock(st, true); docked.push(g.mode); g.launch(st); run(120, () => g.cutscene); docked.push(g.mode); }
        g.options.scenes = 'off';
        g.enterGate([...g.gateNavs.values()][0]);
        run(350, () => g.mode === 'transit');
        return { docked, system: g.world.def.id, gates: [...g.gateNavs.values()].map(x => x.id), mode: g.mode };
      });
      assert(back.docked.every((m, i) => m === (i % 2 ? 'flying' : 'docked')), back.docked.join());
      assert.equal(back.system, id.split('-')[0]);
      assert(back.gates.includes(id), 'The gate went back to sleep');
      assert.deepEqual(errors, []);
      console.log('Found, visited and left ' + to);
    }
  } finally {
    await browser.close();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
