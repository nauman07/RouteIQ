"""
TSP (Travelling Salesman Problem) solvers.

1. nearest_neighbour — greedy O(n²) approximation
   Always go to the closest unvisited stop.
   Fast but suboptimal.

2. two_opt — local search improvement O(n²) per iteration
   Try reversing segments of the route.
   If the reversal reduces total distance, keep it.
   Run until no improvement found.
   Significantly improves nearest_neighbour result.
"""
from graph import Graph, haversine


def route_distance(route: list[str], graph: Graph) -> float:
    """Total distance of a route (sum of consecutive edge weights)."""
    total = 0.0
    for i in range(len(route) - 1):
        # Find the edge weight between consecutive nodes
        from_id = route[i]
        to_id   = route[i + 1]
        weight  = next(
            (w for n, w in graph.neighbours(from_id) if n == to_id),
            float("inf")
        )
        total += weight
    return total


def nearest_neighbour(graph: Graph, start_id: str) -> tuple[list[str], float]:
    """
    Greedy TSP: always visit the nearest unvisited node.

    Returns (route, total_distance).
    Route starts and ends at start_id.
    """
    unvisited = set(graph.nodes.keys()) - {start_id}
    route     = [start_id]
    current   = start_id

    while unvisited:
        # Find nearest unvisited node
        nearest      = None
        nearest_dist = float("inf")

        for neighbour_id, weight in graph.neighbours(current):
            if neighbour_id in unvisited and weight < nearest_dist:
                nearest      = neighbour_id
                nearest_dist = weight

        if nearest is None:
            break

        route.append(nearest)
        unvisited.discard(nearest)
        current = nearest

    # Return to start
    route.append(start_id)
    return route, route_distance(route, graph)


def two_opt(graph: Graph, initial_route: list[str]) -> tuple[list[str], float]:
    """
    2-opt local search: improve a route by reversing segments.

    For every pair (i, j), try reversing the segment route[i+1:j+1].
    If total distance improves, keep the reversal.
    Repeat until no improvement found.

    Time complexity: O(n²) per iteration, usually converges in 5-20 passes.
    """
    route    = initial_route[:]
    improved = True

    while improved:
        improved = False
        # Don't touch the first (warehouse) and last (return) positions
        for i in range(1, len(route) - 2):
            for j in range(i + 1, len(route) - 1):
                # Current distance for segment i→i+1 and j→j+1
                a, b = route[i - 1], route[i]
                c, d = route[j],     route[j + 1]

                dist_ab = next((w for n, w in graph.neighbours(a) if n == b), float("inf"))
                dist_cd = next((w for n, w in graph.neighbours(c) if n == d), float("inf"))

                dist_ac = next((w for n, w in graph.neighbours(a) if n == c), float("inf"))
                dist_bd = next((w for n, w in graph.neighbours(b) if n == d), float("inf"))

                # If reversing segment [i:j+1] improves distance
                if dist_ac + dist_bd < dist_ab + dist_cd:
                    route[i:j + 1] = route[i:j + 1][::-1]
                    improved = True

    return route, route_distance(route, graph)


def solve_tsp(graph: Graph, start_id: str) -> dict:
    """
    Run both nearest_neighbour and 2-opt.
    Returns results for both algorithms for comparison.
    """
    nn_route, nn_dist   = nearest_neighbour(graph, start_id)
    opt_route, opt_dist = two_opt(graph, nn_route)

    return {
        "nearest_neighbour": {"route": nn_route,  "distance": nn_dist},
        "two_opt":           {"route": opt_route, "distance": opt_dist},
        "improvement_pct":   round((nn_dist - opt_dist) / nn_dist * 100, 2) if nn_dist > 0 else 0,
    }
