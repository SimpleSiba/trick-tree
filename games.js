// Games: Trickle (daily guess-the-trick), Grab quiz, Higher or lower.
import { TRICKS, BY_ID, CATS, LEVELS } from './data.js';

const KEY = 'tricktree.games';
let G = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(G)); } catch {} };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
let ctx = {};   // { toast, burst, render }

const DEPTH = {};
const depth = (id) => DEPTH[id] ?? (DEPTH[id] = BY_ID[id].pre.length ? 1 + Math.max(...BY_ID[id].pre.map(depth)) : 0);
TRICKS.forEach((t) => depth(t.id));
const lvBars = (n) => `<span class="lvbars">${[1, 2, 3, 4].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;

// ================= hub =================
function hub() {
  const tk = G.trickleStats || {}, gq = G.grab || {}, hl = G.hl || {};
  const today = dayNo(), doneToday = G.trickle?.[today]?.done;
  return `
    <a class="game-card g1" href="#/games/trickle">
      <div class="g-ico">🧩</div><div class="g-main"><b>Trickle</b><span>Daily guess-the-trick. Same puzzle for all your friends.</span>
      <small>${doneToday ? '✓ Done today' : `Puzzle #${today} is waiting`} · 🔥 ${tk.streak || 0} streak</small></div></a>
    <a class="game-card g2" href="#/games/grab">
      <div class="g-ico">🤙</div><div class="g-main"><b>Grab quiz</b><span>See where the hand goes, name the grab. Solo or 2 players.</span>
      <small>Best ${gq.best ?? '–'}/10</small></div></a>
    <a class="game-card g3" href="#/games/hl">
      <div class="g-ico">⇅</div><div class="g-main"><b>Higher or lower</b><span>Is the next trick harder or easier? Solo or 2 players.</span>
      <small>Best streak ${hl.best || 0}</small></div></a>`;
}

// ================= Trickle =================
const EPOCH = Date.UTC(2026, 0, 1);
function dayNo() { const d = new Date(); return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH) / 864e5); }
function dailyId(n) { let x = (n * 2654435761 + 97) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; return TRICKS[x % TRICKS.length].id; }
let practice = null;   // { answer, guesses, done }

function tState() {
  if (practice) return practice;
  const n = dayNo(); (G.trickle ||= {});
  return (G.trickle[n] ||= { answer: dailyId(n), guesses: [], done: false });
}
function cmp(g, a) {
  const A = BY_ID[a], B = BY_ID[g];
  const num = (x, y) => (x === y ? 'ok' : y > x ? 'up' : 'down');   // arrow says where the answer is
  return { cat: B.cat === A.cat ? 'ok' : 'no', level: num(B.level, A.level), step: num(depth(g), depth(a)) };
}
const ARROW = { ok: '✓', up: '↑', down: '↓', no: '✗' };
function trickle() {
  const s = tState(), A = BY_ID[s.answer], won = s.guesses.includes(s.answer), left = 6 - s.guesses.length;
  const rows = s.guesses.map((g, i) => {
    const c = cmp(g, s.answer);
    return `<div class="tg-row" style="--i:${i}"><div class="tg-name ${g === s.answer ? 'ok' : ''}">${esc(BY_ID[g].name)}</div>
      <div class="tg-cell ${c.cat}">${esc(CATS[BY_ID[g].cat])}</div>
      <div class="tg-cell ${c.level === 'ok' ? 'ok' : 'mid'}">Lv ${BY_ID[g].level} ${ARROW[c.level]}</div>
      <div class="tg-cell ${c.step === 'ok' ? 'ok' : 'mid'}">Step ${depth(g) + 1} ${ARROW[c.step]}</div></div>`;
  }).join('');
  const wrong = s.guesses.filter((g) => g !== s.answer).length;
  const hints = [];
  if (wrong >= 3 || s.done) hints.push(`<b>Hint:</b> ${esc(A.about)}`);
  if (wrong >= 5 || s.done) hints.push(`<b>Learn first:</b> ${A.pre.length ? A.pre.map((p) => esc(BY_ID[p].name)).join(', ') : 'nothing, it\'s a starting trick'}`);
  return `
    <div class="tg-head"><div><b>${practice ? 'Practice puzzle' : `Trickle #${dayNo()}`}</b><div class="muted">Guess the trick in 6 tries.</div></div>
      <div class="tg-left">${s.done ? '' : `${left} left`}</div></div>
    <div class="tg-legend muted">✓ match · ↑ answer is higher · ↓ answer is lower</div>
    <div class="tg-cols muted"><span>Trick</span><span>Group</span><span>Level</span><span>Step</span></div>
    ${rows || '<p class="muted empty-s">Type any trick to start.</p>'}
    ${hints.map((h) => `<div class="tg-hint">${h}</div>`).join('')}
    ${s.done ? `<div class="tg-end ${won ? 'win' : 'lose'}">
        <div class="tg-big">${won ? `🎉 Got it in ${s.guesses.length}!` : 'Out of guesses'}</div>
        <div>The trick was <a href="#/t/${A.id}"><b>${esc(A.name)}</b></a></div>
        <div class="btns" style="margin-top:12px">${practice ? '' : '<button class="btn primary" data-g="tshare">Share result</button>'}<button class="btn" data-g="tpractice">Random puzzle</button></div>
        ${practice ? '' : `<div class="muted" style="margin-top:10px">🔥 Streak ${G.trickleStats?.streak || 0} · Won ${G.trickleStats?.wins || 0}/${G.trickleStats?.played || 0}</div>`}</div>`
      : `<form class="tg-form" data-g="tform"><input id="tg-in" list="tg-list" placeholder="Type a trick…" autocomplete="off">
        <button class="btn primary">Guess</button></form>
        <datalist id="tg-list">${TRICKS.filter((t) => !s.guesses.includes(t.id)).map((t) => `<option value="${esc(t.name)}">`).join('')}</datalist>
        ${practice ? '' : '<button class="btn link" data-g="tpractice">Or play a random puzzle</button>'}`}`;
}
function guess(text) {
  const s = tState(), q = text.trim().toLowerCase();
  const t = TRICKS.find((x) => x.name.toLowerCase() === q) || TRICKS.filter((x) => x.name.toLowerCase().includes(q)).sort((a, b) => a.name.length - b.name.length)[0];
  if (!q || !t) return ctx.toast('Pick a trick from the list');
  if (s.guesses.includes(t.id)) return ctx.toast('Already guessed');
  s.guesses.push(t.id);
  const won = t.id === s.answer;
  if (won || s.guesses.length >= 6) {
    s.done = true;
    if (!practice) {
      const st = (G.trickleStats ||= { played: 0, wins: 0, streak: 0, best: 0 });
      st.played++; if (won) { st.wins++; st.streak = (st.last === dayNo() - 1 ? st.streak : 0) + 1; st.best = Math.max(st.best, st.streak); } else st.streak = 0;
      st.last = dayNo();
    }
    if (won) setTimeout(() => ctx.burst($('.tg-end') || document.body), 50), navigator.vibrate?.([20, 30, 60]);
  }
  save(); ctx.render().then(() => $('#tg-in')?.focus());
}
function shareTrickle() {
  const s = tState(), grid = s.guesses.map((g) => { const c = cmp(g, s.answer); return [c.cat === 'ok' ? '🟩' : '⬛', c.level === 'ok' ? '🟩' : c.level === 'up' ? '⬆️' : '⬇️', c.step === 'ok' ? '🟩' : c.step === 'up' ? '⬆️' : '⬇️'].join(''); }).join('\n');
  const text = `Trickle #${dayNo()} ${s.guesses.includes(s.answer) ? s.guesses.length : 'X'}/6\n${grid}\n${location.href.split('#')[0]}#/games/trickle`;
  if (navigator.share) navigator.share({ text }).catch(() => {}); else navigator.clipboard?.writeText(text).then(() => ctx.toast('Copied'));
}

// ================= Grab quiz =================
// x: 0 = tail end, 1 = nose end. edge: toe | heel | nose | tail. hands: F front, B back.
const GRABS = [
  { name: 'Indy', hands: [['B', 'toe', 0.5]], note: 'Back hand, toe edge, between the feet' },
  { name: 'Mute', hands: [['F', 'toe', 0.5]], note: 'Front hand, toe edge, between the feet' },
  { name: 'Melon', how: 'behind the front leg', hands: [['F', 'heel', 0.5]], note: 'Front hand reaches behind the front leg' },
  { name: 'Stalefish', how: 'behind the back leg', hands: [['B', 'heel', 0.5]], note: 'Back hand reaches behind the back leg' },
  { name: 'Nose grab', hands: [['F', 'nose', 1]], note: 'Front hand on the nose' },
  { name: 'Tail grab', hands: [['B', 'tail', 0]], note: 'Back hand on the tail' },
  { name: 'Crail', how: 'reaching forward', hands: [['B', 'toe', 0.88]], note: 'Back hand reaches forward to the nose' },
  { name: 'Seatbelt', how: 'across the body', hands: [['F', 'tail', 0]], note: 'Front hand reaches across the body' },
  { name: 'Roast beef', how: 'between the legs', hands: [['B', 'heel', 0.5]], note: 'Back hand goes between the legs' },
  { name: 'Chicken salad', how: 'between the legs', hands: [['F', 'heel', 0.5]], note: 'Front hand goes between the legs' },
  { name: 'Tindy', hands: [['B', 'toe', 0.15]], note: 'Back hand, toe edge, behind the back foot' },
  { name: 'Rocket air', hands: [['F', 'nose', 1], ['B', 'nose', 1]], note: 'Both hands on the nose' },
  { name: 'Truck driver', hands: [['F', 'toe', 0.42], ['B', 'toe', 0.58]], note: 'Both hands on the toe edge' },
];

// Drawn rider (front-on, facing the toe edge). Front foot on the right (nose), back foot left (tail).
// Arms: blue = front hand, orange = back hand. "behind" arms reach to the heel edge (far side).
const POSE = {
  'Indy': { B: [[100, 155]] },
  'Mute': { F: [[104, 155]] },
  'Melon': { F: [[138, 120], [134, 136], [114, 147]], behind: 'F' },
  'Stalefish': { B: [[62, 120], [66, 136], [86, 147]], behind: 'B' },
  'Nose grab': { F: [[153, 146]], tilt: -14 },
  'Tail grab': { B: [[47, 146]], tilt: 14 },
  'Crail': { B: [[118, 124], [141, 152]], tilt: -8 },
  'Seatbelt': { F: [[82, 124], [56, 148]], tilt: 10 },
  'Roast beef': { B: [[96, 132], [97, 147]], behind: 'B' },
  'Chicken salad': { F: [[104, 132], [103, 147]], behind: 'F' },
  'Tindy': { B: [[60, 155]] },
  'Rocket air': { F: [[150, 140]], B: [[145, 145]], tilt: -26, bone: 'B' },
  'Truck driver': { F: [[110, 155]], B: [[90, 155]] },
};
const VID = { Indy: 'uJbwHBa0GyY', Mute: 'q1HuFYEs2Ag', Melon: 'OMxJRz06Ujc', Stalefish: 'f9FjhCt_w2U', 'Nose grab': 'y2MHu0mbzQw', 'Tail grab': '0Uz6dGk_vfI', 'Roast beef': '5ylWnm4rF1o' };
function riderSvg(name) {
  const p = POSE[name] || {}, tilt = (p.tilt || 0) * Math.PI / 180;
  const rot = ([x, y]) => [100 + (x - 100) * Math.cos(tilt) - (y - 150) * Math.sin(tilt), 150 + (x - 100) * Math.sin(tilt) + (y - 150) * Math.cos(tilt)];
  const hip = [100, 124], sh = { F: [111, 94], B: [89, 94] };
  const foot = { B: rot([76, 147]), F: rot([124, 147]) };
  const knee = (s) => p.bone === s ? [(hip[0] + foot[s][0]) / 2, (hip[1] + foot[s][1]) / 2] : [hip[0] + (s === 'F' ? 26 : -26) + (foot[s][0] - (s === 'F' ? 124 : 76)) * 0.5, Math.min(foot[s][1] - 26, 114)];
  const line = (pts, cls) => `<polyline points="${pts.map((q) => q.map((v) => v.toFixed(1)).join(',')).join(' ')}" class="${cls}"/>`;
  const arm = (s) => {
    const way = p[s];
    if (!way) return line([sh[s], [sh[s][0] + (s === 'F' ? 22 : -22), 80], [sh[s][0] + (s === 'F' ? 36 : -36), 66]], `arm ${s} free`);
    const first = way[0], elbow = way.length > 1 ? [] : [[(sh[s][0] + first[0]) / 2 + (s === 'F' ? 14 : -14), (sh[s][1] + first[1]) / 2]];
    const end = way[way.length - 1];
    fists.push(`<circle cx="${end[0]}" cy="${end[1]}" r="5.5" class="fist ${s}"/>`);
    return line([sh[s], ...elbow, ...way], `arm ${s}`);
  };
  const fists = [];
  const board = [rot([46, 146]), rot([154, 146]), rot([154, 156]), rot([46, 156])];
  const behind = ['F', 'B'].filter((s) => p.behind === s), front = ['F', 'B'].filter((s) => p.behind !== s);
  return `<svg viewBox="20 30 160 150" class="rider-svg"><ellipse cx="100" cy="174" rx="44" ry="4" class="shadow"/>
    <g class="rider">
      ${behind.map((s) => `<g class="behind">${arm(s)}</g>`).join('')}
      <polygon points="${board.map((q) => q.join(',')).join(' ')}" class="rboard"/>
      ${line([foot.B, knee('B'), hip], 'leg')}${line([foot.F, knee('F'), hip], 'leg')}
      ${line([hip, [100, 92]], 'torso')}<circle cx="100" cy="78" r="11" class="head"/><path d="M90 76h20" class="goggles"/>
      ${front.map(arm).join('')}${fists.join('')}
    </g></svg>`;
}
let quiz = null;   // { mode, qs, i, score:[a,b], picked }
function newQuiz(mode) {
  const qs = shuffle(GRABS).slice(0, 10).map((g) => {
    const same = GRABS.filter((x) => x !== g && x.hands[0][1] === g.hands[0][1]);   // tricky distractors first
    const others = [...shuffle(same).slice(0, 2), ...shuffle(GRABS.filter((x) => x !== g && !same.includes(x)))].slice(0, 3);
    return { g, opts: shuffle([g, ...others]) };
  });
  quiz = { mode, qs, i: 0, score: [0, 0], picked: null };
}
function boardSvg(g) {
  const X = (x) => 40 + x * 240, edgeY = { toe: 112, heel: 28, nose: 70, tail: 70 };
  const hand = ([h, e, x], k) => {
    const cx = e === 'nose' ? 292 : e === 'tail' ? 28 : X(x), cy = edgeY[e] + (g.hands.length > 1 && e === 'nose' ? (k ? 14 : -14) : 0);
    return `<g class="hand ${h}" style="--k:${k}"><circle cx="${cx}" cy="${cy}" r="15"/><text x="${cx}" y="${cy + 5}">${h}</text></g>`;
  };
  return `<svg viewBox="0 0 320 150" class="board-svg">
    <text x="160" y="12" class="lbl">HEEL EDGE</text><text x="160" y="146" class="lbl">TOE EDGE</text>
    <rect x="20" y="40" width="280" height="60" rx="30" class="deck"/>
    <rect x="${X(0.3) - 12}" y="48" width="24" height="44" rx="6" class="bind"/><rect x="${X(0.7) - 12}" y="48" width="24" height="44" rx="6" class="bind"/>
    <text x="${X(0.3)}" y="74" class="foot">back</text><text x="${X(0.7)}" y="74" class="foot">front</text>
    <text x="300" y="34" class="lbl" text-anchor="end">NOSE →</text><text x="20" y="34" class="lbl" text-anchor="start">← TAIL</text>
    ${g.hands.map(hand).join('')}</svg>`;
}
function grab() {
  if (!quiz) return `<div class="card center"><div class="g-ico big">🤙</div><b>Grab quiz</b><p class="muted">10 grabs. See where the hand goes, pick the name.<br><span style="color:#4fc3f7">Blue / F</span> = front hand, <span style="color:#ff8a65">orange / B</span> = back hand.</p>
    <div class="seg small" style="margin:0 auto 12px;max-width:260px"><button data-g="qview" data-v="board" class="${G.grabView !== 'rider' ? 'on' : ''}">Board view</button><button data-g="qview" data-v="rider" class="${G.grabView === 'rider' ? 'on' : ''}">Rider view</button></div>
    <div class="btns"><button class="btn primary" data-g="qsolo">Solo</button><button class="btn" data-g="qduel">2 players</button></div>
    <p class="muted" style="margin-top:10px">Best: ${G.grab?.best ?? '–'}/10</p></div>`;
  if (quiz.i >= quiz.qs.length) {
    const [a, b] = quiz.score, duel = quiz.mode === 'duel';
    return `<div class="card center result"><div class="tg-big">${duel ? (a === b ? "It's a tie!" : `Player ${a > b ? 1 : 2} wins!`) : `${a}/10`}</div>
      ${duel ? `<p>Player 1: ${a} · Player 2: ${b}</p>` : `<p class="muted">${a >= 9 ? 'Grab master 🏆' : a >= 6 ? 'Solid!' : 'Keep at it'}</p>`}
      <div class="btns"><button class="btn primary" data-g="q${quiz.mode === 'duel' ? 'duel' : 'solo'}">Play again</button><button class="btn" data-g="qmenu">Menu</button></div></div>`;
  }
  const q = quiz.qs[quiz.i], who = quiz.mode === 'duel' ? `<span class="pl p${quiz.i % 2}">Player ${(quiz.i % 2) + 1}</span>` : '';
  return `<div class="q-top">${who}<span class="muted">Question ${quiz.i + 1}/10</span><span class="q-score">${quiz.mode === 'duel' ? `${quiz.score[0]} – ${quiz.score[1]}` : `Score ${quiz.score[0]}`}</span></div>
    <div class="bar" style="margin-bottom:12px"><i style="width:${quiz.i * 10}%;animation:none"></i></div>
    <div class="card board-card">${quiz.picked || G.grabView === 'rider' ? riderSvg(q.g.name) : boardSvg(q.g)}
      <div class="muted center">${quiz.picked ? `<b>${esc(q.g.name)}:</b> ${esc(q.g.note)}` : G.grabView === 'rider' ? 'Which grab is the rider doing?' : q.g.how ? `Hand goes <b>${q.g.how}</b>` : 'Which grab is this?'}</div>
      ${quiz.picked || G.grabView === 'rider' ? '<div class="rkey"><span><i class="k-solid"></i>toe edge (in front)</span><span><i class="k-dash"></i>heel edge (reaching behind)</span></div>' : ''}
      ${quiz.picked && VID[q.g.name] ? `<a class="btn watch" href="https://youtu.be/${VID[q.g.name]}" target="_blank" rel="noopener">▶ Watch it</a>` : ''}</div>
    <div class="opts">${q.opts.map((o) => {
      const cls = quiz.picked ? (o === q.g ? 'right' : o.name === quiz.picked ? 'wrong' : 'off') : '';
      return `<button class="opt ${cls}" data-g="qpick" data-v="${esc(o.name)}" ${quiz.picked ? 'disabled' : ''}>${esc(o.name)}</button>`;
    }).join('')}</div>
    ${quiz.picked ? `<button class="btn primary wide" data-g="qnext">${quiz.i === 9 ? 'See result' : 'Next →'}</button>` : ''}`;
}

// ================= Higher or lower =================
const score = (t) => t.level * 10 + depth(t.id);
let hl = null;   // { mode, a, b, streak:[x,y], lives:[3,3], turn, reveal, over }
function nextB(a) { let b; do b = pick(TRICKS); while (b === a || score(b) === score(a)); return b; }
function newHL(mode) { const a = pick(TRICKS); hl = { mode, a, b: nextB(a), streak: [0, 0], lives: [3, 3], turn: 0, reveal: null, over: false }; }
function hlCard(t, hide) {
  return `<div class="hl-card ${hide ? 'hidden' : ''}" style="--c:var(--cat-${t.cat})">
    <div class="hl-cat">${esc(CATS[t.cat])}</div><div class="hl-name">${esc(t.name)}</div>
    <div class="hl-lv">${hide ? '<span class="q">?</span>' : `${lvBars(t.level)}<span>${LEVELS[t.level]} · step ${depth(t.id) + 1}</span>`}</div></div>`;
}
function higher() {
  if (!hl) return `<div class="card center"><div class="g-ico big">⇅</div><b>Higher or lower</b><p class="muted">Is the next trick harder or easier to learn?<br>Ranked by level, then by how many steps it sits in the tree.</p>
    <div class="btns"><button class="btn primary" data-g="hsolo">Solo</button><button class="btn" data-g="hduel">2 players</button></div>
    <p class="muted" style="margin-top:10px">Best streak: ${G.hl?.best || 0}</p></div>`;
  const duel = hl.mode === 'duel';
  if (hl.over) {
    const w = hl.lives[0] > 0 ? 1 : 2;
    return `<div class="card center result"><div class="tg-big">${duel ? `Player ${w} wins!` : `Streak: ${hl.streak[0]}`}</div>
      ${duel ? '' : `<p class="muted">Best ${G.hl?.best || 0}</p>`}
      <div class="btns"><button class="btn primary" data-g="h${hl.mode}">Play again</button><button class="btn" data-g="hmenu">Menu</button></div></div>`;
  }
  const head = duel ? `<div class="q-top">${[0, 1].map((p) => `<span class="pl p${p} ${hl.turn === p ? 'on' : ''}">P${p + 1} ${'❤️'.repeat(hl.lives[p])}${'🤍'.repeat(3 - hl.lives[p])} · ${hl.streak[p]}</span>`).join('')}</div>`
    : `<div class="q-top"><span class="q-score">🔥 ${hl.streak[0]}</span><span class="muted">Best ${G.hl?.best || 0}</span></div>`;
  return `${head}${duel ? `<div class="turn">Player ${hl.turn + 1}'s turn</div>` : ''}
    ${hlCard(hl.a)}<div class="vs">vs</div>${hlCard(hl.b, !hl.reveal)}
    ${hl.reveal ? `<div class="hl-res ${hl.reveal}">${hl.reveal === 'right' ? '✓ Right!' : '✗ Nope'}</div><button class="btn primary wide" data-g="hnext">Next →</button>`
      : `<div class="btns hl-btns"><button class="btn big up" data-g="hpick" data-v="up">▲ Harder</button><button class="btn big down" data-g="hpick" data-v="down">▼ Easier</button></div>`}`;
}
function hlPick(v) {
  const right = (score(hl.b) > score(hl.a)) === (v === 'up'), p = hl.turn;
  hl.reveal = right ? 'right' : 'wrong';
  if (right) { hl.streak[p]++; navigator.vibrate?.(15); }
  else { navigator.vibrate?.([40, 40, 40]); if (hl.mode === 'duel') hl.lives[p]--; }
  if (hl.mode === 'solo') { G.hl ||= {}; G.hl.best = Math.max(G.hl.best || 0, hl.streak[0]); save(); }
}
function hlNext() {
  const wasWrong = hl.reveal === 'wrong';
  if (hl.mode === 'solo' && wasWrong) { hl.over = true; return; }
  if (hl.mode === 'duel' && hl.lives.some((l) => l <= 0)) { hl.over = true; return; }
  hl.a = hl.b; hl.b = nextB(hl.a); hl.reveal = null;
  if (hl.mode === 'duel') hl.turn = 1 - hl.turn;
}

// ================= wiring =================
const $ = (s, el = document) => el.querySelector(s);
export function gamesView(sub) {
  if (sub === 'trickle') return trickle();
  if (sub === 'grab') return grab();
  if (sub === 'hl') return higher();
  return hub();
}
export function gamesTitle(sub) { return { trickle: 'Trickle', grab: 'Grab quiz', hl: 'Higher or lower' }[sub] || 'Games'; }
export function initGames(c) {
  ctx = c;
  document.addEventListener('submit', (e) => { if (e.target.dataset.g === 'tform') { e.preventDefault(); guess($('#tg-in').value); } });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-g]'); if (!b || b.tagName === 'FORM') return;
    const a = b.dataset.g;
    if (a === 'tshare') return shareTrickle();
    if (a === 'tpractice') { const ans = pick(TRICKS).id; practice = { answer: ans, guesses: [], done: false }; }
    else if (a === 'qsolo' || a === 'qduel') newQuiz(a === 'qduel' ? 'duel' : 'solo');
    else if (a === 'qmenu') quiz = null;
    else if (a === 'qview') { G.grabView = b.dataset.v; save(); }
    else if (a === 'qpick') {
      const q = quiz.qs[quiz.i]; quiz.picked = b.dataset.v;
      const ok = b.dataset.v === q.g.name; if (ok) quiz.score[quiz.mode === 'duel' ? quiz.i % 2 : 0]++;
      navigator.vibrate?.(ok ? 15 : [40, 40, 40]); if (ok) ctx.burst(b);
    }
    else if (a === 'qnext') {
      quiz.i++; quiz.picked = null;
      if (quiz.i >= 10 && quiz.mode === 'solo') { G.grab ||= {}; G.grab.best = Math.max(G.grab.best ?? 0, quiz.score[0]); save(); }
    }
    else if (a === 'hsolo' || a === 'hduel') newHL(a === 'hduel' ? 'duel' : 'solo');
    else if (a === 'hmenu') hl = null;
    else if (a === 'hpick') hlPick(b.dataset.v);
    else if (a === 'hnext') hlNext();
    else return;
    ctx.render();
  });
}
export function leaveGame(sub) { if (sub !== 'trickle') practice = null; }
export { riderSvg };
