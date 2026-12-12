import { TRICKS, BY_ID, CATS, LEVELS, VIDEOS } from './data.js';
import { gamesView, gamesTitle, initGames, leaveGame } from './games.js';

const STATUS = ['Not yet', 'Trying', 'Landed', 'Clean'];
const KEY = 'tricktree.v1';
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------- state (localStorage) ----------
let state = load();
function load() {
  try { return { tricks: {}, stance: 'regular', ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch { return { tricks: {}, stance: 'regular' }; }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }
const my = (id) => state.tricks[id] || {};
function set(id, patch) {
  const next = { ...my(id), ...patch };
  for (const k of Object.keys(next)) if (next[k] === '' || next[k] === false || next[k] == null || next[k] === 0) delete next[k];
  if (Object.keys(next).length) state.tricks[id] = next; else delete state.tricks[id];
  save();
}
const status = (id) => my(id).s || 0;
const unlocked = (t) => t.pre.every((p) => status(p) >= 2);
const missing = (t) => t.pre.filter((p) => status(p) < 2);
const unlocks = (id) => TRICKS.filter((t) => t.pre.includes(id));

// ---------- clips (IndexedDB, stays on this phone) ----------
const db = new Promise((res, rej) => {
  const r = indexedDB.open('tricktree-clips', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('clips', { keyPath: 'id', autoIncrement: true }).createIndex('trick', 'trick');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
async function tx(mode, fn) {
  const d = await db;
  return new Promise((res, rej) => {
    const t = d.transaction('clips', mode);
    const out = fn(t.objectStore('clips'));
    t.oncomplete = () => res(out.result);
    t.onerror = () => rej(t.error);
  });
}
const clipsFor = (trick) => tx('readonly', (s) => s.index('trick').getAll(trick));
const addClip = (trick, blob) => tx('readwrite', (s) => s.add({ trick, blob, date: Date.now() }));
const delClip = (id) => tx('readwrite', (s) => s.delete(id));

// ---------- helpers ----------
function ytId(url) {
  const m = String(url).match(/(?:youtu\.be\/|v=|shorts\/|embed\/|live\/)([\w-]{11})/);
  return m ? m[1] : null;
}
const embed = (id) => `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1`;
const searchUrl = (t, who) => 'https://www.youtube.com/results?search_query=' +
  encodeURIComponent(`${who} how to ${t.name} snowboard ${state.stance === 'goofy' ? 'goofy' : ''}`.trim());
const dot = (id) => `<i class="dot s${status(id)}"></i>`;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.hidden = false; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => { el.classList.remove('show'); setTimeout(() => (el.hidden = true), 250); }, 2200);
}
function row(t, sub) {
  const lock = !unlocked(t) && status(t.id) < 2;
  return `<a class="row ${lock ? 'locked' : ''}" href="#/t/${t.id}" style="--c:${CAT_COL[t.cat]}">
    ${lock ? '<span class="lock">🔒</span>' : dot(t.id)}
    <div class="main"><div class="name">${esc(t.name)} ${my(t.id).goal ? '<span class="star">★</span>' : ''}</div>
    <div class="sub">${sub ?? (lock ? 'Needs ' + missing(t).map((p) => BY_ID[p].name).join(', ') : CATS[t.cat] + ' · ' + LEVELS[t.level])}</div></div>
    <span class="chev">›</span></a>`;
}
const fmtDate = (d) => new Date(d + 'T00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
function daysLeft(d) {
  const n = Math.round((new Date(d + 'T00:00') - new Date(new Date().toDateString())) / 864e5);
  return n < 0 ? `${-n}d late` : n === 0 ? 'today' : `${n}d left`;
}

// ---------- views ----------
let filter = 'all', treeMode = 'list', zoom = 0.8, query = '';
const views = {
  goals() {
    const goals = TRICKS.filter((t) => my(t.id).goal)
      .sort((a, b) => (my(a.id).due || '9').localeCompare(my(b.id).due || '9'));
    const ready = TRICKS.filter((t) => unlocked(t) && status(t.id) === 0 && !my(t.id).goal).slice(0, 8);
    const trying = TRICKS.filter((t) => status(t.id) === 1 && !my(t.id).goal);
    const landed = TRICKS.filter((t) => status(t.id) >= 2).length;
    return `
      <button class="dice-btn" id="roll"><span class="mini-die">🎲</span><span><b>Roll a trick</b><br><small>Can't decide? Let the dice pick.</small></span></button>
      <div class="card">
        <div style="display:flex;justify-content:space-between;margin-bottom:8px"><b>Season progress</b><span class="muted">${landed}/${TRICKS.length} landed</span></div>
        <div class="bar"><i style="width:${(100 * landed) / TRICKS.length}%"></i></div>
        <div class="stats">
          <div><b>${goals.length}</b><span>Goals</span></div>
          <div><b>${TRICKS.filter((t) => status(t.id) === 1).length}</b><span>Trying</span></div>
          <div><b>${TRICKS.filter((t) => status(t.id) === 3).length}</b><span>Clean</span></div>
        </div>
      </div>
      <h2>Goals</h2>
      ${goals.length ? `<div class="list">${goals.map((t) => row(t, `${STATUS[status(t.id)]}${my(t.id).due ? ' · by ' + fmtDate(my(t.id).due) + ' (' + daysLeft(my(t.id).due) + ')' : ''}`)).join('')}</div>`
        : '<p class="muted">No goals yet. Open a trick and tap ★ Set as goal.</p>'}
      ${trying.length ? `<h2>Working on</h2><div class="list">${trying.map((t) => row(t)).join('')}</div>` : ''}
      <h2>Ready to learn</h2>
      ${ready.length ? `<div class="list">${ready.map((t) => row(t)).join('')}</div>` : '<p class="muted">Nothing new unlocked. Land your current tricks to open more.</p>'}`;
  },

  tree() {
    const cats = ['all', ...Object.keys(CATS)];
    const q = query.trim().toLowerCase();
    const list = TRICKS.filter((t) => (filter === 'all' || t.cat === filter) && (!q || t.name.toLowerCase().includes(q)));
    let html = `<div class="seg" style="grid-template-columns:1fr 1fr;margin-bottom:10px">
      <button data-mode="list" class="${treeMode === 'list' ? 'on' : ''}">☰ List</button><button data-mode="map" class="${treeMode === 'map' ? 'on' : ''}">⋔ Map</button></div>
`;
    if (treeMode === 'map') return html + mapView();
    if (!list.length) return html + `<input type="search" id="search" class="search" placeholder="Search tricks…" value="${esc(query)}"><p class="empty">No tricks match "${esc(query)}"</p>`;
    html += `<input type="search" id="search" class="search" placeholder="Search tricks…" value="${esc(query)}">
      <div class="chips">${cats.map((c) => `<button class="chip ${filter === c ? 'on' : ''}" data-filter="${c}">${c === 'all' ? 'All' : CATS[c]}</button>`).join('')}</div>`;
    for (let lv = 1; lv <= 4; lv++) {
      const ts = list.filter((t) => t.level === lv);
      if (!ts.length) continue;
      const done = ts.filter((t) => status(t.id) >= 2).length;
      html += `<h2>${LEVELS[lv]} · ${done}/${ts.length}</h2><div class="list">${ts.map((t) => row(t)).join('')}</div>`;
    }
    return html;
  },

  me() {
    const per = Object.entries(CATS).map(([c, name]) => {
      const ts = TRICKS.filter((t) => t.cat === c), d = ts.filter((t) => status(t.id) >= 2).length;
      return `<div style="margin:10px 0"><div style="display:flex;justify-content:space-between;font-size:14px"><span>${name}</span><span class="muted">${d}/${ts.length}</span></div><div class="bar"><i style="width:${(100 * d) / ts.length}%"></i></div></div>`;
    }).join('');
    return `
      <h2>Progress</h2><div class="card">${per}</div>
      <h2>Stance</h2>
      <div class="card"><div class="seg" style="grid-template-columns:1fr 1fr">
        ${['regular', 'goofy'].map((s) => `<button data-stance="${s}" class="${state.stance === s ? 'on' : ''}">${s[0].toUpperCase() + s.slice(1)}</button>`).join('')}
      </div><p class="muted" style="margin:8px 0 0">Lesson search adds "goofy" so you get mirrored videos.</p></div>
      <h2>Share</h2>
      <div class="card"><div class="btns"><button class="btn primary" id="share">Send app to friends</button></div>
      <p class="muted" style="margin:8px 0 0">Free. Everyone's progress stays on their own phone. Install: Chrome menu ⋮ → Add to Home screen.</p></div>
      <h2>Backup</h2>
      <div class="card"><div class="btns">
        <button class="btn" id="export">Save backup</button>
        <label class="btn">Load backup<input type="file" id="import" accept="application/json" hidden></label>
      </div><p class="muted" style="margin:8px 0 0">Progress, goals and lesson links. Video clips aren't included.</p></div>
      <p class="muted" style="text-align:center;margin-top:18px">Version 13</p>
      <div class="btns" style="margin-top:18px"><button class="btn danger" id="reset">Reset all progress</button></div>`;
  },

  async trick(id) {
    const t = BY_ID[id];
    if (!t) return '<p>Trick not found.</p>';
    const m = my(id), vid = (m.video && ytId(m.video)) || VIDEOS[id], lock = !unlocked(t);
    const clips = await clipsFor(id).catch(() => []);
    return `
      <div class="hero" style="--c:${CAT_COL[t.cat]}">
        <div class="hero-cat">${CATS[t.cat]}</div>
        <div class="hero-lv">${[1, 2, 3, 4].map((n) => `<i class="${n <= t.level ? 'on' : ''}"></i>`).join('')}<span>${LEVELS[t.level]}</span></div>
        <p>${esc(t.about)}</p>
      </div>
      <div class="seg status" style="--i:${m.s || 0}" data-s="${m.s || 0}"><span class="pill"></span>${STATUS.map((s, i) => `<button data-s="${i}" class="${(m.s || 0) === i ? 'on' : ''}">${s}</button>`).join('')}</div>
      <div class="btns" style="margin-top:10px"><button class="btn goal ${m.goal ? 'on' : ''}" id="goal">★ ${m.goal ? 'Goal' : 'Set as goal'}</button></div>
      ${m.goal ? `<label class="field">Target date</label><input type="date" id="due" value="${esc(m.due || '')}">` : ''}

      ${t.pre.length ? `<h2>Learn first</h2><div class="chips">${t.pre.map((p) => `<a class="chip ${status(p) >= 2 ? 'ok' : 'no'}" href="#/t/${p}">${status(p) >= 2 ? '✓' : '✗'} ${esc(BY_ID[p].name)}</a>`).join('')}</div>
        ${lock ? '<p class="muted" style="margin:2px 4px">Land the red ones first.</p>' : ''}` : ''}

      <h2>Lesson</h2>
      ${vid ? `<div class="video"><iframe src="${embed(vid)}" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe></div>` : ''}
      <div class="btns">
        <a class="btn ${vid ? '' : 'primary'}" href="${searchUrl(t, 'Snowboard Pro Camp')}" target="_blank" rel="noopener">▶ Pro Camp</a>
        <a class="btn" href="${searchUrl(t, 'Snowboard Addiction')}" target="_blank" rel="noopener">▶ SBA</a>
        <button class="btn" id="pin">${m.video ? 'Change my video' : vid ? 'Use another video' : '📌 Pin a video'}</button>
      </div>
      ${vid ? '' : '<p class="muted" style="margin:8px 4px 0">Found a good one? In YouTube tap Share → Copy link, then Pin a video. It plays here from then on.</p>'}

      <h2>How to</h2>
      <div class="card"><ol class="steps">${t.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
        <div class="warn"><b>Common mistake:</b> ${esc(t.mistake)}</div></div>

      <h2>Your attempts</h2>
      <div class="btns" style="margin-bottom:10px">
        <label class="btn primary">🎥 Film attempt<input type="file" id="rec" accept="video/*" capture="environment" hidden></label>
        <label class="btn">Add from gallery<input type="file" id="pick" accept="video/*" hidden></label>
      </div>
      ${clips.length ? clips.reverse().map((c) => `<div class="clip">
          <div class="video"><video src="${URL.createObjectURL(c.blob)}" controls playsinline preload="metadata"></video></div>
          <div class="meta"><span>${new Date(c.date).toLocaleDateString()}</span><span class="btns" style="flex:none">
            ${vid ? `<button class="btn" data-compare="${c.id}">Compare with lesson</button>` : ''}
            <button class="btn danger" data-del="${c.id}">Delete</button></span></div></div>`).join('')
        : '<p class="muted" style="margin:0 4px">Film yourself and check it against the lesson. Clips stay on this phone.</p>'}

      ${unlocks(id).length ? `<h2>Unlocks</h2><div class="chips">${unlocks(id).map((u) => `<a class="chip" href="#/t/${u.id}">${esc(u.name)}</a>`).join('')}</div>` : ''}

      <h2>Notes</h2>
      <textarea id="note" placeholder="What worked, what to fix next time…">${esc(m.note || '')}</textarea>`;
  },
};

// ---------- router ----------
async function render() {
  const [, page = 'goals', id] = location.hash.split('/');
  const isTrick = page === 't', isGame = page === 'games';
  leaveGame(isGame ? id : null);
  $('#title').textContent = isTrick ? BY_ID[id]?.name || 'Trick' : isGame ? gamesTitle(id) : { goals: 'Trick Tree', tree: 'All tricks', me: 'Me' }[page] || 'Trick Tree';
  $('#back').hidden = !isTrick && !(isGame && id);
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === page));
  const html = isTrick ? await views.trick(id) : isGame ? gamesView(id) : (views[page] || views.goals)();
  const v = $('#view'); v.innerHTML = html;
  if (render.last !== location.hash) { v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter'); }
  if (!isTrick || render.last !== location.hash) scrollTo(0, 0);
  render.last = location.hash;
  const map = $('#map'); if (map) { map.scrollTop = Math.max(0, map.dataset.start * zoom - 40); pinch(map); }
}
addEventListener('hashchange', () => { document.querySelectorAll('.sheet-wrap').forEach((x) => x.remove()); render(); });
$('#back').onclick = () => (history.length > 1 ? history.back() : (location.hash = '#/goals'));

// ---------- events ----------
const curId = () => location.hash.split('/')[2];
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const id = curId();
  if (b.dataset.filter) { filter = b.dataset.filter; render(); }
  else if (b.dataset.mode) { treeMode = b.dataset.mode; render(); }
  else if (b.dataset.mapmode) { mapMode = b.dataset.mapmode; focusId = null; render(); }
  else if (b.dataset.zoom) { const m = $('#map'), r = m.getBoundingClientRect(); setZoom(m, zoom * (+b.dataset.zoom > 0 ? 1.25 : 0.8), r.left + r.width / 2, r.top + r.height / 2); }
  else if (b.id === 'roll') openDice();
  else if (b.id === 'reroll') rollDice();
  else if (b.dataset.dicecat != null && !rolling) { diceCat = b.dataset.dicecat; openDice(); }
  else if (b.id === 'dice-close') closeDice();
  else if (b.dataset.s != null) {
    const s = +b.dataset.s, before = status(id); if (s === before) return;
    set(id, { s });
    const seg = b.parentElement; seg.style.setProperty('--i', s); seg.dataset.s = s;
    seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    const opened = s >= 2 && before < 2 ? unlocks(id).filter((u) => unlocked(u) && status(u.id) === 0) : [];
    if (s >= 2 && before < 2) {
      burst(b); navigator.vibrate?.([20, 30, 50]);
      toast(opened.length ? `🎉 Unlocked: ${opened.map((u) => u.name).join(', ')}` : s === 3 ? '★ Clean!' : '🎉 Landed!');
    } else toast(STATUS[s]);
    setTimeout(render, 450);
  }
  else if (b.id === 'goal') { set(id, { goal: !my(id).goal, due: my(id).goal ? '' : my(id).due }); render(); }
  else if (b.id === 'pin') {
    pinSheet(id);
  }
  else if (b.dataset.del) { if (confirm('Delete this clip?')) { await delClip(+b.dataset.del); render(); } }
  else if (b.dataset.compare) compare(id, +b.dataset.compare);
  else if (b.dataset.stance) { state.stance = b.dataset.stance; save(); render(); }
  else if (b.id === 'share') {
    const data = { title: 'Trick Tree', text: 'Free snowboard trick tree with lessons and goals:', url: location.href.split('#')[0] };
    if (navigator.share) navigator.share(data).catch(() => {});
    else { await navigator.clipboard?.writeText(data.url); toast('Link copied'); }
  }
  else if (b.id === 'export') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' }));
    a.download = `trick-tree-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  }
  else if (b.id === 'reset') {
    if (confirm('Reset all progress, goals and notes? Clips stay.')) { state = { tricks: {}, stance: state.stance }; save(); render(); }
  }
});

document.addEventListener('change', async (e) => {
  const el = e.target, id = curId();
  if (el.id === 'due') set(id, { due: el.value });
  else if (el.id === 'note') set(id, { note: el.value });
  else if ((el.id === 'rec' || el.id === 'pick') && el.files[0]) {
    try { await addClip(id, el.files[0]); toast('Clip saved'); if (status(id) === 0) set(id, { s: 1 }); render(); }
    catch { toast('Could not save clip (storage full?)'); }
  }
  else if (el.id === 'import' && el.files[0]) {
    try {
      const d = JSON.parse(await el.files[0].text());
      if (typeof d.tricks !== 'object') throw 0;
      state = { tricks: {}, stance: 'regular', ...d }; save(); toast('Backup loaded'); render();
    } catch { toast('Not a Trick Tree backup'); }
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'note') set(curId(), { note: e.target.value });
  if (e.target.id === 'search') { query = e.target.value; const pos = e.target.selectionStart; render().then(() => { const i = $('#search'); i.focus(); i.setSelectionRange(pos, pos); }); }
});

async function compare(id, clipId) {
  const clip = (await clipsFor(id)).find((c) => c.id === clipId);
  const o = $('#overlay');
  o.innerHTML = `<button class="close" aria-label="Close">✕</button>
    <div class="half"><iframe src="${embed((my(id).video && ytId(my(id).video)) || VIDEOS[id])}" allow="encrypted-media; fullscreen" allowfullscreen></iframe></div>
    <div class="half"><video src="${URL.createObjectURL(clip.blob)}" controls playsinline loop></video></div>`;
  o.hidden = false;
  history.pushState(null, '', location.hash + '/compare');
  const close = () => { o.hidden = true; o.innerHTML = ''; };
  $('.close', o).onclick = () => history.back();
  addEventListener('popstate', close, { once: true });
}

// ---------- visual tree map ----------
// Lanes = groups (rows), columns = steps (how many tricks come before).
const CAT_COL = { base: '#4fc3f7', ground: '#ba68c8', air: '#ffb74d', spin: '#f06292', jib: '#81c784', pipe: '#90a4ae' };
const DEPTH = {};
const depthOf = (id) => DEPTH[id] ?? (DEPTH[id] = BY_ID[id].pre.length ? 1 + Math.max(...BY_ID[id].pre.map(depthOf)) : 0);
TRICKS.forEach((t) => depthOf(t.id));
const KIDS = {}; TRICKS.forEach((t) => t.pre.forEach((p) => (KIDS[p] ||= []).push(t.id)));
let mapMode = 'all', focusId = null;
const W = 156, H = 38, CX = 196, RY = 48, P = 16, TOP = 34, LANE_HEAD = 26, LANE_GAP = 14;

function mapLayout(ids) {
  const set = new Set(ids);
  const cols = [...new Set(ids.map((id) => DEPTH[id]))].sort((a, b) => a - b);
  const colOf = Object.fromEntries(cols.map((d, i) => [d, i]));
  const lanes = Object.keys(CATS).filter((c) => ids.some((id) => BY_ID[id].cat === c));
  const cell = {};                         // lane -> col -> [ids]
  for (const id of ids) ((cell[BY_ID[id].cat] ||= {})[colOf[DEPTH[id]]] ||= []).push(id);
  const pos = {}, y = {};
  let top = TOP;
  const laneBox = {};
  for (const lane of lanes) {
    const rows = Math.max(...Object.values(cell[lane]).map((a) => a.length));
    laneBox[lane] = { y: top, h: LANE_HEAD + rows * RY + 6 };
    for (const [c, arr] of Object.entries(cell[lane])) arr.forEach((id, i) => { pos[id] = { c: +c, r: i, lane }; });
    top += laneBox[lane].h + LANE_GAP;
  }
  const place = () => ids.forEach((id) => { const p = pos[id]; y[id] = laneBox[p.lane].y + LANE_HEAD + p.r * RY; });
  place();
  // order each cell by where its prerequisites sit, so lines cross less
  for (let it = 0; it < 4; it++) {
    for (const lane of lanes) for (const arr of Object.values(cell[lane])) {
      const key = (id) => { const ps = BY_ID[id].pre.filter((p) => set.has(p)); return ps.length ? ps.reduce((s, p) => s + y[p], 0) / ps.length : y[id]; };
      arr.sort((a, b) => key(a) - key(b)).forEach((id, i) => (pos[id].r = i));
    }
    place();
  }
  const xy = (id) => [P + pos[id].c * CX, y[id]];
  return { set, cols, lanes, laneBox, xy, w: P * 2 + (cols.length - 1) * CX + W, h: top };
}

function related(id) {
  const up = new Set(), down = new Set();
  const goUp = (x) => BY_ID[x].pre.forEach((p) => { if (!up.has(p)) { up.add(p); goUp(p); } });
  const goDown = (x) => (KIDS[x] || []).forEach((k) => { if (!down.has(k)) { down.add(k); goDown(k); } });
  goUp(id); goDown(id);
  return { up, down };
}

function mapIds() {
  if (mapMode === 'mine') {
    const ids = TRICKS.filter((t) => status(t.id) >= 1 || unlocked(t)).map((t) => t.id);
    return ids.length ? ids : TRICKS.filter((t) => !t.pre.length).map((t) => t.id);
  }
  return TRICKS.map((t) => t.id);
}

function mapSvg() {
  const L = mapLayout(mapIds());
  const rel = focusId && L.set.has(focusId) ? related(focusId) : null;
  const inFocus = (id) => !rel || id === focusId || rel.up.has(id) || rel.down.has(id);
  let g = '';
  // lanes
  L.lanes.forEach((lane, i) => {
    const b = L.laneBox[lane];
    g += `<rect x="0" y="${b.y - 6}" width="${L.w}" height="${b.h}" rx="16" class="lane" style="--c:${CAT_COL[lane]}"/>
      <text x="${P}" y="${b.y + 12}" class="lane-label" fill="${CAT_COL[lane]}">${CATS[lane].toUpperCase()}</text>`;
  });
  // step headers
  L.cols.forEach((_, i) => { g += `<text x="${P + i * CX + W / 2}" y="20" class="step">STEP ${i + 1}</text>`; });
  // edges
  for (const id of L.set) for (const p of BY_ID[id].pre) {
    if (!L.set.has(p)) continue;
    const [x1, y1] = L.xy(p), [x2, y2] = L.xy(id);
    const a = x1 + W, b = y1 + H / 2, c = y2 + H / 2, m = (a + x2) / 2;
    const cross = BY_ID[p].cat !== BY_ID[id].cat;
    const hot = rel && ((rel.up.has(p) || p === focusId) && (rel.up.has(id) || id === focusId) || (rel.down.has(id) && (rel.down.has(p) || p === focusId)));
    const cls = ['edge', cross && 'cross', status(p) >= 2 && 'done', hot && 'hot', rel && !hot && 'dim'].filter(Boolean).join(' ');
    g += `<path d="M${a},${b} C${m},${b} ${m},${c} ${x2},${c}" class="${cls}"/>`;
  }
  // nodes
  for (const id of L.set) {
    const t = BY_ID[id], [x, y] = L.xy(id), s = status(id), lock = !unlocked(t) && s < 2;
    const state = s === 3 ? 'clean' : s === 2 ? 'landed' : s === 1 ? 'trying' : lock ? 'locked' : 'ready';
    const icon = { clean: '★', landed: '✓', trying: '◐', locked: '🔒', ready: '' }[state];
    const label = t.name.length > 18 ? t.name.slice(0, 17) + '…' : t.name;
    g += `<g class="node ${state} ${id === focusId ? 'focus' : ''} ${inFocus(id) ? '' : 'dim'}" data-node="${id}" style="--c:${CAT_COL[t.cat]};--d:${L.xy(id)[0] / CX * 40}ms">
      <rect x="${x}" y="${y}" width="${W}" height="${H}" rx="12" class="box"/>
      <circle cx="${x + 16}" cy="${y + H / 2}" r="${icon ? 9 : 5}" class="badge"/>
      <text x="${x + 16}" y="${y + H / 2 + 4}" class="icon">${icon}</text>
      <text x="${x + 32}" y="${y + H / 2 + 5}" class="name">${esc(label)}</text></g>`;
  }
  return { html: g, w: L.w, h: L.h };
}

function focusSheet() {
  if (!focusId) return '';
  const t = BY_ID[focusId], miss = missing(t), un = (KIDS[focusId] || []).length, s = status(focusId);
  const line = s >= 2 ? `${STATUS[s]} ✓ · unlocks ${un} trick${un === 1 ? '' : 's'}` : miss.length ? `Learn first: ${miss.map((p) => BY_ID[p].name).join(', ')}` : 'Ready to learn now';
  return `<div class="sheet-in"><span class="dot-c" style="background:${CAT_COL[t.cat]}"></span>
    <div class="main"><b>${esc(t.name)}</b><div class="muted">${esc(line)}</div></div>
    <a class="btn primary" href="#/t/${t.id}">Open</a></div>`;
}

function mapView() {
  const m = mapSvg();
  return `<div class="map-bar">
      <div class="seg small"><button data-mapmode="all" class="${mapMode === 'all' ? 'on' : ''}">All tricks</button><button data-mapmode="mine" class="${mapMode === 'mine' ? 'on' : ''}">My path</button></div>
      <div class="legend"><span><i class="lg landed"></i>Landed</span><span><i class="lg ready"></i>Ready</span><span><i class="lg locked"></i>Locked</span></div>
    </div>
    <div id="map" data-start="0"><svg viewBox="0 0 ${m.w} ${m.h}" data-w="${m.w}" style="width:${m.w * zoom}px">${m.html}</svg></div>
    <div id="focus" class="${focusId ? 'show' : ''}">${focusSheet()}</div>
    <div class="zoom"><button data-zoom="-0.2" aria-label="Zoom out">−</button><button data-zoom="0.2" aria-label="Zoom in">+</button></div>
    <p class="muted hint">Tap a trick to see its path. Tap again to open it. Pinch to zoom.</p>`;
}
function redrawMap() {
  const svg = $('#map svg'); if (!svg) return;
  const m = mapSvg(); svg.classList.add('no-anim');
  svg.setAttribute('viewBox', `0 0 ${m.w} ${m.h}`); svg.dataset.w = m.w; svg.style.width = m.w * zoom + 'px'; svg.innerHTML = m.html;
  const f = $('#focus'); f.innerHTML = focusSheet(); f.classList.toggle('show', !!focusId);
}
document.addEventListener('click', (e) => {
  const map = e.target.closest('#map'); if (!map) return;
  const n = e.target.closest('[data-node]');
  if (n && n.dataset.node === focusId) { location.hash = `#/t/${focusId}`; return; }
  focusId = n ? n.dataset.node : null;
  navigator.vibrate?.(8);
  redrawMap();
});

// Two-finger pinch zoom on the map, keeping the point between the fingers in place.
function setZoom(map, z, cx, cy) {
  const svg = $('svg', map), r = map.getBoundingClientRect();
  const old = zoom; zoom = Math.min(2.5, Math.max(0.3, z));
  const px = cx - r.left + map.scrollLeft, py = cy - r.top + map.scrollTop;
  svg.style.width = svg.dataset.w * zoom + 'px';
  map.scrollLeft = (px * zoom) / old - (cx - r.left);
  map.scrollTop = (py * zoom) / old - (cy - r.top);
}
function pinch(map) {
  const pts = new Map(); let start = null;
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const mid = () => { const [a, b] = [...pts.values()]; return [(a.x + b.x) / 2, (a.y + b.y) / 2]; };
  map.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) start = { d: dist(), z: zoom }; });
  map.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && start) { const [cx, cy] = mid(); setZoom(map, start.z * (dist() / start.d), cx, cy); }
  });
  const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) start = null; };
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => map.addEventListener(t, up));
  // trackpad / ctrl+wheel zoom on desktop
  map.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); setZoom(map, zoom * Math.exp(-e.deltaY / 200), e.clientX, e.clientY); } }, { passive: false });
}

// Confetti from an element (landing a trick).
function burst(el) {
  const r = el.getBoundingClientRect(), box = document.createElement('div');
  box.className = 'burst'; box.style.left = r.left + r.width / 2 + 'px'; box.style.top = r.top + r.height / 2 + 'px';
  const colors = Object.values(CAT_COL);
  box.innerHTML = Array.from({ length: 26 }, (_, i) => {
    const a = (i / 26) * Math.PI * 2, d = 60 + Math.random() * 80;
    return `<i style="--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d - 30}px;--r:${Math.random() * 540}deg;background:${colors[i % colors.length]}"></i>`;
  }).join('');
  document.body.appendChild(box); setTimeout(() => box.remove(), 1100);
}

// Bottom sheet to pin your own lesson video.
function pinSheet(id) {
  const d = document.createElement('div'); d.className = 'sheet-wrap';
  d.innerHTML = `<div class="sheet"><div class="grab"></div><b>Your lesson video</b>
    <p class="muted">In YouTube tap Share → Copy link, then paste it here. Only on this phone.</p>
    <div style="display:flex;gap:8px"><input type="url" id="pin-url" placeholder="https://youtu.be/…" value="${esc(my(id).video || '')}">
    <button class="btn" id="pin-paste">Paste</button></div>
    <div class="btns" style="margin-top:12px">${my(id).video ? '<button class="btn danger" id="pin-clear">Remove</button>' : ''}<button class="btn primary" id="pin-save">Save</button></div></div>`;
  document.body.appendChild(d);
  const close = () => { d.classList.add('out'); setTimeout(() => d.remove(), 220); };
  d.onclick = async (e) => {
    if (e.target === d) return close();
    if (e.target.id === 'pin-paste') { try { $('#pin-url', d).value = await navigator.clipboard.readText(); } catch { toast('Long-press the box to paste'); } }
    if (e.target.id === 'pin-clear') { set(id, { video: '' }); close(); render(); }
    if (e.target.id === 'pin-save') {
      const url = $('#pin-url', d).value.trim();
      if (url && !ytId(url)) return toast("That isn't a YouTube link");
      set(id, { video: url }); close(); render(); toast('Video pinned');
    }
  };
}

// ---------- trick dice ----------
let diceCat = 'all', rolling = false;
const ang = { x: -20, y: 25 };   // die angle, kept between rolls so it never jumps
function dicePool() {
  return TRICKS.filter((t) => unlocked(t) && status(t.id) < 2 && (diceCat === 'all' || t.cat === diceCat));
}
function closeDice() { const d = $('#dice'); if (d) { d.classList.add('out'); setTimeout(() => d.remove(), 250); } rolling = false; }
function openDice() {
  let d = $('#dice');
  if (!d) {
    d = document.createElement('div'); d.id = 'dice';
    d.innerHTML = `<div class="dice-card">
      <button class="icon-btn dice-x" id="dice-close" aria-label="Close">✕</button>
      <div class="muted" style="margin-bottom:8px">What kind of trick?</div>
      <div class="chips" style="justify-content:center;flex-wrap:wrap">${['all', ...Object.keys(CATS)].map((c) => `<button class="chip" data-dicecat="${c}">${c === 'all' ? 'Any' : CATS[c]}</button>`).join('')}</div>
      <div class="scene"><div class="cube">${[1, 2, 3, 4, 5, 6].map((n) => `<div class="face f${n}">${'<i></i>'.repeat(n)}</div>`).join('')}</div></div>
      <div class="reel"><div class="reel-name"></div></div>
      <div class="dice-meta"></div>
      <div class="btns dice-actions"><button class="btn primary" id="reroll">🎲 Roll</button><a class="btn primary" id="dice-go" hidden>Let's go</a></div>
      <div class="confetti"></div></div>`;
    document.body.appendChild(d);
    d.addEventListener('click', (e) => { if (e.target === d) closeDice(); });
  }
  d.querySelectorAll('[data-dicecat]').forEach((b) => b.classList.toggle('on', b.dataset.dicecat === diceCat));
  const n = dicePool().length, card = $('.dice-card', d);
  card.classList.remove('landed', 'rolling'); card.classList.add('idle');
  if (!rolling && !d.dataset.posed) { const c = $('.cube', d); c.style.transition = 'none'; c.style.transform = `rotateX(${ang.x}deg) rotateY(${ang.y}deg)`; d.dataset.posed = 1; }
  $('.reel-name', d).textContent = n ? 'Ready to roll' : 'Nothing to roll';
  $('.dice-meta', d).textContent = n ? `${n} trick${n > 1 ? 's' : ''} you can learn next` : 'Land more tricks or pick another group.';
  $('#reroll', d).textContent = '🎲 Roll'; $('#reroll', d).className = 'btn primary'; $('#reroll', d).hidden = !n;
  $('#dice-go', d).hidden = true; $('.confetti', d).innerHTML = '';
}
async function rollDice() {
  if (rolling) return;
  const d = $('#dice');
  if (!d) return openDice();
  d.querySelectorAll('[data-dicecat]').forEach((b) => b.classList.toggle('on', b.dataset.dicecat === diceCat));
  const pool = dicePool(), card = $('.dice-card', d), name = $('.reel-name', d), meta = $('.dice-meta', d), go = $('#dice-go', d);
  card.classList.remove('landed', 'idle'); card.classList.add('rolling'); $('.confetti', d).innerHTML = '';
  $('#reroll', d).hidden = true;
  if (!pool.length) { card.classList.remove('rolling'); name.textContent = 'Nothing to roll'; meta.textContent = 'Land more tricks or pick another group.'; go.hidden = true; return; }
  rolling = true; go.hidden = true; meta.textContent = '';
  const pick = pool[Math.floor(Math.random() * pool.length)];
  const cube = $('.cube', d);
  // One smooth spin that slows down and stops on a face, timed with the names.
  const delays = []; for (let t = 90; t < 450; t *= 1.2) delays.push(t);
  const total = delays.reduce((a, b) => a + b, 0) + 350;
  const face = 1 + Math.floor(Math.random() * 6);
  const rot = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] }[face];
  const to = (cur, want, turns) => cur + turns * 360 + ((((want - cur) % 360) + 360) % 360);
  ang.x = to(ang.x, rot[0], 2); ang.y = to(ang.y, rot[1], 3);
  cube.style.transition = `transform ${total}ms cubic-bezier(.15,.55,.25,1)`;
  cube.style.transform = `rotateX(${ang.x}deg) rotateY(${ang.y}deg)`;
  for (const delay of delays) {
    name.textContent = pool[Math.floor(Math.random() * pool.length)].name;
    name.classList.remove('tick'); void name.offsetWidth; name.classList.add('tick');
    await new Promise((r) => setTimeout(r, delay));
  }
  await new Promise((r) => setTimeout(r, 350));
  name.textContent = pick.name;
  card.classList.remove('rolling'); card.classList.add('landed');
  meta.innerHTML = `${CATS[pick.cat]} · ${LEVELS[pick.level]}${status(pick.id) === 1 ? ' · you\'re trying this' : ''}`;
  const rr = $('#reroll', d); rr.textContent = '🎲 Roll again'; rr.className = 'btn'; rr.hidden = false;
  go.href = `#/t/${pick.id}`; go.hidden = false; go.onclick = () => closeDice();
  navigator.vibrate?.([30, 40, 60]);
  const conf = $('.confetti', d), colors = Object.values(CAT_COL);
  conf.innerHTML = Array.from({ length: 36 }, (_, i) => {
    const a = (i / 36) * Math.PI * 2, r = 120 + Math.random() * 110;
    return `<i style="--x:${Math.cos(a) * r}px;--y:${Math.sin(a) * r - 40}px;--r:${Math.random() * 720}deg;background:${colors[i % colors.length]};animation-delay:${Math.random() * 0.08}s"></i>`;
  }).join('');
  rolling = false;
}

initGames({ toast, burst, render });
if (!location.hash) history.replaceState(null, '', '#/goals');
render();
if ('serviceWorker' in navigator) {
  // When a new version takes over, reload once so the update shows right away.
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloaded) { reloaded = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
}
var reloaded = false;
