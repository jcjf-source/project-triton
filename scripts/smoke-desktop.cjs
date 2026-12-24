// Mouse and keyboard controls with storage denied and no HDR render targets.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.env.TRITON_URL ?? 'http://localhost:5199/';

async function check() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage({viewport:{width:1120,height:680}});
    page.setDefaultTimeout(120000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' || /WebGL: INVALID/.test(m.text())) errors.push(m.text()); });
    await page.addInitScript(() => {
      const query = WebGL2RenderingContext.prototype.getExtension;
      WebGL2RenderingContext.prototype.getExtension = function(name) {
        return /color_buffer_(half_)?float/i.test(name) ? null : query.call(this,name);
      };
      Object.defineProperty(window,'localStorage',{get() { throw new DOMException('Storage denied','SecurityError'); }});
    });
    await page.goto(url + '?quality=low',{waitUntil:'commit'});
    await page.waitForFunction(() => window.triton?.world);
    await page.evaluate(() => window.triton.renderer.setAnimationLoop(null));
    const render = () => page.evaluate(() => window.triton.frame(.05));
    // Leave a docking or launch scene by its own button, then let the fade finish.
    const skip = async () => {
      await page.locator('.cutscene .skip').click();
      await page.evaluate(() => { for (let i = 0; i < 12 && window.triton.cutscene; i++) window.triton.frame(.05); });
    };
    const key = k => page.keyboard.press(k);
    const click = selector => page.locator(selector).click();
    await page.fill('#callsign','Orbit');
    await key('Enter');
    // Pick up the story at its first delivery, which exercises the market and cargo.
    await page.evaluate(() => {
      const g = window.triton;
      g.pilot.story = { mission: 0, step: 0, stepJumps: 0, kills: 0, flags: [], journal: [], missionId: 'yard-rations' };
      g.dock(g.world.def.stations[0], true);
    });
    await render();
    assert.match(await page.innerText('.receipt'),/Session only/);
    await click('[aria-label="Station menu"]');
    await page.getByText('Photo mode',{exact:true}).click();
    await render();
    await key('ArrowDown');
    await key('Escape');
    await page.waitForFunction(() => !window.triton.photo);
    await click('.supply');
    await click('.launch');
    await skip();
    await render();
    assert(await page.isHidden('.deck'));
    await key('g');
    assert(await page.evaluate(() => window.triton.autopilot));
    await page.mouse.move(740,260);
    await page.mouse.down();
    await page.keyboard.down('w');
    await render();
    await page.mouse.up();
    await page.keyboard.up('w');
    assert(await page.evaluate(() => {
      const g = window.triton;
      return !g.autopilot && g.player.body.ang.length() > 0 && g.gun > 0 && !g.input.firing;
    }));
    await key('b');
    await render();
    assert(await page.evaluate(() => window.triton.canopy.frame.visible));
    await key('l');
    await page.waitForSelector('.local-menu');
    await key('Escape');
    await key('j');
    await page.waitForSelector('.starchart');
    await key('Escape');
    await key('p');
    await page.getByText('Quit to title').click();
    await click('.saved .play');
    await render();
    assert.equal(await page.innerText('.station footer strong'),'Orbit');
    assert.match(await page.innerText('.brief'),/10\/10 aboard/);
    assert.equal(await page.evaluate(() => window.triton.renderer.getContext().getError()),0);
    assert.deepEqual(errors,[]);
    console.log('Desktop controls, manual override, station photo, no HDR and session-only checkpoint verified');
  } finally {
    await browser.close();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
