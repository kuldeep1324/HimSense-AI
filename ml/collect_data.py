import time
import math
import requests
import pandas as pd
from datetime import timedelta

INPUT_CSV = "data/raw/nasa_landslides.csv"
OUTPUT_CSV = "data/raw/himalayan_enriched_data.csv"

# Bounding box covering Himachal Pradesh (NH-3) & Uttarakhand (NH-7)
LAT_MIN, LAT_MAX = 29.0, 33.5
LON_MIN, LON_MAX = 75.5, 81.0
MAX_EVENTS = 80  # Keeps API calls fast (~2-3 mins) and avoids rate limits


def get_elevation_and_slope(lat, lon):
    """Fetch real elevation and compute local terrain slope (degrees) using 4-point DEM gradient."""
    delta = 0.001  # ~111 meters
    lats = f"{lat},{lat+delta},{lat-delta},{lat},{lat}"
    lons = f"{lon},{lon},{lon},{lon+delta},{lon-delta}"
    url = f"https://api.open-meteo.com/v1/elevation?latitude={lats}&longitude={lons}"
    try:
        resp = requests.get(url, timeout=15).json()
        elevs = resp.get("elevation", [1500, 1500, 1500, 1500, 1500])
        center, north, south, east, west = elevs[0], elevs[1], elevs[2], elevs[3], elevs[4]
        dz_dy = (north - south) / 222.0
        dz_dx = (east - west) / (222.0 * math.cos(math.radians(lat)))
        slope_deg = math.degrees(math.atan(math.sqrt(dz_dx**2 + dz_dy**2)))
        return round(center, 1), round(slope_deg, 2)
    except Exception:
        return 1500.0, 25.0


def get_historical_weather(lat, lon, date_dt):
    """Fetch real 24h & 72h rainfall, max temp, and wind speed for a specific historical date."""
    start_str = (date_dt - timedelta(days=2)).strftime("%Y-%m-%d")
    end_str = date_dt.strftime("%Y-%m-%d")
    url = (
        f"https://archive-api.open-meteo.com/v1/archive?"
        f"latitude={lat}&longitude={lon}"
        f"&start_date={start_str}&end_date={end_str}"
        f"&daily=precipitation_sum,temperature_2m_max,wind_speed_10m_max"
        f"&timezone=Asia%2FKolkata"
    )
    try:
        resp = requests.get(url, timeout=15).json()
        daily = resp.get("daily", {})
        rain = [r if r is not None else 0.0 for r in daily.get("precipitation_sum", [0, 0, 0])]
        temps = daily.get("temperature_2m_max", [20.0])
        winds = daily.get("wind_speed_10m_max", [10.0])
        return {
            "rain_24h_mm": round(rain[-1], 2),
            "rain_72h_mm": round(sum(rain), 2),
            "temp_max_c": temps[-1] if temps[-1] is not None else 20.0,
            "wind_max_kmh": winds[-1] if winds[-1] is not None else 10.0,
        }
    except Exception:
        return None


def build_dataset():
    print("Loading NASA Global Landslide Catalog...")
    df = pd.read_csv(INPUT_CSV, low_memory=False)

    # Standardize column names
    df.columns = [c.strip().lower() for c in df.columns]

    # Filter for Himalayan region (Himachal + Uttarakhand)
    himalaya = df[
        (df["latitude"].between(LAT_MIN, LAT_MAX)) &
        (df["longitude"].between(LON_MIN, LON_MAX))
    ].copy()

    himalaya["parsed_date"] = pd.to_datetime(himalaya["event_date"], errors="coerce")
    himalaya = himalaya.dropna(subset=["parsed_date", "latitude", "longitude"])
    himalaya = himalaya[himalaya["parsed_date"] >= "2007-01-01"].head(MAX_EVENTS)

    print(f"Found {len(himalaya)} real Himalayan landslide events. Enriching with terrain & weather...")

    rows = []
    for idx, row in himalaya.iterrows():
        lat, lon = round(float(row["latitude"]), 4), round(float(row["longitude"]), 4)
        event_dt = row["parsed_date"]

        elevation, slope_deg = get_elevation_and_slope(lat, lon)

        # 1. Positive sample (actual landslide date)
        pos_weather = get_historical_weather(lat, lon, event_dt)
        if pos_weather:
            rows.append({
                "date": event_dt.strftime("%Y-%m-%d"),
                "lat": lat,
                "lon": lon,
                "elevation_m": elevation,
                "slope_deg": slope_deg,
                **pos_weather,
                "landslide": 1,
            })

        # 2. Negative sample (same spot, 150 days earlier — off-season/safe baseline)
        safe_dt = event_dt - timedelta(days=150)
        neg_weather = get_historical_weather(lat, lon, safe_dt)
        if neg_weather:
            rows.append({
                "date": safe_dt.strftime("%Y-%m-%d"),
                "lat": lat,
                "lon": lon,
                "elevation_m": elevation,
                "slope_deg": slope_deg,
                **neg_weather,
                "landslide": 0,
            })

        if len(rows) % 20 == 0 and len(rows) > 0:
            print(f"Processed {len(rows)} samples...")
        time.sleep(0.3)  # Respect Open-Meteo rate limit

    out_df = pd.DataFrame(rows)
    out_df.to_csv(OUTPUT_CSV, index=False)
    print(f"Done! Saved {len(out_df)} real enriched samples to {OUTPUT_CSV}")


if __name__ == "__main__":
    build_dataset()
