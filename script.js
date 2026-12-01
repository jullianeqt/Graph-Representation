'use strict';

/* =========================================================
   Graph Representation — Christmas Edition
   The adjacency matrix M (with vertex names) is the single
   source of truth. Input views, the visualization and the
   code are all rendered from it.

   Graph operations (add/remove vertex/edge) are recorded in
   state.ops on top of a snapshot (state.base) so the code
   section can show: initial graph -> operation functions ->
   the calls that were made.
   ========================================================= */

const MAX_N = 20;
const R = 22;              // ornament (node) radius
const VW = 600, VH = 450;  // SVG viewBox size
const CX = VW / 2, CY = VH / 2 + 10;

const state = {
  n: 0,
  names: [],
  labelMode: 'letters',
  directed: false,
  weighted: false,
  M: [],
  pos: [],
  lang: 'python',
  ops: [],        // operations applied on top of base
  base: null,     // snapshot of the graph before the first operation
  flash: new Set(),
};

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

/* ---------------- helpers ---------------- */
const lbl = (i) => state.names[i];
const emptyMatrix = (n) => Array.from({ length: n }, () => Array(n).fill(0));
const fmtW = (w) => (Number.isInteger(w) ? String(w) : String(+w.toFixed(4)));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function letterName(i) {           // 0 -> A, 25 -> Z, 26 -> AA
  let s = '';
  i++;
  while (i > 0) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); }
  return s;
}
const defaultNames = (n) => Array.from({ length: n }, (_, i) => (state.labelMode === 'letters' ? letterName(i) : String(i)));

function normName(t) {
  t = String(t).trim();
  if (state.labelMode === 'letters') return t.toUpperCase();
  return /^\d+$/.test(t) ? String(parseInt(t, 10)) : t;
}
const findLabel = (t) => state.names.indexOf(normName(t));
const validName = (t) => (state.labelMode === 'letters' ? /^[A-Za-z]{1,3}$/ : /^\d{1,3}$/).test(t.trim());

function nextName() {
  if (state.labelMode === 'numbers') {
    const nums = state.names.map(Number);
    return String(nums.length ? Math.max(...nums) + 1 : 0);
  }
  for (let i = 0; ; i++) if (!state.names.includes(letterName(i))) return letterName(i);
}

function neighbors(i) {
  const out = [];
  for (let j = 0; j < state.n; j++) if (state.M[i][j]) out.push([j, state.M[i][j]]);
  return out;
}

function edgeCountOf(M) {
  let c = 0;
  for (let i = 0; i < M.length; i++)
    for (let j = state.directed ? 0 : i; j < M.length; j++) if (M[i][j]) c++;
  return c;
}
const edgeCount = () => edgeCountOf(state.M);

function setEdge(i, j, w) {
  state.M[i][j] = w;
  if (!state.directed) state.M[j][i] = w;
}

function layout() {
  const n = state.n;
  const rad = n === 1 ? 0 : Math.min(170, 100 + n * 10);
  state.pos = Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return { x: CX + rad * Math.cos(a), y: CY + rad * Math.sin(a) };
  });
}

// Last known position of each vertex by name (so Undo puts vertices back where they were).
const posMemory = {};

// The open spot farthest from every existing vertex (ties go to the one nearer the centre).
function freeSpot(taken = state.pos) {
  const pts = taken.filter(Boolean);
  if (!pts.length) return { x: CX, y: CY };
  let best = null, bestScore = -Infinity;
  for (let x = 50; x <= VW - 50; x += 25)
    for (let y = 60; y <= VH - 45; y += 25) {
      const d = Math.min(...pts.map((p) => Math.hypot(p.x - x, p.y - y)));
      const score = Math.min(d, 140) - Math.hypot(x - CX, y - CY) * 0.05;
      if (score > bestScore) { bestScore = score; best = { x, y }; }
    }
  return best;
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

/* ---------------- low-level graph edits ---------------- */
function addVertexRaw(name) {
  state.names.push(name);
  state.M.forEach((r) => r.push(0));
  state.n = state.names.length;
  state.M.push(Array(state.n).fill(0));
  state.pos.push(freeSpot());   // existing vertices stay where they are
}

function removeVertexRaw(k) {
  state.names.splice(k, 1);
  state.M.splice(k, 1);
  state.M.forEach((r) => r.splice(k, 1));
  state.pos.splice(k, 1);
  state.n = state.names.length;
}

const snapshot = () => ({ names: [...state.names], M: state.M.map((r) => [...r]) });
function restore(s) {
  state.names = [...s.names];
  state.M = s.M.map((r) => [...r]);
  state.n = state.names.length;
}

/* ---------------- operations ---------------- */
function applyOp(op) {
  switch (op.type) {
    case 'add_vertex': addVertexRaw(op.v); break;
    case 'add_edge': setEdge(findLabel(op.u), findLabel(op.v), op.w); break;
    case 'remove_edge': setEdge(findLabel(op.u), findLabel(op.v), 0); break;
    case 'remove_vertex': removeVertexRaw(findLabel(op.v)); break;
  }
}

function runOp(op) {
  if (!state.ops.length) state.base = snapshot();
  state.ops.push(op);
  applyOp(op);
  state.flash = new Set(op.type === 'add_vertex' ? [op.v] : op.type === 'add_edge' ? [op.u, op.v] : []);
  refresh();
  state.flash = new Set();
}

function replayOps() {
  restore(state.base);
  state.ops.forEach(applyOp);
  if (!state.ops.length) state.base = null;
  // put every vertex back at its remembered position
  const pos = state.names.map((nm) => (posMemory[nm] ? { ...posMemory[nm] } : null));
  pos.forEach((p, i) => { if (!p) pos[i] = freeSpot(pos); });
  state.pos = pos;
  refresh();
}

// A direct edit (matrix, list, presets, options) folds the operations into the graph.
function commitOps() {
  if (!state.ops.length) return;
  state.ops = [];
  state.base = null;
  toast('Operations merged into the graph — code restarts from here 🎄');
}

/* ---------------- state changes ---------------- */
function setN(n) {
  n = clamp(n, 1, MAX_N);
  commitOps();
  while (state.n < n) addVertexRaw(nextName());
  while (state.n > n) removeVertexRaw(state.n - 1);
  refresh();
}

function setDirected(d) {
  if (state.directed === d) return;
  commitOps();
  state.directed = d;
  if (!d) {
    let changed = false;
    for (let i = 0; i < state.n; i++)
      for (let j = i + 1; j < state.n; j++) {
        const a = state.M[i][j], b = state.M[j][i];
        if (a !== b) { state.M[i][j] = state.M[j][i] = a || b; changed = true; }
      }
    if (changed) toast('Matrix mirrored — undirected graphs are symmetric 🎄');
  }
  refresh();
}

function setWeighted(w) {
  if (state.weighted === w) return;
  commitOps();
  state.weighted = w;
  if (!w) state.M = state.M.map((r) => r.map((v) => (v ? 1 : 0)));
  refresh();
}

/* ---------------- matrix view ---------------- */
function renderMatrix() {
  const n = state.n;
  let h = '<table class="matrix"><thead><tr><th></th>';
  for (let j = 0; j < n; j++) h += `<th>${lbl(j)}</th>`;
  h += '</tr></thead><tbody>';
  for (let i = 0; i < n; i++) {
    h += `<tr><th>${lbl(i)}</th>`;
    for (let j = 0; j < n; j++) {
      const v = state.M[i][j];
      const cls = `${v ? 'on' : ''} ${i === j ? 'diag' : ''}`;
      const title = `${lbl(i)} → ${lbl(j)}`;
      if (state.weighted)
        h += `<td><input type="number" step="any" class="cell-in ${cls}" data-i="${i}" data-j="${j}" value="${v ? fmtW(v) : ''}" placeholder="0" title="${title}" aria-label="Weight ${title}"></td>`;
      else
        h += `<td><button class="cell ${cls}" data-i="${i}" data-j="${j}" title="${title}" aria-label="Edge ${title}">${v ? 1 : 0}</button></td>`;
    }
    h += '</tr>';
  }
  $('#matrix-wrap').innerHTML = h + '</tbody></table>';

  $('#matrix-hint').innerHTML = state.weighted
    ? `Type the <b>weight</b> of the edge from the row vertex to the column vertex. Leave empty or <code>0</code> for no edge.${state.directed ? '' : ' Mirrored automatically (undirected).'}`
    : `Click a cell to toggle an edge from the row vertex to the column vertex (<code>1</code> = edge, <code>0</code> = none).${state.directed ? '' : ' Mirrored automatically (undirected).'}`;
}

/* ---------------- adjacency-list view ---------------- */
function listText(i) {
  return neighbors(i)
    .map(([j, w]) => (state.weighted ? `${lbl(j)}(${fmtW(w)})` : lbl(j)))
    .join(', ');
}

function chainHTML(i) {
  const parts = neighbors(i).map(
    ([j, w]) => `<span class="chip">${lbl(j)}${state.weighted ? `<small>w=${fmtW(w)}</small>` : ''}</span><span class="link">→</span>`
  );
  return parts.join('') + '<span class="null">NULL</span>';
}

function renderList(keepRow) {
  const wrap = $('#list-wrap');
  const rows = wrap.querySelectorAll('.list-row');
  if (typeof keepRow === 'number' && rows.length === state.n) {
    rows.forEach((row, i) => {
      if (i !== keepRow) {
        const inp = row.querySelector('.list-in');
        inp.value = listText(i);
        inp.classList.remove('invalid');
        row.querySelector('.err').textContent = '';
      }
      row.querySelector('.chain').innerHTML = chainHTML(i);
    });
  } else {
    const a = lbl(1 % state.n), b = lbl(2 % state.n);
    const ex = state.weighted ? `${a}(4), ${b}(7)` : `${a}, ${b}`;
    wrap.innerHTML = state.names
      .map(
        (v, i) => `<div class="list-row">
          <span class="head-node">${v}</span><span class="arr">→</span>
          <input class="list-in" data-i="${i}" value="${listText(i)}" spellcheck="false" autocomplete="off" placeholder="e.g. ${ex}" aria-label="Neighbors of ${v}">
          <div class="chain">${chainHTML(i)}</div>
          <span class="err"></span>
        </div>`
      )
      .join('');
  }

  $('#list-hint').innerHTML = state.weighted
    ? `Type each vertex's neighbors with weights, separated by commas — e.g. <code>B(4), C(7)</code> or <code>B:4, C:7</code>.${state.directed ? '' : ' Edges are mirrored automatically (undirected).'}`
    : `Type each vertex's neighbors separated by commas — e.g. <code>B, C</code>.${state.directed ? '' : ' Edges are mirrored automatically (undirected).'}`;
}

function parseList(text) {
  const re = /([A-Za-z]+|\d+)\s*(?:[(:=]\s*(-?\d+(?:\.\d+)?)\s*\)?)?/g;
  const leftover = text.replace(re, '');
  if (!/^[\s,;]*$/.test(leftover)) return { error: `Couldn't read “${leftover.replace(/[\s,;]+/g, ' ').trim()}”.` };
  const entries = [];
  let m;
  while ((m = re.exec(text))) {
    const j = findLabel(m[1]);
    if (j < 0) return { error: `“${m[1]}” is not a vertex (vertices: ${state.names.join(', ')}).` };
    let w = 1;
    if (state.weighted && m[2] !== undefined) w = parseFloat(m[2]);
    entries.push([j, w]);
  }
  return { entries };
}

/* ---------------- visualization ---------------- */
const ORN = [
  ['#ff6b6b', '#a3101f'],
  ['#5fe08d', '#13663a'],
  ['#ffe17a', '#b8860b'],
  ['#74bcff', '#1a4a96'],
  ['#eef2f7', '#7d889c'],
  ['#d99bff', '#651d94'],
];

function renderGraph() {
  const { n, M, pos, directed, weighted } = state;
  state.names.forEach((nm, i) => { if (pos[i]) posMemory[nm] = { ...pos[i] }; });
  let defs = '<defs>';
  ORN.forEach((c, k) => {
    defs += `<radialGradient id="orn${k}" cx="35%" cy="30%" r="75%"><stop offset="0%" stop-color="#fff" stop-opacity=".85"/><stop offset="20%" stop-color="${c[0]}"/><stop offset="100%" stop-color="${c[1]}"/></radialGradient>`;
  });
  defs += `<marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="13" markerHeight="13" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#ffd54a" stroke="#c99a06" stroke-width=".8"/></marker></defs>`;

  let E = '', W = '';
  const addEdge = (d, lx, ly, w) => {
    E += `<path class="garland" d="${d}"/><path class="lights" d="${d}"${directed ? ' marker-end="url(#arrow)"' : ''}/>`;
    if (weighted) {
      const t = fmtW(w), bw = 14 + t.length * 7.5;
      W += `<g class="wlabel" transform="translate(${lx.toFixed(1)},${ly.toFixed(1)})"><rect x="${-bw / 2}" y="-11" width="${bw}" height="22" rx="11"/><text>${t}</text></g>`;
    }
  };
  const P = (p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const w = M[i][j];
      if (!w || (!directed && j < i)) continue;
      const a = pos[i];

      if (i === j) {
        // self-loop, pointing away from the centre
        let ang = Math.atan2(a.y - CY, a.x - CX);
        if (Math.hypot(a.x - CX, a.y - CY) < 1) ang = -Math.PI / 2;
        const at = (r, t) => ({ x: a.x + r * Math.cos(t), y: a.y + r * Math.sin(t) });
        const s = at(R, ang - 0.5), e = at(R + 2, ang + 0.5);
        const c1 = at(R + 62, ang - 0.8), c2 = at(R + 62, ang + 0.8);
        const mid = { x: (s.x + 3 * c1.x + 3 * c2.x + e.x) / 8, y: (s.y + 3 * c1.y + 3 * c2.y + e.y) / 8 };
        addEdge(`M${P(s)} C${P(c1)} ${P(c2)} ${P(e)}`, mid.x, mid.y, w);
        continue;
      }

      const b = pos[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
      const nx = -dy / d, ny = dx / d;
      const off = directed && M[j][i] ? 30 : 0;  // curve two-way edges apart
      const c = { x: (a.x + b.x) / 2 + nx * off, y: (a.y + b.y) / 2 + ny * off };
      const trim = (p, r) => {
        const vx = c.x - p.x, vy = c.y - p.y, l = Math.hypot(vx, vy) || 1;
        return { x: p.x + (vx / l) * r, y: p.y + (vy / l) * r };
      };
      const s = trim(a, R), e = trim(b, R + (directed ? 2 : 0));
      const lx = 0.25 * s.x + 0.5 * c.x + 0.25 * e.x, ly = 0.25 * s.y + 0.5 * c.y + 0.25 * e.y;
      addEdge(`M${P(s)} Q${P(c)} ${P(e)}`, lx, ly, w);
    }
  }

  let N = '';
  for (let i = 0; i < n; i++) {
    const p = pos[i];
    const flash = state.flash.has(lbl(i)) ? ' flash' : '';
    const fs = lbl(i).length > 2 ? 12 : 15;
    N += `<g class="node${flash}" data-i="${i}" transform="translate(${P(p)})"><g class="orn">
      <path class="hook" d="M0,${-R - 8} q0,-9 7,-9"/>
      <rect class="cap" x="-7" y="${-R - 8}" width="14" height="10" rx="2"/>
      <circle class="ball" r="${R}" fill="url(#orn${i % ORN.length})"/>
      <ellipse class="shine" cx="-8" cy="-9" rx="6" ry="3.5" transform="rotate(-35 -8 -9)"/>
      <text style="font-size:${fs}px">${lbl(i)}</text></g></g>`;
  }

  const empty = edgeCount() === 0
    ? `<text class="empty" x="${VW / 2}" y="${VH - 14}">No edges yet — fill in the matrix or list to string some lights ✨</text>`
    : '';

  $('#graph').innerHTML = defs + `<g>${E}</g><g>${W}</g><g>${N}</g>` + empty;
}

/* ---------------- stats ---------------- */
function renderStats() {
  const { n, M, directed } = state;
  let chips = '';
  for (let i = 0; i < n; i++) {
    if (directed) {
      let out = 0, inn = 0;
      for (let j = 0; j < n; j++) { if (M[i][j]) out++; if (M[j][i]) inn++; }
      chips += `<span class="deg">${lbl(i)}: in <b>${inn}</b> · out <b>${out}</b></span>`;
    } else {
      let deg = 0;
      for (let j = 0; j < n; j++) if (M[i][j]) deg += i === j ? 2 : 1;
      chips += `<span class="deg">deg(${lbl(i)}) = <b>${deg}</b></span>`;
    }
  }
  $('#stats').innerHTML =
    `<div class="stat"><span>${n}</span>vertices</div>` +
    `<div class="stat"><span>${edgeCount()}</span>edges</div>` +
    `<div class="degrees">${chips}</div>`;
}

/* ---------------- operations panel ---------------- */
function opCall(op, style, q) {
  const name = style === 'snake' ? op.type : op.type.replace(/_(\w)/g, (_, c) => c.toUpperCase());
  const args = op.type === 'add_vertex' || op.type === 'remove_vertex' ? [q(op.v)] : [q(op.u), q(op.v)];
  if (op.type === 'add_edge' && state.weighted) args.push(fmtW(op.w));
  return `${name}(${args.join(', ')})`;
}

function fillSelect(sel, options, fallbackIndex = 0) {
  const el = $(sel);
  const old = el.value;
  el.innerHTML = options.map(([v, text]) => `<option value="${esc(v)}">${esc(text)}</option>`).join('');
  if (options.some(([v]) => v === old)) el.value = old;
  else if (options[fallbackIndex]) el.value = options[fallbackIndex][0];
}

function renderOps() {
  const D = state.directed, W = state.weighted;
  const vOpts = state.names.map((v) => [v, v]);
  fillSelect('#ae-from', vOpts, 0);
  fillSelect('#ae-to', vOpts, Math.min(1, vOpts.length - 1));
  fillSelect('#rv-name', vOpts, vOpts.length - 1);

  const eOpts = [];
  for (let i = 0; i < state.n; i++)
    for (let j = D ? 0 : i; j < state.n; j++)
      if (state.M[i][j]) eOpts.push([`${lbl(i)}|${lbl(j)}`, `${lbl(i)} ${D ? '→' : '—'} ${lbl(j)}${W ? `  (w=${fmtW(state.M[i][j])})` : ''}`]);
  fillSelect('#re-edge', eOpts.length ? eOpts : [['', 'no edges']]);
  $('#re-edge').disabled = !eOpts.length;

  $('#av-name').placeholder = nextName();
  $('#ae-arrow').textContent = D ? '→' : '—';
  $('#ae-w').hidden = !W;

  const ops = state.ops;
  $('#op-log').innerHTML = ops.length
    ? ops.map((op) => `<li class="${op.type.startsWith('add') ? 'add' : 'rem'}"><code>${esc(opCall(op, 'snake', (x) => x))}</code></li>`).join('')
    : '<li class="empty">No operations yet — try one on the left!</li>';
  $('#op-undo').disabled = !ops.length;
  $('#op-reset').disabled = !ops.length;
}

/* ---------------- code generation ---------------- */
const codeGraph = () => (state.ops.length ? state.base : { names: state.names, M: state.M });
const usedOps = () => new Set(state.ops.map((o) => o.type));
const usesDecimal = (g) =>
  g.M.flat().some((w) => !Number.isInteger(w)) || state.ops.some((o) => o.type === 'add_edge' && !Number.isInteger(o.w));

function gNbrs(g, i) {
  const out = [];
  g.M[i].forEach((w, j) => { if (w) out.push([j, w]); });
  return out;
}

function headerLines(c, g) {
  const e = edgeCountOf(g.M), k = state.ops.length;
  const h = [
    `${c} Graph Representation`,
    `${c} ${g.names.length} vertices | ${state.directed ? 'directed' : 'undirected'} | ${state.weighted ? 'weighted' : 'unweighted'} | ${e} edge${e === 1 ? '' : 's'}`,
  ];
  if (k) h.push(`${c} then ${k} graph operation${k === 1 ? ' is' : 's are'} applied (see "Apply operations")`);
  return h;
}

function paddedMatrix(g) {
  const s = g.M.map((r) => r.map(fmtW));
  const w = Math.max(1, ...s.flat().map((x) => x.length));
  return s.map((r) => r.map((x) => x.padStart(w)));
}

function matrixComment(c, name) {
  return state.weighted
    ? `${c} ${name}[i][j] = weight of edge i -> j (0 = no edge)`
    : `${c} ${name}[i][j] = 1 if there is an edge i -> j, otherwise 0`;
}

// pad "code" parts so trailing comments line up
function alignComments(rows, indent, c) {
  const w = Math.max(...rows.map(([code]) => code.length));
  return rows.map(([code, cm]) => `${indent}${code.padEnd(w)}  ${c} ${cm}`);
}

function genPython() {
  const g = codeGraph(), L = g.names, W = state.weighted, D = state.directed, used = usedOps();
  const num = state.labelMode === 'numbers';
  const q = (x) => (num ? x : `"${x}"`);
  const lines = [...headerLines('#', g), '', `vertices = [${L.map(q).join(', ')}]`, '',
    '# ---------- Adjacency Matrix ----------',
    matrixComment('#', 'adj_matrix'),
    'adj_matrix = ['];
  lines.push(...alignComments(paddedMatrix(g).map((r, i) => [`[${r.join(', ')}],`, L[i]]), '    ', '#'));
  lines.push(']', '', '# ---------- Adjacency List ----------',
    W ? '# each vertex maps to a list of (neighbor, weight)' : '# each vertex maps to a list of its neighbors',
    'adj_list = {');
  L.forEach((v, i) => {
    const items = gNbrs(g, i).map(([j, w]) => (W ? `(${q(L[j])}, ${fmtW(w)})` : q(L[j])));
    lines.push(`    ${q(v)}: [${items.join(', ')}],`);
  });
  lines.push('}');

  const keep = (who, drop) => (W ? `[(x, w) for x, w in adj_list[${who}] if x != ${drop}]` : `[x for x in adj_list[${who}] if x != ${drop}]`);
  if (used.size) lines.push('', '', '# ---------- Graph Operations ----------');
  if (used.has('add_vertex')) lines.push('',
    'def add_vertex(v):',
    '    """Add a new vertex with no edges."""',
    '    vertices.append(v)',
    '    for row in adj_matrix:',
    '        row.append(0)                       # new column',
    '    adj_matrix.append([0] * len(vertices))  # new row',
    '    adj_list[v] = []');
  if (used.has('add_edge')) {
    lines.push('', W ? 'def add_edge(u, v, w):' : 'def add_edge(u, v):',
      `    """Add the edge ${D ? 'u -> v' : 'u - v'}."""`,
      '    i, j = vertices.index(u), vertices.index(v)',
      `    adj_matrix[i][j] = ${W ? 'w' : '1'}`,
      `    adj_list[u].append(${W ? '(v, w)' : 'v'})`);
    if (!D) lines.push(
      `    adj_matrix[j][i] = ${W ? 'w' : '1'}  # undirected: mirror the edge`,
      '    if u != v:',
      `        adj_list[v].append(${W ? '(u, w)' : 'u'})`);
  }
  if (used.has('remove_edge')) {
    lines.push('', 'def remove_edge(u, v):',
      `    """Remove the edge ${D ? 'u -> v' : 'u - v'}."""`,
      '    i, j = vertices.index(u), vertices.index(v)',
      '    adj_matrix[i][j] = 0',
      `    adj_list[u] = ${keep('u', 'v')}`);
    if (!D) lines.push(
      '    adj_matrix[j][i] = 0  # undirected: remove the mirror too',
      `    adj_list[v] = ${keep('v', 'u')}`);
  }
  if (used.has('remove_vertex')) lines.push('',
    'def remove_vertex(v):',
    '    """Remove a vertex and every edge touching it."""',
    '    k = vertices.index(v)',
    '    vertices.pop(k)',
    '    adj_matrix.pop(k)        # remove row k',
    '    for row in adj_matrix:',
    '        row.pop(k)           # remove column k',
    '    del adj_list[v]',
    '    for u in adj_list:',
    `        adj_list[u] = ${keep('u', 'v')}`);

  lines.push('', '', 'if __name__ == "__main__":');
  if (state.ops.length) {
    lines.push('    # ---------- Apply operations ----------');
    state.ops.forEach((op) => lines.push(`    ${opCall(op, 'snake', q)}`));
    lines.push('');
  }
  lines.push(
    '    print("Adjacency Matrix:")',
    '    for name, row in zip(vertices, adj_matrix):',
    '        print(f"{name}: {row}")',
    '',
    '    print("\\nAdjacency List:")',
    '    for vertex, neighbors in adj_list.items():',
    '        print(f"{vertex} -> {neighbors}")');
  return lines.join('\n');
}

function genCpp() {
  const g = codeGraph(), L = g.names, n = L.length, W = state.weighted, D = state.directed, used = usedOps();
  const T = usesDecimal(g) ? 'double' : 'int';
  const q = (x) => `"${x}"`;
  const lines = [...headerLines('//', g), '',
    '#include <iostream>', '#include <vector>', '#include <string>'];
  if (used.size) lines.push('#include <algorithm>');
  lines.push('using namespace std;', '',
    `vector<string> vertices = {${L.map(q).join(', ')}};`, '',
    '// ---------- Adjacency Matrix ----------',
    matrixComment('//', 'adjMatrix'),
    `vector<vector<${T}>> adjMatrix = {`);
  lines.push(...alignComments(paddedMatrix(g).map((r, i) => [`{${r.join(', ')}}${i < n - 1 ? ',' : ''}`, L[i]]), '    ', '//'));
  lines.push('};', '', '// ---------- Adjacency List ----------');
  if (W) lines.push('// adjList[u] holds {neighbor index, weight} pairs', `vector<vector<pair<int, ${T}>>> adjList = {`);
  else lines.push("// adjList[u] holds the indices of u's neighbors", 'vector<vector<int>> adjList = {');
  lines.push(...alignComments(L.map((v, i) => {
    const nb = gNbrs(g, i);
    const items = nb.map(([j, w]) => (W ? `{${j}, ${fmtW(w)}}` : `${j}`)).join(', ');
    const cm = nb.length ? nb.map(([j, w]) => (W ? `${L[j]}(${fmtW(w)})` : L[j])).join(', ') : '(none)';
    return [`{${items}}${i < n - 1 ? ',' : ''}`, `${v} -> ${cm}`];
  }), '    ', '//'));
  lines.push('};');

  const eraseFrom = (list, x) => W
    ? `${list}.erase(remove_if(${list}.begin(), ${list}.end(), [&](auto& e) { return e.first == ${x}; }), ${list}.end());`
    : `${list}.erase(remove(${list}.begin(), ${list}.end(), ${x}), ${list}.end());`;

  if (used.size) lines.push('', '// ---------- Graph Operations ----------');
  if (used.has('add_edge') || used.has('remove_edge') || used.has('remove_vertex')) lines.push('',
    'int indexOf(const string& v) {',
    '    return find(vertices.begin(), vertices.end(), v) - vertices.begin();',
    '}');
  if (used.has('add_vertex')) lines.push('',
    'void addVertex(const string& v) {',
    '    vertices.push_back(v);',
    '    for (auto& row : adjMatrix) row.push_back(0);            // new column',
    `    adjMatrix.push_back(vector<${T}>(vertices.size(), 0));  // new row`,
    '    adjList.push_back({});',
    '}');
  if (used.has('add_edge')) {
    lines.push('', W ? `void addEdge(const string& u, const string& v, ${T} w) {` : 'void addEdge(const string& u, const string& v) {',
      '    int i = indexOf(u), j = indexOf(v);',
      `    adjMatrix[i][j] = ${W ? 'w' : '1'};`,
      `    adjList[i].push_back(${W ? '{j, w}' : 'j'});`);
    if (!D) lines.push(
      `    adjMatrix[j][i] = ${W ? 'w' : '1'};  // undirected: mirror the edge`,
      `    if (i != j) adjList[j].push_back(${W ? '{i, w}' : 'i'});`);
    lines.push('}');
  }
  if (used.has('remove_edge')) {
    lines.push('', 'void removeEdge(const string& u, const string& v) {',
      '    int i = indexOf(u), j = indexOf(v);',
      '    adjMatrix[i][j] = 0;',
      `    ${eraseFrom('adjList[i]', 'j')}`);
    if (!D) lines.push(
      '    adjMatrix[j][i] = 0;  // undirected: remove the mirror too',
      `    ${eraseFrom('adjList[j]', 'i')}`);
    lines.push('}');
  }
  if (used.has('remove_vertex')) lines.push('',
    'void removeVertex(const string& v) {',
    '    int k = indexOf(v);',
    '    vertices.erase(vertices.begin() + k);',
    '    adjMatrix.erase(adjMatrix.begin() + k);                  // remove row k',
    '    for (auto& row : adjMatrix) row.erase(row.begin() + k);  // remove column k',
    '    adjList.erase(adjList.begin() + k);',
    '    for (auto& nbrs : adjList) {',
    `        ${eraseFrom('nbrs', 'k')}`,
    W ? '        for (auto& e : nbrs) if (e.first > k) e.first--;  // shift indices after k'
      : '        for (auto& x : nbrs) if (x > k) x--;  // shift indices after k',
    '    }',
    '}');

  lines.push('', 'int main() {');
  if (state.ops.length) {
    lines.push('    // ---------- Apply operations ----------');
    state.ops.forEach((op) => lines.push(`    ${opCall(op, 'camel', q)};`));
    lines.push('');
  }
  lines.push(
    '    cout << "Adjacency Matrix:\\n";',
    '    for (size_t i = 0; i < vertices.size(); i++) {',
    '        cout << vertices[i] << ": ";',
    '        for (auto x : adjMatrix[i]) cout << x << " ";',
    '        cout << "\\n";',
    '    }', '',
    '    cout << "\\nAdjacency List:\\n";',
    '    for (size_t i = 0; i < vertices.size(); i++) {',
    '        cout << vertices[i] << " -> ";',
    W ? '        for (auto& e : adjList[i]) cout << vertices[e.first] << "(" << e.second << ") ";'
      : '        for (int v : adjList[i]) cout << vertices[v] << " ";',
    '        cout << "\\n";',
    '    }',
    '    return 0;',
    '}');
  return lines.join('\n');
}

function genJava() {
  const g = codeGraph(), L = g.names, n = L.length, W = state.weighted, D = state.directed, used = usedOps();
  const T = usesDecimal(g) ? 'double' : 'int';
  const q = (x) => `"${x}"`;
  const lines = [...headerLines('//', g), '', 'import java.util.*;', '', 'public class Graph {',
    `    static List<String> vertices = new ArrayList<>(List.of(${L.map(q).join(', ')}));`, '',
    '    // ---------- Adjacency Matrix ----------',
    matrixComment('    //', 'adjMatrix'),
    `    static ${T}[][] adjMatrix = {`];
  lines.push(...alignComments(paddedMatrix(g).map((r, i) => [`{${r.join(', ')}}${i < n - 1 ? ',' : ''}`, L[i]]), '        ', '//'));
  lines.push('    };', '', '    // ---------- Adjacency List ----------');
  if (W) {
    lines.push('    static class Edge {',
      '        int to;',
      `        ${T} weight;`,
      `        Edge(int to, ${T} weight) { this.to = to; this.weight = weight; }`,
      '        public String toString() { return vertices.get(to) + "(" + weight + ")"; }',
      '    }', '',
      '    static List<List<Edge>> adjList = new ArrayList<>();');
  } else {
    lines.push("    // adjList.get(u) holds the indices of u's neighbors",
      '    static List<List<Integer>> adjList = new ArrayList<>();');
  }
  lines.push('', '    static {  // build the initial adjacency list',
    '        for (int i = 0; i < vertices.size(); i++) adjList.add(new ArrayList<>());');
  L.forEach((v, i) => {
    const nb = gNbrs(g, i);
    if (!nb.length) return;
    if (W) nb.forEach(([j, w]) => lines.push(`        adjList.get(${i}).add(new Edge(${j}, ${fmtW(w)}));  // ${v} -> ${L[j]}`));
    else lines.push(`        adjList.get(${i}).addAll(List.of(${nb.map(([j]) => j).join(', ')}));  // ${v} -> ${nb.map(([j]) => L[j]).join(', ')}`);
  });
  lines.push('    }');

  const dropFrom = (list, x) => (W ? `${list}.removeIf(e -> e.to == ${x});` : `${list}.remove(Integer.valueOf(${x}));`);

  if (used.size) lines.push('', '    // ---------- Graph Operations ----------');
  if (used.has('add_vertex')) lines.push('',
    '    static void addVertex(String v) {',
    '        int n = vertices.size();',
    `        ${T}[][] m = new ${T}[n + 1][n + 1];               // grow matrix by one row & column`,
    '        for (int i = 0; i < n; i++) m[i] = Arrays.copyOf(adjMatrix[i], n + 1);',
    `        m[n] = new ${T}[n + 1];`,
    '        adjMatrix = m;',
    '        vertices.add(v);',
    '        adjList.add(new ArrayList<>());',
    '    }');
  if (used.has('add_edge')) {
    lines.push('', W ? `    static void addEdge(String u, String v, ${T} w) {` : '    static void addEdge(String u, String v) {',
      '        int i = vertices.indexOf(u), j = vertices.indexOf(v);',
      `        adjMatrix[i][j] = ${W ? 'w' : '1'};`,
      `        adjList.get(i).add(${W ? 'new Edge(j, w)' : 'j'});`);
    if (!D) lines.push(
      `        adjMatrix[j][i] = ${W ? 'w' : '1'};  // undirected: mirror the edge`,
      `        if (i != j) adjList.get(j).add(${W ? 'new Edge(i, w)' : 'i'});`);
    lines.push('    }');
  }
  if (used.has('remove_edge')) {
    lines.push('', '    static void removeEdge(String u, String v) {',
      '        int i = vertices.indexOf(u), j = vertices.indexOf(v);',
      '        adjMatrix[i][j] = 0;',
      `        ${dropFrom('adjList.get(i)', 'j')}`);
    if (!D) lines.push(
      '        adjMatrix[j][i] = 0;  // undirected: remove the mirror too',
      `        ${dropFrom('adjList.get(j)', 'i')}`);
    lines.push('    }');
  }
  if (used.has('remove_vertex')) lines.push('',
    '    static void removeVertex(String v) {',
    '        int k = vertices.indexOf(v), n = vertices.size();',
    `        ${T}[][] m = new ${T}[n - 1][n - 1];               // copy matrix without row/column k`,
    '        for (int i = 0, r = 0; i < n; i++) {',
    '            if (i == k) continue;',
    '            for (int j = 0, c = 0; j < n; j++) if (j != k) m[r][c++] = adjMatrix[i][j];',
    '            r++;',
    '        }',
    '        adjMatrix = m;',
    '        vertices.remove(k);',
    '        adjList.remove(k);',
    W ? '        for (List<Edge> nbrs : adjList) {' : '        for (List<Integer> nbrs : adjList) {',
    W ? '            nbrs.removeIf(e -> e.to == k);' : '            nbrs.removeIf(x -> x == k);',
    W ? '            for (Edge e : nbrs) if (e.to > k) e.to--;  // shift indices after k'
      : '            nbrs.replaceAll(x -> x > k ? x - 1 : x);  // shift indices after k',
    '        }',
    '    }');

  lines.push('', '    public static void main(String[] args) {');
  if (state.ops.length) {
    lines.push('        // ---------- Apply operations ----------');
    state.ops.forEach((op) => lines.push(`        ${opCall(op, 'camel', q)};`));
    lines.push('');
  }
  lines.push(
    '        System.out.println("Adjacency Matrix:");',
    '        for (int i = 0; i < vertices.size(); i++)',
    '            System.out.println(vertices.get(i) + ": " + Arrays.toString(adjMatrix[i]));', '',
    '        System.out.println("\\nAdjacency List:");',
    '        for (int i = 0; i < vertices.size(); i++) {',
    '            StringBuilder sb = new StringBuilder(vertices.get(i) + " -> ");',
    W ? '            for (Edge e : adjList.get(i)) sb.append(e).append(" ");'
      : '            for (int v : adjList.get(i)) sb.append(vertices.get(v)).append(" ");',
    '            System.out.println(sb.toString().trim());',
    '        }',
    '    }',
    '}');
  return lines.join('\n');
}

function genJs() {
  const g = codeGraph(), L = g.names, W = state.weighted, D = state.directed, used = usedOps();
  const num = state.labelMode === 'numbers';
  const q = (x) => (num ? x : `"${x}"`);
  const lines = [...headerLines('//', g), '', `const vertices = [${L.map(q).join(', ')}];`, '',
    '// ---------- Adjacency Matrix ----------', matrixComment('//', 'adjMatrix'), 'const adjMatrix = ['];
  lines.push(...alignComments(paddedMatrix(g).map((r, i) => [`[${r.join(', ')}],`, L[i]]), '  ', '//'));
  lines.push('];', '', '// ---------- Adjacency List ----------',
    W ? '// each vertex maps to a list of { to, weight }' : '// each vertex maps to a list of its neighbors',
    'const adjList = {');
  L.forEach((v, i) => {
    const items = gNbrs(g, i).map(([j, w]) => (W ? `{ to: ${q(L[j])}, weight: ${fmtW(w)} }` : q(L[j])));
    lines.push(`  ${v}: [${items.join(', ')}],`);
  });
  lines.push('};');

  const keep = (who, drop) => (W ? `adjList[${who}].filter(e => e.to !== ${drop})` : `adjList[${who}].filter(x => x !== ${drop})`);
  if (used.size) lines.push('', '// ---------- Graph Operations ----------');
  if (used.has('add_vertex')) lines.push('',
    'function addVertex(v) {',
    '  vertices.push(v);',
    '  adjMatrix.forEach(row => row.push(0));                // new column',
    '  adjMatrix.push(new Array(vertices.length).fill(0));   // new row',
    '  adjList[v] = [];',
    '}');
  if (used.has('add_edge')) {
    lines.push('', W ? 'function addEdge(u, v, w) {' : 'function addEdge(u, v) {',
      '  const i = vertices.indexOf(u), j = vertices.indexOf(v);',
      `  adjMatrix[i][j] = ${W ? 'w' : '1'};`,
      `  adjList[u].push(${W ? '{ to: v, weight: w }' : 'v'});`);
    if (!D) lines.push(
      `  adjMatrix[j][i] = ${W ? 'w' : '1'};  // undirected: mirror the edge`,
      `  if (u !== v) adjList[v].push(${W ? '{ to: u, weight: w }' : 'u'});`);
    lines.push('}');
  }
  if (used.has('remove_edge')) {
    lines.push('', 'function removeEdge(u, v) {',
      '  const i = vertices.indexOf(u), j = vertices.indexOf(v);',
      '  adjMatrix[i][j] = 0;',
      `  adjList[u] = ${keep('u', 'v')};`);
    if (!D) lines.push(
      '  adjMatrix[j][i] = 0;  // undirected: remove the mirror too',
      `  adjList[v] = ${keep('v', 'u')};`);
    lines.push('}');
  }
  if (used.has('remove_vertex')) lines.push('',
    'function removeVertex(v) {',
    '  const k = vertices.indexOf(v);',
    '  vertices.splice(k, 1);',
    '  adjMatrix.splice(k, 1);                    // remove row k',
    '  adjMatrix.forEach(row => row.splice(k, 1));  // remove column k',
    '  delete adjList[v];',
    `  for (const u in adjList) adjList[u] = ${keep('u', 'v')};`,
    '}');

  if (state.ops.length) {
    lines.push('', '// ---------- Apply operations ----------');
    state.ops.forEach((op) => lines.push(`${opCall(op, 'camel', q)};`));
  }
  lines.push('',
    'console.log("Adjacency Matrix:");',
    'adjMatrix.forEach((row, i) => console.log(`${vertices[i]}: [${row.join(", ")}]`));', '',
    'console.log("\\nAdjacency List:");',
    'for (const [vertex, neighbors] of Object.entries(adjList)) {',
    W ? '  console.log(`${vertex} -> ${neighbors.map(e => `${e.to}(${e.weight})`).join(" ")}`);'
      : '  console.log(`${vertex} -> ${neighbors.join(" ")}`);',
    '}');
  return lines.join('\n');
}

const GEN = { python: genPython, cpp: genCpp, java: genJava, js: genJs };
const FILE = { python: 'graph.py', cpp: 'graph.cpp', java: 'Graph.java', js: 'graph.js' };
const KW = {
  python: ['def', 'for', 'in', 'if', 'else', 'return', 'import', 'from', 'print', 'True', 'False', 'None', 'zip', 'del', 'len'],
  cpp: ['int', 'double', 'const', 'vector', 'string', 'pair', 'for', 'auto', 'return', 'using', 'namespace', 'cout', 'void', 'if', 'size_t'],
  java: ['import', 'public', 'class', 'static', 'void', 'int', 'double', 'new', 'for', 'return', 'String', 'this', 'if', 'continue'],
  js: ['const', 'let', 'for', 'of', 'in', 'return', 'new', 'console', 'function', 'if', 'delete'],
};

function highlight(code, lang) {
  const re = new RegExp(
    '(//[^\\n]*|#[^\\n]*)|("(?:[^"\\\\\\n]|\\\\.)*")|\\b(\\d+(?:\\.\\d+)?)\\b|\\b(' + KW[lang].join('|') + ')\\b',
    'g'
  );
  let out = '', last = 0, m;
  while ((m = re.exec(code))) {
    out += esc(code.slice(last, m.index));
    const cls = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'n' : 'k';
    out += `<span class="t-${cls}">${esc(m[0])}</span>`;
    last = re.lastIndex;
  }
  return out + esc(code.slice(last));
}

function renderCode() {
  $('#code').innerHTML = highlight(GEN[state.lang](), state.lang);
}

/* ---------------- refresh ---------------- */
function refresh(opts = {}) {
  $('#n-val').textContent = state.n;
  if (opts.matrix !== false) renderMatrix();
  if (opts.list !== false) renderList(opts.keepRow);
  renderGraph();
  renderStats();
  renderOps();
  renderCode();
}

/* ---------------- events ---------------- */
function segment(sel, onPick) {
  $(sel).addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    $$(`${sel} button`).forEach((x) => x.classList.toggle('active', x === b));
    onPick(b.dataset);
  });
}

segment('#label-mode', (d) => {
  if (state.labelMode === d.v) return;
  commitOps();
  state.labelMode = d.v;
  state.names = defaultNames(state.n);
  refresh();
});
segment('#dir-mode', (d) => setDirected(d.v === '1'));
segment('#w-mode', (d) => setWeighted(d.v === '1'));
segment('#input-tabs', (d) => {
  $('#matrix-pane').classList.toggle('hidden', d.t !== 'matrix');
  $('#list-pane').classList.toggle('hidden', d.t !== 'list');
});
segment('#lang-tabs', (d) => { state.lang = d.l; renderCode(); });

$('#n-dec').addEventListener('click', () => setN(state.n - 1));
$('#n-inc').addEventListener('click', () => {
  if (state.n >= MAX_N) return toast(`Max ${MAX_N} vertices — Santa's sleigh is full! 🛷`);
  setN(state.n + 1);
});

// matrix: unweighted toggle
$('#matrix-wrap').addEventListener('click', (e) => {
  const b = e.target.closest('button.cell');
  if (!b) return;
  const i = +b.dataset.i, j = +b.dataset.j;
  commitOps();
  setEdge(i, j, state.M[i][j] ? 0 : 1);
  refresh();
});

// matrix: weighted input
$('#matrix-wrap').addEventListener('input', (e) => {
  const t = e.target;
  if (!t.classList.contains('cell-in')) return;
  const i = +t.dataset.i, j = +t.dataset.j;
  let v = parseFloat(t.value);
  if (!isFinite(v)) v = 0;
  commitOps();
  setEdge(i, j, v);
  t.classList.toggle('on', !!v);
  if (!state.directed && i !== j) {
    const mirror = $(`.cell-in[data-i="${j}"][data-j="${i}"]`);
    if (mirror) { mirror.value = v ? fmtW(v) : ''; mirror.classList.toggle('on', !!v); }
  }
  refresh({ matrix: false });
});

// adjacency list input
$('#list-wrap').addEventListener('input', (e) => {
  const t = e.target;
  if (!t.classList.contains('list-in')) return;
  const i = +t.dataset.i;
  const row = t.closest('.list-row');
  const res = parseList(t.value);
  if (res.error) {
    t.classList.add('invalid');
    row.querySelector('.err').textContent = res.error;
    return;
  }
  t.classList.remove('invalid');
  row.querySelector('.err').textContent = '';
  commitOps();
  for (let j = 0; j < state.n; j++) state.M[i][j] = 0;
  res.entries.forEach(([j, w]) => (state.M[i][j] = w));
  if (!state.directed) for (let j = 0; j < state.n; j++) state.M[j][i] = state.M[i][j];
  refresh({ keepRow: i });
});

// tidy the text when leaving a list field
$('#list-wrap').addEventListener('focusout', (e) => {
  const t = e.target;
  if (t.classList.contains('list-in') && !t.classList.contains('invalid')) t.value = listText(+t.dataset.i);
});

// presets
$('#p-sample').addEventListener('click', () => {
  commitOps();
  state.n = 5;
  state.names = defaultNames(5);
  state.M = emptyMatrix(5);
  [[0, 1, 4], [0, 2, 2], [1, 2, 5], [1, 3, 10], [2, 4, 3], [3, 4, 7]].forEach(([i, j, w]) =>
    setEdge(i, j, state.weighted ? w : 1));
  layout();
  refresh();
});

$('#p-random').addEventListener('click', () => {
  commitOps();
  const n = state.n;
  state.M = emptyMatrix(n);
  for (let i = 0; i < n; i++)
    for (let j = state.directed ? 0 : i; j < n; j++) {
      const p = i === j ? 0.06 : 0.32;
      if (Math.random() < p) setEdge(i, j, state.weighted ? 1 + Math.floor(Math.random() * 9) : 1);
    }
  refresh();
});

$('#p-clear').addEventListener('click', () => {
  commitOps();
  state.M = emptyMatrix(state.n);
  refresh();
});

$('#re-layout').addEventListener('click', () => { layout(); renderGraph(); });

/* ---- graph operations ---- */
$('#op-add-vertex').addEventListener('submit', (e) => {
  e.preventDefault();
  const inp = $('#av-name');
  const raw = inp.value.trim() || inp.placeholder;
  if (!validName(raw))
    return toast(state.labelMode === 'letters' ? 'Use 1–3 letters for the name, e.g. F' : 'Use a number for the name, e.g. 5');
  const v = normName(raw);
  if (state.names.includes(v)) return toast(`Vertex ${v} already exists`);
  if (state.n >= MAX_N) return toast(`Max ${MAX_N} vertices — Santa's sleigh is full! 🛷`);
  inp.value = '';
  runOp({ type: 'add_vertex', v });
});

$('#op-add-edge').addEventListener('submit', (e) => {
  e.preventDefault();
  const u = $('#ae-from').value, v = $('#ae-to').value;
  const i = findLabel(u), j = findLabel(v);
  if (i < 0 || j < 0) return;
  if (state.M[i][j]) return toast(`Edge ${u} ${state.directed ? '→' : '—'} ${v} already exists`);
  let w = 1;
  if (state.weighted) {
    w = parseFloat($('#ae-w').value);
    if (!isFinite(w) || w === 0) return toast('Enter a non-zero weight');
  }
  runOp({ type: 'add_edge', u, v, w });
});

$('#op-remove-edge').addEventListener('submit', (e) => {
  e.preventDefault();
  const val = $('#re-edge').value;
  if (!val) return toast('There are no edges to remove');
  const [u, v] = val.split('|');
  runOp({ type: 'remove_edge', u, v });
});

$('#op-remove-vertex').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('#rv-name').value;
  if (state.n <= 1) return toast('A graph needs at least one vertex');
  runOp({ type: 'remove_vertex', v });
});

$('#op-undo').addEventListener('click', () => {
  if (!state.ops.length) return;
  state.ops.pop();
  replayOps();
});

$('#op-reset').addEventListener('click', () => {
  if (!state.ops.length) return;
  state.ops = [];
  replayOps();
  toast('Back to the original graph');
});

// code actions
$('#copy').addEventListener('click', async () => {
  const text = GEN[state.lang]();
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  toast('Code copied to your stocking 🧦');
});

$('#download').addEventListener('click', () => {
  const blob = new Blob([GEN[state.lang]()], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = FILE[state.lang];
  a.click();
  URL.revokeObjectURL(a.href);
});

// drag ornaments
const svg = $('#graph');
let drag = null;
function svgPoint(e) {
  const pt = svg.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
}
svg.addEventListener('pointerdown', (e) => {
  const g = e.target.closest('.node');
  if (!g) return;
  drag = +g.dataset.i;
  svg.setPointerCapture(e.pointerId);
  svg.classList.add('dragging');
});
svg.addEventListener('pointermove', (e) => {
  if (drag === null) return;
  const p = svgPoint(e);
  state.pos[drag] = { x: clamp(p.x, R, VW - R), y: clamp(p.y, R + 18, VH - R) };
  renderGraph();
});
const endDrag = () => { drag = null; svg.classList.remove('dragging'); };
svg.addEventListener('pointerup', endDrag);
svg.addEventListener('pointercancel', endDrag);

/* ---------------- Christmas decorations ---------------- */
(function lights() {
  const ul = $('#lights');
  ul.innerHTML = '<li></li>'.repeat(Math.ceil(window.innerWidth / 40) + 4);
})();

(function snow() {
  const cv = $('#snow');
  const ctx = cv.getContext('2d');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let flakes = [];
  function size() {
    cv.width = window.innerWidth;
    cv.height = window.innerHeight;
    const count = Math.round((cv.width * cv.height) / 9000);
    flakes = Array.from({ length: count }, () => ({
      x: Math.random() * cv.width,
      y: Math.random() * cv.height,
      r: 0.8 + Math.random() * 2.6,
      s: 0.3 + Math.random() * 1.1,
      d: Math.random() * Math.PI * 2,
    }));
  }
  function frame() {
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    for (const f of flakes) {
      if (!reduce) {
        f.d += 0.01;
        f.y += f.s;
        f.x += Math.sin(f.d) * 0.4;
        if (f.y > cv.height + 5) { f.y = -5; f.x = Math.random() * cv.width; }
      }
      ctx.moveTo(f.x, f.y);
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    }
    ctx.fill();
    if (!reduce) requestAnimationFrame(frame);
  }
  window.addEventListener('resize', () => { size(); if (reduce) frame(); });
  size();
  frame();
})();

/* ---------------- start ---------------- */
$('#p-sample').click();
