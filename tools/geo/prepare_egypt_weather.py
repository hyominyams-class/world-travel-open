"""Cache selected ERA5 days in UTC and convert by the historical Cairo offset."""
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo
import json, hashlib, subprocess
from pathlib import Path
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[2]
POINTS = {'eg_giza': (29.9792, 31.1342, '2023-06-02', 12),
          'eg_siwa': (29.2032, 25.5195, '2023-06-03', 15),
          'eg_cairo': (30.048, 31.239, '2023-06-09', 10)}
zone = ZoneInfo('Africa/Cairo')
raw = ROOT / 'data/raw/weather/egypt'
raw.mkdir(parents=True, exist_ok=True)
dest = ROOT / 'src/travel/egypt/weatherData.generated.json'
records = json.loads(dest.read_text()) if dest.exists() else {}
for place, (lat, lon, day, hour) in POINTS.items():
    prior = records.get(place, {})
    if prior.get('date') == day and prior.get('requestCoordinates') == [lat, lon]:
        prior['startHour'] = hour
        continue
    # A local archive query can apply today's winter offset to a summer date.
    params = dict(latitude=lat, longitude=lon, start_date=date.fromisoformat(day)-timedelta(days=1),
                  end_date=day, hourly='temperature_2m,relative_humidity_2m,precipitation,cloud_cover,wind_speed_10m',
                  models='era5', timezone='GMT', wind_speed_unit='ms')
    url = 'https://archive-api.open-meteo.com/v1/archive?' + urlencode(params)
    path = raw / f'{place}-{day}-utc.json'
    if not path.exists():
        payload = subprocess.check_output(['curl', '-fsSL', '--max-time', '45', url])
        json.loads(payload)
        path.write_bytes(payload)
    source = json.loads(path.read_bytes())
    assert source['utc_offset_seconds'] == 0
    times = [datetime.fromisoformat(t).replace(tzinfo=timezone.utc).astimezone(zone)
             for t in source['hourly']['time']]
    select = [i for i,t in enumerate(times) if t.date().isoformat() == day]
    assert [times[i].hour for i in select] == list(range(24))
    hourly = {key:[values[i] for i in select] for key,values in source['hourly'].items()}
    hourly['time'] = [times[i].strftime('%Y-%m-%dT%H:%M') for i in select]
    assert all(isinstance(v,(float,int)) for k,row in hourly.items() if k!='time' for v in row)
    records[place] = dict(date=day,startHour=hour,timezone=zone.key,
        utcOffsetSeconds=int(times[select[hour]].utcoffset().total_seconds()),
        requestCoordinates=[lat,lon], gridCoordinates=[source['latitude'],source['longitude']],
        units=source['hourly_units'], hourly=hourly, sourceUrl=url,sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
        model='ERA5',kind='reanalysis-not-station-observation')
dest.write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n')
ledger_path = ROOT/'data/sources/egypt-weather-v1.json'
ledger = json.loads(ledger_path.read_text())
ledger['places'] = {key:{k:v for k,v in item.items() if k!='hourly'} for key,item in records.items()}
ledger_path.write_text(json.dumps(ledger,ensure_ascii=False,indent=2)+'\n')
