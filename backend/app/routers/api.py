import requests
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from backend.app.db.database import get_db_connection
from backend.app.services.ml_service import predict_risk
from backend.app.services.weather_service import get_current_and_tomorrow_weather, build_weather_xai

router = APIRouter(prefix="/api", tags=["HimSense AI"])


class RouteRiskRequest(BaseModel):
    origin: str = "Shimla"
    destination: str = "Manali"
    simulate_monsoon: bool = False  # Great for live hackathon demos!


class AlertCreateRequest(BaseModel):
    corridor: str = "NH-3"
    location_name: str
    lat: float
    lon: float
    disruption_type: str  # e.g., "Roadwork", "Landslide", "Traffic Jam"
    severity: str = "Moderate"  # "Low", "Moderate", "High"
    description: str
    alternate_route_available: bool = True


@router.get("/risk-map")
def get_risk_map(corridor: str = Query("NH-3", description="Corridor code, e.g., NH-3")):
    """Returns GeoJSON risk zones, active road disruptions, and latest advisories."""
    conn = get_db_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT id, corridor, location_name, lat, lon, slope_deg, historical_slides, risk_score, risk_level
        FROM risk_zones WHERE corridor = %s ORDER BY id;
    """, (corridor,))
    zones = cur.fetchall()

    cur.execute("""
        SELECT id, corridor, location_name, lat, lon, disruption_type, severity, description, alternate_route_available, created_at
        FROM road_disruptions WHERE corridor = %s AND is_active = TRUE ORDER BY created_at DESC;
    """, (corridor,))
    disruptions = cur.fetchall()

    cur.execute("""
        SELECT id, corridor, segment_name, advisory_level, message, issued_by, created_at
        FROM travel_advisories WHERE corridor = %s ORDER BY created_at DESC LIMIT 5;
    """, (corridor,))
    advisories = cur.fetchall()

    cur.close()
    conn.close()

    geojson_features = [
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [z["lon"], z["lat"]]},
            "properties": dict(z),
        }
        for z in zones
    ]

    return {
        "corridor": corridor,
        "risk_zones_geojson": {"type": "FeatureCollection", "features": geojson_features},
        "road_disruptions": [dict(d) for d in disruptions],
        "travel_advisories": [dict(a) for a in advisories],
    }


@router.post("/route-risk")
def check_route_risk(req: RouteRiskRequest):
    """Scores segments along the route with XGBoost + SHAP and suggests safer alternates if needed."""
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute("""
        SELECT location_name, lat, lon, slope_deg, historical_slides
        FROM risk_zones WHERE corridor = 'NH-3' ORDER BY id;
    """)
    waypoints = cur.fetchall()
    cur.close()
    conn.close()

    if not waypoints:
        raise HTTPException(status_code=404, detail="No corridor waypoints found in database.")

    # Fetch real road geometry from OSRM (with fallback to waypoint polyline)
    start_wp, end_wp = waypoints[0], waypoints[-1]
    route_coords = [[w["lat"], w["lon"]] for w in waypoints]
    distance_km, duration_min = 248.0, 420.0

    try:
        osrm_url = (
            f"http://router.project-osrm.org/route/v1/driving/"
            f"{start_wp['lon']},{start_wp['lat']};{end_wp['lon']},{end_wp['lat']}"
            f"?overview=simplified&geometries=geojson"
        )
        r = requests.get(osrm_url, timeout=8).json()
        if r.get("routes"):
            geom = r["routes"][0]["geometry"]["coordinates"]
            route_coords = [[pt[1], pt[0]] for pt in geom]  # [lat, lon] for Leaflet
            distance_km = round(r["routes"][0]["distance"] / 1000.0, 1)
            duration_min = round(r["routes"][0]["duration"] / 60.0, 0)
    except Exception:
        pass

    # Fetch live weather once at corridor midpoint (Pandoh/Mandi) for fast response
    mid_weather = get_current_and_tomorrow_weather(31.6712, 77.0603)["today"]

    segment_results = []
    for wp in waypoints:
        # Optional monsoon stress-test toggle for hackathon judging
        rain_24h = 72.0 if req.simulate_monsoon else mid_weather["rain_24h_mm"]
        rain_72h = 155.0 if req.simulate_monsoon else mid_weather["rain_72h_mm"]

        features = {
            "lat": wp["lat"],
            "lon": wp["lon"],
            "elevation_m": 1200.0,
            "slope_deg": wp["slope_deg"],
            "rain_24h_mm": rain_24h,
            "rain_72h_mm": rain_72h,
            "temp_max_c": mid_weather["temp_max_c"],
            "wind_max_kmh": mid_weather["wind_max_kmh"],
        }
        pred = predict_risk(features, location_name=wp["location_name"])
        segment_results.append(pred)

    max_risk = max(s["risk_score"] for s in segment_results)
    avg_risk = int(round(sum(s["risk_score"] for s in segment_results) / len(segment_results)))
    high_risk_segments = [s["location"]["name"] for s in segment_results if s["risk_score"] >= 70]

    if max_risk >= 70:
        overall_level, overall_advisory = "High", "Delay or Reroute"
        alternate_route = {
            "recommended": True,
            "route_name": "Mandi → Kataula → Bajaura (Bypassing Pandoh Dam & 6-Mile Stretch)",
            "extra_time_min": 35,
            "reason": f"Avoids high-risk landslide zones: {', '.join(high_risk_segments[:3])}",
        }
    elif max_risk >= 40:
        overall_level, overall_advisory = "Moderate", "Proceed with Caution"
        alternate_route = {"recommended": False, "route_name": None, "extra_time_min": 0, "reason": "Primary NH-3 route is passable with caution."}
    else:
        overall_level, overall_advisory = "Low", "Safe to Travel"
        alternate_route = {"recommended": False, "route_name": None, "extra_time_min": 0, "reason": "Primary NH-3 route is clear."}

    return {
        "origin": req.origin,
        "destination": req.destination,
        "corridor": "NH-3 (Shimla-Manali)",
        "distance_km": distance_km,
        "duration_min": duration_min,
        "overall_risk_score": max_risk,
        "average_risk_score": avg_risk,
        "overall_risk_level": overall_level,
        "advisory": overall_advisory,
        "alternate_route": alternate_route,
        "route_polyline": route_coords,
        "segments": segment_results,
    }


@router.get("/weather-xai")
def get_weather_xai(
    lat: float = Query(31.6712, description="Latitude (default: Pandoh Dam, NH-3)"),
    lon: float = Query(77.0603, description="Longitude (default: Pandoh Dam, NH-3)"),
    location_name: str = Query("Pandoh Dam Stretch (NH-3)"),
):
    """Returns tomorrow's weather forecast with plain-English travel risk explainability."""
    weather_data = get_current_and_tomorrow_weather(lat, lon)
    return build_weather_xai(weather_data, location_name=location_name)


@router.post("/alerts")
def create_alert(alert: AlertCreateRequest):
    """Allows authorities or verified users to log active roadwork, blockages, or rockfalls."""
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute("""
        INSERT INTO road_disruptions (
            corridor, location_name, geom, lat, lon, disruption_type, severity, description, alternate_route_available
        )
        VALUES (
            %s, %s, ST_SetSRID(ST_MakePoint(%s, %s), 4326)::geography, %s, %s, %s, %s, %s, %s
        )
        RETURNING id, corridor, location_name, disruption_type, severity, created_at;
    """, (
        alert.corridor, alert.location_name, alert.lon, alert.lat,
        alert.lat, alert.lon, alert.disruption_type, alert.severity,
        alert.description, alert.alternate_route_available,
    ))
    new_record = dict(cur.fetchone())
    conn.commit()
    cur.close()
    conn.close()
    return {"status": "Alert logged successfully", "alert": new_record}
