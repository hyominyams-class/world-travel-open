"""Pin public Copernicus GLO-30 DSM tiles and sample geographic backdrop grids.
Buildings/vegetation may be present: this is a DSM, not a surveyed bare-ground DTM.
"""
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.parse import urlencode
from datetime import datetime,timezone
import json,hashlib,math,xml.etree.ElementTree as ET
from contextlib import ExitStack
import rasterio
import numpy as np
from pyproj import Transformer
ROOT=Path(__file__).resolve().parents[2]
BASE='https://copernicus-dem-30m.s3.amazonaws.com/'
def tile_code(lon,lat):
 y,x=math.floor(lat),math.floor(lon)
 return f"{'S' if y<0 else 'N'}{abs(y):02d}_00_{'W' if x<0 else 'E'}{abs(x):03d}_00"
HEAD={'User-Agent':'WorldTravelClimateExplorer/1.0 educational terrain build'}
def get(url):
 with urlopen(Request(url,headers=HEAD),timeout=60) as r:return r.read()
def main():
 raw=ROOT/'data/raw/geo/copernicus-dem';raw.mkdir(parents=True,exist_ok=True)
 if not (raw/'readme.html').exists():(raw/'readme.html').write_bytes(get(BASE+'readme.html'))
 config=json.loads((ROOT/'tools/geo/city_regions.json').read_text());jobs=[];tiles=set()
 for country in ['rwanda','russia']:
  for zone,region in config[country]['zones'].items():
   lon,lat=region['origin'];epsg=region.get('epsg',config[country]['epsg']);project=Transformer.from_crs(4326,epsg,always_xy=True);unproject=Transformer.from_crs(epsg,4326,always_xy=True);ox,oy=project.transform(lon,lat)
   extent=8500 if zone=='kinigi' else 6500;count=97
   coordinates=[unproject.transform(ox-extent+i*extent*2/(count-1),oy+extent-j*extent*2/(count-1)) for j in range(count) for i in range(count)]
   tiles.update(tile_code(*p) for p in coordinates);jobs.append((country,zone,lon,lat,epsg,extent,count,coordinates))
 expected={}
 for old_file in (ROOT/'data/processed/geo').glob('*/*-dem.json'):
  for entry in json.loads(old_file.read_text()).get('sourceTiles',[]):expected[entry['url']]=entry['sha256']
 tile_paths={}
 for code in sorted(tiles):
  prefix='Copernicus_DSM_COG_10_'+code+'_DEM/'
  listing=raw/(code+'.listing.xml')
  if not listing.exists():listing.write_bytes(get(BASE+'?'+urlencode({'list-type':2,'prefix':prefix})))
  tree=ET.fromstring(listing.read_bytes());keys=[n.text for n in tree.findall('.//{*}Key') if n.text.endswith('_DEM.tif')]
  if len(keys)!=1:raise ValueError((code,keys))
  url=BASE+keys[0];file=raw/(code+'.tif')
  if not file.exists():file.write_bytes(get(url))
  digest=hashlib.sha256(file.read_bytes()).hexdigest()
  if url in expected and expected[url]!=digest:raise ValueError('Source DSM changed: '+url)
  tile_paths[code]=(file,digest,url)
  print('DEM tile',code,file.stat().st_size,flush=True)
 with ExitStack() as stack:
  rasters={code:stack.enter_context(rasterio.open(value[0])) for code,value in tile_paths.items()}
  for country,zone,lon,lat,epsg,extent,count,coordinates in jobs:
   origin_ds=rasters[tile_code(lon,lat)];origin=float(next(origin_ds.sample([(lon,lat)]))[0]);elevations=[None]*len(coordinates)
   used=sorted(set(tile_code(*p) for p in coordinates))
   for code in used:
    pairs=[(i,p) for i,p in enumerate(coordinates) if tile_code(*p)==code]
    ds=rasters[code]
    for (i,point),sample in zip(pairs,ds.sample([p for _,p in pairs],masked=True)):
     if not np.ma.is_masked(sample[0]) and math.isfinite(float(sample[0])):elevations[i]=round(float(sample[0]),2)
   result={'source':'Copernicus DEM GLO-30 Public DSM','sourceTiles':[{'url':tile_paths[code][2],'sha256':tile_paths[code][1]} for code in used],'retrievedAt':datetime.now(timezone.utc).isoformat(),'horizontalCRS':'EPSG:4326','verticalDatum':'EGM2008 orthometric heights','sourceResolutionDegrees':list(origin_ds.res),'originWgs84':[lon,lat],'projectionEPSG':epsg,'sourceElevationM':origin,'grid':{'columns':count,'rows':count,'originEastM':-extent,'originSouthM':-extent,'cellSizeM':extent*2/(count-1),'elevationsM':elevations},'authoredDisplay':{'horizontalScale':.055,'verticalScale':.055,'centralRadiusM':120,'walkingSurface':'Separate authored ground; never add absolute elevation to player Y'},'attribution':'© DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018 provided under COPERNICUS by the European Union and ESA; copied data modified for an educational backdrop.','licenseSource':'https://copernicus-dem-30m.s3.amazonaws.com/readme.html'}
   out=ROOT/'data/processed/geo'/country/(zone+'-dem.json');out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');valid=[v for v in elevations if v is not None];print(zone,round(origin,1),min(valid),max(valid),'missing',elevations.count(None),flush=True)
if __name__=='__main__':main()
