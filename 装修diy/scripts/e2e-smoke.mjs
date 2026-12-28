import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/*
 * 模块一 CDP 烟测。
 * 启动无头 Edge 后执行：CDP_URL=http://127.0.0.1:9222 node scripts/e2e-smoke.mjs
 * 测试包括：生成 3D → 拖动变化 → 局部修改 → 原方案对比 → 确认保存 → 刷新恢复 → PNG 快照。
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const artifacts = path.join(root, '.artifacts')
const cdpUrl = process.env.CDP_URL || 'http://127.0.0.1:9222'
await mkdir(artifacts, { recursive: true })

const targets = await fetch(`${cdpUrl}/json/list`).then(response => response.json())
const target = targets.find(item => item.type === 'page')
if (!target?.webSocketDebuggerUrl) throw new Error('没有找到可测试的浏览器页面')

const socket = new WebSocket(target.webSocketDebuggerUrl)
const pending = new Map()
const events = []
let nextId = 1

await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true })
  socket.addEventListener('error', reject, { once: true })
})
socket.addEventListener('message', event => {
  const packet = JSON.parse(String(event.data))
  if (packet.id) {
    const waiter = pending.get(packet.id)
    pending.delete(packet.id)
    if (packet.error) waiter.reject(new Error(packet.error.message))
    else waiter.resolve(packet.result)
  } else {
    events.push(packet)
  }
})

function command(method, params = {}) {
  const id = nextId++
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
}

async function evaluate(expression) {
  const result = await command('Runtime.evaluate', {
    expression,
    returnByValue: true,
    userGesture: true,
  })
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text)
  }
  return result.result.value
}

async function waitFor(expression, timeout = 15_000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    if (await evaluate(expression)) return
    await new Promise(resolve => setTimeout(resolve, 120))
  }
  throw new Error(`等待页面条件超时：${expression}`)
}

async function clickText(text) {
  const clicked = await evaluate(`(() => {
    const item = [...document.querySelectorAll('button')]
      .find(node => node.innerText.replace(/\\s+/g, ' ').includes(${JSON.stringify(text)}))
    if (!item) return false
    item.click()
    return true
  })()`)
  assert.equal(clicked, true, `没有找到按钮：${text}`)
}

async function screenshot(name) {
  const shot = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  await writeFile(path.join(artifacts, name), Buffer.from(shot.data, 'base64'))
  return shot.data
}

try {
  await command('Page.enable')
  await command('Runtime.enable')
  await command('Log.enable')
  await command('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 960,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await command('Page.navigate', { url: 'http://127.0.0.1:8787' })
  await waitFor(`document.body.innerText.includes('上传户型，看见未来的家。')`)

  const styles = await evaluate(`[...document.querySelectorAll('.style-card strong')].map(node => node.innerText)`)
  assert.deepEqual(styles, ['现代简约', '北欧', '工业风'])
  await clickText('工业风')
  await clickText('使用虚构示例')
  await screenshot('01-module1-input.png')
  await clickText('分析户型图')
  await waitFor(`document.body.innerText.includes('识别墙线确认')`)
  const detectedWalls = await evaluate(`document.querySelectorAll('.analysis-image svg line').length`)
  assert.ok(detectedWalls >= 4, '户型图没有提取到足够墙线')
  await screenshot('01b-floorplan-vectorized.png')
  await clickText('确认墙线并生成真实 3D')

  await waitFor(`Boolean(document.querySelector('canvas'))`)
  await waitFor(`document.body.innerText.includes('从入户门开始') && document.body.innerText.includes('段上传墙线')`)
  await new Promise(resolve => setTimeout(resolve, 1600))
  const rect = await evaluate(`(() => {
    const box = document.querySelector('canvas').getBoundingClientRect()
    return { x: box.x, y: box.y, width: box.width, height: box.height }
  })()`)
  assert.ok(rect.width > 500 && rect.height > 500, '3D 画布尺寸异常')
  assert.equal(
    await evaluate(`[...document.querySelectorAll('.preview-object-list button')].filter(button => /^(外墙|内墙)结构 \\d+/.test(button.innerText)).length`),
    detectedWalls,
  )
  await clickText('3D 房间总览')
  await waitFor(`document.querySelectorAll('.room-hotspot-button').length >= 1`)
  assert.equal(
    await evaluate(`(() => {
      const button = [...document.querySelectorAll('.room-hotspot-button')]
        .find(item => item.innerText.includes('卧室') || item.innerText.includes('客厅'))
      button?.click()
      return Boolean(button)
    })()`),
    true,
  )
  await waitFor(`document.body.innerText.includes('鼠标拖动转身') && document.querySelectorAll('.room-hotspot-button').length === 0`)

  const beforeDrag = await screenshot('02-module1-before-drag.png')
  const x = Math.round(rect.x + rect.width * 0.55)
  const y = Math.round(rect.y + rect.height * 0.55)
  await command('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
  await command('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  for (let step = 1; step <= 8; step += 1) {
    await command('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: x + step * 18,
      y: y - step * 4,
      button: 'left',
      buttons: 1,
    })
  }
  await command('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + 144, y: y - 32, button: 'left', buttons: 0, clickCount: 1 })
  await new Promise(resolve => setTimeout(resolve, 700))
  const afterDrag = await screenshot('03-module1-after-drag.png')
  assert.notEqual(afterDrag, beforeDrag, '拖动后画面没有变化')

  await clickText('沙发颜色太深')
  await waitFor(`document.body.innerText.includes('只将“客厅沙发”的材质改为')`)
  const modification = await evaluate(`({
    revision: document.querySelector('.revision-pill')?.innerText,
    changeCount: document.querySelectorAll('.feedback-log article').length,
    changedTo: document.querySelector('.change-diff div:last-child b')?.innerText
  })`)
  assert.equal(modification.revision, 'V2')
  assert.equal(modification.changeCount, 1)
  assert.match(modification.changedTo, /棉麻布艺/)
  await screenshot('04-module2-local-edit.png')

  await clickText('与原方案对比')
  await waitFor(`document.querySelectorAll('.compare-pane').length === 2`)
  assert.match(await evaluate(`document.body.innerText`), /原方案[\s\S]*V1 · 保留不变[\s\S]*修改后[\s\S]*V2 · 当前方案/)
  await screenshot('05-module2-compare.png')

  await clickText('返回当前方案')
  await waitFor(`document.querySelectorAll('.compare-pane').length === 0`)
  await clickText('确认最终方案')
  await waitFor(`document.body.innerText.includes('最终方案已本地保存') && document.body.innerText.includes('下载最终效果 PNG')`)
  const savedFinal = await evaluate(`JSON.parse(localStorage.getItem('muse-final-snapshot-v2'))`)
  assert.equal(savedFinal.revision, 2)
  assert.match(savedFinal.screenshotDataUrl, /^data:image\/png;base64,/)
  assert.ok(savedFinal.screenshotDataUrl.length > 10_000, '最终效果 PNG 数据异常')
  assert.equal(savedFinal.scene.revision, 2)
  assert.equal(savedFinal.originalScene.revision, 1)
  await screenshot('06-module3-final-saved.png')

  await command('Page.reload')
  await waitFor(`document.body.innerText.includes('最终方案已本地保存') && document.body.innerText.includes('下载最终效果 PNG')`)
  assert.equal(await evaluate(`document.querySelector('.revision-pill')?.innerText`), 'V2')

  const errors = events
    .filter(event => event.method === 'Runtime.exceptionThrown' || (event.method === 'Log.entryAdded' && event.params.entry.level === 'error'))
    .map(event => JSON.stringify(event.params))
    .filter(text => !text.includes('favicon.ico'))
  assert.deepEqual(errors, [], `浏览器出现错误：\n${errors.join('\n')}`)
  console.log(`E2E smoke passed: 3D drag, local edit V2, original compare, final saved, PNG ${savedFinal.screenshotDataUrl.length} chars, reload restored V2`)
} finally {
  socket.close()
}
