import type { SceneMaterial, StyleId } from '../types/scene'

export interface StylePreset {
  id: StyleId
  name: string
  tagline: string
  description: string
  palette: string[]
  materials: {
    wall: SceneMaterial
    floor: SceneMaterial
    sofa: SceneMaterial
    tvWall: SceneMaterial
    rug: SceneMaterial
    wood: SceneMaterial
    metal: SceneMaterial
    ceramic: SceneMaterial
  }
}

export const STYLE_PRESETS: Record<StyleId, StylePreset> = {
  modern: {
    id: 'modern',
    name: '现代简约',
    tagline: '克制 · 利落 · 留白',
    description: '暖灰基调搭配深色家具，以清晰线条和留白控制空间尺度。',
    palette: ['#e8e4dc', '#6a6865', '#2f3335', '#b9966f'],
    materials: {
      wall: { name: '暖白乳胶漆', color: '#e8e3da', roughness: 0.94, metalness: 0, finish: 'paint' },
      floor: { name: '烟熏橡木地板', color: '#8d6d51', roughness: 0.72, metalness: 0, finish: 'wood' },
      sofa: { name: '炭灰棉麻布艺', color: '#3d4143', roughness: 0.92, metalness: 0, finish: 'fabric' },
      tvWall: { name: '浅灰艺术涂料', color: '#b7b6b2', roughness: 0.84, metalness: 0, finish: 'paint' },
      rug: { name: '燕麦色短绒地毯', color: '#c4b8a6', roughness: 0.98, metalness: 0, finish: 'fabric' },
      wood: { name: '烟熏橡木', color: '#755b47', roughness: 0.68, metalness: 0, finish: 'wood' },
      metal: { name: '哑光黑金属', color: '#25282a', roughness: 0.38, metalness: 0.72, finish: 'metal' },
      ceramic: { name: '砂岩白陶', color: '#d4cdc1', roughness: 0.76, metalness: 0, finish: 'stone' },
    },
  },
  nordic: {
    id: 'nordic',
    name: '北欧',
    tagline: '明亮 · 轻盈 · 通透',
    description: '浅木、云白与雾蓝点缀，强调自然采光和轻松的生活感。',
    palette: ['#f5f3ec', '#cfb998', '#718996', '#e4d9c7'],
    materials: {
      wall: { name: '云朵白墙漆', color: '#f4f1e9', roughness: 0.94, metalness: 0, finish: 'paint' },
      floor: { name: '浅白橡木地板', color: '#d1b38d', roughness: 0.74, metalness: 0, finish: 'wood' },
      sofa: { name: '雾霾蓝棉麻', color: '#6f8794', roughness: 0.93, metalness: 0, finish: 'fabric' },
      tvWall: { name: '暖白护墙漆', color: '#e7dfd2', roughness: 0.9, metalness: 0, finish: 'paint' },
      rug: { name: '米白羊毛地毯', color: '#e3d9c9', roughness: 1, metalness: 0, finish: 'fabric' },
      wood: { name: '漂白橡木', color: '#c7a77f', roughness: 0.7, metalness: 0, finish: 'wood' },
      metal: { name: '拉丝银金属', color: '#aeb3b4', roughness: 0.32, metalness: 0.8, finish: 'metal' },
      ceramic: { name: '雾白陶器', color: '#e8e1d6', roughness: 0.78, metalness: 0, finish: 'stone' },
    },
  },
  industrial: {
    id: 'industrial',
    name: '工业风',
    tagline: '水泥 · 黑铁 · 皮革',
    description: '水泥灰、深色木与黑铁金属组合，保留粗粝但整洁的现代工业质感。',
    palette: ['#aaa59c', '#4b4742', '#242627', '#8c5d3d'],
    materials: {
      wall: { name: '清水混凝土墙面', color: '#aaa69d', roughness: 0.96, metalness: 0, finish: 'stone' },
      floor: { name: '深灰橡木地板', color: '#5c5148', roughness: 0.76, metalness: 0, finish: 'wood' },
      sofa: { name: '黑色做旧皮革', color: '#303234', roughness: 0.48, metalness: 0.04, finish: 'leather' },
      tvWall: { name: '深灰水泥艺术板', color: '#77756f', roughness: 0.88, metalness: 0, finish: 'stone' },
      rug: { name: '炭灰编织地毯', color: '#686662', roughness: 1, metalness: 0, finish: 'fabric' },
      wood: { name: '烟熏深橡木', color: '#59463a', roughness: 0.7, metalness: 0, finish: 'wood' },
      metal: { name: '黑铁金属', color: '#242627', roughness: 0.34, metalness: 0.82, finish: 'metal' },
      ceramic: { name: '深灰陶器', color: '#77746e', roughness: 0.82, metalness: 0, finish: 'stone' },
    },
  },
}

export const STYLE_LIST = Object.values(STYLE_PRESETS)
