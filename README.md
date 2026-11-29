# 🎄 Graph Representation — Christmas Edition

An interactive website for learning graph representations. Fill in an **adjacency matrix** or an **adjacency list**, and the site instantly shows:

- ⭐ **A visualization** of the graph — vertices are Christmas ornaments, edges are twinkling garlands (drag the ornaments around!)
- 🎁 **The code** for the graph's adjacency matrix and adjacency list in **Python, C++, Java, and JavaScript** (copy or download)
- ❄ **Stats** — vertex/edge counts and the degree (or in/out-degree) of every vertex

## Features

| Option | Choices |
| --- | --- |
| Vertices | 1 – 12 |
| Labels | Letters (`A, B, C…`) or numbers (`0, 1, 2…`) |
| Graph type | Undirected (matrix mirrors automatically) or directed |
| Edges | Unweighted (`0/1`) or weighted |
| Quick fill | Sample graph, random graph, clear |

The matrix and the list stay in sync — edit either one and the other updates.

### Adjacency list input format

- Unweighted: `B, C, D`
- Weighted: `B(4), C(7)` or `B:4, C:7`

## Running it

No build step or dependencies — just open `index.html` in a browser.

## Files

- `index.html` — page layout
- `style.css` — Christmas theme (string lights, snow, candy-cane cards, ornament nodes)
- `script.js` — matrix/list editing, SVG graph rendering, code generation
