// Turns VRoid's CC0 sample characters into the three people in the story: node tools/build-cast.mjs [her|him|barista]
// Originals (see CREDITS.md) are downloaded to .cache/vrm/<name>/<name>.vrm on first use.
import fs from 'node:fs'
import sharp from 'sharp'
import { read, write } from './vrm.mjs'

const SOURCE = 'https://raw.githubusercontent.com/madjin/vrm-samples/master/vroid/beta'
async function open(name) {
  const file = `.cache/vrm/${name}/${name}.vrm`
  if (!fs.existsSync(file)) {
    const reply = await fetch(`${SOURCE}/${name}.vrm`)
    if (!reply.ok) throw new Error(`${name}: download failed with ${reply.status}`)
    fs.mkdirSync(`.cache/vrm/${name}`, { recursive: true })
    fs.writeFileSync(file, Buffer.from(await reply.arrayBuffer()))
  }
  return read(file)
}

// ---------------------------------------------------------------- colour
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t)
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const light = (c) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255
/** Keeps a garment's painted folds but swaps its colours: dark folds become `fold`, lit cloth becomes `cloth`. */
const dye = (cloth, fold, from = 0.42, to = 0.93) => { const a = rgb(fold), b = rgb(cloth); return (c) => mix(a, b, smooth(from, to, light(c))) }
const times = (hex) => { const m = rgb(hex); return (c) => c.map((x, i) => (x * m[i]) / 255) }

/** paint(rgb, x, y, mask) with x and y from 0 to 1. */
async function repaint(image, size, paint, mask) {
  const { data, info } = await sharp(image).resize(size, size, { fit: 'inside', withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const cover = mask && (await sharp(Buffer.from(mask(info.width, info.height))).ensureAlpha().raw().toBuffer())
  if (paint) {
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const out = paint([data[i], data[i + 1], data[i + 2]], (p % info.width) / info.width, Math.floor(p / info.width) / info.height, cover ? cover[i + 3] / 255 : 0)
      data[i] = out[0]; data[i + 1] = out[1]; data[i + 2] = out[2]
    }
  }
  return sharp(data, { raw: info }).webp({ quality: 84, alphaQuality: 90 }).toBuffer()
}
const BLANK = await sharp({ create: { width: 1, height: 1, channels: 3, background: '#000' } }).webp().toBuffer()

/** Shrinks every picture; plan maps an image name to { paint, mask, size }. Normal maps and thumbnails go. */
async function finishImages(model, plan) {
  const names = model.json.images.map((i) => i.name)
  return Promise.all(model.images.map(async (data, i) => {
    const name = names[i]
    if (/nml|Thumbnail|NoneNormal/i.test(name)) return { name, data: BLANK }
    const step = Object.entries(plan).find(([key]) => name.includes(key))?.[1] ?? {}
    return { name, data: await repaint(data, step.size ?? 1024, step.paint, step.mask) }
  }))
}

// ---------------------------------------------------------------- wardrobe
const dominant = (mesh, v) => { let best = 0; for (let k = 1; k < 4; k++) if (mesh.weight[v * 4 + k] > mesh.weight[v * 4 + best]) best = k; return mesh.joint[v * 4 + best] }

/** SVG of the skin texture area that covers the legs. */
function legMask(model) {
  const body = model.meshes.find((m) => m.name.startsWith('Body'))
  const legs = new Set(model.json.nodes.flatMap((n, i) => (/J_Bip_(C_Hips|[LR]_(UpperLeg|LowerLeg|Foot|ToeBase))/.test(n.name) ? [i] : [])))
  const skin = [...body.groups].find(([m]) => /Body_00_SKIN/.test(model.json.materials[m].name))[1]
  return (w, h) => {
    let path = ''
    for (let i = 0; i < skin.length; i += 3) {
      const tri = [skin[i], skin[i + 1], skin[i + 2]]
      if (tri.some((v) => legs.has(dominant(body, v)))) path += `M${tri.map((v) => `${(body.uv[v * 2] * w).toFixed(1)} ${(body.uv[v * 2 + 1] * h).toFixed(1)}`).join('L')}Z`
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><path d="${path}" stroke="#fff" stroke-width="7" stroke-linejoin="round" fill="#fff"/></svg>`
  }
}

/** Removes skin that a long-sleeved garment hides, so it can't poke through when an arm lifts. */
function hideTorso(model) {
  const body = model.meshes.find((m) => m.name.startsWith('Body'))
  const covered = new Set(model.json.nodes.flatMap((n, i) => (/Spine|Chest|Bust|Shoulder|UpperArm/.test(n.name) ? [i] : [])))
  for (const [material, idx] of body.groups) {
    if (!/Body_00_SKIN/.test(model.json.materials[material].name)) continue
    body.groups.set(material, idx.filter((_, i) => { const t = i - (i % 3); return ![0, 1, 2].every((k) => covered.has(dominant(body, idx[t + k]))) }))
  }
}

/** Gives `to` the hairstyle of `from`, joints and physics included. */
function swapHair(to, from) {
  const head = to.node('J_Bip_C_Head'), theirHead = from.node('J_Bip_C_Head')
  const shift = to.world(head).map((x, i) => x - from.world(theirHead)[i])
  to.json.nodes[head].children = to.json.nodes[head].children.filter((c) => !/HairJoint/.test(to.json.nodes[c].name))

  const nodeMap = new Map(from.json.nodes.map((n, i) => [i, to.node(n.name)]))
  const copy = (i) => {
    const n = from.json.nodes[i]
    const at = to.json.nodes.push({ name: n.name, translation: n.translation }) - 1
    nodeMap.set(i, at)
    if (n.children) to.json.nodes[at].children = n.children.map(copy)
    return at
  }
  to.json.nodes[head].children.push(...from.json.nodes[theirHead].children.filter((c) => /HairJoint/.test(from.json.nodes[c].name)).map(copy))

  const hair = from.meshes.find((m) => m.name.startsWith('Hair'))
  const base = { image: to.images.length, texture: to.json.textures.length, sampler: to.json.samplers.length, material: to.json.materials.length }
  to.images.push(...from.images)
  to.json.images.push(...from.json.images)
  to.json.samplers.push(...from.json.samplers)
  to.json.textures.push(...from.json.textures.map((t) => ({ ...t, source: t.source + base.image, sampler: t.sampler + base.sampler })))
  to.json.materials.push(...structuredClone(from.json.materials).map((m) => {
    delete m.normalTexture; delete m.emissiveTexture
    if (m.pbrMetallicRoughness?.baseColorTexture) m.pbrMetallicRoughness.baseColorTexture.index += base.texture
    return m
  }))
  to.vrm.materialProperties.push(...structuredClone(from.vrm.materialProperties).map((p) => ({ ...p, textureProperties: Object.fromEntries(Object.entries(p.textureProperties).map(([k, t]) => [k, t + base.texture])) })))

  const i = to.meshes.findIndex((m) => m.name.startsWith('Hair'))
  to.meshes[i] = {
    ...hair, holder: to.meshes[i].holder,
    groups: new Map([...hair.groups].map(([m, idx]) => [m + base.material, idx])),
    position: hair.position.map((x, k) => x + shift[k % 3]), joint: hair.joint.map((n) => nodeMap.get(n)),
  }
  const groupFor = (g) => to.vrm.secondaryAnimation.colliderGroups.findIndex((c) => to.json.nodes[c.node].name === from.json.nodes[from.vrm.secondaryAnimation.colliderGroups[g].node].name)
  to.vrm.secondaryAnimation.boneGroups = from.vrm.secondaryAnimation.boneGroups.filter((g) => g.bones.every((b) => /Hair/.test(from.json.nodes[b].name)))
    .map((g) => ({ ...g, center: -1, bones: g.bones.map((b) => nodeMap.get(b)), colliderGroups: g.colliderGroups.map(groupFor).filter((c) => c >= 0) }))
}

/** Bib apron fitted to the body: it finds the clothes underneath and floats just off them. */
async function addApron(model) {
  const body = model.meshes.find((m) => m.name.startsWith('Body'))
  const cloth = new Set([...body.groups].filter(([m]) => /Tops|Bottoms/.test(model.json.materials[m].name)).flatMap(([, idx]) => idx))
  const arms = new Set(model.json.nodes.flatMap((n, i) => (/UpperArm|LowerArm|Hand|Shoulder|Sleeve/.test(n.name) ? [i] : [])))
  const under = [...cloth].filter((v) => !arms.has(dominant(body, v))).map((v) => ({ v, x: body.position[v * 3], y: body.position[v * 3 + 1], z: body.position[v * 3 + 2] }))
  const angle = (p) => Math.atan2(p.x, -p.z)                       // 0 is straight ahead
  const [TOP, WAIST, HEM] = [1.415, 1.135, 0.66]
  const radius = (y, a) => {
    const near = under.filter((p) => Math.abs(p.y - y) < 0.035 && Math.abs(Math.atan2(Math.sin(angle(p) - a), Math.cos(angle(p) - a))) < 0.24)
    return near.length ? Math.max(...near.map((p) => Math.hypot(p.x, p.z))) : 0.12
  }
  const blur = (rows) => rows.map((r, j) => r.map((_, i) => { let s = 0, n = 0; for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const q = rows[j + dj]?.[i + di]; if (q !== undefined) { s += q; n++ } } return s / n }))
  const ROWS = 30, COLS = 28
  const rows = []
  for (let j = 0; j <= ROWS; j++) {
    const y = HEM + ((TOP - HEM) * j) / ROWS
    const half = 0.62 + (1.62 - 0.62) * (1 - smooth(WAIST + 0.01, WAIST + 0.17, y))
    rows.push(Array.from({ length: COLS + 1 }, (_, i) => ({ y, a: half * ((2 * i) / COLS - 1), u: i / COLS, v: 1 - j / ROWS })))
  }
  let shell = rows.map((row) => row.map((p) => radius(Math.max(p.y, WAIST - 0.12), p.a) + (p.y < WAIST - 0.12 ? (WAIST - 0.12 - p.y) * 0.10 : 0)))
  shell = blur(blur(shell))

  const position = [], uv = [], index = []
  const quad = (grid) => {
    const start = position.length / 3
    const n = grid[0].length
    grid.forEach((row) => row.forEach((p) => { position.push(p.x, p.y, p.z); uv.push(p.u, p.v) }))
    for (let j = 0; j < grid.length - 1; j++) for (let i = 0; i < n - 1; i++) { const k = start + j * n + i; index.push(k, k + n, k + 1, k + 1, k + n, k + n + 1) }
  }
  const LIFT = 0.013
  quad(rows.map((row, j) => row.map((p, i) => ({ x: Math.sin(p.a) * (shell[j][i] + LIFT), z: -Math.cos(p.a) * (shell[j][i] + LIFT), y: p.y, u: p.u, v: p.v }))))
  const front = (x, y) => Math.min(...under.filter((p) => Math.hypot(p.x - x, p.y - y) < 0.032).map((p) => p.z), 0)
  for (const s of [-1, 1]) {                                        // straps up to the collar
    quad(Array.from({ length: 9 }, (_, j) => { const t = j / 8, y = TOP - 0.012 + t * 0.150, x = s * (0.078 - 0.006 * t); const z = front(x, y) - LIFT
      return [-1, 1].map((e) => ({ x: x + e * 0.013, y, z, u: 0.02 + 0.01 * e, v: 0.5 })) }))
  }
  quad([-1, 1].map((e) => Array.from({ length: 49 }, (_, i) => { const a = -Math.PI + (i * Math.PI) / 24, r = radius(WAIST, a) + LIFT + 0.004; return { x: Math.sin(a) * r, z: -Math.cos(a) * r, y: WAIST + e * 0.013, u: 0.02, v: 0.5 } })))

  const count = position.length / 3
  const normal = new Float32Array(count * 3)
  const sub = (a, b) => [0, 1, 2].map((k) => position[a * 3 + k] - position[b * 3 + k])
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = index.slice(i, i + 3), p = sub(b, a), q = sub(c, a)
    const n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) normal[v * 3 + k] += n[k]
  }
  for (let v = 0; v < count; v++) { const l = Math.hypot(...normal.subarray(v * 3, v * 3 + 3)) || 1; for (let k = 0; k < 3; k++) normal[v * 3 + k] /= l }
  const joint = new Uint32Array(count * 4), weight = new Float32Array(count * 4)
  const hips = model.node('J_Bip_C_Hips')
  for (let v = 0; v < count; v++) {
    const [x, y, z] = position.slice(v * 3, v * 3 + 3)
    if (y < WAIST - 0.03) { joint[v * 4] = hips; weight[v * 4] = 1; continue }
    const near = under.reduce((best, p) => { const d = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2; return d < best.d ? { d, v: p.v } : best }, { d: Infinity }).v
    joint.set(body.joint.subarray(near * 4, near * 4 + 4), v * 4)
    weight.set(body.weight.subarray(near * 4, near * 4 + 4), v * 4)
  }

  const art = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="#17664A"/>
    <g fill="none" stroke="#5FA585" stroke-width="5" stroke-dasharray="17 11"><path d="M34 1024V30H990V1024M34 990H990"/><path d="M322 590H702V800Q702 836 666 836H358Q322 836 322 800Z"/></g>
    <path d="M322 590H702" stroke="#0E4733" stroke-width="12"/>
    <g transform="translate(512 205) scale(3.8 1)"><circle r="62" fill="#F7B6C2"/><circle cx="-21" cy="17" r="21" fill="#B80F2E"/><circle cx="22" cy="23" r="21" fill="#B80F2E"/>
    <path d="M-20-2Q-8-28 12-36Q18-18 22 3" fill="none" stroke="#17664A" stroke-width="6" stroke-linecap="round"/><path d="M12-36q24-12 36 7q-23 10-36-7" fill="#17664A"/></g></svg>`
  const image = model.images.push(await sharp(Buffer.from(art)).png().toBuffer()) - 1
  model.json.images.push({ name: 'Apron' })
  const texture = model.json.textures.push({ sampler: 0, source: image }) - 1
  const like = model.json.materials.findIndex((m) => /Tops_01_CLOTH/.test(m.name))
  const material = model.json.materials.push({ ...structuredClone(model.json.materials[like]), name: 'Apron_CLOTH', doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index: texture } } }) - 1
  const props = structuredClone(model.vrm.materialProperties[like])
  Object.assign(props.textureProperties, { _MainTex: texture, _ShadeTexture: texture })
  props.vectorProperties._ShadeColor = [0.62, 0.74, 0.80, 1]
  model.vrm.materialProperties.push({ ...props, name: 'Apron_CLOTH' })
  const holder = { name: 'Apron' }
  model.json.scenes[0].nodes.push(model.json.nodes.push(holder) - 1)
  model.meshes.push({ name: 'Apron', holder, groups: new Map([[material, index]]), position: Float32Array.from(position), normal, uv: Float32Array.from(uv), joint, weight, targets: [] })
}

const tintHair = (model, colour, shade, glow) => {
  for (const p of model.vrm.materialProperties) if (/HAIR/.test(p.name)) Object.assign(p.vectorProperties, { _Color: [...colour, 1], _ShadeColor: [...shade, 1], ...(glow && { _EmissionColor: [...glow, 1] }) })
}

/** Everything common to the three: fewer face shapes, hair as the only thing with physics. */
function trim(model) {
  const { vrm, json } = model
  const face = model.meshes.findIndex((m) => m.targets.length)
  const groups = vrm.blendShapeMaster.blendShapeGroups.filter((g) => g.name !== 'Extra')
  const keep = [...new Set(groups.flatMap((g) => g.binds.map((b) => b.index)))].sort((a, b) => a - b)
  model.meshes[face].targets = keep.map((i) => model.meshes[face].targets[i])
  vrm.blendShapeMaster.blendShapeGroups = groups.map((g) => ({ ...g, binds: g.binds.map((b) => ({ ...b, index: keep.indexOf(b.index) })) }))
  vrm.secondaryAnimation.boneGroups = vrm.secondaryAnimation.boneGroups.filter((g) => g.bones.every((b) => /Hair/.test(json.nodes[b].name)))
  for (const g of vrm.secondaryAnimation.boneGroups) g.gravityPower = Math.max(g.gravityPower, 0.22)
  for (const m of json.materials) { delete m.normalTexture; delete m.emissiveTexture }
  for (const p of vrm.materialProperties) { delete p.textureProperties._BumpMap; delete p.keywordMap._NORMALMAP }
}

// ---------------------------------------------------------------- the cast
const CAST = {
  async her() {
    const model = await open('HairSample_Female')
    trim(model)
    swapHair(model, await open('Sendagaya_Shino'))
    trim(model)
    tintHair(model, [0.20, 0.11, 0.12], [0.30, 0.14, 0.20], [0.20, 0.10, 0.09])
    for (const p of model.vrm.materialProperties) if (/HAIR_02/.test(p.name)) Object.assign(p.vectorProperties, { _Color: [1, 1, 1, 1], _ShadeColor: [0.9, 0.75, 0.7, 1], _EmissionColor: [0, 0, 0, 1] })
    hideTorso(model)
    const tights = dye('#4B2C36', '#22131B', 0.5, 0.95)
    model.images = await finishImages(model, {
      Body_00: { mask: legMask(model), paint: (c, x, y, m) => mix(c, tights(c), m) },
      Tops_01: { paint: dye('#F2B84B', '#A5611B') },
      Shoes_01: { size: 512, paint: dye('#7A2234', '#3A0F1B') },
      Hair_00_02: { size: 256, paint: () => rgb('#F2B84B') },
      EyeIris: { size: 512, paint: times('#FFE2C0') },
    })
    return model
  },
  async him() {
    const model = await open('HairSample_Male')
    trim(model)
    const sage = dye('#D3DDC6', '#6F8569'), cord = dye('#FFFFFF', '#B9BFC9')
    model.images = await finishImages(model, {
      Tops_01: { paint: (c, x, y) => (y > 0.4 && y < 0.64 && ((x > 0.335 && x < 0.372) || (x > 0.628 && x < 0.665)) ? cord(c) : sage(c)) },
      Bottoms_01: { paint: (c) => mix(rgb('#1C2440'), rgb('#6E7FB0'), smooth(0.02, 0.5, light(c))) },
      Shoes_01: { size: 512, paint: dye('#FFFFFF', '#B8BECC', 0.05, 0.5) },
      Hair_00: { paint: (c) => mix(rgb('#3A1C14'), rgb('#B06A42'), smooth(0.05, 0.34, light(c))) },
      EyeIris: { size: 512 },
    })
    return model
  },
  async barista() {
    const model = await open('Sakurada_Fumiriya')
    trim(model)
    await addApron(model)
    tintHair(model, [1, 0.94, 0.86], [0.86, 0.62, 0.55])
    const tan = times('#D9A184')
    const vest = (c) => mix(rgb('#24110F'), rgb('#6B3B2C'), smooth(0.08, 0.36, light(c)))
    model.images = await finishImages(model, {
      Body_00: { paint: tan },
      Face_00_out: {},
      HairBack: { paint: dye('#E2BFA6', '#9A6E5C', 0.05, 0.6) },
      Face_00: { paint: tan },
      Tops_01: { paint: (c, x, y) => (y > 0.35 && light(c) < 0.42 && c[2] < 130 ? vest(c) : mix(c, Array(3).fill(light(c) * 255), 0.65)) },
      Accessory_01: { paint: dye('#D21A3A', '#6E0A1E', 0.15, 0.62) },
      Bottoms_01: { paint: (c) => mix(rgb('#160D10'), rgb('#5A4048'), smooth(0.02, 0.5, light(c))) },
      EyeIris: { size: 512, paint: (c) => mix(c, [c[2], c[1] * 0.85, c[0] * 0.6], 0.85) },
    })
    return model
  },
}

const only = process.argv[2]
fs.mkdirSync('public/models', { recursive: true })
await Promise.all(Object.entries(CAST).filter(([name]) => !only || name === only).map(async ([name, make]) => {
  const bytes = write(`public/models/${name}.vrm`, await make())
  console.log(`${name}.vrm ${(bytes / 1024).toFixed(0)} KB`)
}))
