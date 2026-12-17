// Render the real Web Audio graph with a simulated frame clock. Requires the Vite dev server.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const url = process.env.TRITON_URL ?? 'http://localhost:5199/';

async function check() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 568 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url + 'sounds.html');
    const jump = page.getByRole('button', { name: 'Play gate jump' });
    const lane = page.getByRole('button', { name: 'Play trade lane' });
    for (const button of [jump, lane]) {
      await button.tap();
      assert(await jump.isDisabled() && await lane.isDisabled());
      await page.getByRole('button', { name: 'Play gate jump', disabled: false }).waitFor({ timeout: 16000 });
      assert(await jump.isEnabled() && await lane.isEnabled());
    }
    assert(await page.locator('#lab').evaluate(lab => lab.scrollWidth <= lab.clientWidth + 1));

    for (const rate of [44100, 48000]) {
      const result = await page.evaluate(async rate => {
        const { Sound } = await import('/src/game/audio.ts');
        const { JUMP_SECONDS } = await import('/src/game/jump-sound.ts');
        const ctx = new OfflineAudioContext(2, 16 * rate, rate);
        const sound = new Sound();
        sound.mix(1, false);
        sound.start(ctx);
        sound.enterGate(.15);
        const at = (t, step) => ctx.suspend(t).then(() => {
          try { step(); } finally { ctx.resume(); }
        });
        const steps = [];
        for (let frame = 1; frame <= JUMP_SECONDS * 20; frame++) {
          const t = frame / 20;
          steps.push(at(t, () => sound.transit(t, JUMP_SECONDS, 0, .15)));
        }
        steps.push(at(JUMP_SECONDS + .01, () => sound.arriveGate()));
        steps.push(at(9, () => { sound.enterLane(); sound.laneFlight(1, 0); }));
        steps.push(at(11, () => sound.laneRing(1)));
        steps.push(at(12, () => { sound.leaveLane(); sound.ambience(0, 0, 0); }));
        steps.push(at(13, () => sound.mix(1, true)));
        steps.push(at(14, () => sound.enterGate(.5)));
        const [buffer] = await Promise.all([ctx.startRendering(), ...steps]);
        const L = buffer.getChannelData(0), R = buffer.getChannelData(1);
        let peak = 0;
        for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
        function meter(start, end) {
          let sum = 0, edge = 0, mono = 0;
          for (let i = Math.floor(start * rate); i < Math.floor(end * rate); i++) {
            sum += L[i] ** 2 + R[i] ** 2;
            mono += ((L[i] + R[i]) / 2) ** 2;
            // A first difference emphasises the old broadband wind and burner roar.
            edge += (L[i] - L[i - 1]) ** 2 + (R[i] - R[i - 1]) ** 2;
          }
          return { rms: Math.sqrt(mono / ((end - start) * rate)), brightness: sum > 0 ? Math.sqrt(edge / sum) : 0 };
        }
        return {
          peak, catch: meter(.08, .2), field: meter(2.6, 3.4), arrival: meter(JUMP_SECONDS + .02, JUMP_SECONDS + .23),
          tail: meter(8.5, 8.9), lane: meter(10.4, 10.95), ring: meter(11.01, 11.16), muted: meter(14, 15.9),
        };
      }, rate);
      console.log(rate + ' Hz, peak ' + result.peak.toFixed(3) + ', gate and lane rendered');
      assert(result.peak > 0 && result.peak < 1, 'Clipped or invalid signal');
      assert(result.field.rms > .02 && result.lane.rms > .01, 'Missing travel bed');
      assert(result.catch.rms > result.field.rms * 1.4 && result.arrival.rms > result.field.rms * 1.4, 'Missing impacts in mono');
      assert(result.ring.rms > result.lane.rms * 1.2, 'Missing lane ring');
      assert(result.field.brightness < .1 && result.lane.brightness < .16, 'Wind masks the drive');
      assert(result.tail.rms < .001 && result.muted.rms < .0001, 'Audio lingered or bypassed mute');
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
