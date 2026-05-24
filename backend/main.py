import time
import json
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text
from pydantic import BaseModel
from typing import Optional

from database import get_db
from graph import Node, build_complete_graph, haversine
from dijkstra import shortest_path as dijkstra_path
from astar import astar as astar_path
from tsp import solve_tsp

app = FastAPI(title="RouteIQ", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Pydantic schemas ──────────────────────────────────────────────────────

class StopInput(BaseModel):
    lat:   float
    lng:   float
    label: str

class RouteRequest(BaseModel):
    name:      Optional[str] = "Unnamed Route"
    warehouse: StopInput
    stops:     list[StopInput]

class PathRequest(BaseModel):
    from_lat: float
    from_lng: float
    to_lat:   float
    to_lng:   float


# ── Helper ────────────────────────────────────────────────────────────────

def stops_to_nodes(warehouse: StopInput, stops: list[StopInput]) -> list[Node]:
    nodes = [Node(id="warehouse", lat=warehouse.lat, lng=warehouse.lng, label=warehouse.label)]
    for i, stop in enumerate(stops):
        nodes.append(Node(id=f"stop_{i}", lat=stop.lat, lng=stop.lng, label=stop.label))
    return nodes

def build_edges_from_route(route: list[str], graph) -> list[dict]:
    edges = []
    for i in range(len(route) - 1):
        a = graph.get_node(route[i])
        b = graph.get_node(route[i + 1])
        if a and b:
            edges.append({
                "from":  route[i],
                "to":    route[i + 1],
                "from_lat": a.lat, "from_lng": a.lng,
                "to_lat":   b.lat, "to_lng":   b.lng,
                "dist": haversine(a.lat, a.lng, b.lat, b.lng),
            })
    return edges


# ── Endpoints ─────────────────────────────────────────────────────────────

@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/optimize")
async def optimize_route(req: RouteRequest, db: AsyncSession = Depends(get_db)):
    """
    Main endpoint — runs all 4 algorithms on the given stops.
    Returns comparison of nearest_neighbour vs 2-opt TSP,
    plus Dijkstra and A* for warehouse→first_stop pair.
    """
    if len(req.stops) < 2:
        raise HTTPException(status_code=400, detail="Need at least 2 delivery stops")
    if len(req.stops) > 20:
        raise HTTPException(status_code=400, detail="Max 20 stops supported")

    nodes = stops_to_nodes(req.warehouse, req.stops)
    graph = build_complete_graph(nodes)

    results = {}

    # ── TSP: Nearest Neighbour + 2-opt ──
    t0  = time.perf_counter()
    tsp = solve_tsp(graph, "warehouse")
    tsp_time = (time.perf_counter() - t0) * 1000

    nn_route  = tsp["nearest_neighbour"]["route"]
    opt_route = tsp["two_opt"]["route"]

    results["nearest_neighbour"] = {
        "algorithm":    "Nearest Neighbour",
        "route":        [graph.get_node(n).label for n in nn_route],
        "route_ids":    nn_route,
        "total_dist":   round(tsp["nearest_neighbour"]["distance"], 3),
        "exec_time_ms": round(tsp_time / 2, 3),
        "edges":        build_edges_from_route(nn_route, graph),
    }

    results["two_opt"] = {
        "algorithm":       "2-opt Optimized",
        "route":           [graph.get_node(n).label for n in opt_route],
        "route_ids":       opt_route,
        "total_dist":      round(tsp["two_opt"]["distance"], 3),
        "exec_time_ms":    round(tsp_time / 2, 3),
        "improvement_pct": tsp["improvement_pct"],
        "edges":           build_edges_from_route(opt_route, graph),
    }

    # ── Dijkstra: warehouse → first stop ──
    t0 = time.perf_counter()
    d_path, d_dist = dijkstra_path(graph, "warehouse", "stop_0")
    d_time = (time.perf_counter() - t0) * 1000

    results["dijkstra"] = {
        "algorithm":    "Dijkstra",
        "description":  f"Shortest path: Warehouse → {req.stops[0].label}",
        "route":        [graph.get_node(n).label for n in d_path],
        "route_ids":    d_path,
        "total_dist":   round(d_dist, 3),
        "exec_time_ms": round(d_time, 3),
        "edges":        build_edges_from_route(d_path, graph),
    }

    # ── A*: warehouse → first stop ──
    t0 = time.perf_counter()
    a_path, a_dist = astar_path(graph, "warehouse", "stop_0")
    a_time = (time.perf_counter() - t0) * 1000

    results["astar"] = {
        "algorithm":    "A* Search",
        "description":  f"Shortest path: Warehouse → {req.stops[0].label}",
        "route":        [graph.get_node(n).label for n in a_path],
        "route_ids":    a_path,
        "total_dist":   round(a_dist, 3),
        "exec_time_ms": round(a_time, 3),
        "edges":        build_edges_from_route(a_path, graph),
    }

    # ── Save to Postgres ──
    problem_result = await db.execute(text("""
        INSERT INTO route_problems (name, warehouse, stops)
        VALUES (:name, :warehouse, :stops)
        RETURNING id
    """), {
        "name":      req.name,
        "warehouse": json.dumps(req.warehouse.model_dump()),
        "stops":     json.dumps([s.model_dump() for s in req.stops]),
    })
    problem_id = problem_result.scalar()

    for algo_key, result in results.items():
        await db.execute(text("""
            INSERT INTO route_results
                (problem_id, algorithm, stop_order, total_dist_km, exec_time_ms, edges)
            VALUES (:pid, :algo, :order, :dist, :time, :edges)
        """), {
            "pid":   problem_id,
            "algo":  algo_key,
            "order": json.dumps(result["route"]),
            "dist":  result["total_dist"],
            "time":  result["exec_time_ms"],
            "edges": json.dumps(result.get("edges", [])),
        })

    await db.commit()

    # Node details for frontend map rendering
    node_map = {n.id: {"lat": n.lat, "lng": n.lng, "label": n.label} for n in nodes}

    return {
        "problem_id": problem_id,
        "nodes":      node_map,
        "results":    results,
    }


@app.get("/problems")
async def list_problems(db: AsyncSession = Depends(get_db)):
    result = await db.execute(text("""
        SELECT id, name, warehouse, stops, created_at
        FROM route_problems
        ORDER BY created_at DESC
        LIMIT 20
    """))
    rows = result.fetchall()
    return [
        {
            "id":         r[0],
            "name":       r[1],
            "warehouse":  r[2],
            "stop_count": len(r[3]) if r[3] else 0,
            "created_at": r[4].isoformat(),
        }
        for r in rows
    ]


@app.get("/problems/{problem_id}")
async def get_problem(problem_id: int, db: AsyncSession = Depends(get_db)):
    p = await db.execute(text("""
        SELECT id, name, warehouse, stops, created_at
        FROM route_problems WHERE id = :id
    """), {"id": problem_id})
    problem = p.fetchone()
    if not problem:
        raise HTTPException(status_code=404, detail="Problem not found")

    r = await db.execute(text("""
        SELECT algorithm, stop_order, total_dist_km, exec_time_ms, edges
        FROM route_results WHERE problem_id = :id
    """), {"id": problem_id})
    results = r.fetchall()

    return {
        "id":        problem[0],
        "name":      problem[1],
        "warehouse": problem[2],
        "stops":     problem[3],
        "results": [
            {
                "algorithm":    row[0],
                "stop_order":   row[1],
                "total_dist":   float(row[2]) if row[2] else 0,
                "exec_time_ms": float(row[3]) if row[3] else 0,
                "edges":        row[4],
            }
            for row in results
        ],
    }


@app.get("/stats")
async def get_stats(db: AsyncSession = Depends(get_db)):
    total   = await db.scalar(text("SELECT COUNT(*) FROM route_problems"))
    avg_imp = await db.scalar(text("""
        SELECT AVG(
            (nn.total_dist_km - opt.total_dist_km) / NULLIF(nn.total_dist_km, 0) * 100
        )
        FROM route_results nn
        JOIN route_results opt
            ON nn.problem_id = opt.problem_id
            AND nn.algorithm = 'nearest_neighbour'
            AND opt.algorithm = 'two_opt'
    """))
    best = await db.execute(text("""
        SELECT rp.name, rr.total_dist_km
        FROM route_results rr
        JOIN route_problems rp ON rr.problem_id = rp.id
        WHERE rr.algorithm = 'two_opt'
        ORDER BY rr.total_dist_km ASC
        LIMIT 1
    """))
    best_row = best.fetchone()

    return {
        "total_problems":     total or 0,
        "avg_improvement_pct": round(float(avg_imp), 2) if avg_imp else 0,
        "best_route":         {"name": best_row[0], "dist": float(best_row[1])} if best_row else None,
    }


# ── CVRP ──────────────────────────────────────────────────────────────────

from cvrp import solve_cvrp

class CVRPStop(BaseModel):
    lat:    float
    lng:    float
    label:  str
    weight: float = 1.0  # package weight in kg

class CVRPRequest(BaseModel):
    name:           Optional[str] = "Fleet Route"
    warehouse:      StopInput
    stops:          list[CVRPStop]
    num_trucks:     int   = 2
    truck_capacity: float = 50.0  # kg per truck


@app.post("/cvrp")
async def cvrp_route(req: CVRPRequest, db: AsyncSession = Depends(get_db)):
    if len(req.stops) < 2:
        raise HTTPException(status_code=400, detail="Need at least 2 stops")
    if req.num_trucks < 1 or req.num_trucks > 10:
        raise HTTPException(status_code=400, detail="1-10 trucks supported")

    # Build nodes with weight attribute
    from graph import Node
    wh = Node(id="warehouse", lat=req.warehouse.lat, lng=req.warehouse.lng, label=req.warehouse.label)
    stops = []
    for i, s in enumerate(req.stops):
        node = Node(id=f"stop_{i}", lat=s.lat, lng=s.lng, label=s.label)
        node.weight = s.weight  # attach weight dynamically
        stops.append(node)

    result = solve_cvrp(wh, stops, req.truck_capacity, req.num_trucks)

    # Save to DB
    prob = await db.execute(text("""
        INSERT INTO route_problems (name, warehouse, stops)
        VALUES (:name, :warehouse, :stops) RETURNING id
    """), {
        "name":      req.name,
        "warehouse": json.dumps(req.warehouse.model_dump()),
        "stops":     json.dumps([s.model_dump() for s in req.stops]),
    })
    problem_id = prob.scalar()

    for truck in result["trucks"]:
        if not truck["stops"]:
            continue
        await db.execute(text("""
            INSERT INTO route_results
                (problem_id, algorithm, stop_order, total_dist_km, exec_time_ms, edges)
            VALUES (:pid, :algo, :order, :dist, :time, :edges)
        """), {
            "pid":   problem_id,
            "algo":  f"cvrp_truck_{truck['truck_id']}",
            "order": json.dumps(truck["route"]),
            "dist":  truck["distance"],
            "time":  0,
            "edges": json.dumps(truck["edges"]),
        })
    await db.commit()

    return {"problem_id": problem_id, **result}


# ── Tourist Planner ───────────────────────────────────────────────────────

from tourist import fetch_landmarks
from tsp import solve_tsp
from graph import Node, build_complete_graph

@app.get("/landmarks")
async def get_landmarks(lat: float, lng: float, radius: int = 5000):
    """Fetch tourist attractions near a point from OpenStreetMap."""
    try:
        landmarks = await fetch_landmarks(lat, lng, radius)
        return {"landmarks": landmarks, "count": len(landmarks)}
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Overpass API error: {str(e)}")


class TouristRequest(BaseModel):
    start_lat:  float
    start_lng:  float
    start_label: str = "Your Location"
    landmarks:  list[dict]  # [{id, name, lat, lng, category}]


@app.post("/tourist/optimize")
async def optimize_tourist(req: TouristRequest):
    """Optimize a tourist route through selected landmarks."""
    if len(req.landmarks) < 2:
        raise HTTPException(status_code=400, detail="Select at least 2 landmarks")

    # Build nodes
    start = Node(id="start", lat=req.start_lat, lng=req.start_lng, label=req.start_label)
    lm_nodes = [
        Node(id=lm["id"], lat=lm["lat"], lng=lm["lng"], label=lm["name"])
        for lm in req.landmarks
    ]
    all_nodes = [start] + lm_nodes
    graph     = build_complete_graph(all_nodes)

    t0  = time.perf_counter()
    tsp = solve_tsp(graph, "start")
    elapsed = (time.perf_counter() - t0) * 1000

    opt_route = tsp["two_opt"]["route"]
    nn_route  = tsp["nearest_neighbour"]["route"]

    def build_edges(route):
        edges = []
        for i in range(len(route) - 1):
            a = graph.get_node(route[i])
            b = graph.get_node(route[i + 1])
            if a and b:
                d = haversine(a.lat, a.lng, b.lat, b.lng)
                edges.append({
                    "from": route[i], "to": route[i+1],
                    "from_lat": a.lat, "from_lng": a.lng,
                    "to_lat": b.lat,   "to_lng": b.lng,
                    "dist_km": round(d, 3),
                    "walk_mins": round(d / 5 * 60, 0),  # 5 km/h walking
                })
        return edges

    return {
        "optimized": {
            "route":      [graph.get_node(n).label for n in opt_route],
            "route_ids":  opt_route,
            "total_dist": round(tsp["two_opt"]["distance"], 3),
            "edges":      build_edges(opt_route),
            "exec_time_ms": round(elapsed, 2),
        },
        "greedy": {
            "route":      [graph.get_node(n).label for n in nn_route],
            "total_dist": round(tsp["nearest_neighbour"]["distance"], 3),
        },
        "improvement_pct": tsp["improvement_pct"],
    }