import { useState, type FormEvent } from 'react'
import {
  AlertCircle,
  Box,
  CheckCircle2,
  Columns2,
  Download,
  Image as ImageIcon,
  MessageSquareText,
  MousePointer2,
  Move3D,
  Palette,
  Rotate3D,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  ZoomIn,
} from 'lucide-react'
import { useStudioStore } from '../store/studio'
import type { FeedbackOutcome } from '../types/scene'
import { SceneCanvas, type ViewMode } from './SceneCanvas'

const SUGGESTIONS = ['沙发颜色太深', '电视墙换成大理石', '地毯换成浅米色']

export function Preview() {
  const project = useStudioStore(state => state.project)
  const originalScene = useStudioStore(state => state.originalScene)
  const scene = useStudioStore(state => state.scene)
  const changes = useStudioStore(state => state.changes)
  const finalSnapshot = useStudioStore(state => state.finalSnapshot)
  const submitFeedback = useStudioStore(state => state.submitFeedback)
  const confirmFinal = useStudioStore(state => state.confirmFinal)
  const restoreOriginal = useStudioStore(state => state.restoreOriginal)
  const resetProject = useStudioStore(state => state.resetProject)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [feedback, setFeedback] = useState<FeedbackOutcome | null>(null)
  const [confirmFeedback, setConfirmFeedback] = useState<FeedbackOutcome | null>(null)
  const [comparing, setComparing] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>('first-person')
  const [entryRoomId, setEntryRoomId] = useState<string | null>(null)

  if (!project || !originalScene || !scene) return null

  const selected = scene.objects.find(item => item.id === selectedId)
  const selectedMaterial = selected ? scene.materials[selected.materialId] : null
  const isFinalCurrent =
    finalSnapshot?.scene.id === scene.id && finalSnapshot.revision === scene.revision
  const canCompare = changes.length > 0 || originalScene.revision !== scene.revision

  function sendFeedback(text = draft) {
    const clean = text.trim()
    if (!clean) return
    const outcome = submitFeedback(clean, selectedId)
    setFeedback(outcome)
    setConfirmFeedback(null)
    if (outcome.kind === 'applied') setDraft('')
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    sendFeedback()
  }

  function restore() {
    restoreOriginal()
    setComparing(false)
    setConfirmFeedback(null)
    setFeedback({ kind: 'applied', message: '已恢复首次生成的原始方案，可以重新提出修改意见。' })
  }

  function enterRoom(roomId: string) {
    setEntryRoomId(roomId)
    setComparing(false)
    setViewMode('first-person')
  }

  async function confirmAndSave() {
    if (comparing) {
      setComparing(false)
      await new Promise<void>(resolve => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      })
    }
    const screenshot = window.__museCaptureFinalView?.() ?? ''
    setConfirmFeedback(confirmFinal(screenshot))
  }

  return (
    <div className="preview-shell">
      <header className="preview-topbar">
        <div className="studio-brand">
          <span className="brand-mark small"><span>M</span></span>
          <div><strong>MUSE</strong><small>INTERIOR STUDIO</small></div>
        </div>
        <div className="preview-title">
          <span>{project.name}</span>
          <i>/</i>
          <strong>第一人称室内漫游 · 局部修改</strong>
          <span className="revision-pill">V{scene.revision}</span>
        </div>
        <div className="preview-top-actions">
          <span className={`preview-ready ${isFinalCurrent ? 'finalized' : ''}`}>
            <i /> {isFinalCurrent ? '最终方案已本地保存' : '当前方案可继续调整'}
          </span>
          <button onClick={resetProject}><Upload size={15} /> 重新上传</button>
        </div>
      </header>

      <main className="preview-layout module-two-layout">
        <aside className="preview-sidebar">
          <div className="preview-panel-heading">
            <small>YOUR SPACE</small>
            <h2>{scene.name}</h2>
          </div>

          <div className="preview-plan-card">
            {project.floorplanPreview ? (
              <img src={project.floorplanPreview} alt="已上传户型图" />
            ) : (
              <div><ImageIcon size={22} /> 户型图预览</div>
            )}
            <span>已上传 · {project.floorplanName}</span>
          </div>

          <div className="preview-metrics">
            <div><small>住宅面积</small><strong>{scene.areaM2}<span>㎡</span></strong></div>
            <div><small>3D 示意空间</small><strong>{scene.roomAreaM2}<span>㎡</span></strong></div>
            <div className="wide"><small>空间尺寸</small><strong>{scene.dimensions.width} × {scene.dimensions.depth} × {scene.dimensions.height} m</strong></div>
            <div className="wide"><small>装修风格</small><strong>{scene.styleName}</strong></div>
          </div>

          <div className="preview-object-heading">
            <div>
              <small>SCENE OBJECTS</small>
              <h3>场景内容</h3>
            </div>
            <span>{scene.objects.length} 项</span>
          </div>
          <p className="preview-object-hint">点击对象可辅助定位。提意见时一次只改一个对象，未提及区域保持原样。</p>
          <div className="preview-object-list">
            {scene.objects.map(item => {
              const material = scene.materials[item.materialId]
              return (
                <button
                  key={item.id}
                  className={selectedId === item.id ? 'active' : ''}
                  onClick={() => setSelectedId(selectedId === item.id ? null : item.id)}
                >
                  <span style={{ background: material.color }}><Box size={13} /></span>
                  <div><strong>{item.name}</strong><small>{material.name}</small></div>
                </button>
              )
            })}
          </div>

          {selected && selectedMaterial && (
            <div className="preview-selected">
              <small>当前查看</small>
              <strong>{selected.name}</strong>
              <span><i style={{ background: selectedMaterial.color }} /> {selectedMaterial.name}</span>
            </div>
          )}
        </aside>

        <section className={`preview-stage ${comparing ? 'comparing' : ''}`}>
          <div className="view-mode-switch">
            <button className={viewMode === 'overview' ? 'active' : ''} onClick={() => setViewMode('overview')}>3D 房间总览</button>
            <button className={viewMode === 'first-person' ? 'active' : ''} onClick={() => setViewMode('first-person')}>第一人称</button>
          </div>
          {comparing ? (
            <div className="compare-grid">
              <div className="compare-pane original">
                <SceneCanvas scene={originalScene} selectedId={selectedId} onSelect={setSelectedId} viewMode={viewMode} entryRoomId={entryRoomId} onEnterRoom={enterRoom} />
                <div className="compare-label"><span>原方案</span><strong>V1 · 保留不变</strong></div>
              </div>
              <div className="compare-pane modified">
                <SceneCanvas scene={scene} selectedId={selectedId} onSelect={setSelectedId} viewMode={viewMode} entryRoomId={entryRoomId} onEnterRoom={enterRoom} />
                <div className="compare-label"><span>修改后</span><strong>V{scene.revision} · 当前方案</strong></div>
              </div>
            </div>
          ) : (
            <SceneCanvas scene={scene} selectedId={selectedId} onSelect={setSelectedId} viewMode={viewMode} entryRoomId={entryRoomId} onEnterRoom={enterRoom} />
          )}

          {!comparing && (
            <>
              <div className="preview-stage-badge">
                <span><i /> 实时 3D</span>
                <b>{scene.styleName}</b>
              </div>
              <div className="preview-stage-title">
                <small>INTERACTIVE PREVIEW</small>
                <h1>{scene.name}</h1>
                <p>{changes.length ? `已应用 ${changes.length} 项局部修改 · 原方案仍可对比` : `${scene.floorplan?.wallCount ?? 0} 段上传墙线 · ${scene.floorplan?.confidence ? `识别置信度 ${Math.round(scene.floorplan.confidence * 100)}%` : '真实几何'}`}</p>
              </div>
            </>
          )}

          {viewMode === 'first-person' ? (
            <div className="preview-controls">
              <div><MousePointer2 size={17} /><span><strong>鼠标拖动转身</strong><small>按住左键拖动画面</small></span></div>
              <i />
              <div><Move3D size={17} /><span><strong>W / S 前进后退</strong><small>方向键 ↑ / ↓ 同样可用</small></span></div>
              <i />
              <div><Rotate3D size={17} /><span><strong>A / D 左右移动</strong><small>方向键 ← / → 转身</small></span></div>
            </div>
          ) : (
            <div className="preview-overview-hint"><Rotate3D size={16} /><span><strong>3D 房间总览</strong><small>拖动查看结构，点击房间名称进入第一人称</small></span></div>
          )}
          {!comparing && viewMode === 'first-person' && <div className="preview-orbit-hint"><Rotate3D size={15} /> 从入户门开始 · 人眼高度 1.62m · 墙体与家具碰撞</div>}
          {!comparing && <div className="preview-local-note"><Sparkles size={14} /> 局部修改不会重新生成整个场景</div>}
        </section>

        <aside className="feedback-panel">
          <div className="feedback-heading">
            <span className="feedback-icon"><MessageSquareText size={18} /></span>
            <div>
              <small>LOCAL EDIT COPILOT</small>
              <h2>提意见</h2>
            </div>
          </div>

          <p className="feedback-intro">
            直接描述颜色、材质或家具款式。系统只把修改应用到被点名的对象，当前共修改 {changes.length} 次。
          </p>

          <section className={`final-output-card ${isFinalCurrent ? 'confirmed' : ''}`}>
            <div className="final-output-heading">
              <span><ShieldCheck size={17} /></span>
              <div><small>FINAL OUTPUT</small><strong>确认最终方案</strong></div>
            </div>
            {isFinalCurrent && finalSnapshot ? (
              <>
                <p>V{finalSnapshot.revision} 已保存到本地，当前视角 PNG 已生成，可直接下载。</p>
                <div className="final-meta">
                  <span>{finalSnapshot.theme}</span>
                  <span>{new Date(finalSnapshot.confirmedAt).toLocaleString('zh-CN', { hour12: false })}</span>
                </div>
                <img className="final-thumbnail" src={finalSnapshot.screenshotDataUrl} alt="已保存的最终效果截图" />
                <a
                  className="download-final-button"
                  href={finalSnapshot.screenshotDataUrl}
                  download={`${project?.name || 'interior'}-final-v${finalSnapshot.revision}.png`}
                >
                  <Download size={16} /> 下载最终效果 PNG
                </a>
                <small className="local-save-note"><i /> 已保存在此浏览器，可刷新后继续访问</small>
              </>
            ) : (
              <>
                <p>
                  {finalSnapshot
                    ? `当前 V${scene.revision} 有新修改，本地保存的仍是 V${finalSnapshot.revision}。请重新确认当前方案。`
                    : `确认后将保存当前 V${scene.revision} 场景和当前 3D 视角截图到本浏览器。`}
                </p>
                <button
                  className="confirm-final-button"
                  disabled={comparing}
                  onClick={() => void confirmAndSave()}
                >
                  <Save size={16} /> 确认最终方案
                </button>
                {comparing && <small className="confirm-hint">请先返回当前方案，再进行最终确认。</small>}
                {finalSnapshot && (
                  <a
                    className="download-old-button"
                    href={finalSnapshot.screenshotDataUrl}
                    download={`${project?.name || 'interior'}-final-v${finalSnapshot.revision}.png`}
                  >
                    <Download size={14} /> 下载已保存的 V{finalSnapshot.revision}
                  </a>
                )}
              </>
            )}
            {confirmFeedback && !isFinalCurrent && (
              <div className={`confirm-message ${confirmFeedback.kind}`}>{confirmFeedback.message}</div>
            )}
          </section>

          <div className="compare-actions">
            <button className={comparing ? 'active' : ''} disabled={!canCompare} onClick={() => setComparing(value => !value)}>
              <Columns2 size={15} /> {comparing ? '返回当前方案' : '与原方案对比'}
            </button>
            <button disabled={!canCompare} onClick={restore}><RotateCcw size={15} /> 恢复原方案</button>
          </div>

          <form className="feedback-form" onSubmit={onSubmit}>
            <label htmlFor="feedback-input">输入修改意见</label>
            <div>
              <textarea
                id="feedback-input"
                rows={3}
                maxLength={200}
                value={draft}
                onChange={event => setDraft(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    sendFeedback()
                  }
                }}
                placeholder="例如：沙发颜色太深，换成浅米色布艺…"
              />
              <button type="submit" disabled={!draft.trim()} aria-label="提交修改意见"><Send size={16} /></button>
            </div>
            <small>Enter 提交 · Shift + Enter 换行</small>
          </form>

          <div className="feedback-suggestions">
            {SUGGESTIONS.map(suggestion => (
              <button key={suggestion} onClick={() => sendFeedback(suggestion)}>{suggestion}</button>
            ))}
          </div>

          {feedback && (
            <div className={`feedback-result ${feedback.kind}`}>
              {feedback.kind === 'applied' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
              <p>{feedback.message}</p>
            </div>
          )}

          <div className="feedback-log-heading">
            <div><small>MODIFICATION LOG</small><h3>本次修改差异</h3></div>
            <span>{changes.length}</span>
          </div>
          <div className="feedback-log">
            {!changes.length && (
              <div className="feedback-empty">
                <Palette size={20} />
                <p>还没有修改。原方案 V1 已保留，提交意见后这里会出现目标对象及材质前后差异。</p>
              </div>
            )}
            {changes.map(change => (
              <article key={change.id}>
                <div className="change-top"><span>V{change.revision}</span><strong>{change.targetName}</strong></div>
                <p>“{change.command}”</p>
                <div className="change-diff">
                  <div><i style={{ background: change.beforeColor }} /><span><small>修改前</small><b>{change.beforeMaterial}</b></span></div>
                  <em>→</em>
                  <div><i style={{ background: change.afterColor }} /><span><small>修改后</small><b>{change.afterMaterial}</b></span></div>
                </div>
              </article>
            ))}
          </div>
        </aside>
      </main>
    </div>
  )
}
