import fs from 'node:fs';

for (const file of ['body-man-longsleeve.glb', 'body-man.glb']) {
  const bytes = fs.readFileSync(`assets/${file}`);
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString());
  const binaryOffset = 20 + jsonLength + 8;
  const readAccessor = id => {
    const accessor = gltf.accessors[id];
    const view = gltf.bufferViews[accessor.bufferView];
    const width = { VEC3: 3, VEC4: 4 }[accessor.type];
    const stride = view.byteStride || width * (accessor.componentType === 5126 ? 4 : accessor.componentType === 5123 ? 2 : 1);
    const start = binaryOffset + (view.byteOffset || 0) + (accessor.byteOffset || 0);
    return Array.from({ length: accessor.count }, (_, i) => Array.from({ length: width }, (_, j) => {
      const offset = start + i * stride + j * (accessor.componentType === 5126 ? 4 : accessor.componentType === 5123 ? 2 : 1);
      return accessor.componentType === 5126 ? bytes.readFloatLE(offset) : accessor.componentType === 5123 ? bytes.readUInt16LE(offset) : bytes.readUInt8(offset);
    }));
  };
  console.log(file);
  for (const primitive of gltf.meshes[0].primitives) {
    if (gltf.materials[primitive.material].name !== 'Shirt') continue;
    const vertices = readAccessor(primitive.attributes.POSITION);
    const bins = [[.025,.028],[.028,.031],[.031,.034],[.034,.037],[.037,.041]];
    for (const [lo,hi] of bins) {
      const v = vertices.filter(p => p[2]>=lo && p[2]<hi && Math.abs(p[0])<.012);
      const bounds = (axis) => [Math.min(...v.map(p=>p[axis])),Math.max(...v.map(p=>p[axis]))].map(x=>+x.toFixed(5));
      console.log(`${lo}-${hi}: ${v.length} verts, x ${bounds(0)}, front/back y ${bounds(1)}`);
    }
  }
}
