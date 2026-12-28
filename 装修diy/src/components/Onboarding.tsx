import { useMemo, useRef, useState } from 'react'
import { AlertTriangle, ArrowLeft, ArrowRight, Check, ImagePlus, Ruler, ScanLine, Sparkles, UploadCloud, WandSparkles } from 'lucide-react'
import { STYLE_LIST, STYLE_PRESETS } from '../data/styles'
import { analyzeFloorplan } from '../lib/floorplan'
import { estimateRoomDimensions } from '../lib/scene'
import { useStudioStore } from '../store/studio'
import type { FloorplanAnalysis, ProjectDraft, StyleId } from '../types/scene'

const SAMPLE_PLAN = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><rect width="1200" height="800" fill="#f5f1e9"/><g fill="none" stroke="#24272a" stroke-width="18" stroke-linecap="square"><rect x="120" y="100" width="960" height="600"/><path d="M650 100v250M650 470v230M650 350h190M920 100v150M920 610v90"/><path d="M300 100v155M400 100v155M820 350v90" stroke="#8b8d88" stroke-width="9"/><path d="M120 380h125M955 610h125" stroke="#8b8d88" stroke-width="9"/></g><g fill="#7d837c" font-family="Arial, sans-serif" font-size="26" text-anchor="middle"><text x="345" y="385">LIVING</text><text x="340" y="420">客厅</text><text x="785" y="340">DINING</text><text x="785" y="375">餐厅</text><text x="785" y="540">BEDROOM</text><text x="785" y="575">卧室</text><text x="1010" y="180">BALCONY</text></g><g fill="#d6cabb"><rect x="245" y="430" width="210" height="70" rx="14"/><rect x="315" y="280" width="100" height="58" rx="8"/></g><g fill="#9baa98"><path d="M980 220h105v260h-105z" opacity=".55"/></g></svg>`
const SAMPLE_PREVIEW = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(SAMPLE_PLAN)}`

function fileToDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('户型图读取失败'))
    reader.readAsDataURL(file)
  })
}

function imageAspectRatio(dataUrl: string) {
  return new Promise<number>(resolve => {
    const image = new Image()
    image.onload = () => resolve(image.naturalWidth / image.naturalHeight)
    image.onerror = () => resolve(1.35)
    image.src = dataUrl
  })
}

export function Onboarding() {
  const createProject = useStudioStore(state => state.createProject)
  const [name, setName] = useState('云栖公寓')
  const [areaM2, setAreaM2] = useState(96)
  const [styleId, setStyleId] = useState<StyleId>('modern')
  const [floorplanName, setFloorplanName] = useState('')
  const [floorplanPreview, setFloorplanPreview] = useState('')
  const [floorplanAspectRatio, setFloorplanAspectRatio] = useState(1.35)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [analysis, setAnalysis] = useState<FloorplanAnalysis | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const estimated = useMemo(
    () => estimateRoomDimensions(areaM2, floorplanAspectRatio),
    [areaM2, floorplanAspectRatio],
  )

  async function acceptFile(file?: File) {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('请上传 JPG、PNG 或 WEBP 户型图。')
      return
    }
    if (file.size > 12 * 1024 * 1024) {
      setError('户型图请控制在 12 MB 以内。')
      return
    }
    setError('')
    setFloorplanName(file.name)
    const preview = await fileToDataUrl(file)
    setFloorplanPreview(preview)
    setFloorplanAspectRatio(await imageAspectRatio(preview))
  }

  function useSamplePlan() {
    setFloorplanName('示例户型 · 两室一厅')
    setFloorplanPreview(SAMPLE_PREVIEW)
    setFloorplanAspectRatio(1200 / 800)
    setError('')
  }

  async function analyze() {
    if (!Number.isFinite(areaM2) || areaM2 < 25 || areaM2 > 500) {
      setError('住宅面积请输入 25–500㎡ 之间的数字。')
      return
    }
    if (!floorplanPreview) {
      setError('请先上传户型图，或使用虚构示例。')
      return
    }
    setAnalyzing(true)
    setError('')
    try {
      setAnalysis(await analyzeFloorplan(floorplanPreview, areaM2))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '户型图识别失败，请更换清晰的电子户型图。')
    } finally {
      setAnalyzing(false)
    }
  }

  function generate() {
    if (!analysis) return
    const draft: ProjectDraft = {
      name: name.trim() || '未命名住宅',
      areaM2,
      styleId,
      floorplanName,
      floorplanPreview,
      floorplanAspectRatio,
      floorplanAnalysis: analysis,
    }
    createProject(draft)
  }

  function renameRoom(roomId: string, value: FloorplanAnalysis['rooms'][number]['function']) {
    setAnalysis(current =>
      current
        ? {
            ...current,
            rooms: current.rooms.map(room =>
              room.id === roomId ? { ...room, function: value, name: value } : room,
            ),
          }
        : current,
    )
  }

  if (analysis) {
    const planWidth = analysis.bounds.maxX - analysis.bounds.minX
    const planDepth = analysis.bounds.maxY - analysis.bounds.minY
    const zoneWidthM = ((analysis.primaryZone.maxX - analysis.primaryZone.minX) / planWidth) * analysis.widthM
    const zoneDepthM = ((analysis.primaryZone.maxY - analysis.primaryZone.minY) / planDepth) * analysis.depthM
    return (
      <main className="onboarding-shell">
        <header className="brand-row">
          <div className="brand">
            <span className="brand-mark"><span>M</span></span>
            <div><strong>MUSE</strong><small>INTERIOR STUDIO</small></div>
          </div>
          <div className="module-label"><ScanLine size={14} /> 户型矢量化确认</div>
        </header>
        <section className="analysis-review-grid">
          <div className="analysis-plan-card">
            <div className="analysis-card-heading">
              <div><small>VECTORIZED FLOORPLAN</small><h2>识别墙线确认</h2></div>
              <span className={`confidence-pill ${analysis.confidence < 0.72 ? 'low' : ''}`}>置信度 {Math.round(analysis.confidence * 100)}%</span>
            </div>
            <div className="analysis-image" style={{ aspectRatio: `${analysis.imageWidth} / ${analysis.imageHeight}` }}>
              <img src={floorplanPreview} alt="待识别户型图" />
              <svg viewBox={`0 0 ${analysis.imageWidth} ${analysis.imageHeight}`} preserveAspectRatio="none" aria-label="识别出的墙线">
                {analysis.walls.map(wall => (
                  <line
                    key={wall.id}
                    x1={wall.start[0]}
                    y1={wall.start[1]}
                    x2={wall.end[0]}
                    y2={wall.end[1]}
                    className={wall.kind}
                  />
                ))}
                {analysis.rooms.map(room => (
                  <rect
                    key={room.id}
                    x={room.bounds.minX}
                    y={room.bounds.minY}
                    width={room.bounds.maxX - room.bounds.minX}
                    height={room.bounds.maxY - room.bounds.minY}
                  />
                ))}
              </svg>
            </div>
            <div className="analysis-legend">
              <span><i className="exterior" /> 识别外墙</span>
              <span><i className="interior" /> 识别内墙</span>
              <span><i className="zone" /> 自动选择的主空间</span>
            </div>
          </div>

          <div className="analysis-confirm-panel">
            <div className="eyebrow"><ScanLine size={15} /> 不再使用固定示例户型</div>
            <h1>这些墙线将直接生成 3D 空间</h1>
            <p className="lead">
              系统从上传图中提取了 <strong>{analysis.walls.length}</strong> 段水平/垂直墙线，并按住宅面积{' '}
              <strong>{analysis.areaM2}㎡</strong> 校准为 <strong>{analysis.widthM.toFixed(1)} × {analysis.depthM.toFixed(1)} m</strong>。
            </p>
            <div className="analysis-metrics">
              <div><small>检测墙体</small><strong>{analysis.walls.length} 段</strong></div>
              <div><small>主空间</small><strong>{zoneWidthM.toFixed(1)} × {zoneDepthM.toFixed(1)} m</strong></div>
              <div><small>默认层高</small><strong>{analysis.heightM} m</strong></div>
              <div><small>识别方法</small><strong>墙线矢量化</strong></div>
            </div>
            <div className="detected-room-list">
              <div><small>DETECTED ROOMS</small><strong>确认房间名称</strong></div>
              {analysis.rooms.map(room => (
                <label key={room.id}>
                  <span>{room.id.replace('room-', '房间 ')} · {Math.round(room.areaRatio * 100)}%</span>
                  <select value={room.function} onChange={event => renameRoom(room.id, event.target.value as FloorplanAnalysis['rooms'][number]['function'])}>
                    {['客厅', '卧室', '厨房', '卫生间', '餐厅', '其他'].map(value => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <div className="analysis-warnings">
              {analysis.warnings.map(warning => <p key={warning}><AlertTriangle size={14} /> {warning}</p>)}
            </div>
            {error && <div className="form-error">{error}</div>}
            <button className="primary-button wide" onClick={generate}>
              <Sparkles size={18} /> 确认墙线并生成真实 3D <ArrowRight size={18} />
            </button>
            <button className="ghost-button analysis-back" onClick={() => setAnalysis(null)}>
              <ArrowLeft size={16} /> 返回重新选择图片
            </button>
          </div>
        </section>
      </main>
    )
  }

  return (
    <main className="onboarding-shell">
      <header className="brand-row">
        <div className="brand">
          <span className="brand-mark"><span>M</span></span>
          <div>
            <strong>MUSE</strong>
            <small>INTERIOR STUDIO</small>
          </div>
        </div>
        <div className="module-label"><Sparkles size={14} /> 模块一 · 3D 方案生成</div>
      </header>

      <section className="hero-grid">
        <div className="hero-copy">
          <div className="eyebrow"><WandSparkles size={15} /> 从户型图开始</div>
          <h1>上传户型，看见未来的家。</h1>
          <p>
            填写住宅面积并选择装修风格，提交后立即生成可在普通浏览器中拖动、旋转和缩放查看的交互式 3D 装修方案。
          </p>
          <div className="feature-row">
            <span><i>01</i> 上传户型图</span>
            <span><i>02</i> 选择装修风格</span>
            <span><i>03</i> 拖动查看 3D</span>
          </div>
          <div className="room-preview">
            <div className="room-preview-shape">
              <span className="room-wall" />
              <span className="room-floor" />
              <span className="room-sofa" />
              <span className="room-table" />
              <span className="room-lamp" />
            </div>
            <div className="room-preview-caption">
              <span>普通浏览器里的交互式 3D</span>
              <div><i /> 可拖动视角</div>
            </div>
          </div>
        </div>

        <div className="creation-card">
          <div className="card-heading">
            <div>
              <small>NEW 3D CONCEPT</small>
              <h2>创建装修方案</h2>
            </div>
            <span className="private-pill">本地演示</span>
          </div>

          <label className="field-label" htmlFor="project-name">项目名称</label>
          <input
            id="project-name"
            className="text-input"
            value={name}
            maxLength={30}
            onChange={event => setName(event.target.value)}
            placeholder="例如：云栖公寓"
          />

          <label className="field-label">上传户型图</label>
          <div
            className={`upload-zone ${dragging ? 'dragging' : ''} ${floorplanPreview ? 'has-file' : ''}`}
            onDragEnter={event => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragOver={event => event.preventDefault()}
            onDragLeave={() => setDragging(false)}
            onDrop={event => {
              event.preventDefault()
              setDragging(false)
              void acceptFile(event.dataTransfer.files[0])
            }}
          >
            <input
              ref={inputRef}
              hidden
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={event => void acceptFile(event.target.files?.[0])}
            />
            {floorplanPreview ? (
              <>
                <img src={floorplanPreview} alt="户型图预览" />
                <div className="upload-file-meta">
                  <span><ImagePlus size={15} /> {floorplanName}</span>
                  <button onClick={() => inputRef.current?.click()}>更换</button>
                </div>
              </>
            ) : (
              <button className="upload-empty" onClick={() => inputRef.current?.click()}>
                <span className="upload-icon"><UploadCloud size={24} /></span>
                <strong>点击或拖拽上传户型图</strong>
                <small>支持 JPG、PNG、WEBP，最大 12 MB</small>
              </button>
            )}
          </div>
          <button className="sample-link" onClick={useSamplePlan}>
            没有户型图？使用虚构示例
          </button>

          <div className="two-column-fields">
            <label>
              <span className="field-label">房屋面积</span>
              <div className="unit-input">
                <Ruler size={16} />
                <input
                  aria-label="房屋面积"
                  type="number"
                  min={25}
                  max={500}
                  value={areaM2}
                  onChange={event => setAreaM2(Number(event.target.value))}
                />
                <b>㎡</b>
              </div>
            </label>
            <div>
              <span className="field-label">将生成的客餐厅</span>
              <div className="estimate-box">
                <strong>{estimated.width} × {estimated.depth} m</strong>
                <small>约 {Number((estimated.width * estimated.depth).toFixed(1))}㎡ 示意空间</small>
              </div>
            </div>
          </div>

          <div className="style-heading">
            <label className="field-label">选择装修风格</label>
            <span>{STYLE_PRESETS[styleId].tagline}</span>
          </div>
          <div className="style-grid three-styles">
            {STYLE_LIST.map(style => (
              <button
                key={style.id}
                className={`style-card ${styleId === style.id ? 'selected' : ''}`}
                onClick={() => setStyleId(style.id)}
              >
                <span className="style-swatch">
                  {style.palette.map(color => <i key={color} style={{ background: color }} />)}
                </span>
                <strong>{style.name}</strong>
                <small>{style.tagline}</small>
                {styleId === style.id && <span className="style-check"><Check size={12} /></span>}
              </button>
            ))}
          </div>
          <p className="style-description">{STYLE_PRESETS[styleId].description}</p>

          {error && <div className="form-error">{error}</div>}
          <button className="primary-button wide" onClick={() => void analyze()} disabled={analyzing}>
            {analyzing ? <ScanLine size={18} className="spin" /> : <Sparkles size={18} />}
            {analyzing ? '正在识别墙线与尺度…' : '分析户型图'} <ArrowRight size={18} />
          </button>
          <p className="form-footnote">
            上传后会先提取真实墙线并请求你确认；确认前不会生成固定场景。不包含登录、修改记录和历史记录。
          </p>
        </div>
      </section>
    </main>
  )
}
