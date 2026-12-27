#!/usr/bin/env python3
"""Local 2D walkability audit for authored journey metadata; no assets are changed."""
from __future__ import annotations
import json, math
from collections import deque
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
INPUT=ROOT/'public/assets/journey'; OUTPUT=ROOT/'reports/JOURNEY_REACHABILITY.json'
CELL=.5; PLAYER_RADIUS=.38

def rect_blocks(x,z,r):
    return abs(x-r['x']) <= r['width']/2+PLAYER_RADIUS and abs(z-r['z']) <= r['depth']/2+PLAYER_RADIUS
def point_in_poly(x,z,ring):
    inside=False
    for i,(ax,az) in enumerate(ring):
        bx,bz=ring[(i+1)%len(ring)]
        if (az>z)!=(bz>z) and x < (bx-ax)*(z-az)/(bz-az)+ax: inside=not inside
    return inside
def seg_dist(x,z,a,b):
    ax,az=a; bx,bz=b; dx=bx-ax; dz=bz-az
    if dx==0 and dz==0:return math.hypot(x-ax,z-az)
    t=max(0,min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)))
    return math.hypot(x-(ax+t*dx),z-(az+t*dz))
def poly_blocks(x,z,poly):
    ring=poly['ring']
    return point_in_poly(x,z,ring) or any(seg_dist(x,z,ring[i],ring[(i+1)%len(ring)])<=PLAYER_RADIUS for i in range(len(ring)))

def audit(name,data):
    b=data['walkBounds']; minx,maxx,minz,maxz=b['minX'],b['maxX'],b['minZ'],b['maxZ']
    nx=round((maxx-minx)/CELL)+1; nz=round((maxz-minz)/CELL)+1
    blocked=bytearray(nx*nz)
    def pos(ix,iz):return minx+ix*CELL,minz+iz*CELL
    # Fill only rect bounds, then evaluate polygon collision locally. This follows the metadata's
    # rectangular colliders and keeps the conservative player-radius clearance.
    for r in data.get('colliders',[]):
        ix0=max(0,math.floor((r['x']-r['width']/2-PLAYER_RADIUS-minx)/CELL)); ix1=min(nx-1,math.ceil((r['x']+r['width']/2+PLAYER_RADIUS-minx)/CELL))
        iz0=max(0,math.floor((r['z']-r['depth']/2-PLAYER_RADIUS-minz)/CELL)); iz1=min(nz-1,math.ceil((r['z']+r['depth']/2+PLAYER_RADIUS-minz)/CELL))
        for iz in range(iz0,iz1+1):
            off=iz*nx
            for ix in range(ix0,ix1+1):
                x,z=pos(ix,iz)
                if rect_blocks(x,z,r):blocked[off+ix]=1
    for poly in data.get('collisionPolygons',[]):
        xs=[p[0] for p in poly['ring']]; zs=[p[1] for p in poly['ring']]
        for iz in range(max(0,math.floor((min(zs)-PLAYER_RADIUS-minz)/CELL)),min(nz-1,math.ceil((max(zs)+PLAYER_RADIUS-minz)/CELL))+1):
            off=iz*nx
            for ix in range(max(0,math.floor((min(xs)-PLAYER_RADIUS-minx)/CELL)),min(nx-1,math.ceil((max(xs)+PLAYER_RADIUS-minx)/CELL))+1):
                x,z=pos(ix,iz)
                if poly_blocks(x,z,poly):blocked[off+ix]=1
    def nearest_free(x,z,limit=3):
        startx=round((x-minx)/CELL);startz=round((z-minz)/CELL);best=None
        n=math.ceil(limit/CELL)
        for iz in range(max(0,startz-n),min(nz,startz+n+1)):
            for ix in range(max(0,startx-n),min(nx,startx+n+1)):
                if not blocked[iz*nx+ix]:
                    px,pz=pos(ix,iz);d=math.hypot(px-x,pz-z)
                    if d<=limit and (best is None or d<best[0]):best=(d,ix,iz)
        return best
    start=data['spawn']; seed=nearest_free(start[0],start[2])
    seen=bytearray(nx*nz); reachable=[]
    if seed:
        q=deque([(seed[1],seed[2])]);seen[seed[2]*nx+seed[1]]=1
        while q:
            ix,iz=q.popleft();reachable.append((ix,iz))
            for dx,dz in ((1,0),(-1,0),(0,1),(0,-1)):
                jx,jz=ix+dx,iz+dz
                if 0<=jx<nx and 0<=jz<nz and not blocked[jz*nx+jx] and not seen[jz*nx+jx]:seen[jz*nx+jx]=1;q.append((jx,jz))
    def assess(item,kind,radius=0):
        x,z=item['position'][0],item['position'][2]
        in_bounds=minx<=x<=maxx and minz<=z<=maxz
        direct=bool(in_bounds and not blocked[min(nz-1,max(0,round((z-minz)/CELL)))*nx+min(nx-1,max(0,round((x-minx)/CELL)))])
        # Interaction succeeds from any reachable player center inside its radius. A small
        # half-cell allowance documents grid resolution rather than treating it as geometry.
        threshold=radius+CELL*.71
        closest=None
        for ix,iz in reachable:
            px,pz=pos(ix,iz);d=math.hypot(px-x,pz-z)
            if closest is None or d<closest:closest=d
        reachable_radius=closest is not None and closest<=threshold
        return {'id':item.get('id',kind),'kind':kind,'positionXZ':[x,z],'radiusM':radius,'inWalkBounds':in_bounds,'directPointWalkable':direct,'nearestReachableM':round(closest,3) if closest is not None else None,'reachableByRadius':reachable_radius,'status':'pass' if reachable_radius else 'fail'}
    results=[]
    results.append(assess({'id':'default-spawn','position':start},'spawn'))
    for sid,s in data.get('spawns',{}).items():results.append(assess({'id':sid,'position':s['position']},'spawn'))
    for v in data.get('viewpoints',[]):results.append(assess(v,'viewpoint'))
    for it in data.get('interactions',[]):results.append(assess(it,'interaction',it.get('radius',0)))
    return {'zone':name,'gridCellM':CELL,'playerRadiusM':PLAYER_RADIUS,'walkBounds':b,'defaultSpawnSeedDistanceM':round(seed[0],3) if seed else None,'reachableGridCells':len(reachable),'checks':results,'failures':[x for x in results if x['status']=='fail']}

def main():
    zones=[]
    for name in ('cityhall','myeongdong','namsan','cafe'):
        zones.append(audit(name,json.loads((INPUT/f'{name}.json').read_text())))
    report={'schemaVersion':1,'method':'2D 0.5m grid flood-fill from each zone default spawn; rectangle and polygon collision shapes are expanded by player radius 0.38m. Interaction and portal centers may be blocked: they pass when a reachable player-center grid sample is within interaction radius plus one half-cell diagonal tolerance. This validates metadata accessibility only, not terrain height, meshes, navmesh, dynamic objects, or camera clearance.','zones':zones,'failureCount':sum(len(x['failures']) for x in zones)}
    OUTPUT.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print('failures',report['failureCount'])
    for z in zones:
        for f in z['failures']:print(z['zone'],f['id'],f['positionXZ'])
if __name__=='__main__':main()
