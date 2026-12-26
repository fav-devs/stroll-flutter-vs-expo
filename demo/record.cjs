// Records a scripted tour of a web build, frame by frame against a virtual clock,
// so the video shows true 60 fps motion however slow the recording machine is.
//   node demo/record.cjs <url> <out.mp4> [dpr] [every]
// Needs playwright (with Chromium) and ffmpeg.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const [, , url, out, dpr = '2', every = '1'] = process.argv;
const STEP = 16; // ms per frame: the clock's own animation-frame interval

// [seconds to wait first, action, ...args]
const TOUR = [
  [0.7, 'drag', 250, 470, 150, 400, 0.5], [1.0, 'tap', 157, 815],
  [1.7, 'drag', 300, 520, 90, 520, 0.4], [1.1, 'tap', 157, 815], [1.0, 'tap', 133, 157], [1.5, 'tap', 56, 157],
  [1.5, 'drag', 201, 640, 201, 200, 0.45], [1.3, 'tap', 312, 335], [1.2, 'tap', 307, 151],
  [1.2, 'drag', 90, 300, 320, 470, 1.6], [0.9, 'tap', 201, 570], [1.3, 'tap', 307, 151],
  [1.3, 'tap', 201, 745], [2.6, 'tap', 201, 724], [1.4, 'tap', 201, 811], [0.8, 'tap', 201, 811],
  [2.4, 'tap', 180, 808], [3.4, 'type', 'Bring the food?'], [0.3, 'key', 'Enter'],
  [6.6, 'tap', 110, 330], [1.4, 'tap', 360, 151], [1.1, 'tap', 333, 815],
  [2.4, 'tap', 131, 372], [1.3, 'tap', 199, 300], [1.2, 'tap', 69, 815], [2.0, 'end'],
];

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: +dpr });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window), bitmap = window.createImageBitmap.bind(window);
    let busy = 0;
    window.createImageBitmap = (...a) => { busy++; return bitmap(...a).finally(() => busy--); };
    // resolves once the browser has really painted what the last step drew
    window.__painted = async () => { let calm = 0; while (calm < 2) { await new Promise(raf); calm = busy ? 0 : calm + 1; } };
    Object.defineProperty(Event.prototype, 'timeStamp', { get: () => performance.now() }); // flings use virtual time too
  });
  await page.clock.install();
  await page.goto(url);
  await page.waitForFunction(() => document.querySelector('flt-glass-pane,flutter-view,#root *,#app *'));
  await page.waitForTimeout(5000);
  await page.evaluate(() => {
    const d = document.createElement('div'); d.id = '__finger';
    d.style.cssText = 'position:fixed;left:-17px;top:-17px;width:34px;height:34px;border-radius:50%;background:#1118;border:2px solid #fffb;z-index:2147483647;pointer-events:none;opacity:0';
    document.body.append(d);
  });
  await page.clock.pauseAt(Date.now() + 2000);

  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(1000 / STEP / +every), '-c:v', 'mjpeg', '-i', '-', '-r', String(60 / +every), '-vf', 'crop=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  ff.on('close', (code) => { if (code) { console.error('ffmpeg failed'); process.exit(1); } });
  let n = 0;
  const frame = async () => {
    await page.clock.runFor(STEP);
    if (n++ % +every) return;
    await page.evaluate(() => window.__painted());
    // (a raw CDP capture would reset the page to 1x)
    const shot = await page.screenshot({ type: 'jpeg', quality: 93 });
    if (!ff.stdin.write(shot)) await new Promise((r) => ff.stdin.once('drain', r));
  };
  const finger = (x, y, o) => page.evaluate(([x, y, o]) => { const s = document.getElementById('__finger').style; s.transform = `translate(${x}px,${y}px) scale(${1.25 - 0.25 * o})`; s.opacity = o; }, [x, y, o]);
  const wait = async (s) => { for (let i = 0; i < (s * 1000) / STEP; i++) await frame(); };
  const arrive = async (x, y) => { await page.mouse.move(x, y); for (let i = 1; i <= 6; i++) { await finger(x, y, i / 6); await frame(); } };
  const leave = async (x, y) => { for (let i = 5; i >= 0; i--) { await finger(x, y, i / 6); await frame(); } };

  for (const [before, what, a, b, c, d, secs] of TOUR) {
    await wait(before);
    if (what === 'tap') { await arrive(a, b); await page.mouse.down(); for (let i = 0; i < 4; i++) await frame(); await page.mouse.up(); await leave(a, b); }
    if (what === 'drag') {
      await arrive(a, b); await page.mouse.down();
      const steps = Math.round((secs * 1000) / STEP);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, e = 1 - (1 - t) ** 1.6, x = a + (c - a) * e, y = b + (d - b) * e;
        await page.mouse.move(x, y); await finger(x, y, 1); await frame();
      }
      await page.mouse.up(); await leave(c, d);
    }
    if (what === 'type') for (const ch of a) { await page.keyboard.type(ch); for (let i = 0; i < 5; i++) await frame(); }
    if (what === 'key') await page.keyboard.press(a);
  }
  ff.stdin.end(); await new Promise((r) => ff.on('close', r));
  console.log(out, n, 'frames'); await browser.close();
})();
