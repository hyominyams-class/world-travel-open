#!/usr/bin/env python3
"""Fetch two deliberately small Seoul OSM reference areas through Overpass."""
from __future__ import annotations
import hashlib, json
from urllib.error import HTTPError, URLError
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data/raw/geo/seoul"
ENDPOINTS = ("https://overpass.kumi.systems/api/interpreter", "https://overpass-api.de/api/interpreter")
AOIS = {
    "cityhall": {"label":"Seoul Plaza / City Hall", "bbox":[37.5627,126.9734,37.5699,126.9824]},
    "city": {"label":"Southern Myeong-dong", "bbox":[37.5568,126.9826,37.5622,126.9894]},
    "namsan": {"label":"Namsan / N Seoul Tower", "bbox":[37.5485,126.9847,37.5539,126.9915]},
}
QUERY = '''[out:json][timeout:60];
(
  way[building]({south},{west},{north},{east});
  relation[building]({south},{west},{north},{east});
  way[highway]({south},{west},{north},{east});
  way[leisure=park]({south},{west},{north},{east});
  way[landuse=grass]({south},{west},{north},{east});
);
out body geom;
'''
def main():
    RAW.mkdir(parents=True, exist_ok=True)
    for zone, aoi in AOIS.items():
        if (RAW / f"{zone}.overpass.json").exists() and (RAW / f"{zone}.request.json").exists():
            print(zone, "using existing raw cache")
            continue
        south, west, north, east = aoi["bbox"]
        query = QUERY.format(south=south, west=west, north=north, east=east)
        body = None; failures=[]; request_url = None; endpoint = None
        for candidate in ENDPOINTS:
            request_url = candidate + "?" + urlencode({"data":query})
            req = Request(request_url, headers={"User-Agent":"seoul-weather-city-data-pipeline/1.0 (educational offline asset build)"})
            try:
                with urlopen(req, timeout=15) as response: body = response.read()
                endpoint = candidate; break
            except (HTTPError, URLError, TimeoutError) as error:
                failures.append({"endpoint":candidate,"error":str(error)})
        if body is None:
            (RAW / f"{zone}.failure.json").write_text(json.dumps({"retrievedAt":datetime.now(timezone.utc).isoformat().replace("+00:00","Z"),"failures":failures,"query":query}, indent=2)+"\n")
            raise RuntimeError(f"Overpass failed for {zone}: {failures}")
        payload = json.loads(body); digest = hashlib.sha256(body).hexdigest()
        retrieved = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
        (RAW / f"{zone}.overpass.json").write_bytes(body)
        (RAW / f"{zone}.query.overpassql").write_text(query)
        (RAW / f"{zone}.request.json").write_text(json.dumps({"retrievedAt":retrieved,"endpoint":endpoint,"requestUrl":request_url,"attemptFailures":failures,"bboxWgs84":aoi["bbox"],"label":aoi["label"],"sha256":digest,"elementCount":len(payload.get("elements",[])),"licence":"OpenStreetMap data © OpenStreetMap contributors, ODbL 1.0"},indent=2)+"\n")
        print(zone, len(payload.get("elements",[])), digest)
if __name__ == "__main__": main()
