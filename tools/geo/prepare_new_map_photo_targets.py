"""Aim at loaded geographic surfaces, not arbitrary points above a mountain or coast."""
from pathlib import Path
import json
ROOT=Path(__file__).resolve().parents[2]
targets={}
for zone,mission in [('kigali','rw_hills'),('kinigi','rw_volcanoes')]:
 data=json.loads((ROOT/'data/processed/geo/rwanda'/f'{zone}-dem.json').read_text());g=data['grid'];scale=data['authoredDisplay']['horizontalScale'];vscale=data['authoredDisplay']['verticalScale'];points=[]
 for index,elevation in enumerate(g['elevationsM']):
  if elevation is None:continue
  x=(g['originEastM']+(index%g['columns'])*g['cellSizeM'])*scale;z=(g['originSouthM']+(index//g['columns'])*g['cellSizeM'])*scale;y=(elevation-data['sourceElevationM'])*vscale
  if abs(x)<260 and -420<z< -140:points.append((x,y,z))
 point=max(points,key=lambda p:p[1]);targets[mission]=[round(point[0],3),round(point[1]-1,3),round(point[2],3)]
targets['ru_winter_coast']=[48,3,-43.5]
targets['ru_summer_tundra']=[40,.15,-35]
(ROOT/'src/travel/newMaps/photoTargets.generated.json').write_text(json.dumps(targets,indent=2)+'\n')
print(targets)
