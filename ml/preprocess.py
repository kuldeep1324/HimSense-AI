import pandas as pd
import numpy as np

INPUT_CSV = "data/raw/himalayan_enriched_data.csv"
OUTPUT_CSV = "data/processed/master_dataset.csv"


def preprocess_data():
    print(f"Loading raw enriched dataset from {INPUT_CSV}...")
    df = pd.read_csv(INPUT_CSV)

    # 1. Clean duplicates & missing values
    df = df.drop_duplicates()
    df = df.dropna(subset=["lat", "lon", "elevation_m", "slope_deg", "rain_24h_mm", "rain_72h_mm", "landslide"])

    # Fill any minor missing temp/wind values with column median
    df["temp_max_c"] = df["temp_max_c"].fillna(df["temp_max_c"].median())
    df["wind_max_kmh"] = df["wind_max_kmh"].fillna(df["wind_max_kmh"].median())

    # 2. Feature Engineering
    df["date"] = pd.to_datetime(df["date"])
    df["month"] = df["date"].dt.month
    df["is_monsoon"] = df["month"].isin([6, 7, 8, 9]).astype(int)

    # Sudden cloudburst ratio vs. prolonged 3-day rain
    df["rain_intensity_ratio"] = (df["rain_24h_mm"] / (df["rain_72h_mm"] + 1.0)).round(3)

    # Physics-informed interaction: steep slope + heavy cumulative rain
    df["slope_rain_index"] = (df["slope_deg"] * np.log1p(df["rain_72h_mm"])).round(2)

    # Select final ML feature columns + target
    feature_cols = [
        "lat",
        "lon",
        "elevation_m",
        "slope_deg",
        "rain_24h_mm",
        "rain_72h_mm",
        "temp_max_c",
        "wind_max_kmh",
        "month",
        "is_monsoon",
        "rain_intensity_ratio",
        "slope_rain_index",
        "landslide",
    ]
    master_df = df[feature_cols].reset_index(drop=True)

    # 3. Save processed master dataset
    master_df.to_csv(OUTPUT_CSV, index=False)

    print("\n--- Master Dataset Summary ---")
    print(f"Saved to: {OUTPUT_CSV}")
    print(f"Shape: {master_df.shape}")
    print(f"Missing values: {master_df.isnull().sum().sum()}")
    print("Class balance (0 = Safe, 1 = Landslide):")
    print(master_df["landslide"].value_counts().to_dict())


if __name__ == "__main__":
    preprocess_data()
