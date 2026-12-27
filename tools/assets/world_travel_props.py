"""Generate only the two authorized non-character travel props; never resubmit ambiguous jobs."""
import json,sys
from pathlib import Path
import meshy_props
ROOT=Path(__file__).resolve().parents[2]
meshy_props.OUT=ROOT/'assets-src/travel/models'
meshy_props.OUT.mkdir(parents=True,exist_ok=True)
ITEMS=[{'id':'travel.winter-truck','slug':'hero-winter-truck-v1'},{'id':'travel.bungeoppang','slug':'bungeoppang-v1'}]
if __name__=='__main__':
 mode=sys.argv[1]
 assert mode in ('submit','status','download')
 for item in ITEMS:
  print(json.dumps(meshy_props.process(item,mode)),flush=True)
