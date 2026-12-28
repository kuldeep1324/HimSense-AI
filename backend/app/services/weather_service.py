import requests


def get_current_and_tomorrow_weather(lat: float, lon: float):
    """Fetch 72h rain context + tomorrow's forecast from Open-Meteo with graceful fallback."""
    url = (
        f"https://api.open-meteo.com/v1/forecast?"
        f"latitude={lat}&longitude={lon}"
        f"&daily=precipitation_sum,precipitation_probability_max,temperature_2m_max,wind_speed_10m_max"
        f"&past_days=2&forecast_days=2&timezone=Asia%2FKolkata"
    )
    try:
        resp = requests.get(url, timeout=10).json()
        daily = resp.get("daily", {})
        rain = [r if r is not None else 0.0 for r in daily.get("precipitation_sum", [0, 0, 0, 0])]
        probs = [p if p is not None else 0 for p in daily.get("precipitation_probability_max", [0, 0, 0, 0])]
        temps = [t if t is not None else 18.0 for t in daily.get("temperature_2m_max", [18, 18, 18, 18])]
        winds = [w if w is not None else 12.0 for w in daily.get("wind_speed_10m_max", [12, 12, 12, 12])]
        dates = daily.get("time", ["", "", "Today", "Tomorrow"])

        # Index 2 = Today, Index 3 = Tomorrow
        today_rain_24h = round(rain[2], 2)
        today_rain_72h = round(sum(rain[:3]), 2)

        tmrw_rain = round(rain[3], 2)
        tmrw_prob = int(probs[3])
        tmrw_temp = round(temps[3], 1)
        tmrw_wind = round(winds[3], 1)
        tmrw_date = dates[3]

        return {
            "source": "Open-Meteo Live",
            "today": {
                "rain_24h_mm": today_rain_24h,
                "rain_72h_mm": today_rain_72h,
                "temp_max_c": round(temps[2], 1),
                "wind_max_kmh": round(winds[2], 1),
            },
            "tomorrow": {
                "date": tmrw_date,
                "rain_mm": tmrw_rain,
                "precip_probability_pct": tmrw_prob,
                "temp_max_c": tmrw_temp,
                "wind_max_kmh": tmrw_wind,
            },
        }
    except Exception:
        # Graceful fallback for offline/rate-limited demos
        return {
            "source": "Cached Fallback",
            "today": {"rain_24h_mm": 12.0, "rain_72h_mm": 38.0, "temp_max_c": 19.0, "wind_max_kmh": 18.0},
            "tomorrow": {
                "date": "Tomorrow",
                "rain_mm": 24.5,
                "precip_probability_pct": 70,
                "temp_max_c": 17.5,
                "wind_max_kmh": 26.0,
            },
        }


def build_weather_xai(weather_data: dict, location_name: str = "NH-3 Corridor"):
    """Generate human-readable travel impact reasoning for tomorrow's weather."""
    tmrw = weather_data["tomorrow"]
    rain = tmrw["rain_mm"]
    prob = tmrw["precip_probability_pct"]
    wind = tmrw["wind_max_kmh"]

    reasons = []
    risk_points = 0

    if rain >= 40:
        reasons.append(f"Heavy rainfall expected ({rain} mm) — high risk of slope saturation and rockfall.")
        risk_points += 50
    elif rain >= 10:
        reasons.append(f"Moderate rain ({rain} mm, {prob}% chance) — slick highway bends and minor debris possible.")
        risk_points += 25
    else:
        reasons.append(f"Light/minimal precipitation ({rain} mm, {prob}% chance) — road surface likely stable.")

    if wind >= 35:
        reasons.append(f"Strong mountain wind gusts ({wind} km/h) — reduced visibility and tree-fall risk.")
        risk_points += 30
    elif wind >= 20:
        reasons.append(f"Breezy valley winds ({wind} km/h) — exercise caution on exposed bridges and ridges.")
        risk_points += 15
    else:
        reasons.append(f"Calm wind conditions ({wind} km/h) — favorable for mountain driving.")

    if risk_points >= 60:
        outlook, advisory = "High Weather Risk", "Delay non-essential mountain travel tomorrow."
    elif risk_points >= 30:
        outlook, advisory = "Moderate Weather Risk", "Start early, monitor road alerts, and avoid night driving."
    else:
        outlook, advisory = "Favorable", "Safe weather conditions expected along the corridor."

    return {
        "location": location_name,
        "source": weather_data["source"],
        "tomorrow_forecast": tmrw,
        "weather_risk_outlook": outlook,
        "travel_advisory": advisory,
        "xai_explanation": reasons,
    }
