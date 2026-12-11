/* Quiz Clash: 1v1 live trivia. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const CATS = {
    music:     { name: 'MUSIC',     color: '#ff3df2', icon: '<path d="M9 18V5l11-2v13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="6" cy="18" r="3" fill="currentColor"/><circle cx="17" cy="16" r="3" fill="currentColor"/>' },
    space:     { name: 'SPACE',     color: '#3da2ff', icon: '<circle cx="12" cy="12" r="5.2" fill="currentColor"/><ellipse cx="12" cy="12" rx="10.5" ry="3.6" fill="none" stroke="currentColor" stroke-width="1.9" transform="rotate(-22 12 12)"/>' },
    science:   { name: 'SCIENCE',   color: '#2dff9a', icon: '<circle cx="12" cy="12" r="2.2" fill="currentColor"/><g fill="none" stroke="currentColor" stroke-width="1.7"><ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/></g>' },
    history:   { name: 'HISTORY',   color: '#ff9a3d', icon: '<g fill="currentColor"><path d="M3 9 12 3l9 6z"/><rect x="3" y="19" width="18" height="2.4" rx=".6"/></g><g stroke="currentColor" stroke-width="2.2"><path d="M6 10.5v7M10 10.5v7M14 10.5v7M18 10.5v7"/></g>' },
    celebrity: { name: 'CELEBRITY', color: '#ffd447', icon: '<path d="m12 2.5 2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z" fill="currentColor"/>' }
  };
  const CAT_KEYS = Object.keys(CATS);
  const DEV_T = (() => { const p = new URLSearchParams(location.search); return (p.has('mock') || p.has('offline')) && +p.get('t') > 0 ? +p.get('t') : 1; })(); // dev-only slow-motion for screenshot QC
  const fmt = ms => (ms / 1000 / DEV_T).toFixed(2) + 's', fmt1 = ms => (ms / 1000 / DEV_T).toFixed(1) + 's';
  const Q_MS = 10000 * DEV_T, SPIN_MS = 1500 * DEV_T, REVEAL_MS = 3200 * DEV_T, VS_MS = 3000 * DEV_T, N_Q = 10, GRACE = 700;
  const BOT_NAMES = ['NovaByte', 'Quasar', 'OrbitKid', 'Lumen', 'Pulsar', 'Zenith', 'Comet', 'Vega', 'Nebulon', 'Astra'];
  const icon = (k, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${CATS[k].icon}</svg>`;
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const store = { get: (k, d) => { try { const v = localStorage.getItem('qc_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('qc_' + k, JSON.stringify(v)); } catch { } } };
  

  const track = (event, params) => { try { if (typeof window.gtag === 'function') window.gtag('event', event, params); else (window.dataLayer = window.dataLayer || []).push(Object.assign({ event }, params)); } catch { } };
  let BANK = null;
  const bankReady = fetch('questions.json').then(r => r.json()).then(j => { BANK = j; });

  /* ---------------- screens / toast ---------------- */
  function show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === 's-' + id)); }
  let toastT; function toast(m, ms = 2600) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }

  /* ---------------- sound: subtle music loop + soft synth stingers ---------------- */
  const Snd = (() => {
    let ctx = null, muted = store.get('muted', false), master, musicGain, buf = null, src = null, loading = false, level = 0.22;
    const BASE = 0.22, DUCK = 0.13;
    function ensure() {
      if (!ctx) {
        try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
        master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
        musicGain = ctx.createGain(); musicGain.gain.value = 0; musicGain.connect(master);
      }
      if (ctx.state === 'suspended') ctx.resume();
      startMusic();
    }
    async function startMusic() {
      if (src || loading || !ctx) return; loading = true;
      try {
        if (!buf) { const r = await fetch('porsche-loop.mp3'); buf = await ctx.decodeAudioData(await r.arrayBuffer()); }
        src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(musicGain); src.start();
        ramp(level, 1.8);
      } catch (e) { } loading = false;
    }
    function ramp(v, secs) { if (!ctx) return; const t = ctx.currentTime; musicGain.gain.cancelScheduledValues(t); musicGain.gain.setValueAtTime(musicGain.gain.value, t); musicGain.gain.linearRampToValueAtTime(v, t + secs); }
    function note(f, start, d, g, type = 'sine') {
      if (muted || !ctx) return; const t = ctx.currentTime + start, o = ctx.createOscillator(), v = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .012); v.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(v).connect(master); o.start(t); o.stop(t + d + .05);
    }
    function glide(f1, f2, d, g, type = 'triangle') {
      if (muted || !ctx) return; const t = ctx.currentTime, o = ctx.createOscillator(), v = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + d);
      v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .01); v.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(v).connect(master); o.start(t); o.stop(t + d + .05);
    }
    document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else ctx.resume(); });
    const api = {
      ensure, get muted() { return muted; },
      toggle() {
        muted = !muted; store.set('muted', muted); api.paint();
        if (ctx) { const t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(muted ? 0 : 1, t + .35); }
      },
      paint() { $('#mute').innerHTML = muted ? '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="m16 9 5 6m0-6-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'; $('#mute').setAttribute('aria-pressed', String(muted)); },
      duck(on) { level = on ? DUCK : BASE; if (src) ramp(level, .6); },
      tap: () => note(1900, 0, .03, .018, 'triangle'),
      lock: () => { note(784, 0, .12, .035); note(1175, .05, .14, .028); },
      tickHot: () => note(1050, 0, .05, .022),
      right: () => { note(1047, 0, .32, .05); note(1568, .07, .42, .04); },
      wrong: () => { glide(392, 262, .32, .045); },
      win: () => { [523, 659, 784, 1047].forEach((f, i) => note(f, i * .09, .55, .045)); note(1568, .4, .8, .025); },
      lose: () => { note(440, 0, .35, .035); note(349, .14, .5, .03); }
    };
    return api;
  })();

  /* ---------------- background stars ---------------- */
  (function stars() {
    const c = $('#stars'), x = c.getContext('2d'); let W, H, D, layers = [];
    function init() {
      D = Math.min(2, devicePixelRatio || 1); W = c.width = innerWidth * D; H = c.height = innerHeight * D;
      const n = Math.round(innerWidth * innerHeight / 2600);
      layers = [[.12, .5, n], [.3, .9, n * .45 | 0], [.7, 1.5, n * .16 | 0]].map(([sp, sz, cnt], li) => Array.from({ length: cnt }, () => ({ x: Math.random() * W, y: Math.random() * H, r: (sz * (.6 + Math.random() * .8)) * D, sp: sp * D, tw: Math.random() * 6.28, hue: Math.random() < .18 ? (Math.random() < .5 ? '190,230,255' : '255,200,240') : '255,255,255', li })));
    }
    let last = performance.now();
    function frame(t) {
      const dt = Math.min(50, t - last) / 16.67; last = t; x.clearRect(0, 0, W, H);
      for (const L of layers) for (const s of L) {
        s.y += s.sp * dt * .35; s.x -= s.sp * dt * .12; if (s.y > H + 4) { s.y = -4; s.x = Math.random() * W; } if (s.x < -4) s.x = W + 4;
        const a = s.li === 2 ? .95 : (.45 + .45 * Math.sin(t * .002 + s.tw));
        x.fillStyle = `rgba(${s.hue},${a})`; x.beginPath(); x.arc(s.x, s.y, s.r, 0, 6.283); x.fill();
        if (s.li === 2) { x.fillStyle = `rgba(${s.hue},.12)`; x.beginPath(); x.arc(s.x, s.y, s.r * 3.2, 0, 6.283); x.fill(); }
      }
      requestAnimationFrame(frame);
    }
    addEventListener('resize', init); init(); requestAnimationFrame(frame);
  })();

  /* ---------------- particles ---------------- */
  const FX = (() => {
    const c = $('#fx'), x = c.getContext('2d'); let parts = [], running = false, D = 1;
    const size = () => { D = Math.min(2, devicePixelRatio || 1); c.width = innerWidth * D; c.height = innerHeight * D; };
    addEventListener('resize', size); size();
    function loop() {
      x.clearRect(0, 0, c.width, c.height);
      parts = parts.filter(p => p.life > 0);
      for (const p of parts) {
        p.life -= 1; p.vy += p.g; p.vx *= .985; p.vy *= .985; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        const a = Math.min(1, p.life / 25); x.globalAlpha = a; x.fillStyle = p.col;
        if (p.shape === 'rect') { x.save(); x.translate(p.x, p.y); x.rotate(p.rot); x.fillRect(-p.r, -p.r * .45, p.r * 2, p.r * .9); x.restore(); }
        else { x.beginPath(); x.arc(p.x, p.y, p.r, 0, 6.283); x.fill(); }
      }
      x.globalAlpha = 1;
      if (parts.length) requestAnimationFrame(loop); else running = false;
    }
    const kick = () => { if (!running) { running = true; requestAnimationFrame(loop); } };
    return {
      burst(el, col) {
        const b = el.getBoundingClientRect(); const cx = (b.left + b.width / 2) * D, cy = (b.top + b.height / 2) * D;
        for (let i = 0; i < 34; i++) { const a = Math.random() * 6.283, s = (2 + Math.random() * 5) * D; parts.push({ x: cx + (Math.random() - .5) * b.width * D * .7, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.5 * D, g: .12 * D, r: (1.2 + Math.random() * 2.2) * D, col: Math.random() < .3 ? '#ffffff' : col, life: 40 + Math.random() * 25, rot: 0, vr: 0 }); }
        kick();
      },
      confetti() {
        const cols = ['#22e1ff', '#7c5cff', '#ff3dbb', '#ffd447', '#2dff9a', '#ffffff'];
        for (let i = 0; i < 140; i++) parts.push({ x: Math.random() * c.width, y: -20 * D - Math.random() * c.height * .4, vx: (Math.random() - .5) * 2 * D, vy: (2 + Math.random() * 3) * D, g: .04 * D, r: (3 + Math.random() * 3) * D, col: cols[i % cols.length], life: 160 + Math.random() * 80, shape: 'rect', rot: Math.random() * 6, vr: (Math.random() - .5) * .3 });
        kick();
      }
    };
  })();

  /* ---------------- in-memory DB for bot matches (same API as QDB) ---------------- */
  function localDB() {
    let tree = {}; const subs = new Set();
    const split = p => p.split('/').filter(Boolean);
    const getAt = p => { let n = tree; for (const k of split(p)) { if (n == null) return null; n = n[k]; } return n === undefined ? null : JSON.parse(JSON.stringify(n)); };
    const res = v => { if (v && typeof v === 'object') { if (v['.sv']) return Date.now(); const o = Array.isArray(v) ? [] : {}; for (const k in v) o[k] = res(v[k]); return o; } return v; };
    const setAt = (p, v) => { const ks = split(p); let n = tree; for (const k of ks.slice(0, -1)) { if (!n[k] || typeof n[k] !== 'object') n[k] = {}; n = n[k]; } if (v == null) delete n[ks[ks.length - 1]]; else n[ks[ks.length - 1]] = res(v); };
    const overl = (a, b) => a === b || a.startsWith(b + '/') || b.startsWith(a + '/');
    const notify = p => setTimeout(() => { for (const s of subs) if (overl(s.p, p)) s.cb(getAt(s.p)); }, 0);
    return {
      kind: 'local', TS: { '.sv': 'timestamp' }, uid: 'me', now: () => Date.now(),
      key: () => 'L' + Date.now().toString(36),
      get: async p => getAt(p), set: async (p, v) => { setAt(p, v); notify(p); },
      update: async (p, v) => { for (const k in v) setAt(p + '/' + k, v[k]); notify(p); },
      remove: async p => { setAt(p, null); notify(p); },
      on(p, cb) { const s = { p, cb }; subs.add(s); setTimeout(() => cb(getAt(p)), 0); return () => subs.delete(s); },
      async txn(p, fn) { const n = fn(getAt(p)); if (n === undefined) return { committed: false }; setAt(p, n); notify(p); return { committed: true, value: n }; },
      onDisconnectRemove: async () => { }, cancelOnDisconnect: async () => { }
    };
  }

  /* ---------------- question picking ---------------- */
  function pickQuestions() {
    const cats = shuffle([...CAT_KEYS, ...shuffle([...CAT_KEYS]).slice(0, N_Q - CAT_KEYS.length)]);
    for (let i = 2; i < cats.length; i++) if (cats[i] === cats[i - 1] && cats[i] === cats[i - 2]) { const j = (i + 3) % cats.length;[cats[i], cats[j]] = [cats[j], cats[i]]; }
    const seen = store.get('seen', {});
    return cats.map(c => {
      const n = BANK[c].length; const s = new Set(seen[c] || []);
      let pool = [...Array(n).keys()].filter(i => !s.has(i)); if (pool.length < 5) { pool = [...Array(n).keys()]; seen[c] = []; }
      const i = pool[Math.floor(Math.random() * pool.length)];
      return { c, i, o: shuffle([0, 1, 2, 3]) };
    });
  }
  function markSeen(qs) { const seen = store.get('seen', {}); for (const q of qs) { (seen[q.c] = seen[q.c] || []).push(q.i); if (seen[q.c].length > 200) seen[q.c].shift(); } store.set('seen', seen); }

  /* ---------------- home ---------------- */
  $('#homeCats').innerHTML = CAT_KEYS.map(k => `<span class="chip" style="--c:${CATS[k].color}">${icon(k)}${CATS[k].name}</span>`).join('');
  const nameIn = $('#name'); nameIn.value = store.get('name', '');
  const cleanName = s => (s || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  Snd.paint(); $('#mute').onclick = () => { Snd.toggle(); Snd.ensure(); };
  document.addEventListener('pointerdown', () => Snd.ensure(), { once: true });

  /* ---------------- online init ---------------- */
  const DB = window.QDB; let online = false, uid = null;
  const onlineReady = (async () => {
    if (!DB) { startStatus(); return false; }
    try { uid = await DB.init(); online = true; } catch (e) { online = false; }
    $('#netNote').textContent = '';
    startStatus();
    return online;
  })();
  $('#netNote').textContent = '';

  /* ---------------- server status pill (home) ---------------- */
  function setStatus(state, main, sub) {
    const el = $('#srv'); if (!el) return;
    el.dataset.s = state; el.querySelector('.srv-main').textContent = main; el.querySelector('.srv-sub').textContent = sub || '';
  }
  function startStatus() {
    if (!online) { setStatus('off', 'Offline', 'bot matches only'); return; }
    let conn = true, waiting = 0, everOn = false;
    const paint = () => {
      if (!conn) { setStatus(everOn ? 'wait' : 'off', everOn ? 'Reconnecting\u2026' : 'Offline', everOn ? '' : 'bot matches only'); return; }
      everOn = true;
      setStatus('on', 'Servers online', waiting === 1 ? '1 player searching' : waiting > 1 ? waiting + ' players searching' : 'queue open');
    };
    try { DB.onConnected(c => { conn = c; paint(); }); } catch (e) { }
    try {
      DB.on('queue', v => {
        let n = 0; if (v && typeof v === 'object') for (const k in v) { const e = v[k]; if (k !== uid && e && !e.m) n++; }
        waiting = n; paint();
      });
    } catch (e) { }
    paint();
  }

  /* ---------------- matchmaking ---------------- */
  let search = null; // {cancel()}
  let myName = '';
  $('#join').onclick = async () => {
    Snd.tap();
    myName = cleanName(nameIn.value) || ('Player' + Math.floor(1000 + Math.random() * 9000));
    nameIn.value = myName; store.set('name', myName);
    await bankReady; startSearch();
  };
  $('#cancelSearch').onclick = () => { Snd.tap(); stopSearch(); show('home'); };
  $('#playBot').onclick = () => { Snd.tap(); stopSearch(); startBot(); };

  async function startSearch() {
    show('search'); $('#radarName').textContent = myName[0].toUpperCase();
    const t0 = Date.now(); let dead = false; const timers = [];
    const tick = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); $('#searchTime').textContent = `0:${String(s).padStart(2, '0')}`; if (s >= 20 && !dead) { $('#searchNote').textContent = 'No one in the queue yet. Starting a bot match\u2026'; } if (s >= 23 && !dead) { stopSearch(); startBot(); } }, 250);
    let unsub = null;
    search = { cancel() { dead = true; clearInterval(tick); timers.forEach(clearTimeout); if (unsub) unsub(); if (online) { DB.remove('queue/' + uid).catch(() => { }); DB.cancelOnDisconnect('queue/' + uid).catch(() => { }); } } };
    $('#searchNote').textContent = 'Searching the queue for another player';
    $('#searchTime').textContent = '0:00';
    await onlineReady;
    if (dead) return;
    if (!online) { $('#searchNote').textContent = 'Live matchmaking is offline. Starting a bot match\u2026'; timers.push(setTimeout(() => { if (!dead) { stopSearch(); startBot(); } }, 2600)); return; }
    try {
      await DB.set('queue/' + uid, { n: myName, t: DB.TS });
      DB.onDisconnectRemove('queue/' + uid);
    } catch (e) { $('#searchNote').textContent = 'Live matchmaking is offline. Starting a bot match\u2026'; online = false; timers.push(setTimeout(() => { if (!dead) { stopSearch(); startBot(); } }, 2600)); return; }
    // someone may claim me
    unsub = DB.on('queue/' + uid, v => { if (dead) return; if (v && v.m && v.m !== '_self' && v.by !== uid) { const mid = v.m; stopSearch(); DB.remove('queue/' + uid).catch(() => { }); joinOnline(mid, false); } });
    // try to claim someone
    const attempt = async () => {
      if (dead) return;
      try {
        const lock = await DB.txn('queue/' + uid, cur => (cur && !cur.m) ? { ...cur, m: '_self' } : undefined);
        if (!lock.committed) { if (lock.value && lock.value.m && lock.value.m !== '_self') return; /* being claimed */ }
        else {
          const q = (await DB.get('queue')) || {}; const now = DB.now();
          const cands = Object.entries(q).filter(([k, v]) => k !== uid && v && !v.m && typeof v.t === 'number' && now - v.t < 90000).sort((a, b) => a[1].t - b[1].t);
          for (const [ouid, ov] of cands) {
            if (dead) return;
            const mid = DB.key(); const qs = pickQuestions();
            await DB.set('matches/' + mid, { a: uid, b: ouid, na: myName, nb: cleanName(ov.n) || 'Player', qs, t: DB.TS });
            const r = await DB.txn('queue/' + ouid, cur => (cur && !cur.m) ? { ...cur, m: mid, by: uid } : undefined);
            if (r.committed && !dead) { stopSearch(); DB.remove('queue/' + uid).catch(() => { }); joinOnline(mid, true); return; }
            await DB.remove('matches/' + mid).catch(() => { });
          }
          if (dead) return;
          await DB.txn('queue/' + uid, cur => (cur && cur.m === '_self') ? { n: cur.n, t: cur.t } : undefined);
        }
      } catch (e) { /* retry */ }
      if (!dead) timers.push(setTimeout(attempt, 1600 + Math.random() * 1400));
    };
    timers.push(setTimeout(attempt, 300 + Math.random() * 700));
  }
  function stopSearch() { if (search) { search.cancel(); search = null; } }

  function joinOnline(mid, host) { runMatch({ db: DB, mid, me: uid, host, bot: false }); }

  function startBot() {
    const db = localDB(); const mid = 'bot'; const qs = pickQuestions();
    const bn = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
    db.set('matches/' + mid, { a: 'me', b: 'bot', na: myName, nb: bn, qs, t: Date.now(), on: { bot: true } });
    // bot brain
    const answered = new Set();
    db.on('matches/' + mid + '/q', qmap => {
      if (!qmap) return;
      for (const [k, t] of Object.entries(qmap)) {
        const i = +k; if (answered.has(i)) continue; answered.add(i);
        const d = BANK[qs[i].c][qs[i].i].d || 2;
        if (Math.random() < .04) continue; // sometimes runs out of time
        const acc = [0, .78, .66, .52][d];
        const delay = Math.min(9600, 1500 + Math.random() * 3200 + (d - 1) * 900 + (Math.random() < .25 ? Math.random() * 3500 : 0));
        const c = Math.random() < acc ? 0 : 1 + Math.floor(Math.random() * 3);
        setTimeout(() => db.get('matches/' + mid + '/ans/bot/' + i).then(v => { if (!v && cur && cur.mid === mid && cur.db === db) db.set('matches/' + mid + '/ans/bot/' + i, { c, t: db.TS }); }), delay);
      }
    });
    runMatch({ db, mid, me: 'me', host: true, bot: true });
  }

  /* ---------------- match ---------------- */
  let cur = null; // current match runtime
  function runMatch(o) {
    if (cur) cur.stop();
    const { db, mid, me, host, bot } = o; const P = 'matches/' + mid;
    const R = { db, mid, me, host, bot, stopped: false, timers: [], unsubs: [], shownCur: -1, shownQ: -1, revealed: -1, hostScheduled: new Set(), oppSeen: false, ended: false, raf: 0, m: null };
    cur = R;
    R.stop = () => { R.stopped = true; R.timers.forEach(clearTimeout); R.unsubs.forEach(u => u()); cancelAnimationFrame(R.raf); if (!bot) { db.cancelOnDisconnect(P + '/on/' + me).catch(() => { }); } };
    const later = (fn, ms) => R.timers.push(setTimeout(() => { if (!R.stopped) fn(); }, ms));
    const opp = m => (m.a === me ? m.b : m.a);
    const nameOf = (m, u) => (u === m.a ? m.na : m.nb);

    if (!bot) { db.set(P + '/on/' + me, true).catch(() => { }); db.onDisconnectRemove(P + '/on/' + me); }
    else db.set(P + '/on/me', true);
    // reset UI
    $('#rematchNote').textContent = ''; $('#rematch').disabled = false; $('#rematch').querySelector('span').textContent = 'REMATCH';
    let joinDeadline = setTimeout(() => { if (!R.stopped && !R.oppSeen) { R.stop(); toast('Opponent didn\u2019t connect. Back to the queue\u2026'); startSearch(); } }, 12000);
    R.timers.push(joinDeadline);

    R.unsubs.push(db.on(P, m => { if (R.stopped) return; if (!m) { if (R.m && !R.ended) { R.stop(); toast('Match ended'); show('home'); } return; } R.m = m; sync(m); }));

    function sync(m) {
      const o = opp(m); const on = m.on || {};
      if (on[o]) R.oppSeen = true;
      if (R.oppSeen && !on[o] && !m.done && !R.ended) { endMatch(m, 'left'); return; }
      if (R.shownCur === -1 && on[me] && on[o] && R.phase !== 'vs') { R.phase = 'vs'; showVS(m); if (host) later(() => db.update(P, { cur: 0 }), VS_MS); }
      if (typeof m.cur === 'number' && m.cur > R.shownCur) { R.shownCur = m.cur; showSpin(m, m.cur); if (host && !(m.q && m.q[m.cur])) { const i = m.cur; later(() => db.set(P + '/q/' + i, db.TS), SPIN_MS); } }
      const qi = R.shownCur;
      if (qi >= 0 && m.q && typeof m.q[qi] === 'number' && R.shownQ < qi) { R.shownQ = qi; showQuestion(m, qi); }
      if (R.shownQ >= 0) {
        const oa = m.ans && m.ans[o] && m.ans[o][R.shownQ];
        $('#oppAnswered').classList.toggle('on', !!oa && R.revealed < R.shownQ);
        checkReveal(m);
      }
      if (m.next && R.wantRematch && !R.stopped) { const nid = m.next; R.stop(); runMatch({ db, mid: nid, me, host, bot }); return; }
      if (host && m.done && m.rm && m.rm[me] && m.rm[o] && !m.next && !R.makingNext) { R.makingNext = true; makeRematch(m); }
      if (m.done && !R.ended) endMatch(m, 'done');
      if (R.ended && m.rm && m.rm[o] && !R.wantRematch) $('#rematchNote').textContent = `${nameOf(m, o)} wants a rematch!`;
    }

    function ansOf(m, u, i) {
      const a = m.ans && m.ans[u] && m.ans[u][i]; const q0 = m.q && m.q[i];
      if (!a || typeof a.t !== 'number' || typeof q0 !== 'number') return null;
      const ms = a.t - q0; if (ms > Q_MS + 250) return null; // too late = unanswered
      return { c: a.c, ms: Math.max(0, Math.min(Q_MS, ms)), right: a.c === 0 };
    }

    function checkReveal(m) {
      const i = R.shownQ; if (i < 0 || R.revealed >= i) return;
      const both = m.ans && m.ans[me] && m.ans[me][i] && m.ans[opp(m)] && m.ans[opp(m)][i];
      const timeUp = db.now() >= m.q[i] + Q_MS + GRACE;
      if (both || timeUp) { R.revealed = i; reveal(m, i); if (host && !R.hostScheduled.has(i)) { R.hostScheduled.add(i); later(() => db.update(P, i < N_Q - 1 ? { cur: i + 1 } : { done: true }), REVEAL_MS); } }
    }

    function showVS(m) {
      show('vs'); const s = $('#s-vs'); s.classList.remove('s-vs-go'); void s.offsetWidth; s.classList.add('s-vs-go');
      const o = opp(m);
      const fill = (el, n, tag) => { el.querySelector('.av').textContent = (n[0] || '?').toUpperCase(); el.querySelector('.vs-name').textContent = n; el.querySelector('.vs-tag').textContent = tag; };
      fill($('#vsMe'), nameOf(m, me), 'YOU'); fill($('#vsOpp'), nameOf(m, o), bot ? 'BOT' : 'OPPONENT');
      $('#hMeName').textContent = nameOf(m, me); $('#hOppName').textContent = nameOf(m, o) + (bot ? ' \u00b7 BOT' : '');
      markSeen(m.qs); paintScores(m);
      track('match_start', { match_mode: bot ? 'bot' : 'online' });
      later(() => Snd.lock(), 700); Snd.duck(false);
    }

    function paintScores(m) {
      const o = opp(m); let sm = 0, so = 0; const pm = [], po = [];
      for (let i = 0; i < N_Q; i++) {
        if (i > R.revealed) { pm.push(''); po.push(''); continue; }
        const a = ansOf(m, me, i), b = ansOf(m, o, i);
        if (a && a.right) sm++; if (b && b.right) so++;
        pm.push(a ? (a.right ? 'g' : 'b') : 'n'); po.push(b ? (b.right ? 'g' : 'b') : 'n');
      }
      $('#hMeScore').textContent = sm; $('#hOppScore').textContent = so;
      $('#hMePips').innerHTML = pm.map(c => `<i class="${c}"></i>`).join(''); $('#hOppPips').innerHTML = po.map(c => `<i class="${c}"></i>`).join('');
    }

    function showSpin(m, i) {
      show('game'); const q = m.qs[i];
      $('#qNum').textContent = `QUESTION ${i + 1} / ${N_Q}`;
      $('#qCard').classList.add('hide'); $('#answers').classList.add('hide'); $('#answers').classList.remove('in', 'locked');
      $('#roundMsg').classList.remove('on'); $('#oppAnswered').classList.remove('on');
      setTimer(1, 10, false);
      const seq = []; for (let k = 0; k < 13; k++) seq.push(CAT_KEYS[(k + i) % 5]); seq.push(q.c);
      const tr = $('#reelTrack'); tr.innerHTML = seq.map(k => `<div class="cbadge" style="--c:${CATS[k].color}">${icon(k)}${CATS[k].name}</div>`).join('');
      tr.style.transition = 'none'; tr.style.transform = 'translateY(0)'; void tr.offsetWidth;
      tr.style.transition = `transform ${SPIN_MS - 250}ms cubic-bezier(.12,.75,.18,1)`; tr.style.transform = `translateY(-${(seq.length - 1) * 44}px)`;
      $('#qCard').style.setProperty('--qc', CATS[q.c].color);
    }

    function showQuestion(m, i) {
      const q = m.qs[i]; const item = BANK[q.c][q.i];
      $('#qText').textContent = item.q;
      const box = $('#answers'); box.innerHTML = '';
      q.o.forEach((ai, slot) => {
        const b = document.createElement('button'); b.className = 'ans'; b.dataset.ai = ai;
        b.innerHTML = `<span class="k">${'ABCD'[slot]}</span><span class="txt"></span><span class="who"></span>`;
        b.querySelector('.txt').textContent = item.a[ai];
        b.onclick = () => choose(m, i, ai, b);
        box.appendChild(b);
      });
      Snd.duck(true);
      $('#qCard').classList.remove('hide'); box.classList.remove('hide'); void box.offsetWidth; box.classList.add('in');
      R.lastTickSec = 11;
      const loop = () => {
        if (R.stopped || R.shownQ !== i) return;
        const left = m.q[i] + Q_MS - db.now(); const frac = Math.max(0, Math.min(1, left / Q_MS));
        const sec = Math.max(0, Math.ceil(left / 1000 / DEV_T));
        if (R.revealed < i) {
          setTimer(frac, sec, left <= 3000 * DEV_T && left > 0);
          if (sec !== R.lastTickSec && sec <= 3 && sec > 0) { Snd.tickHot(); } R.lastTickSec = sec;
          if (left <= 0 && !box.classList.contains('locked')) { box.classList.add('locked'); }
          if (left <= -GRACE && R.m) checkReveal(R.m);
        }
        R.raf = requestAnimationFrame(loop);
      };
      cancelAnimationFrame(R.raf); R.raf = requestAnimationFrame(loop);
    }

    function setTimer(frac, sec, hot) {
      $('#timerRing').style.strokeDashoffset = String(276.46 * (1 - frac));
      $('#timerNum').textContent = sec; $('#timer').classList.toggle('hot', !!hot);
    }

    function choose(m, i, ai, btn) {
      const box = $('#answers'); if (box.classList.contains('locked') || R.revealed >= i) return;
      box.classList.add('locked'); btn.classList.add('mine'); Snd.lock();
      db.set(P + '/ans/' + me + '/' + i, { c: ai, t: db.TS }).catch(() => toast('Answer didn\u2019t send'));
    }

    function reveal(m, i) {
      const o = opp(m); const box = $('#answers'); box.classList.add('locked');
      const a = ansOf(m, me, i), b = ansOf(m, o, i);
      setTimer(0, 0, false); $('#oppAnswered').classList.remove('on');
      box.querySelectorAll('.ans').forEach(el => {
        const ai = +el.dataset.ai; const who = el.querySelector('.who');
        if (ai === 0) el.classList.add('right');
        if (a && a.c === ai) { if (ai !== 0) el.classList.add('wrong'); who.insertAdjacentHTML('beforeend', '<b class="me">YOU</b>'); }
        if (b && b.c === ai) { who.insertAdjacentHTML('beforeend', `<b class="opp">${bot ? 'BOT' : 'OPP'}</b>`); }
        if (ai === 0 && a && a.right) FX.burst(el, '#2dff9a');
      });
      const tm = a ? fmt(a.ms) : 'no answer', to = b ? fmt(b.ms) : 'no answer';
      let fast = '';
      if (a && b && a.right && b.right) fast = a.ms < b.ms ? '<span class="fast">\u26a1 You were faster</span>' : (b.ms < a.ms ? `<span class="fast">\u26a1 ${esc(nameOf(m, o))} was faster</span>` : '');
      $('#roundMsg').innerHTML = `<span class="t me">You ${tm}</span>${fast || '<span class="vsd">\u00b7</span>'}<span class="t opp">${esc(nameOf(m, o))} ${to}</span>`;
      $('#roundMsg').classList.add('on');
      Snd.duck(false); if (a && a.right) Snd.right(); else if (a) Snd.wrong();
      paintScores(m);
    }

    function totals(m, u) { let c = 0, t = 0; for (let i = 0; i < N_Q; i++) { const a = ansOf(m, u, i); if (a && a.right) c++; t += a ? a.ms : Q_MS; } return { c, t }; }

    function endMatch(m, why) {
      R.ended = true; cancelAnimationFrame(R.raf);
      const o = opp(m); const A = totals(m, me), B = totals(m, o);
      let res, sub = '';
      if (why === 'left') { res = 'win'; sub = `${nameOf(m, o)} left the match`; $('#rematch').disabled = true; $('#rematchNote').textContent = 'Opponent left. Start a new match!'; }
      else if (A.c !== B.c) { res = A.c > B.c ? 'win' : 'lose'; sub = `${A.c} to ${B.c} correct`; }
      else if (A.t !== B.t) { res = A.t < B.t ? 'win' : 'lose'; sub = `Tied ${A.c}-${B.c}, decided by speed`; }
      else { res = 'draw'; sub = 'Same score, same speed!'; }
      const tie = why !== 'left' && A.c === B.c;
      $('#resKicker').textContent = why === 'left' ? 'OPPONENT LEFT' : 'MATCH OVER';
      const T = $('#resTitle'); T.className = 'res-title ' + res; T.textContent = res === 'win' ? 'VICTORY' : res === 'lose' ? 'DEFEAT' : 'DRAW';
      $('#resWhy').textContent = sub;
      track('match_end', { match_mode: bot ? 'bot' : 'online', match_result: res === 'lose' ? 'loss' : res === 'draw' ? 'tie' : 'win', correct_count: A.c, end_reason: why === 'left' ? 'opponent_left' : 'complete' });
      const card = (u, X, cls, won) => `${won ? '<div class="crown">WINNER</div>' : ''}<div class="rc-name">${esc(nameOf(m, u))}${u === me ? ' (you)' : ''}</div><div class="rc-big">${X.c}<small>/10</small></div><div class="rc-lbl">CORRECT</div><div class="rc-time ${tie ? 'tb' : ''}">${fmt1(X.t)}</div><div class="rc-lbl">TOTAL TIME</div>`;
      $('#rMe').className = 'res-card me' + (res === 'win' ? ' won' : ''); $('#rMe').innerHTML = card(me, A, 'me', res === 'win');
      $('#rOpp').className = 'res-card opp' + (res === 'lose' ? ' won' : ''); $('#rOpp').innerHTML = card(o, B, 'opp', res === 'lose');
      let bd = '';
      for (let i = 0; i < N_Q; i++) { const a = ansOf(m, me, i), b = ansOf(m, o, i); const k = m.qs[i].c; bd += `<div class="bd" title="${CATS[k].name}"><span class="q" style="color:${CATS[k].color}">${i + 1}</span><i class="${a ? (a.right ? 'g' : 'b') : ''}"></i><i class="${b ? (b.right ? 'g' : 'b') : ''}"></i></div>`; }
      $('#rBreak').innerHTML = bd;
      show('result'); const S = $('#s-result'); S.classList.remove('go'); T.classList.remove('go'); void S.offsetWidth; S.classList.add('go'); T.classList.add('go');
      if (res === 'win') later(() => FX.confetti(), 350);
      Snd.duck(false); later(() => (res === 'lose' ? Snd.lose() : Snd.win()), 300);
    }

    async function makeRematch(m) {
      const nid = db.key(); const qs = pickQuestions();
      const doc = { a: m.a, b: m.b, na: m.na, nb: m.nb, qs, t: db.TS };
      await db.set('matches/' + nid, doc); await db.update(P, { next: nid });
    }

    $('#rematch').onclick = () => {
      Snd.tap(); if (!R.m || !R.m.done) return;
      track('rematch', { match_mode: bot ? 'bot' : 'online' });
      if (bot) { R.stop(); startBot(); return; }
      R.wantRematch = true; $('#rematch').disabled = true; $('#rematch').querySelector('span').textContent = 'WAITING\u2026';
      $('#rematchNote').textContent = `Waiting for ${nameOf(R.m, opp(R.m))}\u2026`;
      db.set(P + '/rm/' + me, true);
      later(() => { if (!R.m.next) { $('#rematchNote').textContent = 'No rematch. Try a new match!'; $('#rematch').querySelector('span').textContent = 'REMATCH'; } }, 20000);
    };
    $('#newMatch').onclick = () => { Snd.tap(); R.stop(); if (!bot) db.remove(P + '/on/' + me).catch(() => { }); startSearch(); };
  }

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  window.__qc = { show, get cur() { return cur; } };
})();
