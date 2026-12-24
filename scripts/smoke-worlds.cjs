// Exercise each star system from the dev build, including planet map baking,
// ship changes, shadows, traffic and a return trip to the first system.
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
    const page = await browser.newPage({ viewport: { width: 768, height: 432 } });
    page.setDefaultTimeout(120000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' || /WebGL: INVALID/.test(m.text())) errors.push(m.text()); });
    const url = process.env.TRITON_URL ?? 'http://localhost:5199/';
    await page.goto(url + '?quality=' + (process.env.QUALITY ?? 'low'), {waitUntil:'commit'});
    await page.waitForFunction(() => window.triton?.world);
    const systems = await page.evaluate(async () => {
      const g = window.triton;
      g.renderer.setAnimationLoop(null);
      document.querySelector('.title form').requestSubmit();
      document.querySelector('#ui').style.visibility = 'hidden';
      const {SYSTEMS} = await import('/src/sim/systems.ts');
      return Object.keys(SYSTEMS);
    });
    const stats = [];
    for (const [index,id] of [...systems,systems[0]].entries()) {
      const row = await page.evaluate(async ([index,id]) => {
        const g = window.triton;
        const { SHIP_IDS } = await import('/src/sim/hulls.ts');
        g.pilot.ship = SHIP_IDS[index % SHIP_IDS.length];
        g.enterSystem(id);
        const port = g.world.def.stations[0];
        g.dock(port,true);
        g.options.scenes = 'off'; // smoke-docking covers the scenes.
        g.launch(port);
        g.frame(.04);
        const { pumpBakes } = await import('/src/game/render/planet.ts');
        for (let i = 0; i < 200 && pumpBakes(g.renderer, 500000); i++) {
          if (i === 199) throw Error('Stalled planet bake');
        }
        const gl = g.renderer.getContext();
        const info = g.renderer.info;
        info.autoReset = false;
        info.reset();
        g.frame(.04);
        gl.finish();
        const pixel = new Uint8Array(4);
        gl.readPixels(65,83,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        return { system:id, ship:g.hullDef.id, traffic:g.npcs.length, calls:info.render.calls,
          triangles:info.render.triangles, textures:info.memory.textures, geometries:info.memory.geometries,
          lit:pixel[0]+pixel[1]+pixel[2]>0, error:gl.getError() };
      }, [index,id]);
      stats.push(row);
      if (shots) await page.screenshot({path:path.join(shots, id + '.png')});
      console.log(JSON.stringify(row));
      assert.equal(row.error,0);
      assert(row.lit, 'Black screen at ' + id);
      assert.deepEqual(errors,[]);
    }
    assert.equal(new Set(stats.map(s => s.ship)).size, 5);
    console.log('Rendered all ' + systems.length + ' systems, all hulls and a return to ' + systems[0]);
  } finally {
    await browser.close();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
