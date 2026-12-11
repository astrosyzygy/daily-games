/* Quiz Clash data layer: Firebase Realtime Database (live) or a local dev mock (?mock=1).
   Exposes window.QDB with a tiny API used by app.js. */
(function () {
  'use strict';
  const FIREBASE_CONFIG = {
    apiKey: "AIzaSyDanFsSqn8jZU8s5wWwg1fmkDVpxH2hKEs",
    authDomain: "star-drift-33790.firebaseapp.com",
    databaseURL: "https://star-drift-33790-default-rtdb.firebaseio.com",
    projectId: "star-drift-33790",
    appId: "1:441067515237:web:d8444873227e7f3635058c"
  };
  const NS = 'quizduel/';
  const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const TS = { '.sv': 'timestamp' };
  const rid = (n = 20) => { const c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; let s = ''; const a = crypto.getRandomValues(new Uint8Array(n)); for (const x of a) s += c[x % c.length]; return s; };
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
  function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }

  /* ---------- Firebase backend ---------- */
  function firebaseBackend() {
    let db, offset = 0, uid = null;
    const R = p => db.ref(NS + p);
    return {
      kind: 'firebase', TS,
      async init() {
        await withTimeout((async () => {
          await loadScript(FB + 'firebase-app-compat.js');
          await loadScript(FB + 'firebase-auth-compat.js');
          await loadScript(FB + 'firebase-database-compat.js');
        })(), 9000);
        const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(FIREBASE_CONFIG);
        const cred = await withTimeout(firebase.auth().signInAnonymously(), 9000);
        uid = cred.user.uid; db = firebase.database();
        db.ref('.info/serverTimeOffset').on('value', s => { offset = s.val() || 0; });
        // permission probe: can we read our namespace?
        await withTimeout(R('queue').limitToFirst(1).once('value'), 8000);
        return uid;
      },
      get uid() { return uid; },
      now: () => Date.now() + offset,
      key: () => db.ref().push().key,
      get: async p => (await R(p).once('value')).val(),
      set: (p, v) => R(p).set(v),
      update: (p, v) => R(p).update(v),
      remove: p => R(p).remove(),
      on(p, cb) { const r = R(p); const h = s => cb(s.val()); r.on('value', h); return () => r.off('value', h); },
      async txn(p, fn) {
        // RTDB calls the handler first with the locally cached value (often null). Returning null then lets the
        // SDK compare with the server and re-run with the real value; a committed null means "nothing there".
        let r; try { r = await R(p).transaction(cur => { const n = fn(cur); if (n === undefined) return cur === null ? null : undefined; return n; }, undefined, false); } catch (e) { return { committed: false, value: null }; }
        const v = r.snapshot.val(); return { committed: r.committed && v !== null, value: v };
      },
      onDisconnectRemove: p => R(p).onDisconnect().remove(),
      cancelOnDisconnect: p => R(p).onDisconnect().cancel(),
      onConnected(cb) { const r = db.ref('.info/connected'); const h = s => cb(s.val() === true); r.on('value', h); return () => r.off('value', h); }
    };
  }

  /* ---------- Local dev mock (dev/mockdb.js) ---------- */
  function mockBackend() {
    const cid = rid(12); let uid = 'u_' + rid(10), offset = 0; const subs = new Set(); let es;
    const post = (op, b) => fetch('/db/' + op, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
    const full = p => NS + p;
    const overlaps = (a, b) => a === b || a.startsWith(b + '/') || b.startsWith(a + '/');
    const get = async P => (await (await fetch('/db/get?p=' + encodeURIComponent(P))).json()).v;
    return {
      kind: 'mock', TS,
      async init() {
        const t0 = Date.now(); const { t } = await (await fetch('/db/time')).json(); offset = t - (t0 + Date.now()) / 2;
        es = new EventSource('/db/events?cid=' + cid);
        es.onmessage = e => { const { p } = JSON.parse(e.data); for (const s of subs) if (overlaps(s.P, p)) s.refresh(); };
        await new Promise(r => { es.onopen = r; });
        window.__mockCid = cid; return uid;
      },
      get uid() { return uid; },
      now: () => Date.now() + offset,
      key: () => '-' + Date.now().toString(36) + rid(8),
      get: p => get(full(p)),
      set: (p, v) => post('set', { p: full(p), v }),
      update: (p, v) => post('update', { p: full(p), v }),
      remove: p => post('set', { p: full(p), v: null }),
      on(p, cb) {
        const s = { P: full(p), last: undefined, async refresh() { const v = await get(s.P); const j = JSON.stringify(v); if (j !== s.last && subs.has(s)) { s.last = j; cb(v); } } };
        subs.add(s); s.refresh(); return () => subs.delete(s);
      },
      async txn(p, fn) {
        for (let i = 0; i < 25; i++) {
          const cur = await get(full(p)); const n = fn(cur);
          if (n === undefined) return { committed: false, value: cur };
          const r = await post('txn', { p: full(p), expect: JSON.stringify(cur), v: n });
          if (r.ok) return { committed: true, value: r.v };
        }
        return { committed: false, value: null };
      },
      onDisconnectRemove: p => post('ondc', { cid, p: full(p) }),
      cancelOnDisconnect: p => post('ondc', { cid, p: full(p), cancel: true }),
      onConnected(cb) {
        const st = () => cb(!!es && es.readyState === 1);
        es.addEventListener('open', st); es.addEventListener('error', st); st();
        return () => { es.removeEventListener('open', st); es.removeEventListener('error', st); };
      }
    };
  }

  const params = new URLSearchParams(location.search);
  window.QDB = params.has('mock') ? mockBackend() : (params.has('offline') ? null : firebaseBackend());
})();
