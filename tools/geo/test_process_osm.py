import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from process_osm import height, line, ring

class GeometryNormalisationTest(unittest.TestCase):
    open_way = [{'lon':126.0,'lat':37.0},{'lon':126.1,'lat':37.1},{'lon':126.2,'lat':37.2}]
    closed_way = [{'lon':126.0,'lat':37.0},{'lon':126.1,'lat':37.0},{'lon':126.1,'lat':37.1},{'lon':126.0,'lat':37.0}]
    def test_open_road_remains_open(self):
        self.assertEqual(line(self.open_way), [(126.0,37.0),(126.1,37.1),(126.2,37.2)])
    def test_genuine_closed_road_keeps_its_real_closure(self):
        self.assertEqual(line(self.closed_way)[0], line(self.closed_way)[-1])
    def test_polygon_ring_is_closed_separately(self):
        self.assertEqual(ring(self.open_way)[0], ring(self.open_way)[-1])
    def test_height_units_convert_feet_and_reject_unknown_units(self):
        self.assertEqual(height({'height':'30 ft'}), (9.14,'tag-height'))
        with self.assertRaisesRegex(ValueError, 'unsupported OSM height'):
            height({'height':'10 yards'})
    def test_processed_primary_road_matches_raw_endpoints(self):
        root=Path(__file__).resolve().parents[2]
        raw=json.loads((root/'data/raw/geo/seoul/namsan.overpass.json').read_text())
        source=next(x for x in raw['elements'] if x['type']=='way' and x['id']==37930783)
        expected=[[round(p['lon'],7),round(p['lat'],7)] for p in source['geometry']]
        processed=json.loads((root/'data/processed/geo/seoul-buildings.json').read_text())
        namsan=next(x for x in processed['zones'] if x['id']=='namsan')
        actual=next(x for x in namsan['roads'] if x['id']=='osm-way-37930783')['pointsWgs84']
        self.assertEqual(actual,expected)
        self.assertNotEqual(actual[0],actual[-1])

if __name__=='__main__': unittest.main()
