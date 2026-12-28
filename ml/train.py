import joblib
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import precision_score, recall_score, f1_score, roc_auc_score, classification_report
from xgboost import XGBClassifier

DATA_PATH = "data/processed/master_dataset.csv"
MODEL_PATH = "ml/saved_models/risk_model.joblib"
FEATURES_PATH = "ml/saved_models/feature_names.joblib"

FEATURE_COLS = [
    "elevation_m",
    "slope_deg",
    "rain_24h_mm",
    "rain_72h_mm",
    "temp_max_c",
    "wind_max_kmh",
    "rain_intensity_ratio",
    "slope_rain_index",
]


def evaluate(name, model, X_test, y_test):
    preds = model.predict(X_test)
    probs = model.predict_proba(X_test)[:, 1]
    metrics = {
        "precision": round(precision_score(y_test, preds, zero_division=0), 4),
        "recall": round(recall_score(y_test, preds, zero_division=0), 4),
        "f1": round(f1_score(y_test, preds, zero_division=0), 4),
        "roc_auc": round(roc_auc_score(y_test, probs), 4),
    }
    print(f"\n=== {name} ===")
    print(f"Precision: {metrics['precision']} | Recall: {metrics['recall']} | F1: {metrics['f1']} | ROC-AUC: {metrics['roc_auc']}")
    print(classification_report(y_test, preds, target_names=["Safe (0)", "Landslide (1)"]))
    return metrics


def train_models():
    df = pd.read_csv(DATA_PATH)
    X = df[FEATURE_COLS]
    y = df["landslide"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    # 1. Baseline: Random Forest
    rf = RandomForestClassifier(n_estimators=150, max_depth=6, random_state=42)
    rf.fit(X_train, y_train)
    rf_metrics = evaluate("Random Forest (Baseline)", rf, X_test, y_test)

    # 2. Ensemble: XGBoost
    xgb = XGBClassifier(
        n_estimators=150,
        max_depth=4,
        learning_rate=0.05,
        subsample=0.8,
        colsample_bytree=0.8,
        eval_metric="logloss",
        random_state=42,
    )
    xgb.fit(X_train, y_train)
    xgb_metrics = evaluate("XGBoost", xgb, X_test, y_test)

    # Pick the model with higher Recall (tie-break by ROC-AUC)
    if (xgb_metrics["recall"], xgb_metrics["roc_auc"]) >= (rf_metrics["recall"], rf_metrics["roc_auc"]):
        best_name, best_model = "XGBoost", xgb
    else:
        best_name, best_model = "Random Forest", rf

    joblib.dump(best_model, MODEL_PATH)
    joblib.dump(FEATURE_COLS, FEATURES_PATH)

    print(f"\nSaved best model ({best_name}) to {MODEL_PATH}")
    print(f"Saved feature list to {FEATURES_PATH}")


if __name__ == "__main__":
    train_models()
