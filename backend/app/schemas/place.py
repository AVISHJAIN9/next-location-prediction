from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


class PlaceOut(BaseModel):
    """Place schema with spatial and popularity metrics."""
    model_config = ConfigDict(from_attributes=True)

    place_id: str
    name: str
    category: str
    lat: float
    lon: float
    h3_cell: str
    poi_density_500m: int
    nearest_transit_dist: float
    popularity_count: int
    unique_users_count: int
    distance_km: Optional[float] = None


class PlaceSearchResponse(BaseModel):
    """Search autocomplete response."""
    total: int
    places: List[PlaceOut]


class NearbyPlacesResponse(BaseModel):
    """Spatial nearby query response."""
    center_lat: float
    center_lon: float
    h3_cell: str
    k_ring: int
    total: int
    places: List[PlaceOut]


class PlaceCategoryCount(BaseModel):
    """Category breakdown for UI dropdown filter."""
    category: str
    count: int
