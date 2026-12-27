import unittest
from build_city_reference import process,join_rings
class CityReferenceTests(unittest.TestCase):
 def test_connects_reversed_multipolygon_segments_without_inventing_closure(self):
  self.assertEqual(join_rings([[[0,0],[1,0]],[[1,1],[1,0]],[[1,1],[0,1]],[[0,0],[0,1]]]),[[[0,0],[1,0],[1,1],[0,1],[0,0]]])
  self.assertEqual(join_rings([[[0,0],[1,0]]]),[])
 def test_keeps_roads_open_and_industrial_land_separate_from_green_space(self):
  a={'lon':103.85,'lat':1.28};b={'lon':103.8501,'lat':1.28};c={'lon':103.8501,'lat':1.2801}
  data={'elements':[{'id':1,'type':'way','tags':{'highway':'footway'},'geometry':[a,b,c]},{'id':2,'type':'way','tags':{'landuse':'industrial'},'geometry':[a,b,c,a]},{'id':3,'type':'way','tags':{'natural':'wood'},'geometry':[a,b,c,a]}]}
  result=process(data,{'bbox':[1.27,103.84,1.29,103.86],'origin':[103.85,1.28]},32648)
  self.assertEqual(result['projection']['epsg'],32648)
  self.assertEqual([f['kind'] for f in result['features']],['road','landuse','green'])
  self.assertNotEqual(result['features'][0]['outer'][0][0],result['features'][0]['outer'][0][-1])
  self.assertAlmostEqual(result['features'][0]['outer'][0][1][0],11.13,delta=.1)
if __name__=='__main__':unittest.main()

class NewMapProjectionTests(unittest.TestCase):
 def test_each_new_region_uses_the_correct_hemisphere_and_world_axes(self):
  import json
  from pathlib import Path
  config=json.loads(Path(__file__).with_name('city_regions.json').read_text())
  expected={'kigali':32736,'musanze':32735,'kinigi':32735,'tiksi_town':32652,'tiksi_station':32652,'tiksi_tundra':32652}
  for country in ['rwanda','russia']:
   for name,region in config[country]['zones'].items():
    lon,lat=region['origin'];epsg=region.get('epsg',config[country]['epsg'])
    self.assertEqual(epsg,expected[name])
    geom=[{'lon':lon,'lat':lat},{'lon':lon+.0001,'lat':lat},{'lon':lon,'lat':lat+.0001}]
    result=process({'elements':[{'id':1,'type':'way','tags':{'highway':'footway'},'geometry':geom}]},region,epsg)
    points=result['features'][0]['outer'][0]
    self.assertAlmostEqual(points[0][0],0,places=3);self.assertAlmostEqual(points[0][1],0,places=3)
    self.assertGreater(points[1][0],0);self.assertLess(points[2][1],0)
