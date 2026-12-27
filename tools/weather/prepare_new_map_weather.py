"""Cache bounded ERA5 source days separately from authored gameplay values."""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
VISITS = [
    ('rwanda', 'rw_city_dry', 30.0619, -1.9441, '2025-07-15', 'Africa/Kigali'),
    ('rwanda', 'rw_highland_morning', 29.6350, -1.4998, '2025-07-16', 'Africa/Kigali'),
    ('rwanda', 'rw_highland_shower', 29.5925, -1.4333, '2025-07-16', 'Africa/Kigali'),
    ('russia', 'ru_winter_twilight', 128.867, 71.637, '2024-12-15', 'Asia/Yakutsk'),
    ('russia', 'ru_station_winter', 128.92, 71.58, '2024-12-15', 'Asia/Yakutsk'),
    ('russia', 'ru_summer_light', 128.92, 71.58, '2025-07-15', 'Asia/Yakutsk'),
]


def main():
    for country, visit, lon, lat, day, local_timezone in VISITS:
        folder = ROOT / 'data/raw/weather' / country
        folder.mkdir(parents=True, exist_ok=True)
        target = folder / f'{visit}.json'
        if target.exists() and target.with_suffix('.request.json').exists():
            print(visit, 'cached', flush=True)
            continue
        params = {'latitude': lat, 'longitude': lon, 'start_date': day, 'end_date': day,
                  'models': 'era5', 'hourly': 'temperature_2m,relative_humidity_2m,precipitation,rain,snowfall,cloud_cover,wind_speed_10m,wind_direction_10m',
                  'temperature_unit': 'celsius', 'wind_speed_unit': 'ms', 'precipitation_unit': 'mm',
                  'timezone': 'GMT', 'timeformat': 'unixtime'}
        url = 'https://archive-api.open-meteo.com/v1/archive?' + urlencode(params)
        with urlopen(Request(url, headers={'User-Agent': 'ClimateExplorerEducationalBuild/1.0'}), timeout=45) as response:
            body = response.read()
        data = json.loads(body)
        if data.get('error') or len(data.get('hourly', {}).get('time', [])) != 24:
            raise ValueError(f'Unexpected hourly response for {visit}')
        target.write_bytes(body)
        target.with_suffix('.request.json').write_text(json.dumps({
            'retrievedAt': datetime.now(timezone.utc).isoformat(), 'url': url, 'parameters': params,
            'sha256': hashlib.sha256(body).hexdigest(), 'kind': 'ERA5 reanalysis, not station observations',
            'license': 'CC BY 4.0', 'attribution': 'Open-Meteo; Copernicus Climate Change Service / ECMWF ERA5',
            'displayTimezone': local_timezone, 'grid': {k: data.get(k) for k in ['latitude', 'longitude', 'elevation', 'timezone']},
            'units': data['hourly_units'], 'correction': 'None; authored gameplay events are stored separately.'
        }, ensure_ascii=False, indent=2) + '\n')
        print(visit, len(body), flush=True)


if __name__ == '__main__':
    main()
