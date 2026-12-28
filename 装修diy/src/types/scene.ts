export type StyleId = 'modern' | 'nordic' | 'industrial'

export type SceneObjectType =
  | 'floor'
  | 'ceiling'
  | 'wallSegment'
  | 'roomWall'
  | 'tvWall'
  | 'sofa'
  | 'coffeeTable'
  | 'tvConsole'
  | 'tv'
  | 'rug'
  | 'floorLamp'
  | 'plant'

export type MaterialFinish =
  | 'fabric'
  | 'wood'
  | 'stone'
  | 'paint'
  | 'metal'
  | 'leather'
  | 'glass'

export interface SceneMaterial {
  name: string
  color: string
  roughness: number
  metalness: number
  finish: MaterialFinish
}

export interface SceneObject {
  id: string
  type: SceneObjectType
  name: string
  category: 'surface' | 'furniture' | 'decor'
  position: [number, number, number]
  size: [number, number, number]
  rotation?: number
  materialId: string
  variant?: string
  roomId?: string
  roomName?: string
}

export interface RoomDimensions {
  width: number
  depth: number
  height: number
}

export interface FloorplanWall {
  id: string
  /** 原图像素坐标，用于识别稿叠加显示。 */
  start: [number, number]
  end: [number, number]
  thickness: number
  kind: 'exterior' | 'interior'
}

export interface FloorplanRoom {
  id: string
  name: string
  function: '客厅' | '卧室' | '厨房' | '卫生间' | '餐厅' | '其他'
  bounds: { minX: number; minY: number; maxX: number; maxY: number }
  areaRatio: number
}

export interface FloorplanAnalysis {
  imageWidth: number
  imageHeight: number
  bounds: { minX: number; minY: number; maxX: number; maxY: number }
  primaryZone: { minX: number; minY: number; maxX: number; maxY: number }
  walls: FloorplanWall[]
  rooms: FloorplanRoom[]
  widthM: number
  depthM: number
  heightM: number
  areaM2: number
  confidence: number
  method: 'raster-wall-vectorization'
  warnings: string[]
}

export interface RoomScene {
  schemaVersion: 1
  id: string
  name: string
  styleId: StyleId
  styleName: string
  areaM2: number
  roomAreaM2: number
  dimensions: RoomDimensions
  objects: SceneObject[]
  materials: Record<string, SceneMaterial>
  revision: number
  floorplan?: {
    sourceName: string
    confidence: number
    wallCount: number
    method: FloorplanAnalysis['method']
  }
  spawn?: {
    position: [number, number, number]
    yaw: number
  }
}

export interface ProjectDraft {
  name: string
  areaM2: number
  styleId: StyleId
  floorplanName: string
  floorplanPreview?: string
  floorplanAspectRatio?: number
  floorplanAnalysis?: FloorplanAnalysis
}

export interface Project extends ProjectDraft {
  id: string
  createdAt: string
}

export interface ScenePatch {
  id: string
  operation: 'setMaterial' | 'replaceFurniture' | 'moveObject'
  targetId: string
  /** 房间级修改可以同时命中同一房间的多面墙。 */
  targetIds?: string[]
  summary: string
  material?: SceneMaterial
  objectName?: string
  variant?: string
  sizeScale?: number
  positionDelta?: [number, number, number]
}

export interface EditInterpretation {
  kind: 'patch' | 'clarify' | 'unsupported'
  message: string
  patch?: ScenePatch
}

export interface SceneChange {
  id: string
  revision: number
  command: string
  targetId: string
  targetName: string
  summary: string
  beforeMaterial: string
  afterMaterial: string
  beforeColor: string
  afterColor: string
  appliedAt: string
}

export interface FeedbackOutcome {
  kind: 'applied' | 'clarify' | 'unsupported' | 'error'
  message: string
}

export interface FinalSnapshot {
  id: string
  confirmedAt: string
  projectName: string
  revision: number
  theme: string
  screenshotDataUrl: string
  /** 首次生成的 V1，刷新后仍可继续与原方案对比。 */
  originalScene: RoomScene
  scene: RoomScene
}
