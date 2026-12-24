// Plays the docking and launch scenes through, and checks what they may and may not change on the way.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.env.TRITON_URL ?? 'http://localhost:5199/';

async function check() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    page.setDefaultTimeout(120000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' || /WebGL: INVALID/.test(m.text())) errors.push(m.text()); });
    await page.goto(url + '?quality=low', { waitUntil: 'commit' });
    await page.waitForFunction(() => window.triton?.world);
    await page.evaluate(() => {
      const g = window.triton;
      g.renderer.setAnimationLoop(null);
      // Drawing is covered by the frames taken below. Most steps only need the rules.
      const draw = g.post.draw.bind(g.post);
      let n = 0;
      g.post.draw = scene => { if (++n % 12 === 0) draw(scene); };
      window.docked = 0;
      const docked = g.career.docked.bind(g.career);
      g.career.docked = st => { window.docked++; docked(st); };
      /** Run a scene to its end and report how it went. */
      window.play = () => {
        const seconds = g.cutscene.scene.length, hull = g.player.hull, clamps = [];
        const clamp = g.sound.clamp;
        g.sound.clamp = undock => clamps.push(!!undock);
        let steps = 0, camera = null, jump = 0;
        while (g.cutscene && steps++ < 600) {
          g.frame(1/30);
          if (g.mode === 'flying' || g.cutscene) camera = g.camera.position.clone();
        }
        g.sound.clamp = clamp;
        if (g.mode === 'flying') {
          const from = g.player.body.pos.clone();
          g.frame(1/30);
          jump = g.camera.position.distanceTo(camera) - g.player.body.pos.distanceTo(from);
        }
        return { seconds, clamps, jump, mode: g.mode, hurt: hull - g.player.hull, open: !!g.cutscene, black: +document.querySelector('.curtain').style.opacity };
      };
    });
    await page.fill('#callsign', 'Orbit');
    await page.keyboard.press('Enter');
    await page.click('.supply');

    await page.click('.launch');
    assert.equal(await page.evaluate(() => window.triton.mode), 'cutscene');
    assert(await page.isVisible('.cutscene .skip'));
    const away = await page.evaluate(() => window.play());
    assert.equal(away.mode, 'flying');
    assert.deepEqual(away.clamps, [true]);
    assert(Math.abs(away.jump) < 2, 'The camera jumped ' + away.jump + ' m at the handover');
    assert(await page.isHidden('.cutscene'));

    // Dock through the pilot's own control, a moment after launching.
    await page.keyboard.press('f');
    const during = await page.evaluate(() => {
      const g = window.triton;
      g.player.shield = 20;
      for (let i = 0; i < 30; i++) g.frame(1/30);
      return { mode: g.mode, docked: window.docked, station: !!document.querySelector('.station') };
    });
    assert.deepEqual(during, { mode: 'cutscene', docked: 0, station: false });
    const home = await page.evaluate(() => window.play());
    assert.deepEqual([home.mode, home.clamps, home.hurt, home.black], ['docked', [false], 0, 0]);
    assert.equal(await page.evaluate(() => window.docked), 1);
    assert.equal(await page.innerText('.port h2'), 'Low Harbor');

    // The second visit is shorter, and any of the usual keys skips it.
    await page.click('.launch');
    const again = await page.evaluate(() => window.play());
    assert(again.seconds < away.seconds * .6);
    await page.keyboard.press('f');
    assert(await page.evaluate(() => window.triton.cutscene.scene.length) < home.seconds * .6);
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => { for (let i = 0; i < 10; i++) window.triton.frame(.05); return window.triton.mode; }), 'docked');
    assert.equal(await page.evaluate(() => window.docked), 2);

    // From the cockpit, with the scenes turned off, both are immediate.
    await page.evaluate(() => { window.triton.options.scenes = 'off'; });
    await page.click('.launch');
    assert.equal(await page.evaluate(() => { window.triton.frame(.05); return window.triton.mode; }), 'flying');
    await page.keyboard.press('b');
    await page.evaluate(() => { window.triton.frame(.05); window.triton.options.scenes = 'full'; });
    await page.keyboard.press('f');
    assert(await page.evaluate(() => {
      const g = window.triton;
      g.frame(.05);
      return !g.canopy.frame.visible && g.player.mesh.children.every(o => o.layers.isEnabled(0));
    }), 'The ship should be on screen even when flying from the cockpit');
    assert.equal(await page.evaluate(() => window.play().mode), 'docked');
    assert.equal(await page.evaluate(() => window.triton.renderer.getContext().getError()), 0);
    assert.deepEqual(errors, []);
    console.log('Docking and launch scenes, handover, repeat visits, skipping and cockpit view verified');
  } finally {
    await browser.close();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
