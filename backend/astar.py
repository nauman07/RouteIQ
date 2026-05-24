"""
A* algorithm — faster than Dijkstra by using a heuristic.
The heuristic estimates remaining distance to goal using
haversine (straight-line) distance.

f(n) = g(n) + h(n)
  g(n) = actual distance from start to n
  h(n) = estimated distance from n to goal (haversine)

Because h(n) never overestimates real distance (admissible heuristic),
A* is guaranteed to find the optimal path.
"""
import heapq
from graph import Graph, haversine


def astar(graph: Graph, start_id: str, end_id: str) -> tuple[list[str], float]:
    """
    Find shortest path from start to end using A*.

    Returns (path, distance).
    """
    start_node = graph.get_node(start_id)
    end_node   = graph.get_node(end_id)

    if not start_node or not end_node:
        return [], float("inf")

    # g_score: actual cost from start to node
    g_score = {node_id: float("inf") for node_id in graph.nodes}
    g_score[start_id] = 0

    # f_score: g + heuristic estimate to goal
    f_score = {node_id: float("inf") for node_id in graph.nodes}
    f_score[start_id] = haversine(
        start_node.lat, start_node.lng,
        end_node.lat,   end_node.lng
    )

    prev    = {node_id: None for node_id in graph.nodes}
    visited = set()

    # Min-heap: (f_score, node_id)
    heap = [(f_score[start_id], start_id)]

    while heap:
        _, current = heapq.heappop(heap)

        if current == end_id:
            break

        if current in visited:
            continue
        visited.add(current)

        current_node = graph.get_node(current)

        for neighbour_id, weight in graph.neighbours(current):
            if neighbour_id in visited:
                continue

            tentative_g = g_score[current] + weight

            if tentative_g < g_score[neighbour_id]:
                g_score[neighbour_id] = tentative_g
                prev[neighbour_id]    = current

                neighbour_node = graph.get_node(neighbour_id)
                h = haversine(
                    neighbour_node.lat, neighbour_node.lng,
                    end_node.lat,       end_node.lng
                )
                f_score[neighbour_id] = tentative_g + h
                heapq.heappush(heap, (f_score[neighbour_id], neighbour_id))

    # Reconstruct path
    path    = []
    current = end_id
    while current is not None:
        path.append(current)
        current = prev[current]
    path.reverse()

    if not path or path[0] != start_id:
        return [], float("inf")

    return path, g_score[end_id]
