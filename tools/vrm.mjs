// Minimal reader/writer for the VRM 0 files VRoid exports. Those skeletons are pure translations, which keeps the maths here short.
import fs from 'node:fs'
import { MeshoptEncoder } from 'meshoptimizer'

await MeshoptEncoder.ready
const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }
const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }

export function read(file) {
  const bytes = fs.readFileSync(file)
  const length = bytes.readUInt32LE(12)
  const json = JSON.parse(bytes.subarray(20, 20 + length))
  const bin = bytes.subarray(28 + length)
  const view = (i) => { const v = json.bufferViews[i]; return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength) }
  const accessor = (i) => {
    const a = json.accessors[i]
    const n = a.count * SIZES[a.type]
    const from = view(a.bufferView).subarray(a.byteOffset ?? 0)
    return new TYPES[a.componentType](Uint8Array.from(from.subarray(0, n * TYPES[a.componentType].BYTES_PER_ELEMENT)).buffer)
  }

  const world = (i) => {
    const parent = []                                    // worked out afresh: joints get added while building
    json.nodes.forEach((n, k) => n.children?.forEach((c) => (parent[c] = k)))
    const p = [0, 0, 0]
    for (; i !== undefined; i = parent[i]) json.nodes[i].translation?.forEach((t, k) => (p[k] += t))
    return p
  }
  const node = (name) => json.nodes.findIndex((n) => n.name === name)

  const meshes = json.meshes.map((mesh, m) => {
    const holder = json.nodes.find((n) => n.mesh === m)
    const joints = json.skins[holder.skin].joints
    const at = mesh.primitives[0].attributes
    const groups = new Map()
    for (const p of mesh.primitives) groups.set(p.material, [...(groups.get(p.material) ?? []), ...accessor(p.indices)])
    return {
      name: mesh.name, holder, groups,
      position: accessor(at.POSITION), normal: accessor(at.NORMAL), uv: accessor(at.TEXCOORD_0),
      joint: Uint32Array.from(accessor(at.JOINTS_0), (j) => joints[j]), weight: accessor(at.WEIGHTS_0),
      targets: (mesh.primitives[0].targets ?? []).map((t) => accessor(t.POSITION)),
    }
  })
  const images = json.images.map((im) => view(im.bufferView))
  return { json, meshes, images, world, node, vrm: json.extensions.VRM }
}

/** Drops vertices no triangle uses. */
function compact(mesh) {
  const map = new Map()
  const groups = new Map([...mesh.groups].map(([mat, idx]) => [mat, idx.map((i) => map.get(i) ?? (map.set(i, map.size), map.size - 1))]))
  const keep = [...map.keys()]
  const take = (source, size) => { const out = new source.constructor(keep.length * size); keep.forEach((from, to) => { for (let k = 0; k < size; k++) out[to * size + k] = source[from * size + k] }); return out }
  return { ...mesh, groups, position: take(mesh.position, 3), normal: take(mesh.normal, 3), uv: take(mesh.uv, 2), joint: take(mesh.joint, 4), weight: take(mesh.weight, 4), targets: mesh.targets.map((t) => take(t, 3)) }
}

export function write(file, model) {
  const { json, images, world } = model
  const chunks = []
  let size = 0
  let fallback = 0
  const push = (bytes) => { const at = size; const pad = (4 - (bytes.length % 4)) % 4; chunks.push(bytes, new Uint8Array(pad)); size += bytes.length + pad; return at }
  json.bufferViews = []
  json.accessors = []

  const raw = (bytes) => json.bufferViews.push({ buffer: 0, byteOffset: push(bytes), byteLength: bytes.length }) - 1
  function packed(bytes, count, stride, mode, filter) {
    const data = MeshoptEncoder.encodeGltfBuffer(bytes, count, stride, mode)
    const ext = { buffer: 0, byteOffset: push(data), byteLength: data.length, byteStride: stride, count, mode, ...(filter && { filter }) }
    const view = { buffer: 1, byteOffset: fallback, byteLength: count * stride, extensions: { EXT_meshopt_compression: ext }, ...(mode === 'ATTRIBUTES' && { byteStride: stride }) }
    fallback += Math.ceil((count * stride) / 4) * 4
    return json.bufferViews.push(view) - 1
  }
  const accessor = (bufferView, componentType, type, count, extra) => json.accessors.push({ bufferView, componentType, type, count, ...extra }) - 1
  const bytesOf = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
  function floats(data, n, type, bits) {
    const count = data.length / n
    const min = Array(n).fill(Infinity), max = Array(n).fill(-Infinity)
    data.forEach((x, i) => { min[i % n] = Math.min(min[i % n], x); max[i % n] = Math.max(max[i % n], x) })
    return accessor(packed(MeshoptEncoder.encodeFilterExp(data, count, n * 4, bits), count, n * 4, 'ATTRIBUTES', 'EXPONENTIAL'), 5126, type, count, { min, max })
  }

  json.meshes = []
  json.skins = []
  for (const source of model.meshes) {
    const mesh = compact(source)
    const count = mesh.position.length / 3
    const used = [...new Set(mesh.joint.filter((_, i) => mesh.weight[i] > 0))]
    const slot = new Map(used.map((n, i) => [n, i]))
    const joints = Uint8Array.from(mesh.joint, (n) => slot.get(n) ?? 0)
    const weights = new Uint8Array(count * 4)
    for (let v = 0; v < count; v++) {
      const w = [...mesh.weight.subarray(v * 4, v * 4 + 4)].map((x) => Math.round(x * 255))
      w[w.indexOf(Math.max(...w))] += 255 - w.reduce((a, b) => a + b)
      weights.set(w, v * 4)
    }
    const normals = new Float32Array(count * 4)
    for (let v = 0; v < count; v++) normals.set(mesh.normal.subarray(v * 3, v * 3 + 3), v * 4)
    const attributes = {
      POSITION: floats(mesh.position, 3, 'VEC3', 15),
      NORMAL: accessor(packed(MeshoptEncoder.encodeFilterOct(normals, count, 4, 8), count, 4, 'ATTRIBUTES', 'OCTAHEDRAL'), 5120, 'VEC3', count, { normalized: true }),
      TEXCOORD_0: floats(mesh.uv, 2, 'VEC2', 13),
      JOINTS_0: accessor(packed(joints, count, 4, 'ATTRIBUTES'), 5121, 'VEC4', count),
      WEIGHTS_0: accessor(packed(weights, count, 4, 'ATTRIBUTES'), 5121, 'VEC4', count, { normalized: true }),
    }
    const targets = mesh.targets.map((t) => ({ POSITION: floats(t, 3, 'VEC3', 12) }))
    const primitives = [...mesh.groups].map(([material, list]) => {
      const indices = Uint32Array.from(list)
      return { attributes, material, mode: 4, indices: accessor(packed(bytesOf(indices), indices.length, 4, 'TRIANGLES'), 5125, 'SCALAR', indices.length), ...(targets.length && { targets }) }
    })
    mesh.holder.mesh = json.meshes.push({ name: mesh.name, primitives }) - 1
    const binds = new Float32Array(used.length * 16)
    used.forEach((n, i) => { const [x, y, z] = world(n); binds.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1], i * 16) })
    mesh.holder.skin = json.skins.push({ joints: used, inverseBindMatrices: accessor(raw(bytesOf(binds)), 5126, 'MAT4', used.length) }) - 1
  }
  json.images = images.map(({ data, name }) => ({ name, mimeType: 'image/webp', bufferView: raw(data) }))
  json.buffers = [{ byteLength: size }, { byteLength: fallback, extensions: { EXT_meshopt_compression: { fallback: true } } }]
  json.extensionsUsed = [...new Set([...json.extensionsUsed, 'EXT_meshopt_compression', 'KHR_mesh_quantization'])]
  json.extensionsRequired = ['EXT_meshopt_compression', 'KHR_mesh_quantization']

  const text = Buffer.from(JSON.stringify(json))
  const jsonChunk = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')])
  const head = Buffer.alloc(20)
  head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + jsonChunk.length + size, 8); head.writeUInt32LE(jsonChunk.length, 12); head.write('JSON', 16)
  const binHead = Buffer.alloc(8)
  binHead.writeUInt32LE(size); binHead.write('BIN\0', 4)
  fs.writeFileSync(file, Buffer.concat([head, jsonChunk, binHead, ...chunks]))
  return fs.statSync(file).size
}
