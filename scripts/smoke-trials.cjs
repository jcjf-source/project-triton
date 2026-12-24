/** Test real steering, WebGL, course navigation and pilot isolation on the dev build. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function check() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(120000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const load = async () => {
      await page.goto((process.env.TRITON_URL ?? 'http://localhost:5199/') + '?quality=low', { waitUntil:'commit' });
      await page.waitForFunction(() => window.triton?.world);
      await page.evaluate(() => window.triton.renderer.setAnimationLoop(null));
    };
    const tap = selector => page.locator(selector).tap();
    const action = label => page.locator('.trial-actions').getByRole('button', { name: label }).tap();
    // Leave a docking or launch scene by its own button, then let the fade finish.
    const skip = async () => {
      await page.locator('.cutscene .skip').tap();
      await page.evaluate(() => { for (let i = 0; i < 12 && window.triton.cutscene; i++) window.triton.frame(.05); });
    };
    const render = () => page.evaluate(() => window.triton.frame(.05));
    const save = () => page.evaluate(() => localStorage.getItem('project-triton.pilot'));
    await load();
    await page.fill('#callsign', 'Longbow');
    await tap('form .play');
    const original = await save();
    assert.equal(JSON.parse(original).callsign, 'Longbow');
    await page.evaluate(() => window.triton.toTitle());
    await tap('.trial-link');
    const courses = page.locator('.course-sheet[open] .trial-list button');
    const count = await courses.count();
    assert.equal(count, 5);
    for (let i = 0; i < count; i++) {
      await courses.nth(i).tap();
      await render();
      if (i === 0) {
        for (const [width, height] of [[320,568], [568,320], [390,844], [844,390], [768,1024]]) {
          await page.setViewportSize({ width, height });
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
          const issues = await page.evaluate(() => {
            const selectors = ['.trial-clock','.trial-engine','.helm','.weapons','.touch-tools','.shortcuts'];
            const rects = selectors.map(q => document.querySelector(q).getBoundingClientRect());
            const fail = [];
            for (const [index, a] of rects.entries()) {
              if (a.width < 40 || a.height < 40 || a.left < 0 || a.right > innerWidth || a.top < 0 || a.bottom > innerHeight) fail.push(selectors[index]);
              for (const [j, b] of rects.entries()) {
                if (index < j && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) fail.push([selectors[index], selectors[j]]);
              }
            }
            return fail;
          });
          assert.deepEqual(issues, [], 'Overlapping flight trial controls at ' + width + '×' + height + ' ' + JSON.stringify(issues));
        }
        await page.setViewportSize({ width: 568, height: 320 });
        await render();
        await tap('[data-key="More"]');
        await tap('[data-key="KeyB"]');
        await render();
        assert(await page.evaluate(() => window.triton.cockpit));
        await page.keyboard.down('ArrowLeft');
        await render();
        await page.keyboard.up('ArrowLeft');
        assert(await page.evaluate(() => window.triton.player.body.ang.y > 0));
        await page.keyboard.press('r');
        await render();
        assert.equal(await page.evaluate(() => window.triton.player.body.ang.y), 0);
        for (const key of ['g','j','l','v','f','c']) await page.keyboard.press(key);
        assert(await page.evaluate(() => !window.triton.paused && !window.triton.course && window.triton.player.body.cruise === 'off'));
        await page.evaluate(() => {
          const g = window.triton;
          for (let frame = 0; frame < 95; frame++) g.frameFlight(.05, false);
        });
        await tap('[data-key="KeyP"]');
        const time = await page.evaluate(() => window.triton.trial.run.elapsed);
        assert(time > 0);
        await render();
        assert.equal(await page.evaluate(() => window.triton.trial.run.elapsed), time);
        await action('Resume');
        await page.keyboard.press('r');
        await render();
        assert.equal(await page.evaluate(() => window.triton.trial.run.splits.length), 0);
      }
      const result = await page.evaluate(() => {
        const g = window.triton, run = g.trial.run;
        const curve = x => Math.sign(x) * (.05 + .75 * Math.pow(Math.abs(x)/g.options.sensitivity, .8));
        for (let frame = 0; frame < 1200 && !g.paused; frame++) {
          const steering = g.player.body.steer(run.next.pos, 2);
          g.input.stickX = -curve(steering.yaw);
          g.input.stickY = curve(steering.pitch);
          if (steering.off < .22) g.input.hold(42, 'ShiftLeft');
          else g.input.lift(42);
          if (run.splits.length === run.route.rings.length - 1 && !g.trial.drawnFinish) {
            g.frame(.05);
            g.trial.drawnFinish = true;
          } else g.frameFlight(.05, false);
        }
        g.save(); // Explicitly exercise the career save guard.
        return { done: run.finished, course: run.course.name, time: run.splits.at(-1), count: run.splits.length };
      });
      assert(result.done, 'Failed ' + result.course);
      assert.match(await page.locator('.trial-panel h2').innerText(), /personal best/i);
      assert.match(await page.locator('.trial-medals .won').innerText(), /Gold/);
      await page.keyboard.press('Escape');
      assert(await page.evaluate(() => window.triton.paused));
      assert.equal(await save(), original);
      console.log(result.course, result.count, 'rings in', result.time, 's');
      if (i < count - 1) await action('Courses');
    }
    await action('Retry');
    await render();
    await tap('[data-key="KeyP"]');
    await action('Title');
    assert(await page.evaluate(() => !window.triton.trial && !window.triton.cockpit && !document.querySelector('.trial-hud')));
    await load();
    await tap('.trial-link');
    assert.equal(await page.locator('.trial-best').count(), count);
    await tap('.course-sheet .tool');
    await tap('.saved .play');
    await tap('.launch');
    await skip();
    await render();
    assert(await page.evaluate(() => window.triton.pilot.callsign === 'Longbow' && window.triton.hullDef.id === 'wren'));
    assert(await page.locator('[data-key=Fire]').isVisible());
    assert.deepEqual(errors, []);
    console.log('Trials fit five touch layouts, preserve the campaign and keep records across reloads.');
  } finally {
    await browser.close();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
