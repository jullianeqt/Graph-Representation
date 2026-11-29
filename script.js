'use strict';

/* =========================================================
   Graph Representation — Christmas Edition
   The adjacency matrix M is the single source of truth.
   Both input views, the visualization and the code are
   rendered from it.
   ========================================================= */

const MAX_N = 12;
const R = 22;              // ornament (node) radius
const VW = 600, VH = 450;  // SVG viewBox size
const CX = VW / 2, CY = VH / 2 + 10;

const state = {
  n: 5,
  labelMode: 'letters',
  directed: false,
  weighted: false,
  M: [],
  pos: [],
  lang: 'python',
  tab: 'matrix',
};

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

/* ---------------- helpers ---------------- */
const lbl = (i) => (state.labelMode === 'letters' ? String.fromCharCode(65 + i) : String(i));
const labels = () => Array.from({ length: state.n }, (_, i) => lbl(i));
const emptyMatrix = (n) => Array.from({ length: n }, () => Array(n).fill(0));
const fmtW = (w) => (Number.isInteger(w) ? String(w) : String(+w.toFixed(4)));
const hasDecimal = () => state.M.flat().some((w) => !Number.isInteger(w));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function findLabel(t) {
  t = t.trim().toUpperCase();
  for (let i = 0; i < state.n; i++) if (lbl(i) === t) return i;
  return -1;
}

function neighbors(i) {
  const out = [];
  for (let j = 0; j < state.n; j++) if (state.M[i][j]) out.push([j, state.M[i][j]]);
  return out;
}

function edgeCount() {
  let c = 0;
  for (let i = 0; i < state.n; i++)
    for (let j = state.directed ? 0 : i; j < state.n; j++) if (state.M[i][j]) c++;
  return c;
}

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

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

/* ---------------- state changes ---------------- */
function setN(n) {
  n = clamp(n, 1, MAX_N);
  const old = state.M;
  const M = emptyMatrix(n);
  const k = Math.min(n, old.length);
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) M[i][j] = old[i][j];
  state.n = n;
  state.M = M;
  layout();
  refresh();
}

function setDirected(d) {
  if (state.directed === d) return;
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
    const ex = state.weighted ? `${lbl(1 % state.n)}(4), ${lbl(2 % state.n)}(7)` : `${lbl(1 % state.n)}, ${lbl(2 % state.n)}`;
    wrap.innerHTML = labels()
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
    if (j < 0) return { error: `“${m[1]}” is not a vertex (use ${lbl(0)}–${lbl(state.n - 1)}).` };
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
    N += `<g class="node" data-i="${i}" transform="translate(${P(p)})">
      <path class="hook" d="M0,${-R - 8} q0,-9 7,-9"/>
      <rect class="cap" x="-7" y="${-R - 8}" width="14" height="10" rx="2"/>
      <circle class="ball" r="${R}" fill="url(#orn${i % ORN.length})"/>
      <ellipse class="shine" cx="-8" cy="-9" rx="6" ry="3.5" transform="rotate(-35 -8 -9)"/>
      <text>${lbl(i)}</text></g>`;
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

/* ---------------- code generation ---------------- */
function headerLines(c) {
  const e = edgeCount();
  return [
    `${c} Graph Representation`,
    `${c} ${state.n} vertices | ${state.directed ? 'directed' : 'undirected'} | ${state.weighted ? 'weighted' : 'unweighted'} | ${e} edge${e === 1 ? '' : 's'}`,
  ];
}

function paddedMatrix() {
  const s = state.M.map((r) => r.map(fmtW));
  const w = Math.max(1, ...s.flat().map((x) => x.length));
  return s.map((r) => r.map((x) => x.padStart(w)));
}

function matrixComment(c) {
  return state.weighted
    ? `${c} adjMatrix[i][j] = weight of edge i -> j (0 = no edge)`
    : `${c} adjMatrix[i][j] = 1 if there is an edge i -> j, otherwise 0`;
}

function genPython() {
  const L = labels(), num = state.labelMode === 'numbers';
  const q = (x) => (num ? x : `"${x}"`);
  const lines = [...headerLines('#'), '', `vertices = [${L.map(q).join(', ')}]`, '',
    '# ---------- Adjacency Matrix ----------',
    matrixComment('#').replace('adjMatrix', 'adj_matrix'),
    'adj_matrix = ['];
  paddedMatrix().forEach((r, i) => lines.push(`    [${r.join(', ')}],  # ${L[i]}`));
  lines.push(']', '', '# ---------- Adjacency List ----------',
    state.weighted ? '# each vertex maps to a list of (neighbor, weight)' : '# each vertex maps to a list of its neighbors',
    'adj_list = {');
  L.forEach((v, i) => {
    const items = neighbors(i).map(([j, w]) => (state.weighted ? `(${q(L[j])}, ${fmtW(w)})` : q(L[j])));
    lines.push(`    ${q(v)}: [${items.join(', ')}],`);
  });
  lines.push('}', '', '',
    'if __name__ == "__main__":',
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
  const L = labels(), n = state.n, T = hasDecimal() ? 'double' : 'int';
  const lines = [...headerLines('//'), '',
    '#include <iostream>', '#include <vector>', '#include <string>', 'using namespace std;', '',
    'int main() {',
    `    const int V = ${n};`,
    `    vector<string> vertices = {${L.map((x) => `"${x}"`).join(', ')}};`, '',
    '    // ---------- Adjacency Matrix ----------',
    matrixComment('    //'),
    `    vector<vector<${T}>> adjMatrix = {`];
  paddedMatrix().forEach((r, i) => lines.push(`        {${r.join(', ')}}${i < n - 1 ? ',' : ' '}  // ${L[i]}`));
  lines.push('    };', '', '    // ---------- Adjacency List ----------');
  if (state.weighted) lines.push('    // adjList[u] holds {neighbor index, weight} pairs', `    vector<vector<pair<int, ${T}>>> adjList(V);`);
  else lines.push("    // adjList[u] holds the indices of u's neighbors", '    vector<vector<int>> adjList(V);');
  L.forEach((v, i) => {
    const nb = neighbors(i);
    if (!nb.length) return;
    const items = nb.map(([j, w]) => (state.weighted ? `{${j}, ${fmtW(w)}}` : `${j}`)).join(', ');
    const cm = nb.map(([j, w]) => (state.weighted ? `${L[j]}(${fmtW(w)})` : L[j])).join(', ');
    lines.push(`    adjList[${i}] = {${items}};  // ${v} -> ${cm}`);
  });
  lines.push('',
    '    cout << "Adjacency Matrix:\\n";',
    '    for (int i = 0; i < V; i++) {',
    '        cout << vertices[i] << ": ";',
    '        for (int j = 0; j < V; j++) cout << adjMatrix[i][j] << " ";',
    '        cout << "\\n";',
    '    }', '',
    '    cout << "\\nAdjacency List:\\n";',
    '    for (int i = 0; i < V; i++) {',
    '        cout << vertices[i] << " -> ";',
    state.weighted
      ? '        for (auto& [v, w] : adjList[i]) cout << vertices[v] << "(" << w << ") ";'
      : '        for (int v : adjList[i]) cout << vertices[v] << " ";',
    '        cout << "\\n";',
    '    }',
    '    return 0;',
    '}');
  return lines.join('\n');
}

function genJava() {
  const L = labels(), n = state.n, T = hasDecimal() ? 'double' : 'int';
  const lines = [...headerLines('//'), '', 'import java.util.*;', '', 'public class Graph {',
    `    static String[] vertices = {${L.map((x) => `"${x}"`).join(', ')}};`];
  if (state.weighted) {
    lines.push('',
      '    static class Edge {',
      '        int to;',
      `        ${T} weight;`,
      `        Edge(int to, ${T} weight) { this.to = to; this.weight = weight; }`,
      '        public String toString() { return vertices[to] + "(" + weight + ")"; }',
      '    }');
  }
  lines.push('', '    public static void main(String[] args) {',
    '        int V = vertices.length;', '',
    '        // ---------- Adjacency Matrix ----------',
    matrixComment('        //'),
    `        ${T}[][] adjMatrix = {`);
  paddedMatrix().forEach((r, i) => lines.push(`            {${r.join(', ')}}${i < n - 1 ? ',' : ' '}  // ${L[i]}`));
  lines.push('        };', '', '        // ---------- Adjacency List ----------',
    `        List<List<${state.weighted ? 'Edge' : 'Integer'}>> adjList = new ArrayList<>();`,
    '        for (int i = 0; i < V; i++) adjList.add(new ArrayList<>());');
  L.forEach((v, i) => {
    const nb = neighbors(i);
    if (!nb.length) return;
    if (state.weighted) {
      nb.forEach(([j, w]) => lines.push(`        adjList.get(${i}).add(new Edge(${j}, ${fmtW(w)}));  // ${v} -> ${L[j]}`));
    } else {
      lines.push(`        adjList.get(${i}).addAll(List.of(${nb.map(([j]) => j).join(', ')}));  // ${v} -> ${nb.map(([j]) => L[j]).join(', ')}`);
    }
  });
  lines.push('',
    '        System.out.println("Adjacency Matrix:");',
    '        for (int i = 0; i < V; i++)',
    '            System.out.println(vertices[i] + ": " + Arrays.toString(adjMatrix[i]));', '',
    '        System.out.println("\\nAdjacency List:");',
    '        for (int i = 0; i < V; i++) {',
    '            StringBuilder sb = new StringBuilder(vertices[i] + " -> ");',
    state.weighted
      ? '            for (Edge e : adjList.get(i)) sb.append(e).append(" ");'
      : '            for (int v : adjList.get(i)) sb.append(vertices[v]).append(" ");',
    '            System.out.println(sb.toString().trim());',
    '        }',
    '    }',
    '}');
  return lines.join('\n');
}

function genJs() {
  const L = labels(), num = state.labelMode === 'numbers';
  const q = (x) => (num ? x : `"${x}"`);
  const lines = [...headerLines('//'), '', `const vertices = [${L.map(q).join(', ')}];`, '',
    '// ---------- Adjacency Matrix ----------', matrixComment('//'), 'const adjMatrix = ['];
  paddedMatrix().forEach((r, i) => lines.push(`  [${r.join(', ')}],  // ${L[i]}`));
  lines.push('];', '', '// ---------- Adjacency List ----------',
    state.weighted ? '// each vertex maps to a list of { to, weight }' : '// each vertex maps to a list of its neighbors',
    'const adjList = {');
  L.forEach((v, i) => {
    const items = neighbors(i).map(([j, w]) => (state.weighted ? `{ to: ${q(L[j])}, weight: ${fmtW(w)} }` : q(L[j])));
    lines.push(`  ${v}: [${items.join(', ')}],`);
  });
  lines.push('};', '',
    'console.log("Adjacency Matrix:");',
    'adjMatrix.forEach((row, i) => console.log(`${vertices[i]}: [${row.join(", ")}]`));', '',
    'console.log("\\nAdjacency List:");',
    'for (const [vertex, neighbors] of Object.entries(adjList)) {',
    state.weighted
      ? '  console.log(`${vertex} -> ${neighbors.map(e => `${e.to}(${e.weight})`).join(" ")}`);'
      : '  console.log(`${vertex} -> ${neighbors.join(" ")}`);',
    '}');
  return lines.join('\n');
}

const GEN = { python: genPython, cpp: genCpp, java: genJava, js: genJs };
const FILE = { python: 'graph.py', cpp: 'graph.cpp', java: 'Graph.java', js: 'graph.js' };
const KW = {
  python: ['def', 'for', 'in', 'if', 'else', 'return', 'import', 'from', 'print', 'True', 'False', 'None', 'zip'],
  cpp: ['int', 'double', 'const', 'vector', 'string', 'pair', 'for', 'auto', 'return', 'using', 'namespace', 'cout'],
  java: ['import', 'public', 'class', 'static', 'void', 'int', 'double', 'new', 'for', 'return', 'String', 'this'],
  js: ['const', 'let', 'for', 'of', 'return', 'new', 'console'],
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

segment('#label-mode', (d) => { state.labelMode = d.v; refresh(); });
segment('#dir-mode', (d) => setDirected(d.v === '1'));
segment('#w-mode', (d) => setWeighted(d.v === '1'));
segment('#input-tabs', (d) => {
  state.tab = d.t;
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
  state.n = 5;
  state.M = emptyMatrix(5);
  [[0, 1, 4], [0, 2, 2], [1, 2, 5], [1, 3, 10], [2, 4, 3], [3, 4, 7]].forEach(([i, j, w]) =>
    setEdge(i, j, state.weighted ? w : 1));
  layout();
  refresh();
  toast('Sample graph unwrapped 🎁');
});

$('#p-random').addEventListener('click', () => {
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
  state.M = emptyMatrix(state.n);
  refresh();
});

$('#re-layout').addEventListener('click', () => { layout(); renderGraph(); });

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
