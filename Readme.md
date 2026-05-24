# RouteIQ 🗺️

> Delivery optimization, fleet routing, and AI-powered tourist planning  all in one app.

RouteIQ is a full-stack route optimization engine that implements classic graph algorithms from scratch in Python and applies them to three real-world problems. No routing libraries  every algorithm is hand-rolled and explained.

---

![Backend](https://img.shields.io/badge/Backend-FastAPI-009688?style=flat-square)
![Algorithms](https://img.shields.io/badge/Algorithms-Dijkstra%20%7C%20A*%20%7C%20TSP%20%7C%20CVRP-6366f1?style=flat-square)
![Maps](https://img.shields.io/badge/Maps-Leaflet.js-22c55e?style=flat-square)
![AI](https://img.shields.io/badge/AI-Groq%20LLM-f97316?style=flat-square)
![Docker](https://img.shields.io/badge/Infra-Docker%20Compose-2496ed?style=flat-square)

---

## Three Modes

### 📦 Delivery Route Optimizer
Click a warehouse and delivery stops on the map. RouteIQ runs four algorithms and lets you compare results side by side:

| Algorithm | What it does |
|---|---|
| **Dijkstra** | Shortest path from warehouse to first stop using min-heap priority queue |
| **A\*** | Same path but guided by haversine heuristic  explores fewer nodes, runs faster |
| **Nearest Neighbour** | Greedy TSP  always visit the closest unvisited stop |
| **2-opt** | Local search improvement on the greedy route  reverses segments until no improvement |

---

### 🚛 Fleet Routing (CVRP)
Capacitated Vehicle Routing Problem  the real logistics problem. Add stops with package weights, set number of trucks and capacity per truck.

```
Greedy bin-packing assigns stops to trucks by capacity
        ↓
nearest_neighbour builds initial route per truck
        ↓
2-opt optimizes each truck's route independently
        ↓
Each truck shown in a different color on the map
with load percentage bar
```

---

### 🏛️ Tourist Planner
Click anywhere on the map. Groq LLM returns 15-20 real tourist attractions nearby with accurate coordinates. Select the ones you want, hit Plan  2-opt TSP finds the optimal visiting order with walking times between each stop.

```
Click map → reverse geocode city name
        ↓
Groq: "Famous attractions near Mumbai, 5km radius"
        ↓
15-20 landmarks with GPS coordinates, categories, descriptions
        ↓
User selects landmarks → TSP + 2-opt
        ↓
Optimized day plan with walking times
```

---

## Algorithms  Implemented from Scratch

### Dijkstra (`dijkstra.py`)
```
Time complexity: O((V + E) log V)
Data structure: min-heap (heapq)

1. dist[start] = 0, all others = ∞
2. Push (0, start) to heap
3. Pop minimum distance node
4. For each neighbour:
   if dist[current] + weight < dist[neighbour]:
       update dist[neighbour], push to heap
5. Repeat until destination reached
```

### A* (`astar.py`)
```
f(n) = g(n) + h(n)
  g(n) = actual distance from start to n (same as Dijkstra)
  h(n) = haversine distance from n to goal (admissible heuristic)

Because h(n) ≤ real distance, A* is guaranteed optimal.
Explores fewer nodes than Dijkstra on real map data.
```

### Nearest Neighbour TSP (`tsp.py`)
```
Time complexity: O(n²)
Approximation ratio: ≤ 0.5 * ceil(log n) * OPT

1. Start at warehouse
2. Always move to closest unvisited stop
3. Return to warehouse
Produces a reasonable but suboptimal route.
```

### 2-opt Local Search (`tsp.py`)
```
Time complexity: O(n²) per iteration

For every pair of edges (i, i+1) and (j, j+1):
  Try reversing the segment between them
  If total distance decreases → keep reversal
Repeat until no improving swap found.
Typically achieves 5-25% improvement over nearest neighbour.
```

### Greedy CVRP (`cvrp.py`)
```
1. Sort stops by distance from warehouse
2. Fill truck 1 until capacity hit → start truck 2
3. Run nearest_neighbour + 2-opt per truck
4. Return per-truck routes with load stats
Practical approximation used by real logistics systems.
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | FastAPI (async Python) |
| Algorithms | Pure Python  heapq, dataclasses, math |
| LLM | Groq  llama-3.3-70b-versatile |
| Database | PostgreSQL 15 |
| Maps | Leaflet.js + OpenStreetMap tiles |
| Frontend | Vanilla JS |
| Geocoding | Nominatim (OSM, free) |
| Infrastructure | Docker Compose |

---

## Architecture

```
Browser (localhost:3002)
        │
        ▼
   nginx (static frontend)
        │
        ▼
  FastAPI :8002
   ├── POST /optimize         → Dijkstra + A* + NN + 2-opt
   ├── POST /cvrp             → Greedy CVRP + 2-opt per truck
   ├── GET  /landmarks        → Groq LLM landmark discovery
   ├── POST /tourist/optimize → TSP + 2-opt on landmarks
   ├── GET  /problems         → saved route history
   ├── GET  /problems/:id     → route detail with results
   ├── GET  /stats            → dashboard aggregates
   └── GET  /health
        │
        ▼
   PostgreSQL :5434
   ├── route_problems   → saved problem inputs
   └── route_results    → algorithm outputs per problem
```

---

## Quickstart

### Prerequisites
- Docker Desktop (2GB+ RAM)
- A free [Groq API key](https://console.groq.com)

### 1. Clone
```bash
git clone https://github.com/yourusername/routeiq.git
cd routeiq
```

### 2. Configure
Edit `docker-compose.yml`  set your Groq key in the backend environment:
```yaml
environment:
  GROQ_API_KEY: your_groq_key_here
  POSTGRES_DB: routeiq_db
  ...
```

### 3. Run
```bash
docker compose up --build
```

### 4. Open
| Service | URL |
|---|---|
| App | http://localhost:3002 |
| API Docs | http://localhost:8002/docs |

---

## How to Demo

### Delivery Route
1. Click **📦 Delivery** tab
2. Click map to place warehouse (🏭)
3. Click 5-6 more times to add stops
4. Hit **⚡ Optimize**
5. Switch between algorithm tabs  watch the route change colour
6. Note the improvement % that 2-opt achieves over nearest neighbour

### Fleet Routing
1. Click **🚛 Fleet** tab
2. Place warehouse, add 8-10 stops with different weights
3. Set 3 trucks, 20kg capacity
4. Hit **🚛 Dispatch Fleet**
5. Click each truck tab  see load bar and assigned stops

### Tourist Planner
1. Click **🏛️ Tourist** tab
2. Click anywhere on the map  try Mumbai (18.93, 72.83) or Delhi (28.61, 77.20)
3. Hit **🔍 Find Attractions**
4. Select 6-8 landmarks
5. Hit **🗺️ Plan My Route**
6. See the optimized order with walking times

---

## Project Structure

```
routeiq/
│
├── docker-compose.yml
├── .env
│
├── backend/
│   ├── main.py          ← all API endpoints
│   ├── graph.py         ← Graph + Node dataclasses + haversine
│   ├── dijkstra.py      ← Dijkstra with min-heap
│   ├── astar.py         ← A* with haversine heuristic
│   ├── tsp.py           ← nearest neighbour + 2-opt
│   ├── cvrp.py          ← capacitated vehicle routing
│   ├── tourist.py       ← Groq LLM landmark discovery
│   ├── database.py      ← SQLAlchemy async engine
│   ├── requirements.txt
│   └── Dockerfile
│
├── frontend/
│   ├── index.html
│   ├── nginx.conf
│   ├── css/style.css
│   └── js/
│       ├── api.js        ← all fetch calls
│       ├── map.js        ← delivery map + Leaflet logic
│       ├── cvrp.js       ← fleet map + truck UI
│       ├── tourist.js    ← tourist map + landmark UI
│       └── app.js        ← navigation + history
│
└── postgres/
    └── init.sql          ← route_problems + route_results schema
```

---

## API Reference

### POST /optimize
```json
{
  "name": "Morning Delivery",
  "warehouse": {"lat": 19.076, "lng": 72.877, "label": "Warehouse"},
  "stops": [
    {"lat": 19.082, "lng": 72.891, "label": "Stop 1"},
    {"lat": 19.065, "lng": 72.865, "label": "Stop 2"}
  ]
}
```
Returns Dijkstra, A*, nearest_neighbour, and 2-opt results with edges for map rendering.

### POST /cvrp
```json
{
  "warehouse": {"lat": 19.076, "lng": 72.877, "label": "Warehouse"},
  "stops": [{"lat": 19.082, "lng": 72.891, "label": "Stop 1", "weight": 5.0}],
  "num_trucks": 3,
  "truck_capacity": 50.0
}
```

### GET /landmarks?lat=19.076&lng=72.877&radius=5000
Returns 15-20 tourist attractions near coordinates via Groq LLM.

### POST /tourist/optimize
```json
{
  "start_lat": 19.076, "start_lng": 72.877,
  "start_label": "Your Location",
  "landmarks": [{"id": "lm_1", "name": "Gateway of India", "lat": 18.9219, "lng": 72.8347}]
}
```
Returns 2-opt optimized visiting order with walking times.

---

## Roadmap

- [ ] GitHub Actions CI/CD
- [ ] pytest test suite with synthetic route fixtures
- [ ] Or-opt and Lin-Kernighan improvements over 2-opt
- [ ] Time windows per stop (VRPTW)
- [ ] Export route as GPX for GPS devices
- [ ] Multi-day tourist itinerary planner

---

## Built with

- [FastAPI](https://fastapi.tiangolo.com/)  async Python API
- [Groq](https://groq.com/)  fast LLM inference
- [Leaflet.js](https://leafletjs.com/)  interactive maps
- [PostgreSQL](https://www.postgresql.org/)  route storage
- [OpenStreetMap](https://www.openstreetmap.org/)  map tiles + geocoding
- [Docker](https://www.docker.com/)  containerisation

---

## Disclaimer

RouteIQ is a portfolio project. Landmark coordinates from the LLM are approximate and should not be used for navigation.

---

## License

MIT