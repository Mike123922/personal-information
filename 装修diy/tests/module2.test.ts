import test from 'node:test'
import assert from 'node:assert/strict'
import { interpretEditCommand } from '../src/lib/editor'
import { applyScenePatch, cloneScene, createScene } from '../src/lib/scene'
import { useStudioStore } from '../src/store/studio'
import type { FloorplanAnalysis, Project, ProjectDraft, RoomScene } from '../src/types/scene'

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
    rooms: [
      { id: 'room-1', name: '客厅', function: '客厅', bounds: { minX: 40, minY: 40, maxX: 450, maxY: 560 }, areaRatio: 0.7 },
      { id: 'room-2', name: '卧室', function: '卧室', bounds: { minX: 520, minY: 40, maxX: 760, maxY: 560 }, areaRatio: 0.3 },
    ],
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
  name: '模块二虚构住宅',
  areaM2: 96,
  styleId: 'modern',
  floorplanName: '虚构户型.png',
  floorplanAspectRatio: 1.5,
  floorplanAnalysis: analysis(),
}

const project: Project = {
  ...draft,
  id: 'module2-test',
  createdAt: '2026-01-01T00:00:00.000Z',
}

function freshScene() {
  return createScene(project, analysis())
}

function unchangedObjectSnapshots(scene: RoomScene, exceptId: string) {
  return scene.objects.filter(item => item.id !== exceptId).map(item => structuredClone(item))
}

test('“沙发颜色太深”只修改沙发的材质，未提及对象和位置不变', () => {
  const original = freshScene()
  const originalCopy = cloneScene(original)
  const result = interpretEditCommand('沙发颜色太深', original)
  assert.equal(result.kind, 'patch')
  assert.equal(result.patch?.targetId, 'sofa')
  assert.equal(result.patch?.operation, 'setMaterial')

  const modified = applyScenePatch(original, result.patch!)
  const beforeSofa = original.objects.find(item => item.id === 'sofa')!
  const afterSofa = modified.objects.find(item => item.id === 'sofa')!
  assert.notEqual(original.materials[beforeSofa.materialId].color, modified.materials[afterSofa.materialId].color)
  assert.deepEqual(afterSofa.position, beforeSofa.position)
  assert.deepEqual(afterSofa.size, beforeSofa.size)
  assert.deepEqual(unchangedObjectSnapshots(modified, 'sofa'), unchangedObjectSnapshots(original, 'sofa'))
  assert.deepEqual(original, originalCopy, '原始场景不能被原地修改')
  assert.equal(modified.revision, 2)
})

test('“电视墙换成大理石”只替换电视墙材质并保留其他表面', () => {
  const original = freshScene()
  const result = interpretEditCommand('电视墙换成大理石', original)
  assert.equal(result.kind, 'patch')
  assert.equal(result.patch?.targetId, 'tv-wall')
  const modified = applyScenePatch(original, result.patch!)
  const tvWall = modified.objects.find(item => item.id === 'tv-wall')!
  const material = modified.materials[tvWall.materialId]
  assert.equal(material.finish, 'stone')
  assert.ok(material.roughness < 0.3)
  assert.match(material.name, /大理石/)
  assert.deepEqual(unchangedObjectSnapshots(modified, 'tv-wall'), unchangedObjectSnapshots(original, 'tv-wall'))
  assert.equal(modified.materials['mat-wall-structure'].name, original.materials['mat-wall-structure'].name)
})

test('“客厅地板换浅色木纹”只修改客厅地面材质', () => {
  const original = freshScene()
  const result = interpretEditCommand('客厅地板换浅色木纹', original)
  assert.equal(result.kind, 'patch')
  assert.equal(result.patch?.targetId, 'floor-room-1')
  const modified = applyScenePatch(original, result.patch!)
  const livingFloor = modified.objects.find(item => item.id === 'floor-room-1')!
  assert.equal(modified.materials[livingFloor.materialId].finish, 'wood')
  assert.notEqual(modified.materials[livingFloor.materialId].name, original.materials[livingFloor.materialId].name)
  assert.deepEqual(unchangedObjectSnapshots(modified, 'floor-room-1'), unchangedObjectSnapshots(original, 'floor-room-1'))
})

test('“卧室墙刷米白”只替换卧室墙面板，不影响客厅墙面', () => {
  const original = freshScene()
  const result = interpretEditCommand('卧室墙刷米白', original)
  assert.equal(result.kind, 'patch')
  const bedroomWalls = original.objects.filter(item => item.type === 'roomWall' && item.roomName === '卧室')
  const livingWalls = original.objects.filter(item => item.type === 'roomWall' && item.roomName === '客厅')
  assert.deepEqual(result.patch?.targetIds, bedroomWalls.map(item => item.id))

  const modified = applyScenePatch(original, result.patch!)
  for (const before of bedroomWalls) {
    const after = modified.objects.find(item => item.id === before.id)!
    assert.equal(modified.materials[after.materialId].finish, 'paint')
    assert.match(modified.materials[after.materialId].name, /米白|浅米/)
  }
  for (const before of livingWalls) {
    const after = modified.objects.find(item => item.id === before.id)!
    assert.equal(after.materialId, before.materialId)
    assert.deepEqual(modified.materials[before.materialId], original.materials[before.materialId])
  }
})

test('家具替换会更新款式和材质，但不改变未提及家具', () => {
  const original = freshScene()
  const result = interpretEditCommand('沙发换成浅米色布艺沙发', original)
  assert.equal(result.kind, 'patch')
  assert.equal(result.patch?.operation, 'replaceFurniture')
  const modified = applyScenePatch(original, result.patch!)
  const sofa = modified.objects.find(item => item.id === 'sofa')!
  assert.match(sofa.name, /浅米色.*布艺沙发/)
  assert.equal(modified.materials[sofa.materialId].finish, 'fabric')
  assert.deepEqual(unchangedObjectSnapshots(modified, 'sofa'), unchangedObjectSnapshots(original, 'sofa'))
})

test('含糊的多对象意见与结构改造都不会修改当前方案', () => {
  const scene = freshScene()
  const ambiguous = interpretEditCommand('沙发和地毯都换成浅色', scene)
  assert.equal(ambiguous.kind, 'clarify')
  assert.equal(ambiguous.patch, undefined)
  const structural = interpretEditCommand('把电视墙拆掉', scene)
  assert.equal(structural.kind, 'unsupported')
  assert.equal(structural.patch, undefined)
})

test('连续局部修改始终保留不可变原方案，并可生成逐次前后差异', () => {
  useStudioStore.setState({
    project: null,
    originalScene: null,
    scene: null,
    changes: [],
  })
  useStudioStore.getState().createProject(draft)
  const initial = useStudioStore.getState()
  const baseline = cloneScene(initial.originalScene!)
  const originalSofaMaterial = baseline.materials[baseline.objects.find(item => item.id === 'sofa')!.materialId]
  const originalTvWallMaterial = baseline.materials[baseline.objects.find(item => item.id === 'tv-wall')!.materialId]

  const first = initial.submitFeedback('沙发颜色太深')
  assert.equal(first.kind, 'applied')
  const afterFirst = useStudioStore.getState()
  assert.equal(afterFirst.scene?.revision, 2)
  assert.equal(afterFirst.changes.length, 1)
  assert.equal(afterFirst.changes[0].targetId, 'sofa')
  assert.equal(afterFirst.changes[0].beforeMaterial, originalSofaMaterial.name)
  assert.notEqual(afterFirst.changes[0].afterMaterial, originalSofaMaterial.name)
  assert.deepEqual(afterFirst.originalScene, baseline)

  const second = afterFirst.submitFeedback('电视墙换成大理石')
  assert.equal(second.kind, 'applied')
  const afterSecond = useStudioStore.getState()
  assert.equal(afterSecond.scene?.revision, 3)
  assert.equal(afterSecond.changes.length, 2)
  assert.equal(afterSecond.changes[1].targetId, 'tv-wall')
  assert.notEqual(afterSecond.changes[1].afterMaterial, originalTvWallMaterial.name)
  assert.deepEqual(afterSecond.originalScene, baseline, '原方案在多次修改后仍必须保持 V1')

  afterSecond.restoreOriginal()
  const restored = useStudioStore.getState()
  assert.deepEqual(restored.scene, baseline)
  assert.equal(restored.changes.length, 0)
  assert.deepEqual(restored.originalScene, baseline)
})

test('无效意见不会改变当前场景对象引用或修改记录', () => {
  useStudioStore.setState({ project: null, originalScene: null, scene: null, changes: [] })
  useStudioStore.getState().createProject(draft)
  const before = useStudioStore.getState()
  const outcome = before.submitFeedback('把房间扩大一点')
  const after = useStudioStore.getState()
  assert.notEqual(outcome.kind, 'applied')
  assert.equal(after.scene, before.scene)
  assert.equal(after.changes.length, 0)
  assert.deepEqual(after.originalScene, before.originalScene)
})
