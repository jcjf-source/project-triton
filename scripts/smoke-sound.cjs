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
    const cruise = page.getByRole('button', { name: 'Cruise through rings' });
    for (const button of [jump, lane, cruise]) {
      await button.tap();
      assert(await jump.isDisabled() && await lane.isDisabled() && await cruise.isDisabled());
      await page.getByRole('button', { name: 'Play gate jump', disabled: false }).waitFor({ timeout: 16000 });
      assert(await jump.isEnabled() && await lane.isEnabled() && await cruise.isEnabled());
    }
    await page.getByRole('button', { name: 'Tack Driver, burst' }).tap();
    await page.getByRole('button', { name: 'Missile launch' }).tap();
    await page.getByRole('button', { name: 'Play music' }).tap();
    await page.getByLabel('Star system').selectOption('glasswing');
    await page.getByLabel('Flight situation').selectOption('combat');
    await page.getByRole('button', { name: 'Stop music' }).tap();
    await page.getByRole('button', { name: 'Checkpoint' }).tap();
    await page.getByRole('button', { name: 'Finish line' }).tap();
    await page.getByRole('button', { name: 'Scanner pulse' }).tap();
    await page.getByRole('button', { name: 'Anomaly', exact: true }).tap();
    assert(await page.locator('#lab').evaluate(lab => lab.scrollWidth <= lab.clientWidth + 1));

    for (const rate of [44100, 48000]) {
      const result = await page.evaluate(async rate => {
        const { Sound } = await import('/src/game/audio.ts');
        const { JUMP_SECONDS } = await import('/src/game/jump-sound.ts');
        const { HULLS } = await import('/src/sim/hulls.ts');
        const ctx = new OfflineAudioContext(2, 76 * rate, rate);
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
        steps.push(at(12, () => { sound.leaveLane(); sound.ambience(0, 0); }));
        // Charge, lock, turn and fly through a hoop under our own power.
        // A boost held during spin-up and a close fly-by must not add hiss.
        const flight = { alive: true, throttle: 1, speed: 4.6, cruise: 'on', charge: 1, turn: 1, drift: false, boost: false };
        steps.push(at(13, () => sound.flight({ ...flight, cruise: 'charging', charge: .7, boost: true })));
        steps.push(at(15, () => sound.flight(flight)));
        const zero = { x: 0, y: 0, z: 0 };
        const npc = { id: {}, voice: 'snarl', vel: zero, throttle: 1, boost: true };
        for (const [time, z] of [[17.1, -70], [17.35, 70]]) {
          steps.push(at(time, () => sound.traffic([{ ...npc, pos: { ...zero, z } }], zero, { ...zero, z: -420 })));
        }
        steps.push(at(18, () => sound.traffic([], zero, zero)));
        steps.push(at(19, () => sound.laneRing(.16)));
        steps.push(at(20, () => sound.ambience(0, 0)));

        const weapons = ['tack', 'longnail', 'sawtooth', 'pirate'];
        weapons.forEach((kind, i) => steps.push(at(22 + 1.4 * i, () => sound.fire(kind, { side: -1 }))));
        steps.push(at(28, () => sound.missileLaunch()));
        // Same shot nearby and across the system, including the wet return.
        const ear = { x: 8600, y: 200, z: -2700 };
        steps.push(at(29.7, () => sound.listen(ear, { ...zero, z: -1 }, { ...zero, y: 1 })));
        steps.push(at(30, () => sound.fire('pirate', { at: { ...ear, z: ear.z - 95 } })));
        steps.push(at(31.6, () => sound.fire('pirate', { at: { ...ear, z: ear.z - 2000 } })));
        steps.push(at(33.5, () => {
          const h = HULLS.kestrel;
          sound.setEngine(h.engine);
          sound.flight({ ...flight, cruise: 'off', boost: true, speed: 2 });
          for (let i = 0; i < 8; i++) {
            sound.fire('sawtooth', { pitch: h.gunPitch, side: Math.sign(h.guns[i % h.guns.length][0]), delay: i * h.fireGap });
          }
          sound.missileLaunch();
          sound.boom();
        }));
        steps.push(at(35, () => sound.mix(1, true)));
        steps.push(at(36, () => { sound.enterGate(.5); sound.fire('sawtooth'); sound.missileLaunch(); }));
        steps.push(at(38, () => { sound.arriveGate(); sound.park(0); }));
        steps.push(at(42, () => { sound.mix(1, false); sound.clamp(); }));
        steps.push(at(44, () => sound.clamp(true)));
        steps.push(at(46, () => sound.scanPulse(2)));
        for (let i = 0; i < 24; i++) steps.push(at(48.25 + i / 4, () => {
          if (i === 10) sound.mix(1, false, 0);
          if (i === 20) sound.click('sell');
          sound.score('halden', 'dock');
        }));
        steps.push(at(54.2, () => { sound.mix(1, true, 1); sound.score('hush','combat'); sound.click('buy'); }));
        const run = { ...flight, cruise: 'off', charge: 0, turn: .15, speed: 1 };
        steps.push(at(56, () => {
          sound.mix(1, false, 0);
          sound.setEngine(HULLS.wren.engine);
          sound.flight(run);
        }));
        // A held button must only strike the valve once, even across repeated updates.
        for (let i = 0; i < 24; i++) steps.push(at(57 + i / 8, () => sound.flight({ ...run, speed: 2, boost: true })));
        steps.push(at(60, () => sound.flight(run)));
        steps.push(at(61, () => sound.ambience(0, 0)));
        steps.push(at(62, () => sound.checkpoint('halden', 2, false)));
        steps.push(at(63.5, () => sound.checkpoint('halden', 6, true)));
        const signals = ['derelict', 'cache', 'beacon', 'anomaly', 'wake'];
        signals.forEach((kind, i) => steps.push(at(65 + 2*i, () => sound.discovery(kind, 'glasswing'))));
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
          tail: meter(8.5, 8.9), lane: meter(10.4, 10.95), ring: meter(11.01, 11.16),
          spin: meter(14.3, 14.9), lock: meter(15.05, 15.21), cruise: meter(17.25, 17.95),
          manual: meter(19.01, 19.18), motor: meter(28.18, 28.45), nearby: meter(30.05, 30.4), far: meter(31.65, 32),
          burst: meter(33.9, 34.22), muted: meter(36, 37.95),
          dock: meter(42.16,42.41), launch: meter(44.25,44.48), coast: meter(44.9,45.39),
          pulse: meter(46.11,46.62), music: meter(49,50.5), faded: meter(52.85,53.2),
          sale: meter(53.28,53.55), quiet: meter(54.76,54.95),
          thrust: meter(56.5, 56.99), ignition: meter(57.03, 57.2), burn: meter(58.8, 59.9),
          split: meter(62.02, 62.2), finish: meter(63.55, 63.92),
          signals: signals.map((kind, i) => ({ kind, ...meter(65.02 + 2*i, 65.7 + 2*i) })),
          guns: weapons.map((kind, i) => {
            const t = 22 + 1.4 * i;
            return { kind, attack: meter(t + .015, t + .055), body: meter(t + .065, t + .15), tail: meter(t + .16, t + .26) };
          }),
        };
      }, rate);
      console.log(rate + ' Hz, peak ' + result.peak.toFixed(3) + ', travel and combat rendered');
      assert(result.peak > 0 && result.peak < 1, 'Clipped or invalid signal');
      assert(result.field.rms > .02 && result.lane.rms > .01, 'Missing travel bed');
      assert(result.catch.rms > result.field.rms * 1.4 && result.arrival.rms > result.field.rms * 1.4, 'Missing impacts in mono');
      assert(result.ring.rms > result.lane.rms * 3, 'Missing lane impact');
      assert(result.lock.rms > .1 && result.manual.rms > .1, 'Missing manual cruise impacts');
      assert(result.cruise.rms > .01 && result.spin.rms > .01, 'Silent cruise engine');
      for (const name of ['field', 'spin', 'lane', 'cruise']) {
        assert(result[name].brightness < .08, 'Hiss during ' + name + ': ' + result[name].brightness);
      }
      for (const { kind, attack, body, tail } of result.guns) {
        assert(attack.rms > .09 && body.rms > .05 && body.rms > attack.rms * .24, 'Thin or missing shot: ' + kind);
        assert(tail.rms > .009 && tail.rms < attack.rms, 'Missing decay: ' + kind);
      }
      assert(result.nearby.rms > .04 && result.far.rms < result.nearby.rms * .18, 'Missing spatial falloff');
      assert(result.motor.rms > .05 && result.burst.rms > .095, 'Missing missile motor or rapid fire');
      assert(result.tail.rms < .001 && result.muted.rms < .0001, 'Audio lingered or bypassed mute');
      assert(result.dock.rms > .09 && result.launch.rms > .09, 'Missing docking latch');
      assert(result.pulse.rms > .02 && result.pulse.brightness < .14 && result.coast.brightness < .16, 'Noisy launch or scan');
      assert(result.music.rms > .01 && result.faded.rms < .001 && result.sale.rms > .008, 'Music slider affected the whole mix');
      assert(result.quiet.rms < .0001, 'Panel or music bypassed mute');
      console.log('Boost attack ' + (result.ignition.rms / result.burn.rms).toFixed(1) + '× sustained, checkpoints rendered');
      assert(result.thrust.rms > .01 && result.burn.rms > .025, 'Missing engine weight');
      assert(result.ignition.rms > result.burn.rms * 1.15 && result.burn.brightness < .11, 'Weak ignition or noisy boost');
      assert(result.split.rms > .04 && result.finish.rms > .025, 'Missing trial cues');
      for (const { kind, rms, brightness } of result.signals) {
        assert(rms > .015 && brightness < .2, 'Silent or noisy scan for ' + kind);
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
