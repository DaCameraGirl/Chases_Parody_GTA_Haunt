"""Build original, compact GLB models for one hero car and carnival clown."""
import bpy
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def reset():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)


def material(name, color, metallic=0, roughness=.5, emission=None):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Metallic'].default_value = metallic
    p.inputs['Roughness'].default_value = roughness
    if emission:
        p.inputs['Emission Color'].default_value = (*emission, 1)
        p.inputs['Emission Strength'].default_value = 1.5
    return m


def cube(name, loc, scale, mat, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.dimensions = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = o.modifiers.new('Rounded metal edges', 'BEVEL')
        mod.width = bevel
        mod.segments = 2
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=mod.name)
        o.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL')
    o.data.materials.append(mat)
    return o


def uvball(name, loc, scale, mat, segments=16, rings=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = scale
    o.data.materials.append(mat)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def cylinder(name, loc, radius, depth, mat, vertices=16, rotation=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc, rotation=rotation or (0, 0, 0))
    o = bpy.context.object
    o.name = name
    o.data.materials.append(mat)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def export(name):
    bpy.ops.export_scene.gltf(filepath=str(ROOT / 'assets' / name), export_format='GLB', export_apply=True, export_yup=False)


def merge_static_by_material(keep_parent=False):
    """Batch same-material pieces while retaining clown pose pivots."""
    groups = {}
    for obj in list(bpy.data.objects):
        if obj.type == 'MESH' and obj.data.materials:
            key = (obj.parent.name if obj.parent else '', obj.data.materials[0].name) if keep_parent else obj.data.materials[0].name
            groups.setdefault(key, []).append(obj)
    for name, objects in groups.items():
        if len(objects) < 2:
            continue
        bpy.ops.object.select_all(action='DESELECT')
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        bpy.ops.object.join()
        objects[0].name = name[1] if isinstance(name, tuple) else name


reset()
paint = material('Midnight cherry metallic', (.17, .018, .055), .8, .19)
trim = material('Black chrome', (.035, .042, .058), .75, .22)
glass = material('Tinted glass', (.045, .11, .16), .38, .13)
rubber = material('Tire rubber', (.016, .018, .023), 0, .85)
alloy = material('Brushed wheel alloy', (.38, .43, .5), .85, .24)
light = material('Headlamp white', (.68, .87, 1), .1, .16, (.45, .75, 1))
tail = material('Brake red', (.64, .01, .025), .1, .2, (.9, .015, .02))
seat = material('Burgundy leather', (.12, .032, .045), .05, .7)
cube('sculpted lower body', (0, .61, 0), (3.05, .63, 1.72), paint, .18)
cube('long hood', (.82, .99, 0), (1.25, .18, 1.62), paint, .09)
cube('rear deck', (-1.18, .99, 0), (.55, .22, 1.62), paint, .08)
cube('passenger cabin', (-.24, 1.23, 0), (1.32, .64, 1.36), glass, .16)
cube('roof panel', (-.3, 1.56, 0), (1.13, .12, 1.3), paint, .06)
for side in (-1, 1):
    cube('sculpted side skirt', (0, .31, side*.81), (2.4, .13, .14), trim, .04)
    cube('door seam', (-.27, .78, side*.872), (.018, .43, .012), trim)
    cube('side mirror', (.25, 1.26, side*.91), (.29, .15, .24), paint, .06)
    cube('door handle', (-.38, 1.03, side*.878), (.2, .035, .025), alloy, .01)
    for x in (-1.02, 1.02):
        cylinder('performance tire', (x, .38, side*.85), .37, .19, rubber, 24, (math.pi/2, 0, 0))
        cylinder('alloy rim', (x, .38, side*.957), .24, .02, alloy, 20, (math.pi/2, 0, 0))
        cylinder('hub', (x, .38, side*.975), .055, .025, trim, 12, (math.pi/2, 0, 0))
        for i in range(5):
            a = i*math.tau/5
            o = cube('spoke', (x+math.cos(a)*.12, .38+math.sin(a)*.12, side*.971), (.19, .044, .028), alloy, .008)
            o.rotation_euler[1] = -a
    cube('LED headlamp', (1.54, .86, side*.53), (.035, .14, .38), light, .025)
    cube('rear brake cluster', (-1.54, .83, side*.55), (.035, .19, .33), tail, .025)
    cube('bucket seat', (-.47, 1.15, side*.35), (.52, .52, .43), seat, .09)
cube('front grille', (1.555, .56, 0), (.025, .31, .93), trim, .015)
for z in (-.25, 0, .25):
    cube('grille blade', (1.574, .58, z), (.012, .17, .04), alloy, .01)
cube('rear diffuser', (-1.55, .42, 0), (.05, .2, 1.29), trim, .025)
cube('rear spoiler', (-1.26, 1.13, 0), (.3, .07, 1.42), trim, .035)
for z in (-.45, .45):
    cylinder('exhaust tip', (-1.58, .37, z), .075, .15, alloy, 12, (0, math.pi/2, 0))
merge_static_by_material()
export('after-dark-muscle-car.glb')

reset()
fabric = material('Weathered plum velvet', (.15, .037, .19), .02, .85)
stripe = material('Crimson satin trim', (.44, .014, .035), .12, .45)
skin = material('Chalk makeup', (.72, .67, .63), 0, .7)
dark = material('Eye socket black', (.016, .009, .024), 0, .8)
red = material('Clown red', (.65, .012, .025), .07, .44)
hair = material('Dyed violet curls', (.17, .014, .23), 0, .9)
teeth = material('Yellowed teeth', (.75, .69, .5), 0, .55)
metal = material('Steel buckle', (.48, .46, .51), .8, .3)

# Named anchors keep the existing idle, pursuit and attack pose code functional.
torso = uvball('tailored torso', (0, 1.31, 0), (.42, .64, .27), fabric, 20, 12)
cube('waistcoat panel', (0, 1.36, .247), (.57, .79, .055), stripe, .04)
for side in (-1, 1):
    arm = uvball('left-arm' if side < 0 else 'right-arm', (side*.52, 1.37, 0), (.18, .48, .19), fabric)
    uvball('lace cuff', (side*.56, .96, .02), (.2, .11, .2), skin)
    uvball('glove', (side*.57, .8, .04), (.14, .18, .13), dark)
    uvball('left-leg' if side < 0 else 'right-leg', (side*.21, .55, 0), (.22, .53, .22), fabric)
    uvball('oversized shoe', (side*.23, .13, .18), (.28, .15, .4), red)
    uvball('ruffle', (side*.2, 1.85, 0), (.19, .13, .23), skin)
    cube('striped suspender', (side*.21, 1.36, .272), (.08, .75, .026), red, .01)
    uvball('eye socket', (side*.13, 2.14, .252), (.095, .11, .035), dark)
    uvball('glowing iris', (side*.13, 2.13, .283), (.023, .035, .012), red)
    for i in range(3):
        uvball('curly hair', (side*(.16+i*.095), 2.35+i*.045, -.015), (.115, .115, .12), hair, 12, 8)
head = uvball('head', (0, 2.16, 0), (.33, .39, .3), skin, 24, 16)
uvball('brow ridge', (0, 2.28, .261), (.27, .065, .065), skin)
uvball('red nose', (0, 2.08, .32), (.085, .088, .09), red)
uvball('jaw', (0, 1.96, .08), (.26, .13, .23), skin)
cube('knife grin', (0, 1.98, .286), (.37, .035, .018), red, .01)
for x in (-.1, 0, .1):
    cube('crooked tooth', (x, 1.965, .303), (.065, .04, .014), teeth, .006)
for i in range(5):
    uvball('hair tuft', ((i-2)*.1, 2.49+(.04 if i%2 else 0), -.01), (.13, .12, .13), hair, 12, 8)
for y in (1.28, 1.53, 1.78):
    uvball('coat button', (0, y, .292), (.045, .045, .02), metal, 10, 6)

# Pivot groups keep hands, shoes and facial features attached during the
# existing procedural walk, idle and attack animation in index.html.
pivots = {
    'head': (0, 1.87, 0),
    'left-arm': (-.43, 1.69, 0), 'right-arm': (.43, 1.69, 0),
    'left-leg': (-.2, .9, 0), 'right-leg': (.2, .9, 0),
}
anchors = {}
for name, location in pivots.items():
    empty = bpy.data.objects.new(name + '-pivot', None)
    bpy.context.collection.objects.link(empty)
    empty.location = location
    anchors[name] = empty
bpy.context.view_layer.update()
for obj in list(bpy.data.objects):
    if obj.type != 'MESH':
        continue
    group = None
    if obj.name in pivots:
        group = obj.name
        obj.name += '-geometry'
    elif obj.location.y > 1.9:
        group = 'head'
    elif obj.name.startswith(('lace cuff', 'glove')):
        group = 'left-arm' if obj.location.x < 0 else 'right-arm'
    elif obj.name.startswith('oversized shoe'):
        group = 'left-leg' if obj.location.x < 0 else 'right-leg'
    if group:
        original_world = obj.matrix_world.copy()
        obj.parent = anchors[group]
        obj.matrix_world = original_world
for name, anchor in anchors.items():
    anchor.name = name
merge_static_by_material(keep_parent=True)
export('after-dark-carnival-clown.glb')
