import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { FloorplanAnalysis, ProjectDraft } from '../src/types/scene'

const storage = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, String(value)),
    removeItem: (key: string) => storage.delete(key),
    clear: () => storage.clear(),
  },
})

const { FINAL_SNAPSHOT_KEY, loadFinalSnapshot, useStudioStore } = await import('../src/store/studio')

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

const draft: ProjectDraft = {
  name: '模块三虚构住宅',
  areaM2: 96,
  styleId: 'modern',
  floorplanName: '虚构户型.png',
  floorplanAspectRatio: 1.5,
  floorplanAnalysis: analysis(),
}

function png(label = 'A') {
  return `data:image/png;base64,${label.repeat(1200)}`
}

test('确认最终方案会保存当前场景、版本和 3D 截图到本地', () => {
  storage.clear()
  useStudioStore.setState({ project: null, originalScene: null, scene: null, changes: [], finalSnapshot: null })
  useStudioStore.getState().createProject(draft)
  assert.equal(useStudioStore.getState().submitFeedback('沙发颜色太深').kind, 'applied')
  const current = useStudioStore.getState().scene!
  const screenshot = png()
  const result = useStudioStore.getState().confirmFinal(screenshot)
  assert.equal(result.kind, 'applied')

  const saved = useStudioStore.getState().finalSnapshot
  assert.ok(saved)
  assert.equal(saved.revision, 2)
  assert.equal(saved.scene.revision, current.revision)
  assert.deepEqual(saved.scene, current)
  assert.equal(saved.originalScene.revision, 1)
  assert.notDeepEqual(saved.originalScene, saved.scene)
  assert.equal(saved.screenshotDataUrl, screenshot)

  const raw = storage.get(FINAL_SNAPSHOT_KEY)
  assert.ok(raw)
  const persisted = JSON.parse(raw!)
  assert.equal(persisted.revision, 2)
  assert.equal(persisted.screenshotDataUrl, screenshot)
  assert.deepEqual(loadFinalSnapshot(), persisted)
})

test('确认后继续修改会要求重新确认，重新确认会覆盖本地最终版本', () => {
  useStudioStore.setState({ project: null, originalScene: null, scene: null, changes: [], finalSnapshot: null })
  useStudioStore.getState().createProject(draft)
  useStudioStore.getState().submitFeedback('沙发颜色太深')
  useStudioStore.getState().confirmFinal(png('B'))
  assert.equal(useStudioStore.getState().finalSnapshot?.revision, 2)

  useStudioStore.getState().submitFeedback('电视墙换成大理石')
  assert.equal(useStudioStore.getState().scene?.revision, 3)
  assert.equal(useStudioStore.getState().finalSnapshot?.revision, 2)
  assert.notEqual(useStudioStore.getState().finalSnapshot?.scene.revision, useStudioStore.getState().scene?.revision)

  const nextScreenshot = png('C')
  const result = useStudioStore.getState().confirmFinal(nextScreenshot)
  assert.equal(result.kind, 'applied')
  assert.equal(useStudioStore.getState().finalSnapshot?.revision, 3)
  assert.equal(JSON.parse(storage.get(FINAL_SNAPSHOT_KEY)!).revision, 3)
  assert.equal(JSON.parse(storage.get(FINAL_SNAPSHOT_KEY)!).screenshotDataUrl, nextScreenshot)
})

test('无效截图不会覆盖已经保存的最终结果', () => {
  const before = storage.get(FINAL_SNAPSHOT_KEY)
  const result = useStudioStore.getState().confirmFinal('not-a-png')
  assert.equal(result.kind, 'error')
  assert.equal(storage.get(FINAL_SNAPSHOT_KEY), before)
})

test('页面包含确认按钮、PNG 下载与从 Canvas 抓取最终视图的实现', () => {
  const preview = readFileSync(new URL('../src/components/Preview.tsx', import.meta.url), 'utf8')
  const canvas = readFileSync(new URL('../src/components/SceneCanvas.tsx', import.meta.url), 'utf8')
  assert.match(preview, /确认最终方案/)
  assert.match(preview, /下载最终效果 PNG/)
  assert.match(preview, /__museCaptureFinalView/)
  assert.match(canvas, /__museCaptureFinalView/)
  assert.match(canvas, /toDataURL\('image\/png'\)/)
  assert.match(canvas, /preserveDrawingBuffer: true/)
})

test('重新上传会清除旧的本地最终快照', () => {
  useStudioStore.getState().resetProject()
  assert.equal(storage.has(FINAL_SNAPSHOT_KEY), false)
  assert.equal(useStudioStore.getState().finalSnapshot, null)
  assert.equal(loadFinalSnapshot(), null)
})
