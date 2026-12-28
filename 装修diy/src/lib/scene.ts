import { STYLE_PRESETS } from '../data/styles'
import type {
  FloorplanAnalysis,
  Project,
  RoomDimensions,
  RoomScene,
  SceneMaterial,
  SceneObject,
  ScenePatch,
} from '../types/scene'

type SideName = 'north' | 'south' | 'west' | 'east'

interface PhysicalRoom {
  id: string
  name: string
  function: string
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

interface Opening {
  id: string
  roomId: string
  side: SideName
  kind: 'door' | 'entry' | 'window'
  center: number
  width: number
  sill: number
  height: number
}

function round(value: number, digits = 2) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** 尚未解析户型图时仅用于输入页提示估算，不作为 3D 生成回退。 */
export function estimateRoomDimensions(areaM2: number, aspectRatio = 1.35): RoomDimensions {
  const safeArea = Number.isFinite(areaM2) ? Math.max(25, Math.min(500, areaM2)) : 90
  const roomArea = Math.max(16, Math.min(48, safeArea * 0.38))
  const safeAspect = Number.isFinite(aspectRatio) ? Math.max(0.7, Math.min(2.2, aspectRatio)) : 1.35
  const width = round(Math.sqrt(roomArea * safeAspect), 1)
  return { width, depth: round(roomArea / width, 1), height: 2.8 }
}

function materialCopy(material: SceneMaterial): SceneMaterial {
  return { ...material }
}

function sideLength(room: PhysicalRoom, side: SideName) {
  return side === 'north' || side === 'south' ? room.maxX - room.minX : room.maxZ - room.minZ
}

function panelsForSide(room: PhysicalRoom, side: SideName, height: number, roomOpenings: Opening[]): Array<{ start: number; length: number; y: number; height: number }> {
  const horizontal = side === 'north' || side === 'south'
  const from = horizontal ? room.minX : room.minZ
  const to = horizontal ? room.maxX : room.maxZ
  const panels: Array<{ start: number; length: number; y: number; height: number }> = []
  let cursor = from
  const addPanel = (start: number, end: number, baseY: number, panelHeight: number) => {
    if (end - start > 0.025 && panelHeight > 0.025) {
      panels.push({ start, length: round(end - start), y: round(baseY + panelHeight / 2), height: round(panelHeight) })
    }
  }
  for (const opening of [...roomOpenings].sort((a, b) => a.center - b.center)) {
    const start = Math.max(from, opening.center - opening.width / 2)
    const end = Math.min(to, opening.center + opening.width / 2)
    if (start > cursor) addPanel(cursor, start, 0, height)
    if (opening.sill > 0.025) addPanel(start, end, 0, opening.sill)
    const topHeight = height - opening.sill - opening.height
    if (topHeight > 0.025) addPanel(start, end, opening.sill + opening.height, topHeight)
    cursor = Math.max(cursor, end)
  }
  if (cursor < to) addPanel(cursor, to, 0, height)
  return panels
}

/** 根据确认后的房间、墙线、门窗生成封闭室内场景，不提供固定示例回退。 */
export function createScene(project: Project, analysisInput?: FloorplanAnalysis): RoomScene {
  const analysis = analysisInput ?? project.floorplanAnalysis
  if (!analysis || analysis.walls.length < 4 || !analysis.rooms.length) {
    throw new Error('缺少已确认的房间和墙线，不能生成固定示例场景')
  }
  const preset = STYLE_PRESETS[project.styleId]
  const { widthM: width, depthM: depth, heightM: height } = analysis
  const boundsWidth = Math.max(1, analysis.bounds.maxX - analysis.bounds.minX)
  const boundsDepth = Math.max(1, analysis.bounds.maxY - analysis.bounds.minY)
  const scaleX = width / boundsWidth
  const scaleZ = depth / boundsDepth
  const centerX = (analysis.bounds.minX + analysis.bounds.maxX) / 2
  const centerY = (analysis.bounds.minY + analysis.bounds.maxY) / 2
  const toWorld = (point: [number, number]): [number, number] => [
    (point[0] - centerX) * scaleX,
    (point[1] - centerY) * scaleZ,
  ]
  const rooms: PhysicalRoom[] = analysis.rooms.map(room => ({
    id: room.id,
    name: room.name,
    function: room.function,
    minX: (room.bounds.minX - centerX) * scaleX,
    maxX: (room.bounds.maxX - centerX) * scaleX,
    minZ: (room.bounds.minY - centerY) * scaleZ,
    maxZ: (room.bounds.maxY - centerY) * scaleZ,
  }))
  const living = rooms.find(room => room.function === '客厅') ?? rooms[0]
  const zoneCenterX = (living.minX + living.maxX) / 2
  const zoneMinZ = living.minZ
  const zoneMaxX = living.maxX
  const zoneMaxZ = living.maxZ
  const zoneWidth = Math.max(1.8, living.maxX - living.minX)
  const zoneDepth = Math.max(1.8, living.maxZ - living.minZ)
  // 使用墙面完成面以内的净空排布家具，避免任何家具中心/外轮廓穿入墙体。
  const panelInset = 0.044
  const innerMinX = living.minX + panelInset
  const innerMaxX = living.maxX - panelInset
  const innerMinZ = living.minZ + panelInset
  const innerMaxZ = living.maxZ - panelInset
  const innerWidth = innerMaxX - innerMinX
  const innerDepth = innerMaxZ - innerMinZ
  const usableWidth = Math.max(1.15, innerWidth - 0.24)
  const tvWallWidth = round(Math.max(1.25, Math.min(3.5, usableWidth * 0.62)))
  const sofaWidth = round(Math.max(1.35, Math.min(2.7, usableWidth * 0.5)))
  const consoleDepth = Math.max(0.28, Math.min(0.38, innerDepth * 0.12))
  const coffeeDepth = Math.max(0.42, Math.min(0.64, innerDepth * 0.18))
  const sofaDepth = Math.max(0.62, Math.min(0.96, innerDepth * 0.28))
  // 电视墙饰面凸出完成面约 8cm，电视柜从其前方留 2cm 净距开始。
  const consoleBack = innerMinZ + 0.1
  const consoleFront = consoleBack + consoleDepth
  const coffeeCenterZ = consoleFront + 0.22 + coffeeDepth / 2
  const sofaStartZ = coffeeCenterZ + coffeeDepth / 2 + 0.28
  const sofaZ = round(Math.min(innerMaxZ - 0.16 - sofaDepth / 2, sofaStartZ + sofaDepth / 2))
  const coffeeZ = round(coffeeCenterZ)
  const sofaFrontZ = sofaZ - sofaDepth / 2
  const rugWidth = round(Math.max(1.5, Math.min(3.7, usableWidth * 0.76)))
  const rugDepth = round(Math.max(1.2, Math.min(2.85, sofaZ + sofaDepth / 2 - consoleFront + 0.28)))
  const rugCenterZ = round((consoleFront + sofaZ + sofaDepth / 2) / 2)

  const materials: Record<string, SceneMaterial> = {
    'mat-wall-structure': materialCopy(preset.materials.wall),
    'mat-ceiling': { name: '暖白无机涂料吊顶', color: '#ede9e1', roughness: 0.94, metalness: 0, finish: 'paint' },
    'mat-tv-wall': materialCopy(preset.materials.tvWall),
    'mat-sofa': materialCopy(preset.materials.sofa),
    'mat-coffee-table': materialCopy(preset.materials.wood),
    'mat-tv-console': materialCopy(preset.materials.wood),
    'mat-tv-screen': { name: '息屏玻璃', color: '#0b0e11', roughness: 0.18, metalness: 0.25, finish: 'glass' },
    'mat-rug': materialCopy(preset.materials.rug),
    'mat-floor-lamp': materialCopy(preset.materials.metal),
    'mat-plant-pot': materialCopy(preset.materials.ceramic),
    'mat-plant-leaf': { name: '自然绿叶', color: '#47684f', roughness: 0.88, metalness: 0, finish: 'fabric' },
  }

  const walls: SceneObject[] = analysis.walls.map((wall, index) => {
    const start = toWorld(wall.start)
    const end = toWorld(wall.end)
    const dx = end[0] - start[0]
    const dz = end[1] - start[1]
    return {
      id: wall.id,
      type: 'wallSegment',
      name: `${wall.kind === 'exterior' ? '外墙' : '内墙'}结构 ${index + 1}`,
      category: 'surface',
      position: [round((start[0] + end[0]) / 2), height / 2, round((start[1] + end[1]) / 2)],
      size: [round(Math.max(Math.hypot(dx, dz), 0.12)), height, 0.04],
      rotation: -Math.atan2(dz, dx),
      materialId: 'mat-wall-structure',
    }
  })

  const openings: Opening[] = []
  const addOpening = (
    room: PhysicalRoom,
    side: SideName,
    kind: Opening['kind'],
    center: number,
    openingWidth: number,
    openingHeight: number,
    sill: number,
  ) => {
    const length = sideLength(room, side)
    const safeWidth = Math.max(0.68, Math.min(openingWidth, length * 0.58))
    const safeCenter = Math.max((side === 'north' || side === 'south' ? room.minX : room.minZ) + safeWidth / 2 + 0.12, Math.min((side === 'north' || side === 'south' ? room.maxX : room.maxZ) - safeWidth / 2 - 0.12, center))
    if (!openings.some(item => item.roomId === room.id && item.side === side && item.kind === kind && Math.abs(item.center - safeCenter) < safeWidth)) {
      openings.push({ id: `${kind}-${room.id}-${side}`, roomId: room.id, side, kind, center: safeCenter, width: safeWidth, height: openingHeight, sill })
    }
  }

  // 相邻房间自动生成可通过的室内门。
  for (let first = 0; first < rooms.length; first += 1) {
    for (let second = first + 1; second < rooms.length; second += 1) {
      const a = rooms[first]
      const b = rooms[second]
      const overlapX = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX)
      const overlapZ = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ)
      if (overlapX > 0.65) {
        if (Math.abs(a.maxZ - b.minZ) < 0.38) {
          const center = (Math.max(a.minX, b.minX) + Math.min(a.maxX, b.maxX)) / 2
          addOpening(a, 'south', 'door', center, 0.9, 2.1, 0)
          addOpening(b, 'north', 'door', center, 0.9, 2.1, 0)
        } else if (Math.abs(b.maxZ - a.minZ) < 0.38) {
          const center = (Math.max(a.minX, b.minX) + Math.min(a.maxX, b.maxX)) / 2
          addOpening(b, 'south', 'door', center, 0.9, 2.1, 0)
          addOpening(a, 'north', 'door', center, 0.9, 2.1, 0)
        }
      }
      if (overlapZ > 0.65) {
        if (Math.abs(a.maxX - b.minX) < 0.38) {
          const center = (Math.max(a.minZ, b.minZ) + Math.min(a.maxZ, b.maxZ)) / 2
          addOpening(a, 'east', 'door', center, 0.9, 2.1, 0)
          addOpening(b, 'west', 'door', center, 0.9, 2.1, 0)
        } else if (Math.abs(b.maxX - a.minX) < 0.38) {
          const center = (Math.max(a.minZ, b.minZ) + Math.min(a.maxZ, b.maxZ)) / 2
          addOpening(b, 'east', 'door', center, 0.9, 2.1, 0)
          addOpening(a, 'west', 'door', center, 0.9, 2.1, 0)
        }
      }
    }
  }

  const exteriorSide = (room: PhysicalRoom, side: SideName) => {
    if (side === 'north') return Math.abs(room.minZ + depth / 2) < 0.38
    if (side === 'south') return Math.abs(room.maxZ - depth / 2) < 0.38
    if (side === 'west') return Math.abs(room.minX + width / 2) < 0.38
    return Math.abs(room.maxX - width / 2) < 0.38
  }

  const livingExterior = (['south', 'east', 'west', 'north'] as SideName[]).filter(side => exteriorSide(living, side))
  const entrySide = livingExterior[0] ?? 'south'
  const entryCenter = entrySide === 'east' || entrySide === 'west' ? (living.minZ + living.maxZ) / 2 : (living.minX + living.maxX) / 2
  addOpening(living, entrySide, 'entry', entryCenter, 1.05, 2.15, 0)
  const spawn =
    entrySide === 'south'
      ? { position: [round(entryCenter), 1.62, round(living.maxZ - 0.62)] as [number, number, number], yaw: 0 }
      : entrySide === 'north'
        ? { position: [round(entryCenter), 1.62, round(living.minZ + 0.62)] as [number, number, number], yaw: Math.PI }
        : entrySide === 'west'
          ? { position: [round(living.minX + 0.62), 1.62, round(entryCenter)] as [number, number, number], yaw: -Math.PI / 2 }
          : { position: [round(living.maxX - 0.62), 1.62, round(entryCenter)] as [number, number, number], yaw: Math.PI / 2 }

  // 每个有外墙的房间至少生成一个采光窗；若与入户门同侧则偏移。
  for (const room of rooms) {
    const exterior = (['south', 'north', 'east', 'west'] as SideName[])
      .filter(side => exteriorSide(room, side))
      .sort((a, b) => sideLength(room, b) - sideLength(room, a))
    if (!exterior.length) continue
    const preferred = room.id === living.id && exterior.length > 1 ? exterior.filter(side => side !== 'north') : exterior
    const side = preferred[0]
    const horizontal = side === 'north' || side === 'south'
    const baseCenter = horizontal ? (room.minX + room.maxX) / 2 : (room.minZ + room.maxZ) / 2
    const entryOnSide = room.id === living.id && side === entrySide
    const shifted = baseCenter + (entryOnSide ? sideLength(room, side) * 0.22 : 0)
    const isBath = room.function === '卫生间'
    addOpening(room, side, 'window', shifted, isBath ? 0.75 : 1.55, isBath ? 0.95 : 1.35, isBath ? 1.3 : 0.88)
  }

  const floors: SceneObject[] = rooms.map(room => {
    const wet = room.function === '厨房' || room.function === '卫生间'
    const floorMaterialId = `mat-floor-${room.id}`
    materials[floorMaterialId] = wet
      ? { name: '防滑暖灰瓷砖', color: '#aaa69f', roughness: 0.56, metalness: 0, finish: 'stone' }
      : materialCopy(preset.materials.floor)
    return {
      id: `floor-${room.id}`,
      type: 'floor',
      name: `${room.name}地面`,
      category: 'surface',
      position: [round((room.minX + room.maxX) / 2), -0.035, round((room.minZ + room.maxZ) / 2)],
      size: [round(room.maxX - room.minX), 0.07, round(room.maxZ - room.minZ)],
      materialId: floorMaterialId,
      roomId: room.id,
      roomName: room.name,
    }
  })

  const roomPanels: SceneObject[] = []
  const sideLabels: Record<SideName, string> = { north: '北墙', south: '南墙', west: '西墙', east: '东墙' }
  for (const room of rooms) {
    const materialId = `mat-wall-${room.id}`
    materials[materialId] = materialCopy(preset.materials.wall)
    for (const side of ['north', 'south', 'west', 'east'] as SideName[]) {
      const roomOpenings = openings.filter(item => item.roomId === room.id && item.side === side)
      panelsForSide(room, side, height, roomOpenings).forEach((panel, index) => {
        const horizontal = side === 'north' || side === 'south'
        const along = panel.start + panel.length / 2
        roomPanels.push({
          id: `wall-${room.id}-${side}-${index + 1}`,
          type: 'roomWall',
          name: `${room.name}${sideLabels[side]}`,
          category: 'surface',
          position: horizontal
            ? [round(along), panel.y, round(side === 'north' ? room.minZ + 0.026 : room.maxZ - 0.026)]
            : [round(side === 'west' ? room.minX + 0.026 : room.maxX - 0.026), panel.y, round(along)],
          size: horizontal ? [panel.length, panel.height, 0.036] : [0.036, panel.height, panel.length],
          materialId,
          roomId: room.id,
          roomName: room.name,
        })
      })
    }
  }

  const ceiling: SceneObject = {
    id: 'ceiling',
    type: 'ceiling',
    name: '吊顶',
    category: 'surface',
    position: [0, height + 0.035, 0],
    size: [width, 0.07, depth],
    materialId: 'mat-ceiling',
  }

  const tvWallZ = innerMinZ + 0.045
  const tvWallFront = tvWallZ + 0.035
  const tvConsoleWidth = Math.min(2.35, round(tvWallWidth * 0.76))
  const requiredFurniture: SceneObject[] = [
    { id: 'tv-wall', type: 'tvWall', name: '电视墙', category: 'surface', position: [round(zoneCenterX), height / 2 + 0.03, round(tvWallZ)], size: [tvWallWidth, height * 0.72, 0.07], materialId: 'mat-tv-wall', roomId: living.id, roomName: living.name },
    { id: 'rug', type: 'rug', name: '客厅地毯', category: 'decor', position: [round(zoneCenterX), 0.012, rugCenterZ], size: [rugWidth, 0.024, rugDepth], materialId: 'mat-rug', roomId: living.id, roomName: living.name },
    { id: 'sofa', type: 'sofa', name: '客厅沙发', category: 'furniture', position: [round(zoneCenterX), 0.38, sofaZ], size: [sofaWidth, 0.76, round(sofaDepth)], materialId: 'mat-sofa', variant: '三人位直排沙发', roomId: living.id, roomName: living.name },
    { id: 'coffee-table', type: 'coffeeTable', name: '茶几', category: 'furniture', position: [round(zoneCenterX), 0.24, coffeeZ], size: [Math.min(1.12, round(usableWidth * 0.28)), 0.28, round(coffeeDepth)], materialId: 'mat-coffee-table', variant: '圆角长茶几', roomId: living.id, roomName: living.name },
    { id: 'tv-console', type: 'tvConsole', name: '电视柜', category: 'furniture', position: [round(zoneCenterX), 0.23, round(consoleBack + consoleDepth / 2)], size: [tvConsoleWidth, 0.42, round(consoleDepth)], materialId: 'mat-tv-console', variant: '悬浮电视柜', roomId: living.id, roomName: living.name },
    { id: 'tv', type: 'tv', name: '电视', category: 'decor', position: [round(zoneCenterX), 1.38, round(tvWallFront + 0.006 + 0.0275)], size: [Math.min(1.95, round(tvWallWidth * 0.62)), 0.82, 0.055], materialId: 'mat-tv-screen', variant: '超薄壁挂电视', roomId: living.id, roomName: living.name },
  ]
  const optionalCandidates: SceneObject[] = [
    { id: 'floor-lamp', type: 'floorLamp', name: '落地灯', category: 'decor', position: [round(innerMaxX - 0.31), 0.82, round(innerMinZ + 0.78)], size: [0.32, 1.58, 0.32], materialId: 'mat-floor-lamp', variant: '弧形落地灯', roomId: living.id, roomName: living.name },
    { id: 'plant', type: 'plant', name: '绿植', category: 'decor', position: [round(innerMaxX - 0.34), 0.42, round(innerMaxZ - 0.34)], size: [0.52, 0.78, 0.52], materialId: 'mat-plant-pot', variant: '琴叶榕', roomId: living.id, roomName: living.name },
  ]
  const solidColliders = [
    ...roomPanels,
    ...requiredFurniture.filter(item => item.type !== 'rug' && item.id !== 'tv-wall'),
  ]
  const withinClearance = (item: SceneObject) => {
    const box = footprint(item)
    return box.minX >= innerMinX + 0.03 && box.maxX <= innerMaxX - 0.03 && box.minZ >= innerMinZ + 0.03 && box.maxZ <= innerMaxZ - 0.03
  }
  const optionalFurniture = optionalCandidates.filter(
    item => withinClearance(item) && !solidColliders.some(collider => collides(item, collider)),
  )
  const furniture = [...requiredFurniture, ...optionalFurniture]

  return {
    schemaVersion: 1,
    id: `scene-${crypto.randomUUID()}`,
    name: `${project.name || '我的空间'} · 第一人称室内`,
    styleId: project.styleId,
    styleName: preset.name,
    areaM2: project.areaM2,
    roomAreaM2: round((living.maxX - living.minX) * (living.maxZ - living.minZ), 1),
    dimensions: { width, depth, height },
    objects: [...floors, ...walls, ...roomPanels, ceiling, ...furniture],
    materials,
    revision: 1,
    spawn,
    floorplan: {
      sourceName: project.floorplanName,
      confidence: analysis.confidence,
      wallCount: analysis.walls.length,
      method: analysis.method,
    },
  }
}

export function cloneScene(scene: RoomScene): RoomScene {
  return structuredClone(scene)
}

const FURNITURE_TYPES = new Set<SceneObject['type']>(['sofa', 'coffeeTable', 'tvConsole', 'rug', 'floorLamp', 'plant'])

function footprint(item: SceneObject) {
  return {
    minX: item.position[0] - item.size[0] / 2,
    maxX: item.position[0] + item.size[0] / 2,
    minZ: item.position[2] - item.size[2] / 2,
    maxZ: item.position[2] + item.size[2] / 2,
  }
}

function collides(a: SceneObject, b: SceneObject) {
  const left = footprint(a)
  const right = footprint(b)
  return left.minX < right.maxX - 0.04 && left.maxX > right.minX + 0.04 && left.minZ < right.maxZ - 0.04 && left.maxZ > right.minZ + 0.04
}

/** 生成新场景，只修改补丁指定对象；房间墙体可按 targetIds 共享同一材质变更。 */
export function applyScenePatch(scene: RoomScene, patch: ScenePatch): RoomScene {
  if (patch.operation !== 'setMaterial' && patch.operation !== 'replaceFurniture') {
    throw new Error('当前版本只支持材质和家具款式修改，原方案保持不变')
  }
  const next = cloneScene(scene)
  const targetIds = patch.targetIds?.length ? patch.targetIds : [patch.targetId]
  const targets = targetIds.map(id => next.objects.find(item => item.id === id)).filter((item): item is SceneObject => Boolean(item))
  if (targets.length !== targetIds.length) throw new Error('没有找到要修改的对象，原方案保持不变')
  if (!patch.material) throw new Error('材质参数无效，原方案保持不变')
  for (const target of targets) {
    target.materialId = `mat-${target.id}`
    next.materials[target.materialId] = { ...patch.material }
  }

  if (patch.operation === 'replaceFurniture') {
    const target = targets[0]
    if (targets.length !== 1 || target.category !== 'furniture') throw new Error('只有单个家具对象可以替换款式')
    const scale = Math.max(0.8, Math.min(1.1, patch.sizeScale ?? 1))
    const candidate: SceneObject = {
      ...target,
      name: patch.objectName?.trim() || target.name,
      variant: patch.variant?.trim() || target.variant,
      size: [round(target.size[0] * scale), round(target.size[1] * Math.min(scale, 1.06)), round(target.size[2] * Math.min(scale, 1.08))],
    }
    const bounds = footprint(candidate)
    const { width, depth } = next.dimensions
    if (bounds.minX < -width / 2 + 0.08 || bounds.maxX > width / 2 - 0.08 || bounds.minZ < -depth / 2 + 0.08 || bounds.maxZ > depth / 2 - 0.08) {
      throw new Error('替换后的家具会超出房间边界，原方案保持不变')
    }
    const collision = next.objects.find(item => item.id !== target.id && FURNITURE_TYPES.has(item.type) && item.type !== 'rug' && collides(candidate, item))
    if (collision) throw new Error(`替换后的家具会与“${collision.name}”碰撞，原方案保持不变`)
    target.name = candidate.name
    target.variant = candidate.variant
    target.size = candidate.size
  }

  next.revision = scene.revision + 1
  return next
}
