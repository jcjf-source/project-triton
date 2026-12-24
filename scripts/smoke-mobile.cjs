/**
 * Run against the local Vite dev server. Real WebGL, pointer capture and touch
 * events. The simulation clock is stepped by the test so a software GPU can
 * reproduce a delivery without rendering every frame of the trip.
 */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

const url = process.env.TRITON_URL ?? 'http://localhost:5199/';
const sizes = [[390,844],[320,568],[568,320],[844,390],[768,1024],[1024,768]];

async function check() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width:390, height:844 } });
    page.setDefaultTimeout(90000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    const load = async () => {
      await page.goto(url + '?quality=low', { waitUntil:'commit' });
      await page.waitForFunction(() => window.triton?.world);
      await page.evaluate(() => { window.triton.renderer.setAnimationLoop(null); });
    };
    const tap = selector => page.locator(selector).first().tap();
    const text = selector => page.locator(selector).innerText();
    const key = code => tap(`[data-key="${code}"]`);
    const tab = id => tap(`[data-tab="${id}"]`);
    // Leave a docking or launch scene by its own button, then let the fade finish.
    const skip = async () => {
      await page.locator('.cutscene .skip').tap();
      await page.evaluate(() => { for (let i = 0; i < 12 && window.triton.cutscene; i++) window.triton.frame(.05); });
    };
    const render = () => page.evaluate(() => window.triton.frame(1/30));
    const step = n => page.evaluate(n => {
      const g = window.triton;
      for (let i=0; i<n; i++) {
        g.time += 1/30;
        g.frameFlight(1/30);
      }
    }, n);
    const layout = async (width,height) => {
      await page.setViewportSize({ width,height });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    };
    const fits = async (selector, size) => {
      const result = await page.locator(selector).evaluate(el => {
        const box = el.getBoundingClientRect();
        return box.x >= -1 && box.y >= -1 && box.right <= innerWidth+1 && box.bottom <= innerHeight+1 &&
          el.scrollWidth <= el.clientWidth + 1;
      });
      assert(result, selector + ' overflow at ' + size);
    };
    await load();
    await page.fill('#callsign','Eclipse');
    await tap('.swatches [title="Verge teal"]');
    await tap('form .play');
    // Pick up the story at its first delivery, which exercises the market and cargo.
    await page.evaluate(() => {
      const g = window.triton;
      g.pilot.story = { mission: 0, step: 0, stepJumps: 0, kills: 0, flags: [], journal: [], missionId: 'yard-rations' };
      g.dock(g.world.def.stations[0], true);
    });
    await render();
    assert.equal(await text('.port h2'),'Low Harbor');
    assert.match(await text('.brief'), /Buy 10 rations/);
    assert.equal(await page.locator('.story .portrait').count(),1);
    assert.equal(await page.locator('.story blockquote p').count(),2);
    assert.equal(await text('.venue h3'),'The Long Way Home');
    assert.equal(await page.evaluate(() => window.triton.pilot.paint),'#2f9c95');

    for (const [width,height] of sizes) {
      await layout(width,height);
      const size = width + 'x' + height;
      await fits('.station',size);
      await fits('.launch',size);
      assert(await page.locator('.station .body').evaluate(el => el.clientHeight > 130), 'Station body too small ' + size);
      // Visit every port service, including the separate 3D hangar renderer.
      for (const id of ['jobs','carto','ship','dealer','journal','map','trade','bar']) {
        await tab(id);
        await fits('.station .body', size + ' ' + id);
      }
    }
    console.log('Station services fit six viewports');
    await layout(390,844);
    await tab('dealer');
    const model = page.locator('.hangar-view');
    await model.focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('.spin').getAttribute('aria-label'), 'Rotate ship');
    await tap('.spin');
    assert.equal(await page.locator('.spin').getAttribute('aria-label'), 'Pause rotation');
    const turntable = await model.boundingBox();
    await page.mouse.move(turntable.x + 60, turntable.y + 50);
    await page.mouse.down();
    await page.mouse.move(turntable.x + 135, turntable.y + 50);
    await page.mouse.up();
    assert.equal(await page.locator('.spin').getAttribute('aria-label'), 'Rotate ship');
    await tab('trade');
    assert.equal(await page.locator('.prices .inventory').count(), 10);
    assert.match(await text('.buy small'), /784 cr/);
    await tap('[aria-label="One more"]');
    await tap('.buy');
    assert.equal(await page.evaluate(() => window.triton.pilot.cargo.rations),2);
    assert.match(await text('.ticket .margin'), /loss/);
    await tap('.sellall');
    await tap('dialog .row button');
    await tab('journal');
    assert.match(await text('.journal'),/2\/10 aboard/);
    await tab('bar');
    await tap('.supply');
    assert.match(await text('.brief'),/10\/10 aboard/);
    await tab('map');
    await page.selectOption('.destination-picker select','hearth');
    await tap('.destination-picker button');
    await tap('.launch');
    await skip();
    await render();
    assert.match(await text('.destination'),/Hearth Gate/);
    await key('KeyJ');
    await tap('.destination-picker button');
    await tap('.back-flight');
    await step(1);
    assert.match(await text('.destination'),/Cutter/);
    assert.match(await text('.orders .objective'),/10 rations → Cutter/);
    console.log('Trade, delivery cargo and plotted gate priority verified');

    const cdp = await page.context().newCDPSession(page);
    const point = async (selector,id,x=.5,y=.5) => {
      const rect = await page.locator(selector).boundingBox();
      assert(rect, 'Missing control ' + selector);
      return { x:rect.x+rect.width*x, y:rect.y+rect.height*y, id };
    };
    const touch = (type,touchPoints = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const stick = await point('.stick',1);
    const boost = await point('[data-key=ShiftLeft]',2);
    const fire = await point('[data-key=Fire]',3);
    await touch('touchStart',[stick,boost,fire]);
    await touch('touchMove',[{...stick,x:stick.x+30,y:stick.y-15},boost,fire]);
    const state = () => page.evaluate(() => {
      const g = window.triton, i = g.input;
      return [i.stickX > .2, i.stickY > .1, i.down('ShiftLeft'), i.firing, g.gun > 0, g.energy < 1];
    });
    await step(4);
    assert.deepEqual(await state(),[true,true,true,true,true,true]);
    await touch('touchCancel');
    assert.deepEqual((await state()).slice(0,4),[false,false,false,false]);
    await touch('touchStart',[await point('.throttle',1,.5,.1)]);
    await step(1);
    await touch('touchEnd');
    assert.equal(await page.evaluate(() => window.triton.player.body.throttle),1);
    await touch('touchStart',[await point('.stick',1,.75,.2),fire]);
    await layout(844,390);
    assert.deepEqual((await state()).slice(0,4),[false,false,false,false]);
    await touch('touchEnd');
    await render();
    await key('KeyR');
    await key('KeyX');
    await key('Pulse');
    await key('KeyT');
    assert.deepEqual(await page.evaluate(() => {
      const g = window.triton;
      return [g.pilot.missiles,g.flares,g.hud.scanAt > 0];
    }),[3,5,true]);
    await key('More');
    await key('KeyB');
    await render();
    assert(await page.evaluate(() => window.triton.canopy.frame.visible));
    assert.equal(await page.locator('[data-key="Pulse"]').isDisabled(), true);
    assert.match(await text('[data-key="Pulse"]'), /5 s/);
    await key('More');
    await key('KeyZ');
    assert(await page.evaluate(() => window.triton.player.body.drift));
    await key('More');
    await key('KeyC');
    assert.equal(await page.evaluate(() => window.triton.player.body.cruise),'charging');
    await key('More');
    const strafe = await point('[data-key=KeyD]',1), roll = await point('[data-key=KeyQ]',2);
    await touch('touchStart',[strafe,roll]);
    assert(await page.evaluate(() => window.triton.input.down('KeyD') && window.triton.input.down('KeyQ')));
    await touch('touchEnd');
    await key('More');
    await key('KeyP');
    await tap('.pause [aria-label="Settings"]');
    const music = page.getByLabel('Music', { exact: true });
    await music.focus();
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.evaluate(() => window.triton.options.music), .4);
    assert.equal(await page.evaluate(() => window.triton.options.volume), .7);
    await tap('dialog input[type=checkbox]');
    await page.getByLabel('Touch stick on the right').check();
    await tap('dialog [aria-label=Close]');
    await tap('.pause .main');
    assert(await page.evaluate(() => window.triton.options.muted && !window.triton.paused));
    const rightStick = await point('.stick',1,.75,.25), leftFire = await point('[data-key=Fire]',2);
    assert(rightStick.x > leftFire.x);
    await touch('touchStart',[rightStick,leftFire]);
    assert(await page.evaluate(() => window.triton.input.stickX > .2 && window.triton.input.firing));
    await touch('touchEnd');
    console.log('Simultaneous steering, guns, boost, touch cancel, rotation, throttle, ordnance, scan, views, drift, cruise, roll, strafe and pause verified');

    await key('KeyL');
    const destinations = page.getByRole('navigation', { name: 'Destinations' });
    await destinations.getByText('Gates').tap();
    assert.equal(await page.locator('.route:visible').count(), 3);
    assert.equal(await page.locator('.route.on:visible').count(), 0);
    await destinations.getByText('Ports').tap();
    assert.equal(await page.locator('.route:visible').count(), 3);
    assert.match(await page.locator('.route.on:visible').innerText(), /via Yard Spur/);
    await tap('.route.on .fly');
    assert(await page.evaluate(() => window.triton.autopilot));
    const trip = await page.evaluate(() => {
      const g = window.triton;
      const lanes = new Set();
      const counts = new Set();
      const ring = g.sound.laneRing;
      let clunks = 0;
      g.sound.laneRing = speed => { clunks++; ring.call(g.sound, speed); };
      for (let i=0; i<3000 && g.autopilot; i++) {
        g.time += 1/30;
        g.frameFlight(1/30);
        if (g.laneRide) {
          lanes.add(g.laneRide.lane.def.id);
          counts.add(document.querySelector('.lane-count').textContent);
        }
      }
      g.sound.laneRing = ring;
      return [[...lanes],g.mode,g.findUse()?.label,g.player.hull,clunks,counts.size];
    });
    // The eight-ring spur has six interior clunks and its own entry and release.
    assert.deepEqual(trip,[['yard-spur'],'flying',"F  Dock at Cutter's Yard",100,6,7]);
    assert(await page.locator('.lane-progress').isHidden());
    await render();
    await key('KeyF');
    await skip();
    assert.equal(await text('.port h2'),"Cutter's Yard");
    assert.match(await text('.station .body'),/Rations for the Yard complete/);
    assert.match(await text('.station .body'),/400 cr/);
    await load();
    assert(await page.evaluate(() => window.triton.options.muted && window.triton.options.swapHelm));
    await tap('.saved .play');
    assert.equal(await text('.port h2'),"Cutter's Yard");
    assert.equal(await text('.station footer strong'),'Eclipse');
    assert.match(await text('.brief'),/trouble on the lanes/);
    console.log('Yard Spur, reward, saved pilot and next mission verified');
    await tab('jobs');
    await page.selectOption('.board-tools select', 'reward');
    const posted = await page.locator('.board .job .pay > span').allTextContents();
    const rewards = posted.map(s => Number(s.replace(/\D/g, '')));
    assert.deepEqual(rewards, [...rewards].sort((a,b) => b-a));
    await tap('.board-tools label');
    for (const meta of await page.locator('.board .meta').allTextContents()) assert.match(meta, /Local/);
    await tap('.board-tools label');
    await page.selectOption('.board-tools select', 'posted');
    await tap('.job .main:enabled');
    await tap('.job-actions [aria-pressed=false]');
    const pinned = await page.evaluate(() => window.triton.pilot.career.tracked);
    assert(pinned);
    await load();
    await tap('.saved .play');
    await tap('.launch');
    await skip();
    await render();
    assert.equal(await page.evaluate(() => {
      const g = window.triton;
      return g.navs[g.nav]?.job;
    }), pinned);
    assert.match(await text('.destination'),/✦/);
    console.log('Contract tracking and launch destination persist across reload');
    const before = await page.evaluate(() => {
      const g = window.triton;
      window.oldSky = g.world.skyTexture;
      const state = [g.player.body.pos.toArray(),g.pilot.career.tracked,g.npcs.length,g.world.solids.length];
      g.renderer.forceContextLoss();
      return state;
    });
    await page.waitForSelector('.restoring');
    await page.evaluate(() => window.triton.renderer.forceContextRestore());
    await page.waitForSelector('.restoring', { state: 'detached' });
    await tap('.pause .main');
    const after = await page.evaluate(() => {
      const g = window.triton;
      const state = [g.player.body.pos.toArray(),g.pilot.career.tracked,g.npcs.length,g.world.solids.length];
      g.frame(1/30);
      g.renderer.getContext().finish();
      return [state, g.world.skyTexture !== window.oldSky, g.renderer.getContext().getError()];
    });
    assert.deepEqual(after,[before,true,0]);
    console.log('WebGL context loss and mid-flight recovery verified');
    await key('KeyP');
    await page.getByRole('button', { name: 'Photo mode' }).tap();
    await render();
    const position = () => page.evaluate(() => window.triton.camera.position.toArray());
    const starting = await position();
    const finger = await point('.pan',1), pinch = await point('.pan',2,.75);
    await touch('touchStart',[finger]);
    await touch('touchMove',[{ ...finger,x: finger.x - 60 }]);
    await touch('touchEnd');
    await render();
    const moved = await position();
    assert.notDeepEqual(moved,starting);
    await touch('touchStart',[finger,pinch]);
    await touch('touchMove',[finger,{ ...pinch,x:pinch.x + 40 }]);
    await touch('touchEnd');
    await render();
    assert.notDeepEqual(await position(),moved);
    await tap('[aria-label="Hide ship"]');
    assert(await page.evaluate(() => !window.triton.player.mesh.visible));
    const download = page.waitForEvent('download');
    await tap('[aria-label="Save PNG"]');
    const file = await download;
    assert.match(file.suggestedFilename(),/Triton-.*\.png$/);
    assert.equal(await file.failure(),null);
    const data = require('node:fs').readFileSync(await file.path());
    assert.equal(data.toString('hex',0,8),'89504e470d0a1a0a');
    assert(data.length > 10000, 'Expected a fully rendered sky');
    await tap('[aria-label="Exit photo mode"]');
    await tap('.pause .main');
    assert(await page.evaluate(() => !window.triton.paused && window.triton.player.mesh.visible));
    console.log('Photo mode drag, pinch, PNG and flight restoration verified');
    // Charge under manual control and fly through the first interior hoop.
    await page.evaluate(() => {
      const g = window.triton, b = g.player.body;
      const lane = g.world.lanes.find(l => l.def.id === 'halden-main');
      b.pos.copy(lane.from).addScaledVector(lane.dir, lane.length / (lane.def.rings - 1) - 750);
      b.face(lane.dir);
      b.throttle = 1;
      b.vel.copy(lane.dir).multiplyScalar(b.stats.speed);
      window.ringSpeeds = [];
      const ring = g.sound.laneRing.bind(g.sound);
      g.sound.laneRing = speed => { window.ringSpeeds.push(speed); ring(speed); };
    });
    await key('More');
    await key('KeyC');
    await step(165);
    const speeds = await page.evaluate(() => window.ringSpeeds);
    assert.equal(speeds.length, 1);
    assert(speeds[0] > .1 && speeds[0] < .2);
    console.log('Single manual crossing and all guided lane clunks verified');
    const signal = await page.evaluate(() => {
      const g = window.triton, b = g.player.body;
      const [id, prop] = [...g.career.props][0];
      b.pos.copy(prop.position);
      b.dropCruise();
      b.vel.setScalar(0);
      b.throttle = 0;
      return id;
    });
    await step(1);
    await key('KeyV');
    await step(10);
    assert.match(await text('.scan-label'), /Scanning/);
    await step(220);
    assert(await page.evaluate(id => {
      const g = window.triton;
      return g.pilot.career.found.includes(id) && !g.career.signals().known.some(site => site.id === id);
    }, signal));
    await key('KeyP');
    await tap('.survey-log summary');
    const report = await text('.survey-log article p');
    assert(report.length > 20);
    assert.equal(await page.locator('.survey-ending').count(), 0);
    await page.evaluate(() => {
      const g = window.triton;
      g.resume();
      g.dock(g.world.def.stations[0]);
    });
    await tab('carto');
    await tap('.survey-sale button');
    assert.equal(await text('.reports article p'), report);
    assert.equal(await page.locator('.survey-sale').count(), 0);
    console.log('Scanner cooldown, discovery, radio log and survey log after data sale verified');
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
