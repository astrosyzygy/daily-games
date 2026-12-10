/* Star Drift Jukebox — PJ-owned tracks only. Starts only on a user tap. */
(function () {
  'use strict';
  var me = document.currentScript;
  var base = me ? me.src.replace(/[^/]*$/, '') : '';
  var TRACKS = [
    { id: 'warp', name: 'Warp Drive Phonk', src: 'music/warp-drive-phonk.mp3' },
    { id: 'nm1', name: 'Nightmare Riff', src: 'music/nightmare-riff.mp3' },
    { id: 'nm2', name: 'Nightmare Riff II', src: 'music/nightmare-riff-2.mp3' }
  ];
  var KEY = 'stardrift_jukebox';
  var st = { i: 0, vol: 0.6, mute: false, shuffle: false, loop: 'all', on: false };
  try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  if (!(st.i >= 0 && st.i < TRACKS.length)) st.i = 0;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }

  var au = new Audio();
  au.preload = 'none';
  au.setAttribute('data-jukebox', '1');
  var duckF = 1, duckT = null, wasPlayingHidden = false;
  function applyVol() { au.volume = st.mute ? 0 : Math.max(0, Math.min(1, st.vol * duckF)); }
  function load(i) { st.i = (i + TRACKS.length) % TRACKS.length; au.src = base + TRACKS[st.i].src; au.loop = st.loop === 'one'; save(); render(); }

  function pauseOthers() {
    document.querySelectorAll('audio,video').forEach(function (m) {
      if (m !== au && !m.paused && (m.loop || m.hasAttribute('data-bgm'))) { try { m.pause(); } catch (e) {} }
    });
    try { window.dispatchEvent(new CustomEvent('jukebox:play')); } catch (e) {}
  }
  function play() {
    if (!au.src) load(st.i);
    applyVol();
    var p = au.play();
    if (p && p.then) p.then(function () { st.on = true; save(); pauseOthers(); render(); })
      .catch(function () { st.on = false; render(); });
  }
  function pause() { au.pause(); st.on = false; save(); render(); }
  function next(dir) {
    var n;
    if (st.shuffle && TRACKS.length > 1) { do { n = Math.floor(Math.random() * TRACKS.length); } while (n === st.i); }
    else n = st.i + (dir || 1);
    load(n); play();
  }
  au.addEventListener('ended', function () {
    if (st.loop === 'off' && !st.shuffle && st.i === TRACKS.length - 1) { st.on = false; save(); render(); return; }
    next(1);
  });
  au.addEventListener('error', function () { st.on = false; render(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { wasPlayingHidden = !au.paused; if (wasPlayingHidden) au.pause(); }
    else if (wasPlayingHidden) { wasPlayingHidden = false; au.play().catch(function () {}); }
  });

  /* ---- UI ---- */
  var css = '' +
    '#jbBtn{position:fixed;left:calc(env(safe-area-inset-left) + 10px);bottom:calc(env(safe-area-inset-bottom) + 10px);z-index:30;width:42px;height:42px;border-radius:50%;border:1px solid rgba(79,216,255,.35);background:rgba(8,11,28,.72);color:#4fd8ff;display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);padding:0}' +
    '#jbBtn svg{width:20px;height:20px}#jbBtn.on{box-shadow:0 0 14px rgba(79,216,255,.55);color:#ff4f9a;border-color:rgba(255,79,154,.5)}' +
    '#jbBtn.on svg{animation:jbp 1s ease-in-out infinite}@keyframes jbp{50%{transform:scale(1.15)}}' +
    '#jbPanel{position:fixed;left:calc(env(safe-area-inset-left) + 10px);bottom:calc(env(safe-area-inset-bottom) + 60px);z-index:31;width:min(280px,calc(100vw - 20px));box-sizing:border-box;background:rgba(8,11,28,.96);border:1px solid rgba(79,216,255,.3);border-radius:16px;padding:12px;color:#e8f1ff;font:14px system-ui,-apple-system,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.6)}' +
    '#jbPanel.hide,#jbBtn.hide{display:none}' +
    '#jbPanel h3{margin:0 0 8px;font:700 13px Orbitron,system-ui,sans-serif;letter-spacing:.16em;color:#4fd8ff;display:flex;justify-content:space-between;align-items:center}' +
    '#jbPanel h3 button{background:none;border:0;color:#8a95b5;font-size:18px;cursor:pointer;padding:0 4px}' +
    '.jbT{display:flex;align-items:center;gap:8px;width:100%;text-align:left;background:rgba(79,216,255,.06);border:1px solid transparent;color:#e8f1ff;border-radius:10px;padding:10px;margin:0 0 6px;cursor:pointer;font:inherit;touch-action:manipulation}' +
    '.jbT.cur{border-color:rgba(255,79,154,.6);background:rgba(255,79,154,.12)}.jbT i{font-style:normal;color:#ff4f9a;width:14px}' +
    '.jbRow{display:flex;gap:6px;justify-content:space-between;margin:8px 0}' +
    '.jbRow button{flex:1;min-height:40px;background:rgba(79,216,255,.08);border:1px solid rgba(79,216,255,.25);color:#e8f1ff;border-radius:10px;cursor:pointer;font:600 13px system-ui,sans-serif;touch-action:manipulation}' +
    '.jbRow button.act{background:rgba(79,216,255,.28);color:#fff}' +
    '.jbVol{display:flex;align-items:center;gap:8px}.jbVol input{flex:1;accent-color:#4fd8ff}' +
    '.jbNote{color:#8a95b5;font-size:11px;margin-top:6px;text-align:center}';
  var sty = document.createElement('style'); sty.textContent = css; document.head.appendChild(sty);

  var NOTE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 18V5l12-2v13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
  var btn = document.createElement('button');
  btn.id = 'jbBtn'; btn.type = 'button'; btn.setAttribute('aria-label', 'Jukebox'); btn.innerHTML = NOTE;
  var panel = document.createElement('div'); panel.id = 'jbPanel'; panel.className = 'hide';
  panel.innerHTML = '<h3>JUKEBOX<button type="button" data-a="close" aria-label="Close">✕</button></h3>' +
    '<div id="jbList"></div>' +
    '<div class="jbRow"><button type="button" data-a="prev" aria-label="Previous">⏮</button><button type="button" data-a="play" id="jbPlay" aria-label="Play">▶</button><button type="button" data-a="next" aria-label="Next">⏭</button></div>' +
    '<div class="jbRow"><button type="button" data-a="shuffle" id="jbShuf">Shuffle</button><button type="button" data-a="loop" id="jbLoop">Loop all</button><button type="button" data-a="mute" id="jbMute">Mute</button></div>' +
    '<div class="jbVol"><span>Vol</span><input type="range" min="0" max="100" id="jbVolR" aria-label="Volume"></div>' +
    '<div class="jbNote">Music by Astrosyzygy</div>';
  function stop(e) { e.stopPropagation(); }
  [btn, panel].forEach(function (el) { ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'keydown'].forEach(function (t) { el.addEventListener(t, stop); }); });

  function render() {
    if (!panel.isConnected) return;
    var L = panel.querySelector('#jbList'); L.innerHTML = '';
    TRACKS.forEach(function (t, k) {
      var b = document.createElement('button'); b.type = 'button';
      b.className = 'jbT' + (k === st.i ? ' cur' : '');
      b.innerHTML = '<i>' + (k === st.i && st.on ? '♪' : '') + '</i>';
      b.appendChild(document.createTextNode(t.name));
      b.onclick = function () { if (k === st.i && st.on) pause(); else { load(k); play(); } };
      L.appendChild(b);
    });
    panel.querySelector('#jbPlay').textContent = st.on ? '❚❚' : '▶';
    panel.querySelector('#jbShuf').classList.toggle('act', st.shuffle);
    panel.querySelector('#jbLoop').textContent = st.loop === 'one' ? 'Loop one' : st.loop === 'off' ? 'Loop off' : 'Loop all';
    panel.querySelector('#jbLoop').classList.toggle('act', st.loop !== 'off');
    panel.querySelector('#jbMute').classList.toggle('act', st.mute);
    panel.querySelector('#jbMute').textContent = st.mute ? 'Muted' : 'Mute';
    panel.querySelector('#jbVolR').value = Math.round(st.vol * 100);
    btn.classList.toggle('on', st.on);
  }
  panel.addEventListener('click', function (e) {
    var a = e.target.closest('[data-a]'); if (!a) return;
    var act = a.getAttribute('data-a');
    if (act === 'close') panel.classList.add('hide');
    else if (act === 'play') st.on ? pause() : play();
    else if (act === 'next') next(1);
    else if (act === 'prev') next(-1);
    else if (act === 'shuffle') { st.shuffle = !st.shuffle; save(); render(); }
    else if (act === 'loop') { st.loop = st.loop === 'all' ? 'one' : st.loop === 'one' ? 'off' : 'all'; au.loop = st.loop === 'one'; save(); render(); }
    else if (act === 'mute') { st.mute = !st.mute; applyVol(); save(); render(); }
  });
  btn.addEventListener('click', function () { panel.classList.toggle('hide'); render(); });

  /* optional: hide the button while a selector matches (e.g. chat open) */
  var hideSel = me && me.getAttribute('data-hide-when');
  function checkHide() {
    var h = false; try { h = !!(hideSel && document.querySelector(hideSel)); } catch (e) {}
    if (btn.classList.contains('hide') !== h) btn.classList.toggle('hide', h);
    if (h && !panel.classList.contains('hide')) panel.classList.add('hide');
  }

  function mount() {
    document.body.appendChild(btn); document.body.appendChild(panel);
    panel.querySelector('#jbVolR').addEventListener('input', function (e) { st.vol = e.target.value / 100; if (st.vol > 0) st.mute = false; applyVol(); save(); render(); });
    if (hideSel) { new MutationObserver(function (recs) { for (var r of recs) { if (r.target !== btn && r.target !== panel && !panel.contains(r.target)) { checkHide(); return; } } }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] }); checkHide(); }
    var wanted = st.on;
    load(st.i); st.on = false; render();
    /* resume last choice on first tap anywhere (autoplay rules) */
    if (wanted) {
      var first = function (e) {
        if (e.target && e.target.closest && e.target.closest('#jbBtn,#jbPanel')) return;
        document.removeEventListener('pointerdown', first, true); play();
      };
      document.addEventListener('pointerdown', first, true);
    }
  }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);

  window.Jukebox = {
    play: play, pause: pause, next: next, tracks: TRACKS,
    isPlaying: function () { return !au.paused; },
    /* briefly lower music under a big game sound */
    duck: function (ms, f) { duckF = f || 0.45; applyVol(); clearTimeout(duckT); duckT = setTimeout(function () { duckF = 1; applyVol(); }, ms || 350); },
    open: function () { panel.classList.remove('hide'); render(); }
  };
})();
