"""
Capacitated Vehicle Routing Problem (CVRP) solver.

Greedy approach:
1. Sort stops by distance from warehouse
2. Assign stops to trucks greedily — fill each truck
   until capacity is exceeded, then start the next truck
3. Run nearest_neighbour + 2-opt on each truck's stops
4. Return per-truck routes with stats
"""
from graph import Graph, Node, build_complete_graph, haversine
from tsp import nearest_neighbour, two_opt, route_distance


def assign_stops_to_trucks(
    warehouse: Node,
    stops: list[Node],
    truck_capacity: float,
    num_trucks: int,
) -> list[list[Node]]:
    """
    Greedy bin-packing: assign stops to trucks by capacity.
    Stops closer to warehouse get assigned first.
    """
    # Sort stops by distance from warehouse
    stops_sorted = sorted(
        stops,
        key=lambda s: haversine(warehouse.lat, warehouse.lng, s.lat, s.lng)
    )

    trucks   = [[] for _ in range(num_trucks)]
    loads    = [0.0] * num_trucks

    for stop in stops_sorted:
        weight = getattr(stop, "weight", 1.0)
        # Find first truck with enough remaining capacity
        assigned = False
        for i in range(num_trucks):
            if loads[i] + weight <= truck_capacity:
                trucks[i].append(stop)
                loads[i] += weight
                assigned = True
                break
        if not assigned:
            # Overflow — put on last truck regardless
            trucks[-1].append(stop)
            loads[-1] += weight

    return trucks


def solve_cvrp(
    warehouse: Node,
    stops: list[Node],
    truck_capacity: float,
    num_trucks: int,
) -> dict:
    """
    Full CVRP solver.
    Returns per-truck routes, distances, loads, and total fleet distance.
    """
    truck_stops = assign_stops_to_trucks(warehouse, stops, truck_capacity, num_trucks)

    truck_results = []
    total_distance = 0.0

    for i, t_stops in enumerate(truck_stops):
        if not t_stops:
            truck_results.append({
                "truck_id":    i + 1,
                "stops":       [],
                "route":       [],
                "route_ids":   [],
                "distance":    0.0,
                "load":        0.0,
                "load_pct":    0.0,
                "edges":       [],
            })
            continue

        # Build graph for this truck: warehouse + its assigned stops
        nodes = [warehouse] + t_stops
        graph = build_complete_graph(nodes)

        # Run nearest neighbour then 2-opt
        nn_route, _      = nearest_neighbour(graph, warehouse.id)
        opt_route, dist  = two_opt(graph, nn_route)

        # Build edges for map
        edges = []
        for j in range(len(opt_route) - 1):
            a = graph.get_node(opt_route[j])
            b = graph.get_node(opt_route[j + 1])
            if a and b:
                edges.append({
                    "from": opt_route[j], "to": opt_route[j + 1],
                    "from_lat": a.lat, "from_lng": a.lng,
                    "to_lat":   b.lat, "to_lng":   b.lng,
                    "dist": haversine(a.lat, a.lng, b.lat, b.lng),
                })

        load     = sum(getattr(s, "weight", 1.0) for s in t_stops)
        load_pct = round(load / truck_capacity * 100, 1) if truck_capacity > 0 else 0

        truck_results.append({
            "truck_id":  i + 1,
            "stops":     [s.label for s in t_stops],
            "route":     [graph.get_node(n).label for n in opt_route],
            "route_ids": opt_route,
            "distance":  round(dist, 3),
            "load":      round(load, 2),
            "load_pct":  load_pct,
            "edges":     edges,
        })
        total_distance += dist

    return {
        "trucks":         truck_results,
        "total_distance": round(total_distance, 3),
        "num_trucks_used": sum(1 for t in truck_results if t["stops"]),
    }