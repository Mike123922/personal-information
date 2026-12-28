import type {
  EditInterpretation,
  MaterialFinish,
  RoomScene,
  SceneMaterial,
  SceneObject,
  SceneObjectType,
  ScenePatch,
} from '../types/scene'

interface TargetDefinition {
  type: SceneObjectType
  pattern: RegExp
}

interface ColorChoice {
  name: string
  color: string
}

const TARGETS: TargetDefinition[] = [
  { type: 'tvWall', pattern: /电视墙|电视背景墙|背景墙/ },
  { type: 'tvConsole', pattern: /电视柜/ },
  { type: 'floor', pattern: /地板|地面|木地板|地砖/ },
  { type: 'wallSegment', pattern: /墙面|墙漆|墙壁|乳胶漆/ },
  { type: 'sofa', pattern: /沙发/ },
  { type: 'coffeeTable', pattern: /茶几|咖啡桌/ },
  { type: 'rug', pattern: /地毯/ },
  { type: 'floorLamp', pattern: /落地灯|灯具/ },
  { type: 'plant', pattern: /绿植|盆栽|植物/ },
]

const COLORS: Array<{ pattern: RegExp; choice: ColorChoice }> = [
  { pattern: /奶油白|奶白/, choice: { name: '奶油白', color: '#efe6d6' } },
  { pattern: /浅米色|浅米|米白色|米白/, choice: { name: '浅米色', color: '#d8c7ad' } },
  { pattern: /浅色/, choice: { name: '浅色', color: '#d8c7ad' } },
  { pattern: /燕麦色|燕麦/, choice: { name: '燕麦色', color: '#cdbba3' } },
  { pattern: /米色|米黄/, choice: { name: '暖米色', color: '#cdbb9f' } },
  { pattern: /象牙白|暖白|白色|白/, choice: { name: '暖白色', color: '#f0ece3' } },
  { pattern: /浅灰色?|浅灰/, choice: { name: '浅灰色', color: '#c7c6c2' } },
  { pattern: /深灰色?|深灰/, choice: { name: '深灰色', color: '#4b4e51' } },
  { pattern: /灰色?|灰/, choice: { name: '中性灰', color: '#8b8d8e' } },
  { pattern: /鼠尾草绿|浅绿色?|浅绿/, choice: { name: '鼠尾草绿', color: '#879b80' } },
  { pattern: /绿色?|绿/, choice: { name: '自然绿', color: '#738b70' } },
  { pattern: /雾霾蓝|浅蓝色?|浅蓝/, choice: { name: '雾霾蓝', color: '#728998' } },
  { pattern: /蓝色?|蓝/, choice: { name: '静谧蓝', color: '#607d92' } },
  { pattern: /焦糖|棕色?|棕/, choice: { name: '焦糖棕', color: '#7b4d32' } },
  { pattern: /胡桃|深木色|深咖|咖色/, choice: { name: '深胡桃', color: '#604331' } },
  { pattern: /原木|浅木色|木色/, choice: { name: '浅原木', color: '#bb956b' } },
  { pattern: /黑色?|黑/, choice: { name: '经典黑', color: '#25282a' } },
]

const FINISHES: Array<{
  pattern: RegExp
  finish: MaterialFinish
  label: string
  roughness: number
  metalness: number
}> = [
  { pattern: /大理石|岩板|石材/, finish: 'stone', label: '大理石岩板', roughness: 0.27, metalness: 0 },
  { pattern: /真皮|头层牛皮|皮质|皮革|皮沙发/, finish: 'leather', label: '头层牛皮', roughness: 0.5, metalness: 0 },
  { pattern: /布艺|棉麻|织物|绒布/, finish: 'fabric', label: '棉麻布艺', roughness: 0.94, metalness: 0 },
  { pattern: /木地板|实木|原木|木饰面|木质|木纹/, finish: 'wood', label: '自然木饰面', roughness: 0.72, metalness: 0 },
  { pattern: /乳胶漆|墙漆|微水泥|艺术漆/, finish: 'paint', label: '细腻墙漆', roughness: 0.93, metalness: 0 },
]

function targetFor(text: string, scene: RoomScene, selectedId?: string | null) {
  const matches = TARGETS.filter(target => target.pattern.test(text))
    .map(target => scene.objects.find(item => item.type === target.type))
    .filter((item): item is SceneObject => Boolean(item))
  const unique = [...new Map(matches.map(item => [item.id, item])).values()]
  if (unique.length === 1) return unique[0]
  if (unique.length > 1) return { ambiguous: unique } as const
  if (selectedId && /它|这个|当前|这件|该对象/.test(text)) {
    return scene.objects.find(item => item.id === selectedId) ?? null
  }
  return null
}

function defaultColor(finish?: MaterialFinish): ColorChoice {
  if (finish === 'stone') return { name: '雪山白', color: '#d9d5cd' }
  if (finish === 'leather') return { name: '焦糖棕', color: '#784b32' }
  if (finish === 'fabric') return { name: '燕麦米', color: '#cfbea6' }
  if (finish === 'wood') return { name: '浅橡木', color: '#c5a37b' }
  if (finish === 'paint') return { name: '暖白色', color: '#eee9df' }
  return { name: '柔和中性色', color: '#b8aa98' }
}

function lighterColor(targetType: SceneObjectType): ColorChoice {
  if (targetType === 'tvWall') return { name: '雪山白', color: '#dedbd3' }
  if (targetType === 'floor') return { name: '浅橡木', color: '#c9ab86' }
  if (targetType === 'rug') return { name: '奶油米', color: '#ded2bd' }
  return { name: '燕麦米', color: '#d2c1a8' }
}

function makeMaterial(target: SceneObject, current: SceneMaterial, text: string) {
  const colorChoice = COLORS.find(item => item.pattern.test(text))?.choice
  const finishChoice = FINISHES.find(item => item.pattern.test(text))
  const wantsLighter = /太深|太暗|暗沉|颜色深|偏深|更浅/.test(text)
  if (!colorChoice && !finishChoice && !wantsLighter) return null

  const color = colorChoice ?? (wantsLighter ? lighterColor(target.type) : defaultColor(finishChoice?.finish))
  const finish = finishChoice?.finish ?? current.finish
  const name = finishChoice
    ? `${color.name}${finishChoice.label}`
    : target.type === 'sofa'
      ? `${color.name}棉麻布艺`
      : target.type === 'tvWall'
        ? `${color.name}艺术墙板`
        : target.type === 'floor'
          ? `${color.name}木地板`
          : target.type === 'rug'
            ? `${color.name}短绒地毯`
            : target.type === 'roomWall'
              ? `${color.name}墙漆`
            : `${color.name}饰面`

  return {
    name,
    color: color.color,
    roughness: finishChoice?.roughness ?? (target.type === 'tvWall' ? 0.76 : 0.9),
    metalness: finishChoice?.metalness ?? 0,
    finish,
  } satisfies SceneMaterial
}

export function interpretEditCommand(
  input: string,
  scene: RoomScene,
  selectedId?: string | null,
): EditInterpretation {
  const text = typeof input === 'string' ? input.normalize('NFKC').trim().replace(/\s+/g, ' ') : ''
  if (!text) {
    return { kind: 'clarify', message: '请写下你希望局部修改的颜色、材质或家具款式。' }
  }
  if (/拆墙|拆掉.{0,6}墙|拆除.{0,6}墙|墙.{0,4}拆掉|墙.{0,4}拆除|砸墙|打通|新增.{0,6}房间|改户型|换窗户|移动门窗/.test(text)) {
    return {
      kind: 'unsupported',
      message: '当前只支持颜色、材质和家具款式修改，不修改墙体、门窗或房间结构；方案保持不变。',
    }
  }

  const roomName = ['客厅', '餐厅', '卧室', '厨房', '卫生间'].find(name => text.includes(name))
  if (roomName && /地板|地面/.test(text)) {
    const target = scene.objects.find(item => item.type === 'floor' && item.roomName === roomName)
    if (!target) return { kind: 'clarify', message: `当前户型中没有找到“${roomName}”的地面对象。` }
    const material = makeMaterial(target, scene.materials[target.materialId], text)
    if (!material) return { kind: 'clarify', message: `已找到${roomName}地面，请说明目标颜色或材质，例如“换成浅色木纹”。` }
    return {
      kind: 'patch',
      patch: {
        id: `patch-${crypto.randomUUID()}`,
        operation: 'setMaterial',
        targetId: target.id,
        summary: `只替换${roomName}地面的材质`,
        material,
      },
      message: `只将“${roomName}地面”的材质改为“${material.name}”，其他房间和家具保持不变。`,
    }
  }

  if (roomName && /墙面|墙漆|墙壁|刷墙|墙.{0,2}刷/.test(text)) {
    const targets = scene.objects.filter(item => item.type === 'roomWall' && item.roomName === roomName)
    if (!targets.length) return { kind: 'clarify', message: `当前户型中没有找到“${roomName}”的墙面。` }
    const material = makeMaterial(targets[0], scene.materials[targets[0].materialId], text)
    if (!material) return { kind: 'clarify', message: `已找到${roomName}墙面，请说明目标颜色或材质，例如“刷米白”。` }
    return {
      kind: 'patch',
      patch: {
        id: `patch-${crypto.randomUUID()}`,
        operation: 'setMaterial',
        targetId: targets[0].id,
        targetIds: targets.map(item => item.id),
        summary: `只替换${roomName}墙面的材质`,
        material,
      },
      message: `只将“${roomName}墙面”的材质改为“${material.name}”，其他房间、地面和家具保持不变。`,
    }
  }

  const resolved = targetFor(text, scene, selectedId)
  if (resolved && 'ambiguous' in resolved) {
    return {
      kind: 'clarify',
      message: `这句话提到了“${resolved.ambiguous.map(item => item.name).join('、')}”。为避免误改，请一次只提一个对象。`,
    }
  }
  if (!resolved) {
    return {
      kind: 'clarify',
      message: '还不确定要修改哪里。请点名“沙发”“电视墙”“地毯”等对象，或先选中对象再说“把这个颜色调浅”。',
    }
  }
  if (resolved.category === 'surface' && resolved.type !== 'floor' && resolved.type !== 'tvWall' && resolved.type !== 'wallSegment') {
    return { kind: 'clarify', message: `“${resolved.name}”暂不支持这种局部修改。` }
  }

  const currentMaterial = scene.materials[resolved.materialId]
  const nextMaterial = makeMaterial(resolved, currentMaterial, text)
  if (!nextMaterial) {
    return {
      kind: 'clarify',
      message: `已找到“${resolved.name}”，但还不能确定改成什么。请补充颜色或材质，例如“换成浅米色布艺”或“换成大理石”。`,
    }
  }

  const replacing =
    resolved.category === 'furniture' &&
    (/(换成|换一个|换一张|改成).*(沙发|茶几|电视柜)/.test(text) ||
      (resolved.type === 'sofa' && /(布艺沙发|皮沙发|真皮沙发|小沙发|小一点的沙发)/.test(text)))
  const patch: ScenePatch = {
    id: `patch-${crypto.randomUUID()}`,
    operation: replacing ? 'replaceFurniture' : 'setMaterial',
    targetId: resolved.id,
    summary: replacing ? `替换${resolved.name}的款式与材质` : `只替换${resolved.name}的材质`,
    material: nextMaterial,
    ...(replacing
      ? {
          objectName: `${nextMaterial.name}${resolved.type === 'sofa' ? '沙发' : ''}`,
          variant: `${nextMaterial.name}${resolved.type === 'sofa' ? '沙发' : ''}`,
          sizeScale: /小一点|小沙发/.test(text) ? 0.88 : 1,
        }
      : {}),
  }
  return {
    kind: 'patch',
    patch,
    message: replacing
      ? `将替换“${resolved.name}”的款式与材质，并保留其他对象。`
      : `只将“${resolved.name}”的材质改为“${nextMaterial.name}”，其他对象保持不变。`,
  }
}
