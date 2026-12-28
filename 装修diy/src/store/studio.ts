import { create } from 'zustand'
import { interpretEditCommand } from '../lib/editor'
import { applyScenePatch, cloneScene, createScene } from '../lib/scene'
import type {
  FeedbackOutcome,
  FinalSnapshot,
  Project,
  ProjectDraft,
  RoomScene,
  SceneChange,
} from '../types/scene'

export const FINAL_SNAPSHOT_KEY = 'muse-final-snapshot-v2'

export function loadFinalSnapshot(): FinalSnapshot | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(FINAL_SNAPSHOT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as FinalSnapshot
    if (
      !parsed ||
      typeof parsed.screenshotDataUrl !== 'string' ||
      !parsed.screenshotDataUrl.startsWith('data:image/png;base64,') ||
      !parsed.scene ||
      !Array.isArray(parsed.scene.objects) ||
      !parsed.originalScene ||
      !Array.isArray(parsed.originalScene.objects)
    ) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

const savedFinal = loadFinalSnapshot()

function projectFromSnapshot(snapshot: FinalSnapshot): Project {
  return {
    id: `saved-${snapshot.id}`,
    name: snapshot.projectName,
    areaM2: snapshot.scene.areaM2,
    styleId: snapshot.scene.styleId,
    floorplanName: '本地保存的最终方案',
    createdAt: snapshot.confirmedAt,
  }
}

interface StudioState {
  project: Project | null
  /** 首次生成后不再改动的对比基线。 */
  originalScene: RoomScene | null
  /** 当前 3D 展示使用的方案，可连续应用局部补丁。 */
  scene: RoomScene | null
  changes: SceneChange[]
  /** 最近一次点击“确认最终方案”后保存到本地的最终结果。 */
  finalSnapshot: FinalSnapshot | null
  createProject: (draft: ProjectDraft) => void
  submitFeedback: (text: string, selectedId?: string | null) => FeedbackOutcome
  confirmFinal: (screenshotDataUrl: string) => FeedbackOutcome
  restoreOriginal: () => void
  resetProject: () => void
}

export const useStudioStore = create<StudioState>((set, get) => ({
  project: savedFinal ? projectFromSnapshot(savedFinal) : null,
  originalScene: savedFinal ? cloneScene(savedFinal.originalScene) : null,
  scene: savedFinal ? cloneScene(savedFinal.scene) : null,
  changes: [],
  finalSnapshot: savedFinal,

  createProject: draft => {
    try {
      localStorage.removeItem(FINAL_SNAPSHOT_KEY)
    } catch {
      // 非浏览器测试环境无需清理本地存储。
    }
    const project: Project = {
      ...draft,
      id: `project-${crypto.randomUUID()}`,
      createdAt: new Date().toISOString(),
    }
    const scene = createScene(project)
    set({
      project,
      originalScene: cloneScene(scene),
      scene,
      changes: [],
      finalSnapshot: null,
    })
  },

  submitFeedback: (text, selectedId) => {
    const current = get().scene
    if (!current) return { kind: 'error', message: '当前没有可修改的 3D 方案。' }
    const interpretation = interpretEditCommand(text, current, selectedId)
    if (interpretation.kind !== 'patch') {
      return { kind: interpretation.kind, message: interpretation.message }
    }
    if (!interpretation.patch) {
      return { kind: 'error', message: '没有生成可执行的修改，原方案保持不变。' }
    }

    const patch = interpretation.patch
    const beforeObject = current.objects.find(item => item.id === patch.targetId)
    const beforeMaterial = beforeObject ? current.materials[beforeObject.materialId] : null
    try {
      const next = applyScenePatch(current, patch)
      const afterObject = next.objects.find(item => item.id === patch.targetId)
      const afterMaterial = afterObject ? next.materials[afterObject.materialId] : null
      if (!beforeObject || !beforeMaterial || !afterObject || !afterMaterial) {
        throw new Error('目标对象数据不完整，原方案保持不变')
      }
      const change: SceneChange = {
        id: patch.id,
        command: text.trim(),
        revision: next.revision,
        targetId: patch.targetId,
        targetName: afterObject.name,
        summary: patch.summary,
        beforeMaterial: beforeMaterial.name,
        afterMaterial: afterMaterial.name,
        beforeColor: beforeMaterial.color,
        afterColor: afterMaterial.color,
        appliedAt: new Date().toISOString(),
      }
      set(state => ({ scene: next, changes: [...state.changes, change] }))
      return { kind: 'applied', message: interpretation.message }
    } catch (error) {
      return {
        kind: 'error',
        message: error instanceof Error ? error.message : '修改未应用，原方案保持不变。',
      }
    }
  },

  confirmFinal: screenshotDataUrl => {
    const { project, originalScene, scene } = get()
    if (!project || !originalScene || !scene) return { kind: 'error', message: '当前没有可确认的 3D 方案。' }
    if (!screenshotDataUrl.startsWith('data:image/png;base64,')) {
      return { kind: 'error', message: '当前 3D 视角截图失败，请调整视角后重新确认。' }
    }
    const snapshot: FinalSnapshot = {
      id: crypto.randomUUID(),
      confirmedAt: new Date().toISOString(),
      projectName: project.name,
      revision: scene.revision,
      theme: scene.styleName,
      screenshotDataUrl,
      originalScene: cloneScene(originalScene),
      scene: cloneScene(scene),
    }
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(FINAL_SNAPSHOT_KEY, JSON.stringify(snapshot))
      } catch {
        return { kind: 'error', message: '浏览器本地存储空间不足，最终方案尚未保存。' }
      }
    }
    set({ finalSnapshot: snapshot })
    return {
      kind: 'applied',
      message: `最终方案 V${scene.revision} 已保存到本地，并已生成当前视角 PNG。`,
    }
  },

  restoreOriginal: () => {
    const original = get().originalScene
    if (!original) return
    set({ scene: cloneScene(original), changes: [] })
  },

  resetProject: () => {
    try {
      localStorage.removeItem(FINAL_SNAPSHOT_KEY)
    } catch {
      // 非浏览器测试环境无需处理本地存储。
    }
    set({ project: null, originalScene: null, scene: null, changes: [], finalSnapshot: null })
  },
}))
