import bpy
import json
import sys
from mathutils import Vector

path = sys.argv[sys.argv.index('--') + 1]
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=path)
bpy.context.view_layer.update()
items = []
for obj in bpy.data.objects:
    if obj.type != 'MESH':
        continue
    corners = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
    minimum = [min(c[i] for c in corners) for i in range(3)]
    maximum = [max(c[i] for c in corners) for i in range(3)]
    mats = []
    for slot in obj.material_slots:
        m = slot.material
        if not m:
            continue
        bsdf = m.node_tree.nodes.get('Principled BSDF') if m.use_nodes else None
        mats.append({'name': m.name, 'roughness': bsdf.inputs['Roughness'].default_value if bsdf else None, 'metallic': bsdf.inputs['Metallic'].default_value if bsdf else None})
    items.append({'name': obj.name, 'vertices': len(obj.data.vertices), 'triangles': sum(len(p.vertices) - 2 for p in obj.data.polygons), 'min': minimum, 'max': maximum, 'materials': mats, 'shapeKeys': list(obj.data.shape_keys.key_blocks.keys()) if obj.data.shape_keys else [], 'armature': obj.parent.name if obj.parent and obj.parent.type == 'ARMATURE' else None})
print('BODY_INSPECTION=' + json.dumps(items))
