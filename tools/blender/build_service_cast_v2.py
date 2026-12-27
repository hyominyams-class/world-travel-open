"""Service cast v2: generated bodies, auto-rig, project-authored service clips.

Clips: Idle (loop), Greet, Scan, Serve (counter reactions), Look (looks around while nobody is near),
Nod (thanks when a step finishes or a customer walks up) and Work (role chore while waiting: the clerk
straightens the counter, the barista and the stall-holder wipe it, the truck vendor warms his hands).

Sources (git-ignored, see output/service-cast-v2/ref/prompts.txt for prompts and job ids):
  output/service-cast-v2/rigged/<role>.glb  Tripo H3.1 image-to-3D, rigged by Meshy (24-bone humanoid)
Run:
  blender -b -P tools/blender/build_service_cast_v2.py -- <role|all> [--preview-only | --check-only]
Writes:
  output/service-cast-v2/blend/<role>.blend        editable source with the clips as NLA tracks
  output/service-cast-v2/preview/<role>-*.png      pose sheet for review
  public/assets/travel/characters/<role>-<tier>-<sha12>.glb
  public/assets/travel/characters.json             variants, height, facing and clip names for the role
"""
import bpy, hashlib, json, math, sys
from pathlib import Path
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'output/service-cast-v2'
OUT = ROOT / 'public/assets/travel/characters'
MANIFEST = ROOT / 'public/assets/travel/characters.json'

# heightM and facing match the places the game stands them in (src/travel/ServiceActors.ts).
# serve/scan/rest are wrist targets in game metres from the feet: (ahead, height, out from the middle for
# serve and scan, from the feet for rest). rest is where the free hand waits on the counter while the other
# works. front/top describe the counter in front of them: the hands rise above top before they pass front.
# Measured in the game, and every clip is checked against the game's own triangles (clearance below).
INF = 9.0
CAST = {
    # Checkout top 1.04 m from 0.29 m ahead. The impulse rack stands on it from 0.32 m ahead (bottom
    # shelf 1.07 m) with goods from 0.39 m ahead, so his hands keep to the strip in front of the goods,
    # to his left of the till (middle = +0.20 m).
    'clerk': dict(height=1.75, yaw=math.pi, middle=.20, serve=(.19, 1.16, .15), scan=(.19, 1.15, .08),
                  rest=(.19, 1.15, .34), work='tidy', front=.29, top=1.07, inward=.45),
    # Bar counter top 1.04 m from 0.25 m ahead. The madeleine sits 0.42 m ahead, 0.15 m to her right, and
    # the salt bread 0.10 m to her left, so her hands open either side of them. (The game scene is
    # right-handed: measure sides from the model's own hand bones.) She wipes near the edge, outside the
    # madeleine, with her left hand on the counter edge.
    'barista': dict(height=1.65, yaw=-math.pi / 2, serve=(.26, 1.15, .27), scan=(.22, 1.10, .25),
                    work='wipe', wipe=(.21, 1.10, -.31), rest=(.24, 1.12, .27), front=.25, top=1.04),
    # Truck counter front 0.20 m ahead, top 1.11 m, window ledge out to 0.54 m; the truck side runs down
    # from the ledge. Snowy street: he rubs his hands and blows into them above the ledge.
    'vendor': dict(height=1.62, yaw=math.pi / 2, serve=(.34, 1.25, .15), scan=(.30, 1.22, .07),
                   rest=(.29, 1.22, .17), work='warm', front=.20, top=1.11),
    # Kampong Glam stall, facing the customers (+X): stone top 0.99 m from 0.30 m ahead, and a raised block
    # from 0.46 m ahead up to 1.11 m. Her hands stay short of the block.
    'hawker': dict(height=1.58, yaw=math.pi / 2, serve=(.27, 1.10, .15), scan=(.26, 1.08, .07),
                   work='wipe', wipe=(.24, 1.07, -.18), rest=(.26, 1.08, .20), front=.30, top=.99),
}
# Clips whose hands go up onto the counter, with the share of the clip spent raising them (the same share
# lowers them at the end). The game reads these to lower the hands before another clip takes over.
REACH = {'Scan': .28, 'Serve': .28, 'Work': .14}
# Wrist height above the counter top while the hands come forward or go back.
CLEAR = .09
CLIPS = [('Idle', 120), ('Greet', 66), ('Scan', 54), ('Serve', 78), ('Look', 180), ('Nod', 45), ('Work', 150)]
TIERS = [('high', 16000, 2048), ('standard', 6000, 1024)]
FPS = 30

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
preview_only = '--preview-only' in args
check_only = '--check-only' in args
twist_override = next((float(a.split('=')[1]) for a in args if a.startswith('--twist=')), None)
roles = [r for r in CAST if r in args or 'all' in args]


def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def envelope(t, rise=.28, fall=.28):
    """0 at both ends, 1 in the middle hold."""
    return smooth(0, rise, t) * (1 - smooth(1 - fall, 1, t))


def keyed(t, keys):
    """Ease through (time, value) keys."""
    for (t0, v0), (t1, v1) in zip(keys, keys[1:]):
        if t <= t1:
            return v0 + (v1 - v0) * smooth(t0, t1, t)
    return keys[-1][1]


# Look: left, hold, across to the right, hold, back. Positive turns toward their left.
LOOK_KEYS = [(0, 0), (.13, .85), (.38, .85), (.56, -.80), (.80, -.80), (1, 0)]


def work_goals(p, cfg, t):
    """Wrist targets and head/body attitude for the role's chore."""
    m = cfg.get('middle', 0)
    kind = cfg['work']
    if kind == 'tidy':
        ahead, height = cfg['scan'][:2]
        slide = keyed(t, [(0, 0), (.22, 1), (.48, 1), (.72, 0), (1, 0)])
        right = p.game(ahead + .01 * math.sin(t * math.tau * 2), height, m - .11 + .10 * slide)
        left = p.game(ahead, height + .02 + .015 * math.sin(t * math.tau * 3), m + .14)
        return dict(Left=left, Right=right), dict(bow=.12, look=.30, yaw=.14)
    if kind == 'wipe':
        (ahead, height, out), rest = cfg['wipe'], cfg['rest']
        a = t * math.tau * 2.5
        right = p.game(ahead + .03 * math.sin(a), height, out + .07 * math.cos(a))
        return dict(Left=p.game(*rest), Right=right), dict(bow=.18, look=.30, yaw=-.16 + .05 * math.cos(a))
    # warm: rub the palms, then cup them at the mouth and blow. The hands run on past the wrists, so the
    # wrists stay apart for the fingers to meet in the middle.
    blow = keyed(t, [(0, 0), (.50, 0), (.60, 1), (.78, 1), (.88, 0), (1, 0)])
    rub = .03 * math.sin(t * math.tau * 6) * (1 - blow)
    ahead, height, out = .22 - .03 * blow, 1.24 + .12 * blow, .10 + .02 * blow
    goals = dict(Left=p.game(ahead + rub, height, out), Right=p.game(ahead - rub, height, -out))
    return goals, dict(bow=.05 - .03 * blow, look=.10 - .16 * blow, yaw=0)


def load(role):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(SRC / 'rigged' / (role + '.glb')))
    for o in list(bpy.data.objects):
        if o.type not in ('ARMATURE', 'MESH') or (o.type == 'MESH' and not o.vertex_groups):
            bpy.data.objects.remove(o, do_unlink=True)
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    body = next(o for o in bpy.data.objects if o.type == 'MESH')
    arm.animation_data_clear()
    body.name = role.capitalize()
    # Rigged from output/service-cast-v2/front/<role>.glb, already turned to face -Y (glTF +Z) like the
    # game's earlier service rigs, so forwardYaw keeps the same meaning.
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    mat = body.data.materials[0]
    mat.name = 'Fabric'
    nt = mat.node_tree
    bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    for name in ('Metallic', 'Roughness', 'Normal', 'Specular IOR Level'):
        if name in bs.inputs:
            for link in list(bs.inputs[name].links):
                nt.links.remove(link)
    bs.inputs['Metallic'].default_value = 0
    bs.inputs['Roughness'].default_value = .82
    image = next(n.image for n in nt.nodes if n.type == 'TEX_IMAGE' and n.image)
    image.name = role + '-albedo'
    return arm, body, image


class Poser:
    def __init__(self, arm, body, cfg):
        self.arm = arm
        self.to_arm = arm.matrix_world.to_3x3().normalized().inverted()
        zs = [(body.matrix_world @ v.co).z for v in body.data.vertices]
        self.floor = min(zs)
        # The game scales the whole model to heightM from its bind-pose bounds.
        self.game_scale = cfg['height'] / (max(zs) - self.floor)
        self.reset()
        self.lengths = {side: ((self.head(side + 'ForeArm') - self.head(side + 'Arm')).length,
                               (self.head(side + 'Hand') - self.head(side + 'ForeArm')).length)
                        for side in ('Left', 'Right')}
        # Fingertips in each hand bone's rest space: the far end of the vertices the hand bone carries.
        to_arm = arm.matrix_world.inverted() @ body.matrix_world
        groups = {g.name: g.index for g in body.vertex_groups}
        self.tips = {}
        for side in ('Left', 'Right'):
            bone = arm.data.bones[side + 'Hand']
            gi = groups[side + 'Hand']
            pts = [bone.matrix_local.inverted() @ (to_arm @ v.co) for v in body.data.vertices
                   if any(g.group == gi and g.weight > .5 for g in v.groups)]
            pts.sort(key=lambda q: q.length)
            far = pts[int(len(pts) * .85):]
            self.tips[side] = sum(far, Vector()) / len(far)

    def head(self, name):
        return self.arm.matrix_world @ self.arm.pose.bones[name].head

    def game(self, ahead, height, x):
        """Game metres from the feet (ahead, height, +X = their left) to Blender world."""
        return Vector((x, -ahead, height)) / self.game_scale + Vector((0, 0, self.floor))

    def report(self, point):
        q = (point - Vector((0, 0, self.floor))) * self.game_scale
        return round(-q.y, 3), round(q.z, 3)

    def local(self, point):
        """Blender world to game metres from the feet: (ahead, height, +X = their left)."""
        q = (point - Vector((0, 0, self.floor))) * self.game_scale
        return -q.y, q.z, q.x

    def update(self):
        bpy.context.view_layer.update()

    def reset(self):
        for pb in self.arm.pose.bones:
            pb.rotation_quaternion = Quaternion()
            pb.location = (0, 0, 0)
            pb.scale = (1, 1, 1)
        self.update()

    def _apply(self, pb, q):
        m = pb.matrix.copy()
        loc = m.translation.copy()
        rot = q.to_matrix() @ m.to_3x3()
        pb.matrix = Matrix.Translation(loc) @ rot.to_4x4()
        pb.location = (0, 0, 0)
        self.update()

    def turn(self, name, axis_world, angle):
        pb = self.arm.pose.bones.get(name)
        if pb is None or abs(angle) < 1e-6:
            return
        self.update()
        self._apply(pb, Quaternion((self.to_arm @ Vector(axis_world)).normalized(), angle))

    def flatten(self, side, amount, tilt=-.18, inward=0.0):
        """Turn the hand at the wrist so the fingers run level and forward along the forearm, a little
        down, instead of drooping into the counter."""
        if amount <= 0:
            return
        pb = self.arm.pose.bones[side + 'Hand']
        self.update()
        cur = (pb.matrix @ self.tips[side] - pb.head).normalized()
        fore = self.arm.matrix_world.to_3x3() @ (pb.head - self.arm.pose.bones[side + 'ForeArm'].head)
        level = Vector((fore.x, fore.y, 0))
        level = level.normalized() if level.length > 1e-4 else Vector((0, -1, 0))
        # Toward the middle of the body (+X is their left, so the left hand turns toward -X).
        level = Quaternion((0, 0, 1), -inward if side == 'Left' else inward) @ level
        target = (self.to_arm @ (level + Vector((0, 0, tilt))).normalized()).normalized()
        self._apply(pb, Quaternion().slerp(cur.rotation_difference(target), amount))

    def direction(self, name):
        # Imported bone axes do not run along the limb, so measure joint to joint.
        bones = self.arm.pose.bones
        return (bones[CHILD[name]].head - bones[name].head).normalized()

    def aim(self, name, world_dir, twist=0.0):
        """Point a limb bone along a world direction, then roll it about its own length."""
        pb = self.arm.pose.bones.get(name)
        if pb is None:
            return
        self.update()
        target = (self.to_arm @ Vector(world_dir)).normalized()
        self._apply(pb, self.direction(name).rotation_difference(target))
        if twist:
            self._apply(pb, Quaternion(self.direction(name), twist))


CHILD = {'LeftArm': 'LeftForeArm', 'LeftForeArm': 'LeftHand', 'RightArm': 'RightForeArm', 'RightForeArm': 'RightHand'}


def reach(shoulder, target, upper, lower, pole):
    """Two-bone reach: elbow and wrist positions for a wrist target, elbow bent toward the pole."""
    span = target - shoulder
    d = min(span.length, (upper + lower) * .995)
    u = span.normalized()
    cos_a = max(-1.0, min(1.0, (upper * upper + d * d - lower * lower) / (2 * upper * d)))
    v = (pole - u * pole.dot(u)).normalized()
    elbow = shoulder + (u * cos_a + v * math.sqrt(1 - cos_a * cos_a)) * upper
    return elbow, shoulder + u * d


# World space with the character facing -Y: +X is their left. Relaxed hang beside the body.
HANG_UPPER, HANG_FORE = Vector((.10, -.04, -1)).normalized(), Vector((.05, -.30, -1)).normalized()


def lift_path(p, cfg, start, goal, w):
    """Wrist target at progress w from the hang (0) to the goal (1). The wrist rises near the body until it
    clears the counter top, then comes forward, so the fingers never sweep through the counter; lowering
    runs the same path back."""
    (a0, h0, x0), (a1, h1, x1) = p.local(start), p.local(goal)
    lift = max(h1, cfg['top'] + CLEAR)
    ahead = a0 + (a1 - a0) * smooth(.40, 1, w)
    height = h0 + (lift - h0) * smooth(0, .6, w) + (h1 - lift) * smooth(.6, 1, w)
    return p.game(ahead, height, x0 + (x1 - x0) * smooth(0, .8, w))


def arm_pose(p, side, goal, w, twist, cfg, log=None, flat=True):
    s = 1 if side == 'Left' else -1
    shoulder = p.head(side + 'Arm')
    upper, lower = p.lengths[side]
    flip = Vector((s, 1, 1))
    elbow = shoulder + HANG_UPPER * flip * upper
    wrist = elbow + HANG_FORE * flip * lower
    if goal is not None and w > 0:
        target = goal if w >= 1 else lift_path(p, cfg, wrist, goal, w)
        e, h = reach(shoulder, target, upper, lower, Vector((s * .8, .3, -.55)))
        # Ease out of the relaxed hang over the first part of the path.
        k = smooth(0, .3, w)
        elbow, wrist = elbow.lerp(e, k), wrist.lerp(h, k)
    p.aim(side + 'Arm', elbow - shoulder, s * twist)
    p.aim(side + 'ForeArm', wrist - p.head(side + 'ForeArm'))
    # On the counter the hand lies level with the fingers forward; hanging it keeps its rest angle.
    if goal is not None and w > 0 and flat:
        p.flatten(side, smooth(.3, 1, w), inward=cfg.get('inward', 0.0))
    if log is not None:
        log[side] = dict(elbow=p.report(p.head(side + 'ForeArm')), wrist=p.report(p.head(side + 'Hand')))


def pose(p, kind, t, cfg, log=None):
    p.reset()
    breath = math.sin(t * math.tau)
    w = envelope(t, REACH[kind], REACH[kind]) if kind in REACH else envelope(t)
    goals, yaw, sway = {}, 0.0, 0.0
    bow = {'Greet': .30, 'Scan': .10, 'Serve': .16, 'Nod': .07}.get(kind, 0) * w
    look = {'Greet': .10, 'Scan': .32, 'Serve': .14}.get(kind, 0) * w
    if kind == 'Idle':
        sway = .035 * breath
    if kind == 'Look':
        yaw = keyed(t, LOOK_KEYS)
        look = -.05 * abs(yaw)
        # Breathing over 6 s: two cycles.
        breath = math.sin(t * math.tau * 1.5)
    if kind == 'Nod':
        look = .26 * envelope(t, .30, .45)
    if kind == 'Work':
        goals, attitude = work_goals(p, cfg, t)
        bow, look, yaw = attitude['bow'] * w, attitude['look'] * w, attitude['yaw'] * w
        breath = math.sin(t * math.tau * 1.25)
    p.turn('Spine02', (1, 0, 0), bow * .30 + .006 * breath)
    p.turn('Spine01', (1, 0, 0), bow * .35)
    p.turn('Spine', (1, 0, 0), bow * .35 + .010 * breath)
    # Turns about the vertical, shared down the chain so the chest follows the head a little.
    p.turn('Spine', (0, 0, 1), yaw * .20)
    p.turn('neck', (0, 0, 1), yaw * .35)
    p.turn('Head', (0, 0, 1), yaw * .45 + sway)
    p.turn('neck', (1, 0, 0), look * .4)
    p.turn('Head', (1, 0, 0), look * .6)
    twist = cfg.get('twist', 1.2) if twist_override is None else twist_override
    for side in ('Left', 'Right'):
        s = 1 if side == 'Left' else -1
        goal = goals.get(side)
        if kind == 'Serve':
            ahead, height, out = cfg['serve']
            goal = p.game(ahead, height, cfg.get('middle', 0) + s * out)
        if kind == 'Scan':
            # The right hand works the counter just right of the middle, sweeping a little; the left rests
            # on the counter, so both hands come up and go down the same way.
            ahead, height, out = cfg['scan']
            goal = (p.game(ahead, height, cfg.get('middle', 0) - out + .05 * math.sin(t * math.tau * 1.5))
                    if side == 'Right' else p.game(*cfg['rest']))
        # The truck vendor's hands go to his mouth to warm them, so they keep their own angle there.
        arm_pose(p, side, goal, w, twist, cfg, log, flat=not (kind == 'Work' and cfg['work'] == 'warm'))


def build_clips(arm, p, cfg):
    arm.animation_data_create()
    tracks = []
    for name, duration in CLIPS:
        action = bpy.data.actions.new(name)
        arm.animation_data.action = action
        for f in range(0, duration + 1, 3):
            pose(p, name, f / duration, cfg)
            for pb in arm.pose.bones:
                pb.keyframe_insert('rotation_quaternion', frame=f, group=pb.name)
        track = arm.animation_data.nla_tracks.new()
        track.name = name
        track.strips.new(name, 0, action)
        track.mute = True
        tracks.append(track)
    arm.animation_data.action = None
    return tracks


def counter_tree(role, p):
    """The game's static triangles within 1.1 m of the staff member, exported from the running game by
    output/service-cast-v2/review/tools (lib.js buildTris) to output/service-cast-v2/counters/<role>.json as
    (ahead, height above the actor root, left) per corner plus a mesh index."""
    path = SRC / 'counters' / f'{role}.json'
    if not path.exists():
        return None, []
    data = json.loads(path.read_text())
    tris, names = data['tris'], data['names']
    # The game root sits floor * scale below the feet (it is placed by the bind-pose bounds).
    lift = p.floor * p.game_scale
    verts, polys, owner = [], [], []
    for k in range(0, len(tris), 10):
        i = len(verts)
        for j in range(3):
            ahead, height, left = tris[k + 3 * j:k + 3 * j + 3]
            verts.append(p.game(ahead, height - lift, left))
        polys.append((i, i + 1, i + 2))
        owner.append(names[int(tris[k + 9])])
    return BVHTree.FromPolygons(verts, polys, all_triangles=True), owner


def clearance(role, arm, body, p, cfg):
    """Every keyed frame of every clip: a ray from the shoulder to each deformed arm and hand vertex; a game
    triangle across it means that part went through the counter (the review's method). Returns the deepest
    pass per clip in metres, 0 when clear."""
    tree, owner = counter_tree(role, p)
    if tree is None:
        print('CLEARANCE', role, 'no counter export', flush=True)
        return {}
    groups = {g.index: g.name for g in body.vertex_groups}
    limb = []
    for v in body.data.vertices:
        if v.groups:
            name = groups.get(max(v.groups, key=lambda g: g.weight).group, '')
            if name.endswith(('Hand', 'ForeArm', 'Arm')) and name.startswith(('Left', 'Right')):
                limb.append((v.index, name.startswith('Left') and 'LeftArm' or 'RightArm',
                             'hand' if name.endswith('Hand') else 'arm'))
    out = {}
    for name, duration in CLIPS:
        worst = dict(depth=0.0)
        for f in range(0, duration + 1, 3):
            pose(p, name, f / duration, cfg)
            deps = bpy.context.evaluated_depsgraph_get()
            ev = body.evaluated_get(deps)
            mesh = ev.to_mesh()
            mw = body.matrix_world
            origin = {side: p.head(side) for side in ('LeftArm', 'RightArm')}
            for i, side, part in limb:
                o = origin[side]
                d = mw @ mesh.vertices[i].co - o
                length = d.length
                hit = tree.ray_cast(o, d.normalized(), length)
                # Only what the customer side can see: crossings at or past the counter front. Behind it the
                # body already overlaps the truck and the cafe machines where it stands.
                if hit[0] is not None and hit[3] > 1e-4 and p.local(hit[0])[0] >= cfg['front'] - .02:
                    depth = (length - hit[3]) * p.game_scale
                    if depth > worst['depth']:
                        worst = dict(depth=round(depth, 3), frame=f, part=side[:-3] + ' ' + part, mesh=owner[hit[2]],
                                     at=[round(c, 3) for c in p.local(mw @ mesh.vertices[i].co)])
            ev.to_mesh_clear()
        out[name] = worst
    p.reset()
    print('CLEARANCE', role, json.dumps(out), flush=True)
    return out


SHOTS = [('Idle', 0), ('Greet', .5), ('Scan', .5), ('Serve', .5), ('Look', .25), ('Look', .68), ('Nod', .45),
         ('Work', .30), ('Work', .69)]


def preview(role, arm, p, cfg):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'
    sc.display.shading.color_type = 'TEXTURE'
    sc.render.resolution_x, sc.render.resolution_y = 420, 620
    cam = bpy.data.cameras.new('Preview')
    cam.type = 'ORTHO'
    cam.ortho_scale = cfg['height'] * 1.12
    co = bpy.data.objects.new('Preview', cam)
    sc.collection.objects.link(co)
    sc.camera = co
    out = SRC / 'preview'
    out.mkdir(parents=True, exist_ok=True)
    shots = []
    for kind, t in SHOTS:
        log = {}
        pose(p, kind, t, cfg, log)
        print('REACH', role, kind, json.dumps(log), flush=True)
        for view, d in [('front', Vector((0, -1, 0))), ('side', Vector((1, -.15, 0)).normalized())]:
            co.location = Vector((0, 0, cfg['height'] * .5)) + d * 6
            co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
            path = out / f'{role}-{kind.lower()}{"" if t in (0, .5) else "-" + str(round(t * 100))}-{view}.png'
            sc.render.filepath = str(path)
            bpy.ops.render.render(write_still=True)
            shots.append(path)
    p.reset()
    return shots


def sha12(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()[:12]


def export(role, arm, body, image, tracks, cfg):
    sc = bpy.context.scene
    sc.render.fps = FPS
    deps = bpy.context.evaluated_depsgraph_get()
    raw = sum(len(poly.vertices) - 2 for poly in body.data.polygons)
    report, files = {}, {}
    source_pixels = image.size[0]
    for tier, budget, res in TIERS:
        cp = body.copy()
        cp.data = body.data.copy()
        sc.collection.objects.link(cp)
        dec = cp.modifiers.new('Delivery LOD', 'DECIMATE')
        dec.ratio = min(1.0, budget * .985 / raw)
        dec.use_collapse_triangulate = True
        # Reduce before skinning so the armature deforms the delivery mesh.
        cp.modifiers.move(cp.modifiers.find(dec.name), 0)
        img = image.copy()
        img.scale(res, res)
        mat = cp.data.materials[0].copy()
        cp.data.materials[0] = mat
        next(n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE').image = img
        bpy.ops.object.select_all(action='DESELECT')
        arm.select_set(True)
        cp.select_set(True)
        body.hide_set(True)
        body.hide_render = True
        tmp = OUT / f'{role}-{tier}.tmp.glb'
        bpy.ops.export_scene.gltf(
            filepath=str(tmp), export_format='GLB', use_selection=True, export_yup=True,
            export_skins=True, export_animations=True, export_animation_mode='NLA_TRACKS',
            export_force_sampling=False, export_frame_step=1, export_apply=True,
            export_lights=False, export_cameras=False, export_image_format='JPEG',
            export_jpeg_quality=84, export_materials='EXPORT', export_morph=False,
            export_optimize_animation_size=True)
        deps = bpy.context.evaluated_depsgraph_get()
        tris = sum(len(poly.vertices) - 2 for poly in cp.evaluated_get(deps).data.polygons)
        final = OUT / f'{role}-{tier}-{sha12(tmp)}.glb'
        tmp.replace(final)
        files[tier] = '/assets/travel/characters/' + final.name
        report[tier] = dict(triangles=tris, budget=budget, texture=res, bytes=final.stat().st_size, file=final.name)
        body.hide_set(False)
        body.hide_render = False
        bpy.data.objects.remove(cp, do_unlink=True)
        bpy.data.images.remove(img)
    report['source'] = dict(triangles=raw, texture=source_pixels, bones=len(arm.data.bones))
    manifest = json.loads(MANIFEST.read_text())
    manifest[role] = dict(variants=files, heightM=cfg['height'], forwardYaw=round(cfg['yaw'], 10),
                          clips=dict(idle='Idle', greet='Greet', scan='Scan', serve='Serve', look='Look', nod='Nod',
                                     work='Work'),
                          reach={k.lower(): v for k, v in REACH.items()})
    MANIFEST.write_text('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v, separators=(",", ":"))}' for k, v in manifest.items()) + '\n}\n')
    return report


reports = {}
for role in roles:
    cfg = CAST[role]
    arm, body, image = load(role)
    p = Poser(arm, body, cfg)
    if check_only:
        clearance(role, arm, body, p, cfg)
        continue
    if preview_only:
        print('PREVIEW', role, [str(s) for s in preview(role, arm, p, cfg)], flush=True)
        continue
    tracks = build_clips(arm, p, cfg)
    p.reset()
    report_clear = clearance(role, arm, body, p, cfg)
    (SRC / 'blend').mkdir(parents=True, exist_ok=True)
    image.pack()
    bpy.ops.wm.save_as_mainfile(filepath=str(SRC / 'blend' / (role + '.blend')))
    reports[role] = export(role, arm, body, image, tracks, cfg)
    reports[role]['clearance'] = report_clear
    print('SERVICE_CAST_V2', role, json.dumps(reports[role]), flush=True)
if reports:
    path = SRC / 'build-report.json'
    old = json.loads(path.read_text()) if path.exists() else {}
    old.update(reports)
    path.write_text(json.dumps(old, indent=2) + '\n')
