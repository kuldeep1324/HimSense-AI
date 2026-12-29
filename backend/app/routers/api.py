import os
from typing import Optional
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel
from ml.corridors_config import CORRIDORS
from backend.app.db.database import get_db_connection
from backend.app.services.ml_service import predict_risk
from backend.app.services.weather_service import get_current_and_tomorrow_weather, build_weather_xai
from backend.app.services.routing_service import (
    geocode_himachal_place,
    fetch_osrm_routes,
    sample_route_points,
    get_batch_elevation_and_slope,
    get_batch_today_weather,
)

load_dotenv()
ADMIN_API_KEY = os.getenv("ADMIN_API_KEY", "himsense-bro-2026")

router = APIRouter(prefix="/api", tags=["HimSense AI"])


def verify_admin(x_admin_key: str = Header(None, alias="X-Admin-Key")):
    if not x_admin_key or x_admin_key != ADMIN_API_KEY:
        raise HTTPException(status_code=401, detail="Unauthorized: Invalid authority passcode.")
    return True


class RouteRiskRequest(BaseModel):
    origin: str = "Shimla"
    destination: str = "Manali"
    corridor: Optional[str] = None  # e.g., "NH-3", "NH-5", "NH-154", "NH-154A", "NH-505", or None for custom
    simulate_monsoon: bool = False


class AlertCreateRequest(BaseModel):
    corridor: str = "NH-3"
    location_name: str
    lat: float
    lon: float
    disruption_type: str
    severity: str = "Moderate"
    description: str
    alternate_route_available: bool = True


@router.get("/corridors")
def list_corridors():
    """Returns all pre-configured Himachal Pradesh National Highways grouped by region."""
    return {
        "corridors": [
            {
                "id": cid,
                "region": data.get("region", "Himachal Pradesh"),
                "name": data["name"],
                "origin": data["origin"],
                "destination": data["destination"],
                "center": data["center"],
                "checkpoint_count": len(data["waypoints"]),
            }
            for cid, data in CORRIDORS.items()
        ]
    }


@router.get("/risk-map")
def get_risk_map(corridor: str = Query("NH-3", description="Corridor code (NH-3, NH-5, NH-154, NH-154A, NH-505, or ALL)")):
    """Returns GeoJSON risk zones, active road disruptions, and latest advisories."""
    conn = get_db_connection()
    cur = conn.cursor()

    if corridor.upper() == "ALL":
        cur.execute("""
            SELECT id, corridor, location_name, lat, lon, slope_deg, historical_slides, risk_score, risk_level
            FROM risk_zones ORDER BY corridor, id;
        """)
        zones = cur.fetchall()

        cur.execute("""
            SELECT id, corridor, location_name, lat, lon, disruption_type, severity, description, alternate_route_available, created_at
            FROM road_disruptions WHERE is_active = TRUE ORDER BY created_at DESC;
        """)
        disruptions = cur.fetchall()

        cur.execute("""
            SELECT id, corridor, segment_name, advisory_level, message, issued_by, created_at
            FROM travel_advisories ORDER BY created_at DESC LIMIT 10;
        """)
        advisories = cur.fetchall()
    else:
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


def _score_route_segments(route_obj: dict, named_waypoints: list, corridor_label: str, simulate_monsoon: bool):
    """Score checkpoints along a route using real batched elevation, slope, and live weather."""
    if named_waypoints:
        points = [(w["lat"], w["lon"]) for w in named_waypoints]
        names = [w["location_name"] for w in named_waypoints]
    else:
        sampled = sample_route_points(route_obj["polyline"], num_points=8)
        points = [(pt[0], pt[1]) for pt in sampled]
        names = [f"Checkpoint {i + 1} ({route_obj['route_label']})" for i in range(len(points))]

    elev_slopes = get_batch_elevation_and_slope(points)
    weathers = get_batch_today_weather(points)

    segments = []
    for idx, ((lat, lon), name) in enumerate(zip(points, names)):
        elev_m, calc_slope = elev_slopes[idx]
        slope_deg = max(calc_slope, named_waypoints[idx]["slope_deg"]) if named_waypoints else calc_slope
        w = weathers[idx]

        rain_24h = 72.0 if simulate_monsoon else w["rain_24h_mm"]
        rain_72h = 155.0 if simulate_monsoon else w["rain_72h_mm"]

        features = {
            "lat": lat,
            "lon": lon,
            "elevation_m": elev_m,
            "slope_deg": slope_deg,
            "rain_24h_mm": rain_24h,
            "rain_72h_mm": rain_72h,
            "temp_max_c": w["temp_max_c"],
            "wind_max_kmh": w["wind_max_kmh"],
        }
        pred = predict_risk(features, location_name=name, corridor=corridor_label)
        segments.append(pred)

    max_risk = max(s["risk_score"] for s in segments)
    avg_risk = int(round(sum(s["risk_score"] for s in segments) / len(segments)))
    return segments, max_risk, avg_risk


@router.post("/route-risk")
def check_route_risk(req: RouteRiskRequest):
    """Scores any Himachal route (preset NH or custom From -> To) and evaluates real-time OSRM alternates."""
    named_waypoints = []
    corridor_label = "Custom Himachal Route"

    if req.corridor and req.corridor in CORRIDORS:
        cfg = CORRIDORS[req.corridor]
        corridor_label = cfg["name"]
        origin_name, dest_name = cfg["origin"], cfg["destination"]
        start_lat, start_lon = cfg["waypoints"][0]["lat"], cfg["waypoints"][0]["lon"]
        end_lat, end_lon = cfg["waypoints"][-1]["lat"], cfg["waypoints"][-1]["lon"]

        conn = get_db_connection()
        cur = conn.cursor()
        cur.execute("""
            SELECT location_name, lat, lon, slope_deg, historical_slides
            FROM risk_zones WHERE corridor = %s ORDER BY id;
        """, (req.corridor,))
        named_waypoints = cur.fetchall()
        cur.close()
        conn.close()
    else:
        orig_geo = geocode_himachal_place(req.origin)
        dest_geo = geocode_himachal_place(req.destination)
        if not orig_geo:
            raise HTTPException(status_code=404, detail=f"Could not find location in Himachal Pradesh: {req.origin}")
        if not dest_geo:
            raise HTTPException(status_code=404, detail=f"Could not find location in Himachal Pradesh: {req.destination}")

        start_lat, start_lon, origin_name = orig_geo
        end_lat, end_lon, dest_name = dest_geo
        corridor_label = f"{origin_name} → {dest_name}"

    osrm_routes = fetch_osrm_routes(start_lat, start_lon, end_lat, end_lon)
    primary_route = osrm_routes[0]

    primary_segments, max_risk, avg_risk = _score_route_segments(
        primary_route, named_waypoints, corridor_label, req.simulate_monsoon
    )

    best_alt = None
    for alt_rt in osrm_routes[1:]:
        alt_segs, alt_max, alt_avg = _score_route_segments(
            alt_rt, [], f"Alt: {alt_rt['route_label']}", req.simulate_monsoon
        )
        alt_info = {
            "route_name": f"Via {alt_rt['route_label']}",
            "distance_km": alt_rt["distance_km"],
            "duration_min": alt_rt["duration_min"],
            "extra_time_min": max(0, int(alt_rt["duration_min"] - primary_route["duration_min"])),
            "risk_score": alt_max,
            "average_risk_score": alt_avg,
            "polyline": alt_rt["polyline"],
        }
        if best_alt is None or (alt_info["risk_score"], alt_info["average_risk_score"]) < (
            best_alt["risk_score"], best_alt["average_risk_score"]
        ):
            best_alt = alt_info

    high_risk_segments = [s["location"]["name"] for s in primary_segments if s["risk_score"] >= 70]

    if max_risk >= 70:
        overall_level, overall_advisory = "High", "Delay or Reroute"
    elif max_risk >= 40:
        overall_level, overall_advisory = "Moderate", "Proceed with Caution"
    else:
        overall_level, overall_advisory = "Low", "Safe to Travel"

    if best_alt and (best_alt["risk_score"] < max_risk or best_alt["average_risk_score"] < avg_risk):
        alternate_route = {
            "recommended": True,
            "route_name": best_alt["route_name"],
            "distance_km": best_alt["distance_km"],
            "extra_time_min": best_alt["extra_time_min"],
            "alt_risk_score": best_alt["risk_score"],
            "polyline": best_alt["polyline"],
            "reason": (
                f"Real-time AI comparison: Lower risk ({best_alt['risk_score']}/100 vs {max_risk}/100)"
                + (f", avoiding {', '.join(high_risk_segments[:2])}" if high_risk_segments else "")
            ),
        }
    elif best_alt:
        alternate_route = {
            "recommended": False,
            "route_name": best_alt["route_name"],
            "distance_km": best_alt["distance_km"],
            "extra_time_min": best_alt["extra_time_min"],
            "alt_risk_score": best_alt["risk_score"],
            "polyline": best_alt["polyline"],
            "reason": f"Primary route is currently safer or equal ({max_risk}/100 vs {best_alt['risk_score']}/100).",
        }
    else:
        alternate_route = {
            "recommended": False,
            "route_name": None,
            "extra_time_min": 0,
            "alt_risk_score": None,
            "polyline": [],
            "reason": "No viable alternative highway available on this stretch; follow travel advisory.",
        }

    mid_seg = primary_segments[len(primary_segments) // 2]["location"]

    return {
        "origin": origin_name,
        "destination": dest_name,
        "corridor": corridor_label,
        "distance_km": primary_route["distance_km"],
        "duration_min": primary_route["duration_min"],
        "overall_risk_score": max_risk,
        "average_risk_score": avg_risk,
        "overall_risk_level": overall_level,
        "advisory": overall_advisory,
        "alternate_route": alternate_route,
        "route_polyline": primary_route["polyline"],
        "midpoint": mid_seg,
        "segments": primary_segments,
    }


@router.get("/weather-xai")
def get_weather_xai(
    lat: float = Query(31.6712, description="Latitude"),
    lon: float = Query(77.0603, description="Longitude"),
    location_name: str = Query("Pandoh Dam Stretch (NH-3)"),
):
    """Returns tomorrow's weather forecast with plain-English travel risk explainability."""
    weather_data = get_current_and_tomorrow_weather(lat, lon)
    return build_weather_xai(weather_data, location_name=location_name)


@router.post("/admin/verify")
def verify_admin_login(_: bool = Depends(verify_admin)):
    """Verifies BRO / Police / SDMA authority passcode for the frontend Admin Panel."""
    return {"authorized": True, "role": "Highway Safety Authority"}


@router.post("/alerts")
def create_alert(alert: AlertCreateRequest, _: bool = Depends(verify_admin)):
    """Authority-only: Logs active roadwork, blockages, or rockfalls."""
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
    return {"status": "Alert published by authority", "alert": new_record}


@router.patch("/alerts/{alert_id}/resolve")
def resolve_alert(alert_id: int, _: bool = Depends(verify_admin)):
    """Authority-only: Marks a road disruption as cleared so it is removed from the live map."""
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute("""
        UPDATE road_disruptions
        SET is_active = FALSE
        WHERE id = %s
        RETURNING id, corridor, location_name, is_active;
    """, (alert_id,))
    updated = cur.fetchone()
    conn.commit()
    cur.close()
    conn.close()

    if not updated:
        raise HTTPException(status_code=404, detail=f"Alert ID {alert_id} not found.")
    return {"status": "Road marked as cleared", "alert": dict(updated)}
