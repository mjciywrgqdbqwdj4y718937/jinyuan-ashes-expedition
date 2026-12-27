/** 烬渊大陆 · 氛围层：雪粒/余烬粒子 + WebAudio 合成环境音与操作音。零依赖。 */

export function startParticles(canvas) {
  const ctx = canvas.getContext("2d");
  const W = (canvas.width = 1536);
  const H = (canvas.height = 1024);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const snow = Array.from({ length: 90 }, () => ({
    x: Math.random() * W, y: Math.random() * H,
    r: 0.6 + Math.random() * 1.8, v: 14 + Math.random() * 30,
    p: Math.random() * Math.PI * 2, o: 0.1 + Math.random() * 0.35,
  }));
  const embers = Array.from({ length: 12 }, () => ({
    x: Math.random() * W, y: H * (0.6 + Math.random() * 0.4),
    r: 0.8 + Math.random() * 1.6, v: 8 + Math.random() * 14,
    p: Math.random() * Math.PI * 2, o: 0.12 + Math.random() * 0.25,
  }));
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    ctx.clearRect(0, 0, W, H);
    const wind = Math.sin(t * 0.13) * 18 + Math.sin(t * 0.041) * 10;
    ctx.fillStyle = "#dfe9f4";
    for (const s of snow) {
      s.y += s.v * dt;
      s.x += (wind + Math.sin(t * 0.8 + s.p) * 12) * dt;
      if (s.y > H + 4) { s.y = -4; s.x = Math.random() * W; }
      if (s.x > W + 4) s.x = -4; else if (s.x < -4) s.x = W + 4;
      ctx.globalAlpha = s.o;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill();
    }
    ctx.fillStyle = "#f2b263";
    for (const e of embers) {
      e.y -= e.v * dt;
      e.x += Math.sin(t * 0.6 + e.p) * 10 * dt;
      if (e.y < H * 0.35) { e.y = H + 4; e.x = Math.random() * W; }
      ctx.globalAlpha = e.o * (0.6 + 0.4 * Math.sin(t * 2 + e.p));
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  requestAnimationFrame(frame);
}

/* ---------- 声音 ---------- */
let ac = null, master = null, muted = false;
export function initAudio() {
  if (ac) { if (ac.state === "suspended") ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain();
  master.gain.value = muted ? 0 : 0.6;
  master.connect(ac.destination);
  const len = ac.sampleRate * 2;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buf; src.loop = true;
  const lp = ac.createBiquadFilter();
  lp.type = "lowpass"; lp.frequency.value = 320; lp.Q.value = 0.7;
  const wg = ac.createGain(); wg.gain.value = 0.045;
  const lfo = ac.createOscillator(); lfo.frequency.value = 0.06;
  const lfoG = ac.createGain(); lfoG.gain.value = 0.022;
  lfo.connect(lfoG); lfoG.connect(wg.gain);
  src.connect(lp); lp.connect(wg); wg.connect(master);
  src.start(); lfo.start();
}
export function setMuted(m) {
  muted = m;
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.6, ac.currentTime, 0.05);
}
export function isMuted() { return muted; }
function env(g, t0, a, peak, dur) {
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
}
export function sfx(kind) {
  if (!ac || muted) return;
  const t0 = ac.currentTime;
  if (kind === "tick") {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(950, t0);
    o.frequency.exponentialRampToValueAtTime(520, t0 + 0.07);
    env(g, t0, 0.005, 0.09, 0.09);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 0.1);
  } else if (kind === "confirm") {
    [523.25, 783.99].forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = "sine"; o.frequency.value = f;
      env(g, t0 + i * 0.09, 0.01, 0.12, 0.24);
      o.connect(g); g.connect(master); o.start(t0 + i * 0.09); o.stop(t0 + i * 0.09 + 0.26);
    });
  } else if (kind === "whoosh") {
    const len = ac.sampleRate * 0.4;
    const b = ac.createBuffer(1, len, ac.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(); s.buffer = b;
    const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(360, t0);
    bp.frequency.exponentialRampToValueAtTime(1500, t0 + 0.32);
    const g = ac.createGain(); env(g, t0, 0.04, 0.07, 0.38);
    s.connect(bp); bp.connect(g); g.connect(master); s.start(t0);
  } else if (kind === "hit") {
    const len = ac.sampleRate * 0.18;
    const b = ac.createBuffer(1, len, ac.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = ac.createBufferSource(); s.buffer = b;
    const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900;
    const g = ac.createGain(); env(g, t0, 0.004, 0.05, 0.2);
    s.connect(lp); lp.connect(g); g.connect(master); s.start(t0);
    const o = ac.createOscillator(), g2 = ac.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(180, t0); o.frequency.exponentialRampToValueAtTime(60, t0 + 0.16);
    env(g2, t0, 0.004, 0.06, 0.18);
    o.connect(g2); g2.connect(master); o.start(t0); o.stop(t0 + 0.2);
  } else if (kind === "heal") {
    [659.25, 987.77].forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = "sine"; o.frequency.value = f;
      env(g, t0 + i * 0.08, 0.02, 0.14, 0.3);
      o.connect(g); g.connect(master); o.start(t0 + i * 0.08); o.stop(t0 + i * 0.08 + 0.34);
    });
  } else if (kind === "win" || kind === "lose") {
    const seq = kind === "win" ? [523.25, 659.25, 783.99, 1046.5] : [392, 311.13, 233.08];
    seq.forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = kind === "win" ? "triangle" : "sine"; o.frequency.value = f;
      env(g, t0 + i * 0.13, 0.02, 0.16, 0.4);
      o.connect(g); g.connect(master); o.start(t0 + i * 0.13); o.stop(t0 + i * 0.13 + 0.44);
    });
  }
}