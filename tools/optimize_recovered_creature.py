"""Create a bounded web LOD from an original GLB Factory Blender export.

Run with Blender 5.1+: blender -b --factory-startup --python this_file -- input.glb output.glb
The source is only read. The generated GLB must be visually reviewed before use.
"""
import bpy
import sys
from pathlib import Path


def main():
    arguments = sys.argv[sys.argv.index('--') + 1:]
    source, destination = map(Path, arguments[:2])
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    bpy.ops.import_scene.gltf(filepath=str(source))
    before = sum(len(obj.data.polygons) for obj in bpy.data.objects if obj.type == 'MESH')
    for obj in bpy.data.objects:
        if obj.type != 'MESH' or len(obj.data.polygons) < 500:
            continue
        modifier = obj.modifiers.new('Web LOD decimation', 'DECIMATE')
        modifier.ratio = 0.38
        modifier.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    for image in bpy.data.images:
        if image.size[0] > 512 or image.size[1] > 512:
            factor = min(512 / image.size[0], 512 / image.size[1])
            image.scale(max(1, round(image.size[0] * factor)), max(1, round(image.size[1] * factor)))
    after = sum(len(obj.data.polygons) for obj in bpy.data.objects if obj.type == 'MESH')
    destination.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(destination), export_format='GLB', export_animations=True, export_nla_strips=True, export_image_format='AUTO')
    print(f'WEB_LOD source={source} output={destination} triangles_before={before} triangles_after={after} bytes={destination.stat().st_size}')


if __name__ == '__main__':
    main()
