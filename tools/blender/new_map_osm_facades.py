"""Build street facades on the selected OSM polygon boundary."""
import math

from mathutils import Vector


def build_osm_building(b, prefix, building, ground, palette, warm, winter, rural):
    height = building['heightM']
    levels = building['levels']
    records = []
    key = building['id']
    variant = int(key.split('-')[-1])
    wall = palette['walls'][variant % len(palette['walls'])]
    for part in building['parts']:
        outline = part['outer']
        samples = [ground(x,z) for x,z in outline]
        if any(y is None for y in samples):
            return None
        records.append((part, min(samples)-.22, max(samples)))
    materials = {}
    def collect(label, vertices, faces, material):
        points, polygons = materials.setdefault(material, ([], []))
        offset = len(points)
        points.extend(vertices)
        polygons.extend(tuple(offset+i for i in face) for face in faces)

    for part, foundation, base in records:
        outline = part['outer']
        # A rectangular rural footprint can support a simple gable without changing its eaves footprint.
        ends = [math.dist(outline[i], outline[(i+1)%4]) for i in range(4)] if len(outline)==4 else []
        rectangular = ends and all(
            abs((Vector(outline[i])-Vector(outline[i-1])).normalized().dot(
                (Vector(outline[(i+1)%4])-Vector(outline[i])).normalized())) < .17 for i in range(4))
        gable = rural and rectangular and not part['holes']
        ridge = min(1.25, height*.22) if gable else 0
        eaves = base+height-ridge
        storey = (eaves-base)/levels
        for ring in [outline, *part['holes']]:
            for i,(x,z) in enumerate(ring):
                ex,ez = ring[(i+1)%len(ring)]
                dx,dz = ex-x,ez-z
                edge = math.hypot(dx,dz)
                if edge < .001:
                    continue
                nx,nz = dz/edge,-dx/edge
                def face(label, start, end, low, top, depth, mat):
                    p = [(x+dx*t+nx*depth,y,z+dz*t+nz*depth) for t,y in [(start,low),(end,low),(end,top),(start,top)]]
                    collect(label,p,[(0,1,2,3)],mat)

                face('foundation',0,1,foundation,base,0,palette['stone'])
                face('wall',0,1,base,eaves,0,wall)
                if not building['near'] and (edge < 6 or i%2):
                    continue
                bays = min(14,max(1,int(edge/(3.8 if variant%3==0 else 2.85))))
                if edge < 1.8:
                    continue
                for floor in range(levels):
                    low = base + floor*storey
                    if floor and (variant%3==0 or winter):
                        face('slab edge',0,1,low,min(low+.075,eaves),.035,palette['stone'])
                    for bay in range(bays):
                        center=(bay+.5)/bays
                        door = floor==0 and bay==0 and ring is outline and i==variant%len(outline)
                        width=min(edge/bays*.68,1.8 if variant%3==1 else 1.25)
                        frame_low=low+storey*(.035 if door else .27)
                        frame_top=low+storey*(.79 if door else .78)
                        a,c=center-width/(2*edge),center+width/(2*edge)
                        face('jamb',a,c,frame_low,frame_top,.037,palette['trim'])
                        glass=palette['wood'] if door else warm if winter and (variant+i+bay+floor)%5<2 else palette['glass']
                        inset=min(.07,(c-a)*edge*.15)/edge
                        lip=min(.08,storey*.04)
                        face('door' if door else 'window',a+inset,c-inset,frame_low+lip,frame_top-lip,.055,glass)
                        if building['near'] and not door and (variant+bay)%3==0:
                            face('mullion',center-.026/edge,center+.026/edge,frame_low,frame_top,.067,palette['trim'])
                        if not door and building['near']:
                            face('sill',a,c,frame_low,min(frame_low+.06,eaves),.095,palette['stone'])
        if gable:
            corner=0 if ends[0]<ends[1] else 1
            a,c,d,e = [outline[(corner+i)%4] for i in range(4)]
            def point(p,y): return (p[0],y,p[1])
            m=((a[0]+c[0])/2,(a[1]+c[1])/2)
            n=((d[0]+e[0])/2,(d[1]+e[1])/2)
            high=base+height
            vertices=[point(p,eaves) for p in [a,c,d,e]]+[point(m,high),point(n,high)]
            collect('gabled roof',vertices,[(3,5,4,0),(5,2,1,4)],palette['roof'])
            collect('gable end',vertices,[(0,1,4),(2,3,5)],wall)
        else:
            vertices = []
            faces = []
            for triangle in part['roofTriangles']:
                a, c, d = triangle
                signed_area = (c[0]-a[0])*(d[1]-a[1])-(c[1]-a[1])*(d[0]-a[0])
                offset = len(vertices)
                vertices.extend((x,base+height,z) for x,z in triangle)
                faces.append((offset,offset+2,offset+1) if signed_area>0 else (offset,offset+1,offset+2))
            collect('flat roof',vertices,faces,palette['roof'])
    for material, (vertices, faces) in materials.items():
        b.mesh(prefix+' '+key,vertices,faces,material)
    return True
