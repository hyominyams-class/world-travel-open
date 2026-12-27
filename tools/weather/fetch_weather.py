#!/usr/bin/env python3
"""Fetch bounded, reproducible ERA5 candidate windows for Seoul."""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data/raw/weather/seoul"
URL = "https://archive-api.open-meteo.com/v1/archive"
LAT, LON = 37.5547, 126.9870  # midpoint between southern Myeong-dong and Namsan
VARIABLES = [
    "temperature_2m", "relative_humidity_2m", "precipitation", "rain", "snowfall",
    "cloud_cover", "wind_speed_10m", "wind_direction_10m", "shortwave_radiation", "weather_code",
]
# All dates are finished historical periods. Windows are deliberately small; they are candidate search data, not normals.
WINDOWS = {
    "spring": ("2023-04-14", "2023-04-20"),
    "summer": ("2023-06-10", "2023-06-20"),
    "autumn": ("2023-10-12", "2023-10-18"),
    "winter": ("2023-01-17", "2023-01-24"),
}

def fetch(season: str, dates: tuple[str, str]) -> None:
    params = {
        "latitude": LAT, "longitude": LON, "start_date": dates[0], "end_date": dates[1],
        "models": "era5", "hourly": ",".join(VARIABLES), "temperature_unit": "celsius",
        "wind_speed_unit": "ms", "precipitation_unit": "mm", "timezone": "GMT", "timeformat": "unixtime",
    }
    request_url = URL + "?" + urlencode(params)
    with urlopen(request_url, timeout=45) as response:
        body = response.read()
    payload = json.loads(body)
    digest = hashlib.sha256(body).hexdigest()
    retrieved = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    stem = f"{season}-{dates[0]}_{dates[1]}"
    (RAW / f"{stem}.json").write_bytes(body)
    (RAW / f"{stem}.request.json").write_text(json.dumps({
        "retrievedAt": retrieved, "url": request_url, "parameters": params,
        "sha256": digest, "response": {"latitude": payload.get("latitude"), "longitude": payload.get("longitude"), "elevation": payload.get("elevation"), "timezone": payload.get("timezone")},
    }, indent=2) + "\n")
    print(f"{season}: {len(body)} bytes sha256={digest}")

if __name__ == "__main__":
    RAW.mkdir(parents=True, exist_ok=True)
    for season, dates in WINDOWS.items():
        fetch(season, dates)
