// shots.mjs — the two pictures of an ant that is busy: followed in the tank, then its brain from inside. The walkthrough
// (scripts/walk.mjs) takes the rest. Chrome, headless, the built page served on 127.0.0.1.   node scripts/shots.mjs
import { openChrome, serve } from './chrome.mjs';
const srv = await serve(process.cwd()), b = await openChrome({ width: 1600, height: 900 });
try {
  const p = await b.page(`${srv.url}/index.html`);
  await p.eval('window.__colony.ready', 120000); await p.key('Space', ' '); await p.sleep(600);
  await p.eval('(async () => { const G = window.__colony.G; G.speed = 8; const t0 = performance.now(); while (G.backend.frame < 2400 && performance.now() - t0 < 200000) await new Promise((r) => setTimeout(r, 300)); G.speed = 1; })()', 300000);
  // an ant carrying grain home, the one farthest out: its mushroom bodies are busy
  let who = -1;
  for (let tries = 0; tries < 80 && who < 0; tries++) { who = await p.eval('(async () => { const G = window.__colony.G, a = await G.backend.bodies(); let best = -1, far = 0; for (let i = 0; i < G.own.N; i++) if (a[i * 80 + 3] === 1 && !(a[i * 80 + 7] > 0)) { const d = Math.hypot(a[i * 80] - G.world.nest[0].x, a[i * 80 + 1] - G.world.nest[0].y); if (d > far) { far = d; best = i; } } if (best >= 0) { G.follow = best; G.following = true; G.picked = true; G.cam.tz = 26; } return best; })()'); if (who < 0) await p.sleep(500); }
  if (who < 0) throw new Error('no ant was carrying grain');
  await p.sleep(1500); await p.shot('docs/shots/04-follow.png');
  await p.key('KeyB', 'b'); await p.sleep(3400); await p.eval('window.__colony.G.orbit.yaw = 0.95'); await p.sleep(300);
  await p.shot('docs/shots/05-brain.png');
  console.log(`ant #${who}: docs/shots/04-follow.png, docs/shots/05-brain.png`);
} finally { await b.close(); srv.close(); }
