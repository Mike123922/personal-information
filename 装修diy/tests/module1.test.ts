import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { STYLE_LIST, STYLE_PRESETS } from '../src/data/styles'
import { createScene, estimateRoomDimensions } from '../src/lib/scene'
import type { FloorplanAnalysis, Project, StyleId } from '../src/types/scene'

function analysis(): FloorplanAnalysis {
  return {
    imageWidth: 800,
    imageHeight: 600,
    bounds: { minX: 0, minY: 0, maxX: 800, maxY: 600 },
    primaryZone: { minX: 40, minY: 40, maxX: 450, maxY: 560 },
    walls: [
      { id: 'detected-wall-1', start: [0, 0], end: [800, 0], thickness: 0.18, kind: 'exterior' },
      { id: 'detected-wall-2', start: [800, 0], end: [800, 600], thickness: 0.18, kind: 'exterior' },
      { id: 'detected-wall-3', start: [800, 600], end: [0, 600], thickness: 0.18, kind: 'exterior' },
      { id: 'detected-wall-4', start: [0, 600], end: [0, 0], thickness: 0.18, kind: 'exterior' },
      { id: 'detected-wall-5', start: [500, 0], end: [500, 600], thickness: 0.1, kind: 'interior' },
    ],
    rooms: [{ id: 'room-1', name: '客厅', function: '客厅', bounds: { minX: 40, minY: 40, maxX: 450, maxY: 560 }, areaRatio: 1 }],
    widthM: Math.sqrt(96 * (800 / 600)),
    depthM: 96 / Math.sqrt(96 * (800 / 600)),
    heightM: 2.8,
    areaM2: 96,
    confidence: 0.92,
    method: 'raster-wall-vectorization',
    warnings: [],
  }
}

function project(styleId: StyleId, areaM2 = 96): Project {
  return {
    id: 'module1-test',
    name: '虚构测试住宅',
    areaM2,
    styleId,
    floorplanName: '虚构户型.png',
    floorplanAnalysis: analysis(),
    createdAt: '2026-01-01T00:00:00.000Z',
  }
}

test('模块一只提供现代简约、北欧、工业风三种风格', () => {
  assert.deepEqual(
    STYLE_LIST.map(style => style.id),
    ['modern', 'nordic', 'industrial'],
  )
  assert.deepEqual(
    STYLE_LIST.map(style => style.name),
    ['现代简约', '北欧', '工业风'],
  )
})

test('住宅面积决定可复现的客餐厅示意尺寸', () => {
  const small = estimateRoomDimensions(50)
  const large = estimateRoomDimensions(180)
  assert.ok(small.width >= 3 && small.depth >= 3)
  assert.ok(large.width >= small.width && large.depth >= small.depth)
  assert.equal(small.height, 2.8)
  assert.deepEqual(estimateRoomDimensions(50), small)
  const wide = estimateRoomDimensions(96, 1.8)
  const narrow = estimateRoomDimensions(96, 0.8)
  assert.ok(wide.width > narrow.width)
  assert.ok(wide.depth < narrow.depth)
})

test('三种风格都能生成完整且材质不同的 3D 场景', () => {
  const sofaColors = STYLE_LIST.map(style => {
    const scene = createScene(project(style.id), analysis())
    assert.equal(scene.styleId, style.id)
    assert.equal(scene.styleName, style.name)
    assert.equal(scene.objects.filter(item => item.type === 'wallSegment').length, 5)
    assert.ok(scene.objects.length >= 14)
    assert.ok(scene.objects.every(item => Boolean(scene.materials[item.materialId])))
    return scene.materials['mat-sofa'].color
  })
  assert.equal(new Set(sofaColors).size, 3)
  assert.equal(STYLE_PRESETS.industrial.materials.sofa.finish, 'leather')
})

test('没有户型解析结果时拒绝回退到固定示例场景', () => {
  const missing = project('modern')
  delete missing.floorplanAnalysis
  assert.throws(() => createScene(missing), /缺少已确认的房间和墙线/)
})

test('落地家具全部位于墙面完成面净空内，且不与任何房间墙体重叠', () => {
  const scene = createScene(project('modern'), analysis())
  const floorFurniture = scene.objects.filter(item => ['sofa', 'coffeeTable', 'tvConsole', 'floorLamp', 'plant'].includes(item.type))
  const walls = scene.objects.filter(item => item.type === 'roomWall')
  const box = (item: (typeof scene.objects)[number]) => ({
    minX: item.position[0] - item.size[0] / 2,
    maxX: item.position[0] + item.size[0] / 2,
    minZ: item.position[2] - item.size[2] / 2,
    maxZ: item.position[2] + item.size[2] / 2,
  })
  const overlaps = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) =>
    a.minX < b.maxX - 0.02 && a.maxX > b.minX + 0.02 && a.minZ < b.maxZ - 0.02 && a.maxZ > b.minZ + 0.02
  assert.ok(floorFurniture.some(item => item.type === 'sofa'))
  for (const furniture of floorFurniture) {
    for (const wall of walls) {
      assert.equal(overlaps(box(furniture), box(wall)), false, `${furniture.name} 与 ${wall.name} 重叠`)
    }
  }
})

test('3D 页面默认第一人称漫游，同时保留可选房间总览且不包含头显 WebXR', () => {
  const canvasSource = readFileSync(new URL('../src/components/SceneCanvas.tsx', import.meta.url), 'utf8')
  const previewSource = readFileSync(new URL('../src/components/Preview.tsx', import.meta.url), 'utf8')
  assert.match(canvasSource, /FirstPersonController/)
  assert.match(canvasSource, /keys\.current\.KeyW/)
  assert.match(canvasSource, /pointermove/)
  assert.match(canvasSource, /camera\.position\.y = 1\.62/)
  assert.match(canvasSource, /OverviewController/)
  assert.match(canvasSource, /RoomHotspots/)
  assert.match(previewSource, /useState<ViewMode>\('first-person'\)/)
  assert.doesNotMatch(canvasSource, /PointerLockControls|immersive-vr|WebXR|requestSession/i)
})

test('应用不启用登录、sessionStorage 或通用 Zustand 持久化', () => {
  const storeSource = readFileSync(new URL('../src/store/studio.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(storeSource, /persist\(|sessionStorage|history|login|auth/i)
  assert.match(storeSource, /muse-final-snapshot-v2/)
})
