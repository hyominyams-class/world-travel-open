#!/usr/bin/env python3
"""Select six contiguous ERA5 reanalysis hours and publish WeatherScenario files."""
from __future__ import annotations

import hashlib, json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW, OUT, PUBLIC = ROOT / "data/raw/weather/seoul", ROOT / "data/processed/weather", ROOT / "public/data"
SEASONS = ("summer", "winter", "spring", "autumn")
TITLE = {"summer":"서울의 여름, 구름과 비", "winter":"서울의 겨울 바람", "spring":"서울의 봄", "autumn":"서울의 가을"}
DESCRIPTION = {"summer":"구름이 늘고 비가 시작되는 ERA5 재분석 표본일의 시간대입니다. 기후 평년값이 아닙니다.", "winter":"한파 사례의 ERA5 재분석 표본일 시간대입니다. 서울 겨울의 기후 평년값이 아닙니다.", "spring":"서늘한 봄의 ERA5 재분석 표본일 시간대입니다. 기후 평년값이 아닙니다.", "autumn":"선선한 가을의 ERA5 재분석 표본일 시간대입니다. 기후 평년값이 아닙니다."}
RAW_WINDOWS = {
    "summer":"2023-06-10_2023-06-20", "winter":"2023-01-17_2023-01-24",
    "spring":"2023-04-14_2023-04-20", "autumn":"2023-10-12_2023-10-18",
}

def hours(raw):
    h = raw["hourly"]
    keys = ["time","temperature_2m","relative_humidity_2m","precipitation","snowfall","wind_speed_10m","wind_direction_10m","cloud_cover","shortwave_radiation"]
    if not all(k in h for k in keys): raise ValueError("required hourly field missing")
    return [{"sourceEpochSeconds": h["time"][i], "temperatureC": h["temperature_2m"][i], "relativeHumidityPct": h["relative_humidity_2m"][i], "precipitationMm": h["precipitation"][i], "snowfallCm": h["snowfall"][i], "windSpeedMps": h["wind_speed_10m"][i], "windDirectionDeg": h["wind_direction_10m"][i], "cloudCoverPct": h["cloud_cover"][i], "shortwaveWm2": h["shortwave_radiation"][i]} for i in range(len(h["time"]))]

def score(season, w):
    # Require local daylight for visual legibility; then favour a readable representative condition.
    hour = datetime.fromtimestamp(w[0]["sourceEpochSeconds"], timezone.utc).hour + 9
    if not 9 <= hour <= 16: return -1e9
    rain = sum(x["precipitationMm"] for x in w)
    mean_temp = sum(x["temperatureC"] for x in w) / len(w)
    wind = sum(x["windSpeedMps"] for x in w) / len(w)
    cloud_rise = w[-1]["cloudCoverPct"] - w[0]["cloudCoverPct"]
    rain_start = max(x["precipitationMm"] for x in w[:3]) <= .1 and sum(x["precipitationMm"] for x in w[3:]) >= .2
    if season == "summer": return (100 if rain_start else 0) + min(rain, 8) * 5 + max(0, cloud_rise) + (10 if mean_temp >= 23 else 0)
    if season == "winter": return max(0, 7 - mean_temp) * 4 + wind * 5 + min(sum(x["snowfallCm"] for x in w), 2) * 5
    if season == "spring": return (15 if 8 <= mean_temp <= 21 else 0) + min(sum(x["shortwaveWm2"] for x in w)/100, 20) - rain
    return (15 if 8 <= mean_temp <= 23 else 0) + min(sum(x["shortwaveWm2"] for x in w)/100, 20) + wind

def build(season):
    # Pin the approved bounded input window so cache creation order cannot alter the public scenario.
    raw_file = RAW / f"{season}-{RAW_WINDOWS[season]}.json"
    if not raw_file.exists(): raise FileNotFoundError(f"approved raw window missing: {raw_file}")
    request_file = raw_file.with_suffix(".request.json")
    raw = json.loads(raw_file.read_text())
    req = json.loads(request_file.read_text())
    values = hours(raw)
    # Seven timestamps span six source hours. ERA5 interval fields at timestamps 1..6
    # describe the six preceding intervals (t0,t1] through (t5,t6], so score those frames.
    candidates = [(score(season, values[i+1:i+7]), values[i:i+7]) for i in range(len(values)-6) if all(values[j]["sourceEpochSeconds"] - values[j-1]["sourceEpochSeconds"] == 3600 for j in range(i+1,i+7))]
    chosen_score, selected = max(candidates, key=lambda x:x[0])
    scenario = {"schemaVersion":1,"id":f"seoul-{season}-era5-2023-v1","regionId":"seoul","season":season,"title":TITLE[season],"description":DESCRIPTION[season],"timeZone":"Asia/Seoul","playbackDurationSeconds":600,"sourceStartEpochSeconds":selected[0]["sourceEpochSeconds"],"sourceEndEpochSeconds":selected[-1]["sourceEpochSeconds"],"source":{"provider":"Open-Meteo","url":req["url"],"dataset":"ERA5","retrievedAt":req["retrievedAt"],"attribution":"Weather data: Open-Meteo Historical Weather API, ERA5 reanalysis (ECMWF/Copernicus).","rawFile":str(raw_file.relative_to(ROOT)),"rawSha256":req["sha256"],"requestFile":str(request_file.relative_to(ROOT)),"candidateScore":round(chosen_score,3),"sourceLatitude":raw.get("latitude"),"sourceLongitude":raw.get("longitude"),"sourceElevationM":raw.get("elevation")},"samples":selected}
    encoded = json.dumps(scenario, ensure_ascii=False, indent=2) + "\n"
    (OUT / f"seoul-{season}.json").write_text(encoded)
    (PUBLIC / f"seoul-{season}.json").write_text(encoded)
    print(season, datetime.fromtimestamp(selected[0]["sourceEpochSeconds"], timezone.utc).isoformat(), "score", chosen_score, "sha256", hashlib.sha256(encoded.encode()).hexdigest())

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True); PUBLIC.mkdir(parents=True, exist_ok=True)
    for season in SEASONS: build(season)
