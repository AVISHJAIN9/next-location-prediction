from functools import lru_cache
import math
from typing import List, Tuple

try:
    import h3
except ImportError:
    h3 = None


@lru_cache(maxsize=2048)
def latlng_to_h3(lat: float, lon: float, res: int = 8) -> str:
    """
    Encodes WGS84 coordinates into an H3 hexagonal index cell at given resolution.
    Supports both H3 v3 (geo_to_h3) and H3 v4 (latlng_to_cell).
    """
    if h3 is None:
        raise RuntimeError("h3 package is not installed.")

    if hasattr(h3, "geo_to_h3"):
        return h3.geo_to_h3(lat, lon, res)
    elif hasattr(h3, "latlng_to_cell"):
        return h3.latlng_to_cell(lat, lon, res)
    raise AttributeError("No supported H3 lat/lng encoding function found.")


@lru_cache(maxsize=1024)
def _h3_neighbors_tuple(cell: str, k: int = 1) -> Tuple[str, ...]:
    if h3 is None:
        raise RuntimeError("h3 package is not installed.")

    if hasattr(h3, "k_ring"):
        return tuple(h3.k_ring(cell, k))
    elif hasattr(h3, "grid_disk"):
        return tuple(h3.grid_disk(cell, k))
    raise AttributeError("No supported H3 neighbor search function found.")


def h3_neighbors(cell: str, k: int = 1) -> List[str]:
    """
    Finds all H3 cell neighbors within k rings of the target cell.
    Supports both H3 v3 (k_ring) and H3 v4 (grid_disk).
    """
    return list(_h3_neighbors_tuple(cell, k))


@lru_cache(maxsize=1024)
def _h3_boundary_tuple(cell: str) -> Tuple[Tuple[float, float], ...]:
    if h3 is None:
        raise RuntimeError("h3 package is not installed.")

    if hasattr(h3, "h3_to_geo_boundary"):
        boundary = h3.h3_to_geo_boundary(cell)
    elif hasattr(h3, "cell_to_boundary"):
        boundary = h3.cell_to_boundary(cell)
    else:
        raise AttributeError("No supported H3 boundary extraction function found.")

    return tuple((float(pt[0]), float(pt[1])) for pt in boundary)


def h3_to_boundary_coords(cell: str) -> List[List[float]]:
    """
    Converts an H3 cell into a list of [lat, lon] coordinate pairs representing the polygon boundary.
    Format is directly compatible with Leaflet polygon geometries: [[lat, lon], ...].
    Supports both H3 v3 (h3_to_geo_boundary) and H3 v4 (cell_to_boundary).
    """
    return [[pt[0], pt[1]] for pt in _h3_boundary_tuple(cell)]


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """
    Calculates the great-circle distance between two points on the Earth
    specified in decimal degrees using the Haversine formula.
    Returns distance in kilometers.
    """
    # Earth radius in kilometers
    r = 6371.0

    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(delta_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return round(r * c, 4)
