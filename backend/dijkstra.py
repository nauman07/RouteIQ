"""
Dijkstra's algorithm — shortest path from source to all nodes.
Uses a min-heap (priority queue) for O((V+E) log V) time complexity.
"""
import heapq
from graph import Graph


def dijkstra(graph: Graph, start_id: str) -> tuple[dict, dict]:
    """
    Find shortest paths from start_id to all reachable nodes.

    Returns:
        dist:   {node_id: shortest_distance_from_start}
        prev:   {node_id: previous_node_id} — for path reconstruction
    """
    dist = {node_id: float("inf") for node_id in graph.nodes}
    prev = {node_id: None for node_id in graph.nodes}
    dist[start_id] = 0

    # Min-heap: (distance, node_id)
    heap = [(0, start_id)]

    visited = set()

    while heap:
        current_dist, current = heapq.heappop(heap)

        # Skip if already processed — stale entry in heap
        if current in visited:
            continue
        visited.add(current)

        for neighbour, weight in graph.neighbours(current):
            new_dist = current_dist + weight
            if new_dist < dist[neighbour]:
                dist[neighbour] = new_dist
                prev[neighbour] = current
                heapq.heappush(heap, (new_dist, neighbour))

    return dist, prev


def reconstruct_path(prev: dict, start_id: str, end_id: str) -> list[str]:
    """Walk backwards through prev map to reconstruct the path."""
    path = []
    current = end_id
    while current is not None:
        path.append(current)
        current = prev[current]
    path.reverse()
    # If path doesn't start at start_id, no path exists
    if path[0] != start_id:
        return []
    return path


def shortest_path(graph: Graph, start_id: str, end_id: str) -> tuple[list[str], float]:
    """
    Returns (path, distance) from start to end using Dijkstra.
    path is a list of node IDs in order.
    """
    dist, prev = dijkstra(graph, start_id)
    path = reconstruct_path(prev, start_id, end_id)
    return path, dist.get(end_id, float("inf"))
