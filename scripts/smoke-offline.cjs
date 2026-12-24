// Run against "npm run build" followed by "npm run preview -- --port 5198".
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.env.TRITON_URL ?? 'http://localhost:5198/project-triton/';

async function check() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: {width: 375, height: 667} });
    page.setDefaultTimeout(120000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(url, { waitUntil: 'commit' });
    await page.waitForFunction(() => document.documentElement.dataset.offline === 'ready' && navigator.serviceWorker.controller);
    const info = await page.evaluate(async () => {
      const manifestURL = document.querySelector('link[rel=manifest]').href;
      const manifest = await (await fetch(manifestURL)).json();
      const icons = await Promise.all(manifest.icons.map(async icon => {
        const image = new Image();
        image.src = new URL(icon.src, manifestURL);
        await image.decode();
        return image.width;
      }));
      const sw = await navigator.serviceWorker.ready;
      const assets = (await (await caches.open((await caches.keys()).find(k => k.startsWith('triton:')))).keys()).map(r => r.url);
      return { scope: sw.scope, start: new URL(manifest.start_url, manifestURL).href, icons, assets, dev: !!window.triton };
    });
    assert.equal(info.scope,url);
    assert.equal(info.start,url);
    assert.equal(info.dev,false);
    assert.deepEqual(info.icons,[192,512,512]);
    assert(info.assets.every(key => key.startsWith(url)));
    assert(info.assets.includes(url + 'index.html') && info.assets.includes(url + 'sounds.html'));
    console.log('App manifest, icons and worker scope verified. ' + info.assets.length + ' local assets ready');
    await page.context().setOffline(true);
    // Start from a fresh navigation with no network and a new quality setting.
    await page.goto('about:blank');
    const result = await page.goto(url + '?quality=low', { waitUntil: 'commit' });
    assert(result.fromServiceWorker());
    const sheets = info.assets.filter(asset => asset.endsWith('.webp'));
    for (const name of ['harbors', 'frontier', 'deep-space', 'contacts', 'inventory', 'surveys']) {
      assert(sheets.some(asset => asset.includes('/' + name + '-')), 'Missing offline art for ' + name);
    }
    await page.evaluate(async sheets => {
      for (const src of sheets) {
        const image = new Image();
        image.src = src;
        await image.decode();
      }
    }, sheets);
    await page.tap('.trial-link');
    await page.locator('.trial-list button').first().tap();
    await page.waitForSelector('.trial-clock');
    await page.tap('[data-key=KeyP]');
    await page.locator('.trial-actions').getByRole('button', { name: 'Title' }).tap();
    console.log('Offline art decoded and flight trials opened without a career');
    await page.fill('#callsign','Offline');
    await page.tap('form .play');
    // Pick up the story at its first delivery, which exercises the market and cargo.
    await page.evaluate(() => {
      const pilot = JSON.parse(localStorage.getItem('project-triton.pilot'));
      pilot.story = { mission: 0, step: 0, stepJumps: 0, kills: 0, flags: [], journal: [], missionId: 'yard-rations' };
      localStorage.setItem('project-triton.pilot', JSON.stringify(pilot));
    });
    await page.reload({ waitUntil: 'commit' });
    await page.tap('.saved .play');
    await page.tap('[data-tab=carto]');
    await page.waitForSelector('.survey-art');
    await page.tap('[data-tab=bar]');
    await page.tap('.supply');
    await page.tap('.launch');
    await page.tap('.cutscene .skip');
    await page.tap('[data-key=KeyP]');
    await page.waitForSelector('.pause');
    await page.reload({ waitUntil: 'commit' });
    await page.tap('button[aria-label="Pilot files"]');
    const downloading = page.waitForEvent('download');
    await page.getByText('Download pilot backup').tap();
    const backup = await (await downloading).path();
    const file = page.locator('input[type=file]');
    await file.setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"version":1}')});
    await page.getByText(/Could not open/).waitFor();
    assert.equal(await page.locator('.pilot-info .main').count(),0);
    await file.setInputFiles(backup);
    await page.getByText('Replace pilot and continue').waitFor();
    await page.tap('dialog [aria-label=Close]');
    await page.tap('.saved .play');
    assert.equal(await page.innerText('.station footer strong'),'Offline');
    assert.match(await page.innerText('.brief'),/10\/10 aboard/);
    assert.deepEqual(errors,[]);
    console.log('Offline startup, trade, launch, pause, reload and saved cargo verified');
    // Emulate a fresh installation with no pilot in this isolated browser.
    await page.evaluate(() => localStorage.removeItem('project-triton.pilot'));
    await page.reload({ waitUntil: 'commit' });
    await page.tap('button[aria-label="Pilot files"]');
    await file.setInputFiles(backup);
    await page.getByText('Restore pilot and continue').tap();
    assert.equal(await page.innerText('.station footer strong'),'Offline');
    assert.match(await page.innerText('.brief'),/10\/10 aboard/);
    assert.deepEqual(errors,[]);
    console.log('Pilot export, malformed file, replacement cancellation and fresh install import verified');
    const lab = await page.goto(url + 'sounds.html');
    assert(lab.fromServiceWorker());
    await page.getByRole('button', { name: 'Play gate jump' }).tap();
    assert(await page.getByRole('button', { name: 'Play trade lane' }).isDisabled());
    await page.getByRole('button', { name: 'Play gate jump', disabled: false }).waitFor({ timeout: 16000 });
    await page.getByRole('button', { name: 'Sawtooth Cannon, burst' }).tap();
    await page.getByRole('button', { name: 'Cruise through rings' }).tap();
    assert(await page.getByRole('button', { name: 'Play trade lane' }).isDisabled());
    await page.getByRole('button', { name: 'Cruise through rings', disabled: false }).waitFor({ timeout: 16000 });
    assert.deepEqual(errors, []);
    console.log('Offline Sound Lab jump, burst and cruise completed');
  } finally {
    await browser.close();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
