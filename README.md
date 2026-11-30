# 🎄 Graph Representation — Christmas Edition

An interactive website for learning graph representations. Fill in an **adjacency matrix** or an **adjacency list**, and the site instantly shows:

- ⭐ **A visualization** of the graph — vertices are Christmas ornaments, edges are twinkling garlands (drag the ornaments around!)
- 🎁 **The code** for the graph's adjacency matrix and adjacency list in **Python, C++, Java, and JavaScript** (copy or download)
- ❄ **Stats** — vertex/edge counts and the degree (or in/out-degree) of every vertex

## Features

| Option | Choices |
| --- | --- |
| Vertices | 1 – 20 |
| Labels | Letters (`A, B, C…`) or numbers (`0, 1, 2…`) |
| Graph type | Undirected (matrix mirrors automatically) or directed |
| Edges | Unweighted (`0/1`) or weighted |
| Quick fill | Sample graph, random graph, clear |

The matrix and the list stay in sync — edit either one and the other updates.

### 🔔 Graph operations

After filling in the matrix or list, change the graph step by step with:

| Operation | What it does |
| --- | --- |
| `add_vertex(v)` | Adds a new vertex with no edges |
| `add_edge(u, v[, w])` | Adds an edge (mirrored for undirected graphs) |
| `remove_edge(u, v)` | Removes an edge |
| `remove_vertex(v)` | Removes a vertex and every edge touching it |

Every operation you use is added to the code: the code builds your original graph, defines only the operation functions you used, and then calls them in order — so running the program produces the same final graph you see on screen. A **History** panel lists the operations, with **Undo** and **Undo all**. Editing the matrix or list directly merges the operations into the graph.

### Adjacency list input format

- Unweighted: `B, C, D`
- Weighted: `B(4), C(7)` or `B:4, C:7`

## Running it

No build step or dependencies — just open `index.html` in a browser.

## Files

- `index.html` — page layout
- `style.css` — Christmas theme (string lights, snow, candy-cane cards, ornament nodes)
- `script.js` — matrix/list editing, SVG graph rendering, code generation
