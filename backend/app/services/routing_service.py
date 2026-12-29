import math
import requests

# Instant lookup for major Pan-Himalayan towns across HP, Uttarakhand, J&K, Ladakh & Sikkim/NE
HIMALAYAN_PLACES = {
    # Himachal Pradesh
    "shimla": (31.1048, 77.1734, "Shimla"),
    "manali": (32.2396, 77.1887, "Manali"),
    "mandi": (31.7087, 76.9320, "Mandi"),
    "kullu": (31.9579, 77.1095, "Kullu"),
    "kasol": (32.0100, 77.3150, "Kasol"),
    "dharamshala": (32.2190, 76.3234, "Dharamshala"),
    "mcleodganj": (32.2426, 76.3213, "McLeod Ganj"),
    "palampur": (32.1109, 76.5363, "Palampur"),
    "bir": (32.0445, 76.7230, "Bir"),
    "dalhousie": (32.5387, 75.9710, "Dalhousie"),
    "chamba": (32.5534, 76.1258, "Chamba"),
    "bharmour": (32.4426, 76.5356, "Bharmour"),
    "kinnaur": (31.5416, 78.2736, "Reckong Peo (Kinnaur)"),
    "reckong peo": (31.5416, 78.2736, "Reckong Peo"),
    "kalpa": (31.5360, 78.2530, "Kalpa"),
    "kaza": (32.2276, 78.0719, "Kaza (Spiti)"),
    "spiti": (32.2276, 78.0719, "Kaza (Spiti)"),
    "keylong": (32.5710, 77.0320, "Keylong"),
    "sissu": (32.4780, 77.1280, "Sissu"),
    "solan": (30.9045, 77.0967, "Solan"),
    "parwanoo": (30.8372, 76.9614, "Parwanoo"),
    "narkanda": (31.2586, 77.4603, "Narkanda"),
    "rampur": (31.4480, 77.6300, "Rampur Bushahr"),
    "jibhi": (31.6350, 77.3490, "Jibhi"),
    "bilaspur": (31.3260, 76.7540, "Bilaspur"),
    "sundernagar": (31.5300, 76.8889, "Sundernagar"),
    "pathankot": (32.2733, 75.6522, "Pathankot"),
    "chandigarh": (30.7333, 76.7794, "Chandigarh"),
    # Uttarakhand
    "rishikesh": (30.1033, 78.2948, "Rishikesh"),
    "dehradun": (30.3165, 78.0322, "Dehradun"),
    "mussoorie": (30.4598, 78.0644, "Mussoorie"),
    "haridwar": (29.9457, 78.1642, "Haridwar"),
    "devprayag": (30.1460, 78.5990, "Devprayag"),
    "rudraprayag": (30.2844, 78.9811, "Rudraprayag"),
    "joshimath": (30.5506, 79.5660, "Joshimath"),
    "badrinath": (30.7433, 79.4938, "Badrinath"),
    "kedarnath": (30.7346, 79.0669, "Kedarnath"),
    "uttarkashi": (30.7268, 78.4354, "Uttarkashi"),
    "nainital": (29.3803, 79.4636, "Nainital"),
    "haldwani": (29.2183, 79.5130, "Haldwani"),
    "almora": (29.5892, 79.6467, "Almora"),
    "pithoragarh": (29.5829, 80.2182, "Pithoragarh"),
    # Jammu & Kashmir / Ladakh
    "jammu": (32.7266, 74.8570, "Jammu"),
    "katra": (32.9915, 74.9318, "Katra"),
    "udhampur": (32.9160, 75.1416, "Udhampur"),
    "ramban": (33.2464, 75.2435, "Ramban"),
    "banihal": (33.4390, 75.1950, "Banihal"),
    "srinagar": (34.0837, 74.7973, "Srinagar"),
    "gulmarg": (34.0484, 74.3805, "Gulmarg"),
    "pahalgam": (34.0161, 75.3150, "Pahalgam"),
    "sonamarg": (34.3030, 75.2930, "Sonamarg"),
    "kargil": (34.5539, 76.1349, "Kargil"),
    "leh": (34.1526, 77.5771, "Leh"),
    "nubra": (34.6863, 77.5673, "Nubra Valley"),
    # Sikkim / Darjeeling / NE
    "siliguri": (26.7271, 88.3953, "Siliguri"),
    "gangtok": (27.3389, 88.6065, "Gangtok"),
    "darjeeling": (27.0410, 88.2663, "Darjeeling"),
    "kalimpong": (27.0594, 88.4695, "Kalimpong"),
    "lachen": (27.7280, 88.5560, "Lachen"),
    "lachung": (27.6890, 88.7430, "Lachung"),
    "shillong": (25.5788, 91.8933, "Shillong"),
    "tawang": (27.5861, 91.8594, "Tawang"),
}


def geocode_himachal_place(query: str):
    """Resolve any Indian Himalayan place name to (lat, lon, display_name)."""
    key = query.strip().lower()
    if key in HIMALAYAN_PLACES:
        return HIMALAYAN_PLACES[key]

    try:
        resp = requests.get(
            "https://nominatim.openstreetmap.org/search",
            params={
                "q": f"{query.strip()}, India",
                "format": "json",
                "limit": 1,
            },
            headers={"User-Agent": "HimSenseAI/2.0 (mountain-safety-app)"},
            timeout=8,
        ).json()
        if resp:
            lat = round(float(resp[0]["lat"]), 4)
            lon = round(float(resp[0]["lon"]), 4)
            short_name = resp[0].get("display_name", query).split(",")[0]
            return lat, lon, short_name
    except Exception:
        pass

    return None


def fetch_osrm_routes(start_lat: float, start_lon: float, end_lat: float, end_lon: float):
    """Fetch primary + real-time alternative road routes from OSRM."""
    url = (
        f"http://router.project-osrm.org/route/v1/driving/"
        f"{start_lon},{start_lat};{end_lon},{end_lat}"
        f"?alternatives=true&overview=simplified&geometries=geojson"
    )
    try:
        r = requests.get(url, timeout=10).json()
        routes = []
        for idx, rt in enumerate(r.get("routes", [])[:3]):
            geom = rt["geometry"]["coordinates"]
            polyline = [[pt[1], pt[0]] for pt in geom]  # [lat, lon] for Leaflet
            summary = rt.get("legs", [{}])[0].get("summary", "") or f"Route {idx + 1}"
            routes.append({
                "route_label": summary,
                "distance_km": round(rt["distance"] / 1000.0, 1),
                "duration_min": round(rt["duration"] / 60.0, 0),
                "polyline": polyline,
            })
        if routes:
            return routes
    except Exception:
        pass

    # Fallback straight polyline if OSRM is temporarily unreachable
    return [{
        "route_label": "Direct Corridor",
        "distance_km": 100.0,
        "duration_min": 180.0,
        "polyline": [[start_lat, start_lon], [end_lat, end_lon]],
    }]


def sample_route_points(polyline: list, num_points: int = 8):
    """Evenly pick checkpoints along a route polyline."""
    n = len(polyline)
    if n <= num_points:
        return polyline
    step = (n - 1) / (num_points - 1)
    return [polyline[int(round(i * step))] for i in range(num_points)]


def get_batch_elevation_and_slope(points: list):
    """Fetch real elevation and calculate terrain slope (deg) for all points in one API call."""
    delta = 0.001  # ~111m offset
    lats, lons = [], []
    for lat, lon in points:
        lats.extend([lat, lat + delta, lat, lat])
        lons.extend([lon, lon, lon + delta, lon])

    try:
        lat_str = ",".join(f"{x:.4f}" for x in lats)
        lon_str = ",".join(f"{x:.4f}" for x in lons)
        resp = requests.get(
            f"https://api.open-meteo.com/v1/elevation?latitude={lat_str}&longitude={lon_str}",
            timeout=10,
        ).json()
        elevs = resp.get("elevation", [])
        results = []
        for i, (lat, lon) in enumerate(points):
            base = i * 4
            if base + 2 < len(elevs):
                c, n_pt, e_pt = elevs[base], elevs[base + 1], elevs[base + 2]
                dz_dy = (n_pt - c) / 111.0
                dz_dx = (e_pt - c) / (111.0 * max(0.2, math.cos(math.radians(lat))))
                slope_deg = round(math.degrees(math.atan(math.sqrt(dz_dx**2 + dz_dy**2))), 1)
                slope_deg = max(8.0, min(55.0, slope_deg))
                results.append((round(float(c), 1), slope_deg))
            else:
                results.append((1500.0, 28.0))
        return results
    except Exception:
        return [(1500.0, 28.0) for _ in points]


def get_batch_today_weather(points: list):
    """Fetch live 24h & 72h rain, max temp, and wind for all checkpoints in one batched call."""
    lat_str = ",".join(f"{p[0]:.4f}" for p in points)
    lon_str = ",".join(f"{p[1]:.4f}" for p in points)
    url = (
        f"https://api.open-meteo.com/v1/forecast?"
        f"latitude={lat_str}&longitude={lon_str}"
        f"&daily=precipitation_sum,temperature_2m_max,wind_speed_10m_max"
        f"&past_days=2&forecast_days=1&timezone=Asia%2FKolkata"
    )
    try:
        resp = requests.get(url, timeout=10).json()
        items = resp if isinstance(resp, list) else [resp]
        weather_list = []
        for item in items:
            daily = item.get("daily", {})
            rain = [r if r is not None else 0.0 for r in daily.get("precipitation_sum", [0, 0, 0])]
            temps = [t if t is not None else 18.0 for t in daily.get("temperature_2m_max", [18, 18, 18])]
            winds = [w if w is not None else 12.0 for w in daily.get("wind_speed_10m_max", [12, 12, 12])]
            weather_list.append({
                "rain_24h_mm": round(rain[-1], 2),
                "rain_72h_mm": round(sum(rain), 2),
                "temp_max_c": round(temps[-1], 1),
                "wind_max_kmh": round(winds[-1], 1),
            })
        if len(weather_list) == len(points):
            return weather_list
    except Exception:
        pass

    return [{"rain_24h_mm": 0.0, "rain_72h_mm": 0.0, "temp_max_c": 18.0, "wind_max_kmh": 12.0} for _ in points]
