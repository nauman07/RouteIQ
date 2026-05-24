"""
Graph data structure using adjacency list.
Nodes are identified by string IDs.
Edges are weighted (distance in km).
"""
from math import radians, sin, cos, sqrt, atan2
from dataclasses import dataclass, field
from typing import Optional


@dataclass
class Node:
    id:    str
    lat:   float
    lng:   float
    label: str = ""


@dataclass
class Graph:
    nodes: dict[str, Node]                   = field(default_factory=dict)
    edges: dict[str, list[tuple[str, float]]] = field(default_factory=dict)

    def add_node(self, node: Node):
        self.nodes[node.id] = node
        if node.id not in self.edges:
            self.edges[node.id] = []

    def add_edge(self, from_id: str, to_id: str, weight: float, bidirectional=True):
        self.edges[from_id].append((to_id, weight))
        if bidirectional:
            self.edges[to_id].append((from_id, weight))

    def neighbours(self, node_id: str) -> list[tuple[str, float]]:
        return self.edges.get(node_id, [])

    def get_node(self, node_id: str) -> Optional[Node]:
        return self.nodes.get(node_id)


def haversine(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """
    Great-circle distance between two GPS coordinates in km.
    Uses the Haversine formula.
    """
    R = 6371.0  # Earth radius in km
    lat1, lng1, lat2, lng2 = map(radians, [lat1, lng1, lat2, lng2])
    dlat = lat2 - lat1
    dlng = lng2 - lng1
    a = sin(dlat/2)**2 + cos(lat1) * cos(lat2) * sin(dlng/2)**2
    return R * 2 * atan2(sqrt(a), sqrt(1 - a))


def build_complete_graph(nodes: list[Node]) -> Graph:
    """
    Build a complete graph — every node connected to every other.
    Edge weight = haversine distance between nodes.
    This is the graph used for TSP.
    """
    g = Graph()
    for node in nodes:
        g.add_node(node)

    # Add edges between every pair of nodes
    for i in range(len(nodes)):
        for j in range(i + 1, len(nodes)):
            dist = haversine(
                nodes[i].lat, nodes[i].lng,
                nodes[j].lat, nodes[j].lng
            )
            g.add_edge(nodes[i].id, nodes[j].id, dist, bidirectional=True)

    return g
