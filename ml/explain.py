import json
import joblib
import numpy as np
import pandas as pd
import shap

MODEL_PATH = "ml/saved_models/risk_model.joblib"
FEATURES_PATH = "ml/saved_models/feature_names.joblib"
EXPLAINER_PATH = "ml/saved_models/shap_explainer.joblib"

# Human-readable labels for SHAP explanations
FEATURE_LABELS = {
    "elevation_m": "Elevation",
    "slope_deg": "Terrain Slope",
    "rain_24h_mm": "24h Rainfall",
    "rain_72h_mm": "72h Cumulative Rainfall",
    "temp_max_c": "Max Temperature",
    "wind_max_kmh": "Max Wind Gusts",
    "rain_intensity_ratio": "Sudden Cloudburst Intensity",
    "slope_rain_index": "Steep Slope + Heavy Rain Interaction",
}

FEATURE_UNITS = {
    "elevation_m": "m",
    "slope_deg": " deg",
    "rain_24h_mm": "mm",
    "rain_72h_mm": "mm",
    "temp_max_c": "°C",
    "wind_max_kmh": " km/h",
    "rain_intensity_ratio": "",
    "slope_rain_index": "",
}


def build_and_save_explainer():
    model = joblib.load(MODEL_PATH)
    explainer = shap.TreeExplainer(model)
    joblib.dump(explainer, EXPLAINER_PATH)
    print(f"Saved SHAP TreeExplainer to {EXPLAINER_PATH}")
    return model, explainer


def predict_with_xai(raw_features: dict, location_name="Pandoh Dam Stretch", corridor="NH-3 (Shimla-Manali)"):
    model = joblib.load(MODEL_PATH)
    feature_names = joblib.load(FEATURES_PATH)
    explainer = joblib.load(EXPLAINER_PATH)

    # Compute engineered features automatically
    rain_24h = float(raw_features.get("rain_24h_mm", 0.0))
    rain_72h = float(raw_features.get("rain_72h_mm", 0.0))
    slope = float(raw_features.get("slope_deg", 25.0))

    row = {
        "elevation_m": float(raw_features.get("elevation_m", 1500.0)),
        "slope_deg": slope,
        "rain_24h_mm": rain_24h,
        "rain_72h_mm": rain_72h,
        "temp_max_c": float(raw_features.get("temp_max_c", 20.0)),
        "wind_max_kmh": float(raw_features.get("wind_max_kmh", 15.0)),
        "rain_intensity_ratio": round(rain_24h / (rain_72h + 1.0), 3),
        "slope_rain_index": round(slope * np.log1p(rain_72h), 2),
    }

    X_df = pd.DataFrame([row])[feature_names]

    # 1. Predict probability -> Risk Score (0-100)
    prob = float(model.predict_proba(X_df)[0][1])
    risk_score = int(round(prob * 100))

    if risk_score >= 70:
        risk_level, advisory = "High", "Delay or Reroute"
    elif risk_score >= 40:
        risk_level, advisory = "Moderate", "Proceed with Caution"
    else:
        risk_level, advisory = "Low", "Safe to Travel"

    # 2. Compute SHAP values for this single prediction
    shap_vals = explainer.shap_values(X_df)
    # Handle both 2D (XGBoost) and 3D/list (RandomForest) SHAP outputs
    if isinstance(shap_vals, list):
        vals = shap_vals[1][0]
    elif getattr(shap_vals, "ndim", 2) == 3:
        vals = shap_vals[0, :, 1]
    else:
        vals = shap_vals[0]

    total_abs = sum(abs(v) for v in vals) or 1.0
    contributions = []
    for fname, sval in zip(feature_names, vals):
        pct = round((sval / total_abs) * 100)
        if pct == 0:
            continue
        label = FEATURE_LABELS.get(fname, fname)
        unit = FEATURE_UNITS.get(fname, "")
        val_str = f"{row[fname]}{unit}" if unit else f"{row[fname]}"
        contributions.append({
            "factor": f"{label} ({val_str})",
            "impact": f"+{pct}%" if pct > 0 else f"{pct}%",
            "_abs": abs(sval),
        })

    # Sort by strongest impact and keep top 4 reasons
    contributions.sort(key=lambda x: x["_abs"], reverse=True)
    top_reasons = [{"factor": c["factor"], "impact": c["impact"]} for c in contributions[:4]]

    return {
        "corridor": corridor,
        "location": {
            "lat": raw_features.get("lat", 31.6712),
            "lon": raw_features.get("lon", 77.0603),
            "name": location_name,
        },
        "risk_score": risk_score,
        "risk_level": risk_level,
        "advisory": advisory,
        "xai_reasons": top_reasons,
    }


if __name__ == "__main__":
    build_and_save_explainer()

    # Test with a realistic heavy-rain scenario at Pandoh Dam (NH-3)
    sample_input = {
        "lat": 31.6712,
        "lon": 77.0603,
        "elevation_m": 920.0,
        "slope_deg": 42.0,
        "rain_24h_mm": 68.5,
        "rain_72h_mm": 145.0,
        "temp_max_c": 24.0,
        "wind_max_kmh": 28.0,
    }
    result = predict_with_xai(sample_input)
    print("\n--- Sample HimSense AI Prediction + XAI Output ---")
    print(json.dumps(result, indent=2))
