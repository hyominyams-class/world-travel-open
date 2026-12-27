import unittest

from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

from prepare_new_map_buildings import model_part, vertical


class BuildingInputsTest(unittest.TestCase):
    def test_courtyard_is_open_in_roof_and_collision_triangles(self):
        courtyard = [(2,2),(2,4),(4,4),(4,2)]
        polygon = Polygon([(0,0),(8,0),(8,6),(5,6),(5,8),(0,8)], [courtyard])
        result = model_part(polygon)
        solid = unary_union([Polygon(t) for t in result['roofTriangles']])
        self.assertTrue(solid.equals(polygon))
        self.assertFalse(solid.covers(Point(3,3)))

    def test_tagged_height_and_level_count_are_independent_inputs(self):
        result = vertical({'tags':{'building:levels':'5','height':'17'},'heightSource':'tag-height','heightM':17})
        self.assertEqual(result,(17,5,'osm:height','osm:building:levels'))

    def test_unsourced_default_height_does_not_become_three_floors(self):
        result = vertical({'tags':{},'heightSource':'type-default','heightM':10})
        self.assertEqual(result,(3.3,1,'estimated:single-storey','estimated:single-storey'))


if __name__ == '__main__':
    unittest.main()
