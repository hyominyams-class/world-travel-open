#!/usr/bin/env python3
"""Validate the frozen public scenario files without requesting external data."""
from __future__ import annotations
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
def main():
    results=[]
    for season in ('summer','winter','spring','autumn'):
        p=ROOT/'public/data'/f'seoul-{season}.json'; data=json.loads(p.read_text()); samples=data['samples']
        checks={
            'sevenFrames':len(samples)==7,
            'strictHourlyEpochs':all(samples[i]['sourceEpochSeconds']-samples[i-1]['sourceEpochSeconds']==3600 for i in range(1,len(samples))),
            'sourceBoundsMatch':samples[0]['sourceEpochSeconds']==data['sourceStartEpochSeconds'] and samples[-1]['sourceEpochSeconds']==data['sourceEndEpochSeconds'],
            'nonNegativeIntervals':all(x['precipitationMm']>=0 and x['snowfallCm']>=0 and x['shortwaveWm2']>=0 for x in samples),
            'boundedPercentages':all(0<=x['relativeHumidityPct']<=100 and 0<=x['cloudCoverPct']<=100 for x in samples),
        }
        results.append({'season':season,'valid':all(checks.values()),'checks':checks,'sampleCount':len(samples)})
    output={'allValid':all(x['valid'] for x in results),'scenarios':results}
    (ROOT/'reports/weather_validation.json').write_text(json.dumps(output,indent=2)+'\n')
    print(json.dumps(output))
    if not output['allValid']: raise SystemExit(1)
if __name__=='__main__':main()
