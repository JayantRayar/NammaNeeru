import math
from functools import lru_cache
from pathlib import Path
import random
import joblib
import pandas as pd
import xgboost as xgb

BASE_DIR = Path(__file__).resolve().parents[3] / "mlmodel"
DATA_DIR = Path(__file__).resolve().parents[3] / "data"

_ubj_path = BASE_DIR / "water_supply_model.ubj"
if _ubj_path.exists():
    model = xgb.XGBClassifier()
    model.load_model(_ubj_path)
else:
    model = joblib.load(BASE_DIR / "water_supply_model.pkl")

encoders = joblib.load(BASE_DIR / "label_encoders.pkl")
features = joblib.load(BASE_DIR / "feature_list.pkl")
lookup = pd.read_csv(BASE_DIR / "ward_lookup.csv")

# Normalize lookup for case-insensitive matching
lookup["ward_name_clean"] = lookup["ward_name_clean"].astype(str).str.strip().str.upper()

RISK_MAP = {0: "Low Risk", 1: "Medium Risk", 2: "High Risk"}


def _encode(col: str, val) -> int:
    mapping = encoders[col]["mapping"]
    key = str(val).strip().upper() if col == "ward_name_clean" else str(val)
    return mapping.get(key, encoders[col]["default"])


def _lookup_ward(ward_name_input: str) -> dict | None:
    query = ward_name_input.strip().upper()
    match = lookup[lookup["ward_name_clean"] == query]
    if match.empty:
        match = lookup[lookup["ward_name_clean"].str.contains(query, na=False, regex=False)]
    return match.iloc[0].to_dict() if not match.empty else None


def get_all_ward_names() -> list[str]:
    return sorted(lookup["ward_name"].dropna().unique().tolist())


def _build_reasons(timing_length: float, days_supply, consumption_ml: float, consumption_per_conn: float, num_connections: float) -> list[str]:
    reasons = []
    if float(timing_length) < 2:
        reasons.append("Short water supply window (< 2 hrs)")
    if str(days_supply).strip().lower() not in ("daily", "1", "unknown"):
        reasons.append(f"Intermittent supply interval ({days_supply} days)")
    if float(consumption_ml) > 300:
        reasons.append("High total ward consumption (> 300 ML)")
    if float(consumption_per_conn) > 0.05:
        reasons.append("High consumption per connection (demand stress)")
    if float(num_connections) < 2000:
        reasons.append("Low connection count (underserved area)")
    if not reasons:
        reasons.append("Water supply conditions are stable")
    return reasons


def _reservoir_status() -> dict:
    res_file = DATA_DIR / "reservoir_levels.csv"
    if not res_file.exists() or res_file.stat().st_size <= 5:
        return {
            "available": False,
            "message": "External reservoir scraper data (reservoir_levels.csv) is currently unavailable.",
        }
    return {"available": True, "message": "Reservoir data loaded."}


def predict_water_risk(data: dict) -> dict:
    ward_row = None
    ward_name_input = data.get("ward_name", "")

    if ward_name_input:
        ward_row = _lookup_ward(ward_name_input)
        if ward_row is None:
            return {
                "error": f"Ward '{ward_name_input}' not found.",
                "available_wards": get_all_ward_names(),
            }

    def resolve(field, fallback=0):
        if field in data and data[field] is not None:
            return data[field]
        return ward_row[field] if ward_row and field in ward_row else fallback

    subdivision = resolve("subdivision", "Unknown")
    service_station = resolve("service_station", "Unknown")
    days_supply = resolve("days_supply", "Unknown")
    ward_name_clean = (
        ward_row["ward_name_clean"] if ward_row else str(ward_name_input).strip().upper()
    )
    timing_length = resolve("timing_length", 0.0)
    num_connections = resolve("num_connections", 0.0)
    consumption_ml = resolve("consumption_ml", 0.0)
    consumption_per_conn = resolve("consumption_per_conn", 0.0)

    input_df = pd.DataFrame([{
        "subdivision_enc": _encode("subdivision", subdivision),
        "service_station_enc": _encode("service_station", service_station),
        "days_supply_enc": _encode("days_supply", days_supply),
        "ward_name_clean_enc": _encode("ward_name_clean", ward_name_clean),
        "timing_length": float(timing_length),
        "num_connections": float(num_connections),
        "consumption_ml": float(consumption_ml),
        "consumption_per_conn": float(consumption_per_conn),
    }])[features]

    prediction = int(model.predict(input_df)[0])
    probabilities = model.predict_proba(input_df)[0]

    reasons = _build_reasons(timing_length, days_supply, consumption_ml, consumption_per_conn, num_connections)

    return {
        "id": int(ward_row["ward_number"]) if ward_row else random.randint(1, 10000),
        "ward_name": ward_row["ward_name"] if ward_row else ward_name_input,
        "ward_number": int(ward_row["ward_number"]) if ward_row else None,
        "risk": RISK_MAP[prediction],
        "confidence": f"{round(float(max(probabilities)) * 100, 2)}%",
        "reasons": reasons,
        "details": {
            "subdivision": subdivision,
            "service_station": service_station,
            "days_supply": str(days_supply),
            "supply_hours": float(timing_length),
            "num_connections": int(num_connections),
            "consumption_ml": round(float(consumption_ml), 2),
        },
        "prediction": prediction,
    }


@lru_cache(maxsize=1)
def _compute_all_wards_cached() -> dict:
    df = lookup.copy()
    encoded_df = pd.DataFrame({
        "subdivision_enc": [_encode("subdivision", v) for v in df["subdivision"]],
        "service_station_enc": [_encode("service_station", v) for v in df["service_station"]],
        "days_supply_enc": [_encode("days_supply", v) for v in df["days_supply"]],
        "ward_name_clean_enc": [_encode("ward_name_clean", v) for v in df["ward_name_clean"]],
        "timing_length": df["timing_length"].astype(float),
        "num_connections": df["num_connections"].astype(float),
        "consumption_ml": df["consumption_ml"].astype(float),
        "consumption_per_conn": df["consumption_per_conn"].astype(float),
    })[features]

    preds = model.predict(encoded_df)
    probs = model.predict_proba(encoded_df)

    wards_dict = {}
    high_cnt = 0
    med_cnt = 0
    low_cnt = 0

    for idx, row in df.iterrows():
        pred = int(preds[idx])
        prob_row = probs[idx]
        # Weighted risk score 0-100 from model class probabilities: P(med)*50 + P(high)*100
        p_med = float(prob_row[1]) if len(prob_row) > 1 else 0.0
        p_high = float(prob_row[2]) if len(prob_row) > 2 else 0.0
        risk_score = round(min(100.0, max(0.0, p_med * 50.0 + p_high * 100.0)), 1)

        if pred == 2:
            high_cnt += 1
        elif pred == 1:
            med_cnt += 1
        else:
            low_cnt += 1

        reasons = _build_reasons(
            row["timing_length"],
            row["days_supply"],
            row["consumption_ml"],
            row["consumption_per_conn"],
            row["num_connections"],
        )

        clean_key = str(row["ward_name_clean"]).strip().upper()
        wards_dict[clean_key] = {
            "ward_number": int(row["ward_number"]),
            "ward_name": str(row["ward_name"]),
            "ward_name_clean": clean_key,
            "subdivision": str(row["subdivision"]),
            "service_station": str(row["service_station"]),
            "days_supply": str(row["days_supply"]),
            "supply_hours": float(row["timing_length"]),
            "num_connections": int(row["num_connections"]),
            "consumption_ml": round(float(row["consumption_ml"]), 2),
            "prediction": pred,
            "risk": RISK_MAP[pred],
            "risk_score": risk_score,
            "confidence": round(float(max(prob_row)) * 100, 2),
            "reasons": reasons,
        }

    total = len(wards_dict)
    overall_status = "Critical" if high_cnt > total * 0.25 else ("Moderate" if (high_cnt + med_cnt) > total * 0.2 else "Good")
    subdivisions = sorted(df["subdivision"].dropna().astype(str).unique().tolist())

    return {
        "wards": wards_dict,
        "subdivisions": subdivisions,
        "summary": {
            "total_wards": total,
            "high_risk_count": high_cnt,
            "medium_risk_count": med_cnt,
            "low_risk_count": low_cnt,
            "overall_status": overall_status,
            "forecast_horizon_days": "7-20",
        },
        "reservoir_data": _reservoir_status(),
    }


def get_heatmap_data(subdivision: str | None = None) -> dict:
    data = _compute_all_wards_cached()
    if not subdivision or subdivision == "All Areas":
        return data

    filtered_wards = {
        k: v for k, v in data["wards"].items()
        if v["subdivision"].lower() == subdivision.lower()
    }
    high_cnt = sum(1 for v in filtered_wards.values() if v["prediction"] == 2)
    med_cnt = sum(1 for v in filtered_wards.values() if v["prediction"] == 1)
    low_cnt = sum(1 for v in filtered_wards.values() if v["prediction"] == 0)
    return {
        "wards": filtered_wards,
        "subdivisions": data["subdivisions"],
        "summary": {
            "total_wards": len(filtered_wards),
            "high_risk_count": high_cnt,
            "medium_risk_count": med_cnt,
            "low_risk_count": low_cnt,
            "overall_status": data["summary"]["overall_status"],
            "forecast_horizon_days": "7-20",
        },
        "reservoir_data": data["reservoir_data"],
    }


def compute_booking_priority(ward_name: str | None, delivery_type: str = "Instant") -> float:
    score = 0.0
    dt = (delivery_type or "Instant").strip().lower()
    if dt == "emergency":
        score += 45.0
    elif dt == "instant":
        score += 20.0
    else:
        score += 5.0

    if ward_name:
        res = predict_water_risk({"ward_name": ward_name})
        if "prediction" in res:
            pred = res["prediction"]
            score += 40.0 if pred == 2 else (25.0 if pred == 1 else 10.0)
    return round(score, 2)


def get_priority_wards(limit: int = 15) -> list[dict]:
    data = _compute_all_wards_cached()
    ranked = sorted(
        data["wards"].values(),
        key=lambda w: (w["prediction"], w["risk_score"], w["consumption_ml"]),
        reverse=True,
    )
    return ranked[:limit]


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def optimize_route(origin: dict, stops: list[dict]) -> dict:
    """Nearest-neighbor route optimization using Haversine distance."""
    if not stops:
        return {
            "ordered_stops": [],
            "route_coordinates": [origin],
            "total_distance_km": 0.0,
            "estimated_duration_mins": 0,
            "method": "haversine_nearest_neighbor",
        }

    remaining = list(stops)
    ordered = []
    coords = [{"lat": origin["lat"], "lng": origin["lng"]}]
    curr_lat, curr_lng = origin["lat"], origin["lng"]
    total_dist = 0.0

    while remaining:
        nearest_idx = min(
            range(len(remaining)),
            key=lambda i: _haversine_km(curr_lat, curr_lng, remaining[i]["lat"], remaining[i]["lng"]),
        )
        nxt = remaining.pop(nearest_idx)
        dist = _haversine_km(curr_lat, curr_lng, nxt["lat"], nxt["lng"])
        total_dist += dist
        ordered.append({**nxt, "leg_distance_km": round(dist, 2)})
        coords.append({"lat": nxt["lat"], "lng": nxt["lng"]})
        curr_lat, curr_lng = nxt["lat"], nxt["lng"]

    # Estimate city tanker speed ~25 km/h
    est_mins = max(1, round((total_dist / 25.0) * 60))
    return {
        "ordered_stops": ordered,
        "route_coordinates": coords,
        "total_distance_km": round(total_dist, 2),
        "estimated_duration_mins": est_mins,
        "method": "haversine_nearest_neighbor",
    }
