from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

try:
    from backend.app.core.spatial import haversine_km, h3_neighbors, latlng_to_h3
    from backend.app.db.session import get_db
    from backend.app.models.place import Place
    from backend.app.schemas.place import (
        NearbyPlacesResponse,
        PlaceCategoryCount,
        PlaceOut,
        PlaceSearchResponse,
    )
except ImportError:
    from app.core.spatial import haversine_km, h3_neighbors, latlng_to_h3
    from app.db.session import get_db
    from app.models.place import Place
    from app.schemas.place import (
        NearbyPlacesResponse,
        PlaceCategoryCount,
        PlaceOut,
        PlaceSearchResponse,
    )

router = APIRouter(prefix="/places", tags=["Places"])


@router.get("/search", response_model=PlaceSearchResponse)
def search_places(
    q: Optional[str] = Query(None, description="Substring search on place name or category"),
    category: Optional[str] = Query(None, description="Filter by exact or prefix category"),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """
    Case-insensitive autocomplete venue search by name and/or category,
    ranked by historical popularity count.
    """
    query = db.query(Place)

    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter((Place.name.ilike(term)) | (Place.category.ilike(term)))

    if category and category.strip():
        query = query.filter(Place.category.ilike(f"%{category.strip()}%"))

    places = query.order_by(Place.popularity_count.desc(), Place.name.asc()).limit(limit).all()

    return PlaceSearchResponse(
        total=len(places),
        places=[
            PlaceOut(
                place_id=p.place_id,
                name=p.name,
                category=p.category,
                lat=p.lat,
                lon=p.lon,
                h3_cell=p.h3_cell,
                poi_density_500m=p.poi_density_500m,
                nearest_transit_dist=p.nearest_transit_dist,
                popularity_count=p.popularity_count,
                unique_users_count=p.unique_users_count,
                distance_km=None,
            )
            for p in places
        ],
    )


@router.get("/nearby", response_model=NearbyPlacesResponse)
def get_nearby_places(
    lat: float = Query(..., ge=-90.0, le=90.0, description="Center latitude"),
    lon: float = Query(..., ge=-180.0, le=180.0, description="Center longitude"),
    k_ring: int = Query(1, ge=0, le=5, description="H3 neighbor ring radius (0 to 5)"),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """
    Spatial neighbor search using Uber H3 indexing:
    1. Converts query point to H3 cell at resolution 8.
    2. Finds k-ring neighboring cells.
    3. Queries indexed places with `h3_cell IN (...)`.
    4. Computes exact Haversine distance in km and sorts ascending.
    """
    center_cell = latlng_to_h3(lat, lon, res=8)
    neighbor_cells = h3_neighbors(center_cell, k=k_ring)

    # Query places with matching H3 cell index
    matched_places = db.query(Place).filter(Place.h3_cell.in_(neighbor_cells)).all()

    # Calculate exact distance and sort
    place_distance_pairs = []
    for p in matched_places:
        dist = haversine_km(lat, lon, p.lat, p.lon)
        place_distance_pairs.append((p, dist))

    place_distance_pairs.sort(key=lambda x: x[1])
    selected = place_distance_pairs[:limit]

    return NearbyPlacesResponse(
        center_lat=lat,
        center_lon=lon,
        h3_cell=center_cell,
        k_ring=k_ring,
        total=len(selected),
        places=[
            PlaceOut(
                place_id=p.place_id,
                name=p.name,
                category=p.category,
                lat=p.lat,
                lon=p.lon,
                h3_cell=p.h3_cell,
                poi_density_500m=p.poi_density_500m,
                nearest_transit_dist=p.nearest_transit_dist,
                popularity_count=p.popularity_count,
                unique_users_count=p.unique_users_count,
                distance_km=round(dist, 3),
            )
            for p, dist in selected
        ],
    )


@router.get("/categories", response_model=List[PlaceCategoryCount])
def get_place_categories(db: Session = Depends(get_db)):
    """Returns sorted distinct place categories with venue counts for UI filters."""
    rows = (
        db.query(Place.category, func.count(Place.place_id))
        .group_by(Place.category)
        .order_by(Place.category.asc())
        .all()
    )
    return [PlaceCategoryCount(category=cat, count=cnt) for cat, cnt in rows]
