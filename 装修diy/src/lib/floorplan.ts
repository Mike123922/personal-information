import type { FloorplanAnalysis, FloorplanWall } from '../types/scene'

interface PixelRect {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

function loadImage(source: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('户型图加载失败'))
    image.src = source
  })
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

function groupIndices(indices: number[], maxGap = 2) {
  const groups: number[][] = []
  for (const index of indices) {
    const last = groups[groups.length - 1]
    if (!last || index - last[last.length - 1] > maxGap) groups.push([index])
    else last.push(index)
  }
  return groups
}

function detectSegments(mask: Uint8Array, width: number, height: number, axis: 'horizontal' | 'vertical') {
  const lineLength = axis === 'horizontal' ? width : height
  const scanLength = axis === 'horizontal' ? height : width
  const projection = new Uint32Array(scanLength)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!mask[y * width + x]) continue
      if (axis === 'horizontal') projection[y] += 1
      else projection[x] += 1
    }
  }
  const active = []
  for (let index = 0; index < scanLength; index += 1) {
    if (projection[index] >= lineLength * 0.11) active.push(index)
  }

  const segments: Array<{ start: [number, number]; end: [number, number]; length: number }> = []
  for (const group of groupIndices(active)) {
    const position = Math.round(median(group))
    const coverage = new Uint8Array(lineLength)
    for (let along = 0; along < lineLength; along += 1) {
      for (const across of group) {
        const x = axis === 'horizontal' ? along : across
        const y = axis === 'horizontal' ? across : along
        if (mask[y * width + x]) {
          coverage[along] = 1
          break
        }
      }
    }
    const hot = []
    for (let along = 0; along < lineLength; along += 1) if (coverage[along]) hot.push(along)
    for (const run of groupIndices(hot, 3)) {
      const from = run[0]
      const to = run[run.length - 1]
      const length = to - from
      if (length < lineLength * 0.065) continue
      segments.push(
        axis === 'horizontal'
          ? { start: [from, position], end: [to, position], length }
          : { start: [position, from], end: [position, to], length },
      )
    }
  }
  return segments
}

/** 在墙线占用网格中求最大空矩形，作为默认客厅/主空间。 */
function largestEmptyRectangle(mask: Uint8Array, width: number, height: number, bounds: PixelRect) {
  const cols = 72
  const rows = 54
  const occupied = new Uint8Array(cols * rows)
  const boundsWidth = Math.max(1, bounds.maxX - bounds.minX)
  const boundsHeight = Math.max(1, bounds.maxY - bounds.minY)

  for (let gridY = 0; gridY < rows; gridY += 1) {
    for (let gridX = 0; gridX < cols; gridX += 1) {
      const x0 = Math.floor(bounds.minX + (gridX / cols) * boundsWidth)
      const x1 = Math.ceil(bounds.minX + ((gridX + 1) / cols) * boundsWidth)
      const y0 = Math.floor(bounds.minY + (gridY / rows) * boundsHeight)
      const y1 = Math.ceil(bounds.minY + ((gridY + 1) / rows) * boundsHeight)
      let hit = false
      for (let y = Math.max(0, y0); y < Math.min(height, y1) && !hit; y += 1) {
        for (let x = Math.max(0, x0); x < Math.min(width, x1); x += 1) {
          if (mask[y * width + x]) {
            hit = true
            break
          }
        }
      }
      occupied[gridY * cols + gridX] = hit ? 1 : 0
    }
  }

  const heights = new Uint16Array(cols)
  let best = { area: 0, left: 0, right: cols - 1, top: 0, bottom: rows - 1 }
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      heights[col] = occupied[row * cols + col] ? 0 : heights[col] + 1
    }
    const stack: number[] = []
    for (let col = 0; col <= cols; col += 1) {
      const current = col === cols ? 0 : heights[col]
      while (stack.length && heights[stack[stack.length - 1]] > current) {
        const height = heights[stack.pop()!]
        const left = stack.length ? stack[stack.length - 1] + 1 : 0
        const area = height * (col - left)
        if (area > best.area) {
          best = { area, left, right: col - 1, top: row - height + 1, bottom: row }
        }
      }
      stack.push(col)
    }
  }

  const cellWidth = boundsWidth / cols
  const cellHeight = boundsHeight / rows
  return {
    minX: bounds.minX + best.left * cellWidth + cellWidth * 0.15,
    minY: bounds.minY + best.top * cellHeight + cellHeight * 0.15,
    maxX: bounds.minX + (best.right + 1) * cellWidth - cellWidth * 0.15,
    maxY: bounds.minY + (best.bottom + 1) * cellHeight - cellHeight * 0.15,
  } satisfies PixelRect
}

function bridgeDoorGaps(
  segments: Array<{ start: [number, number]; end: [number, number]; length: number }>,
  width: number,
  height: number,
) {
  const bridged: typeof segments = []
  for (const axis of ['horizontal', 'vertical'] as const) {
    const axisLength = axis === 'horizontal' ? width : height
    const maxGap = axisLength * 0.18
    const oriented = segments
      .filter(segment => (segment.start[1] === segment.end[1]) === (axis === 'horizontal'))
      .map(segment => ({
        position: axis === 'horizontal' ? segment.start[1] : segment.start[0],
        from: axis === 'horizontal' ? Math.min(segment.start[0], segment.end[0]) : Math.min(segment.start[1], segment.end[1]),
        to: axis === 'horizontal' ? Math.max(segment.start[0], segment.end[0]) : Math.max(segment.start[1], segment.end[1]),
      }))
      .sort((a, b) => a.position - b.position || a.from - b.from)
    const groups: typeof oriented[] = []
    for (const item of oriented) {
      const group = groups.find(candidate => Math.abs(candidate[0].position - item.position) <= 4)
      if (group) group.push(item)
      else groups.push([item])
    }
    for (const group of groups) {
      const position = median(group.map(item => item.position))
      const spans: Array<{ from: number; to: number }> = []
      for (const item of group) {
        const last = spans[spans.length - 1]
        if (last && item.from <= last.to + maxGap) last.to = Math.max(last.to, item.to)
        else spans.push({ from: item.from, to: item.to })
      }
      for (const span of spans) {
        bridged.push(
          axis === 'horizontal'
            ? { start: [span.from, position], end: [span.to, position], length: span.to - span.from }
            : { start: [position, span.from], end: [position, span.to], length: span.to - span.from },
        )
      }
    }
  }
  return bridged
}

function findRooms(mask: Uint8Array, width: number, height: number, bounds: PixelRect, bridged: Array<{ start: [number, number]; end: [number, number] }>) {
  const closed = mask.slice()
  const drawPixel = (x: number, y: number) => {
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const px = Math.round(x + dx)
        const py = Math.round(y + dy)
        if (px >= 0 && px < width && py >= 0 && py < height) closed[py * width + px] = 1
      }
    }
  }
  for (const segment of bridged) {
    const horizontal = segment.start[1] === segment.end[1]
    if (horizontal) {
      for (let x = Math.min(segment.start[0], segment.end[0]); x <= Math.max(segment.start[0], segment.end[0]); x += 1) drawPixel(x, segment.start[1])
    } else {
      for (let y = Math.min(segment.start[1], segment.end[1]); y <= Math.max(segment.start[1], segment.end[1]); y += 1) drawPixel(segment.start[0], y)
    }
  }

  const visited = new Uint8Array(width * height)
  const queue = new Int32Array(width * height)
  const rooms: Array<PixelRect & { count: number }> = []
  const minX = Math.max(0, Math.floor(bounds.minX))
  const maxX = Math.min(width - 1, Math.ceil(bounds.maxX))
  const minY = Math.max(0, Math.floor(bounds.minY))
  const maxY = Math.min(height - 1, Math.ceil(bounds.maxY))
  const boundsArea = Math.max(1, (maxX - minX) * (maxY - minY))

  for (let startY = minY + 1; startY < maxY; startY += 1) {
    for (let startX = minX + 1; startX < maxX; startX += 1) {
      const startIndex = startY * width + startX
      if (closed[startIndex] || visited[startIndex]) continue
      let head = 0
      let tail = 0
      queue[tail++] = startIndex
      visited[startIndex] = 1
      let count = 0
      let roomMinX = startX
      let roomMaxX = startX
      let roomMinY = startY
      let roomMaxY = startY
      while (head < tail) {
        const index = queue[head++]
        const x = index % width
        const y = Math.floor(index / width)
        count += 1
        roomMinX = Math.min(roomMinX, x)
        roomMaxX = Math.max(roomMaxX, x)
        roomMinY = Math.min(roomMinY, y)
        roomMaxY = Math.max(roomMaxY, y)
        const neighbors = [index - 1, index + 1, index - width, index + width]
        for (const next of neighbors) {
          if (next < 0 || next >= width * height || visited[next] || closed[next]) continue
          const nx = next % width
          const ny = Math.floor(next / width)
          if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue
          visited[next] = 1
          queue[tail++] = next
        }
      }
      const roomWidth = roomMaxX - roomMinX
      const roomHeight = roomMaxY - roomMinY
      if (count < boundsArea * 0.018 || roomWidth < width * 0.08 || roomHeight < height * 0.08) continue
      rooms.push({ minX: roomMinX, minY: roomMinY, maxX: roomMaxX, maxY: roomMaxY, count })
    }
  }
  return rooms.sort((a, b) => b.count - a.count).slice(0, 8)
}

/**
 * 浏览器端户型图矢量化：
 * 暗色墙线阈值化 → 水平/垂直投影分组 → 长直线段提取 → 最大空矩形主空间。
 * 只输出可验证的线框，不由示例模板补造户型。
 */
export async function analyzeFloorplan(source: string, areaM2: number): Promise<FloorplanAnalysis> {
  if (!Number.isFinite(areaM2) || areaM2 < 25 || areaM2 > 500) {
    throw new Error('住宅面积需在 25–500㎡ 之间')
  }
  const image = await loadImage(source)
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('户型图尺寸无效')

  const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight))
  const width = Math.max(1, Math.round(image.naturalWidth * scale))
  const height = Math.max(1, Math.round(image.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('当前浏览器无法读取户型图')
  context.drawImage(image, 0, 0, width, height)
  const pixels = context.getImageData(0, 0, width, height).data

  const mask = new Uint8Array(width * height)
  let darkCount = 0
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4
    const red = pixels[offset]
    const green = pixels[offset + 1]
    const blue = pixels[offset + 2]
    const alpha = pixels[offset + 3]
    const spread = Math.max(red, green, blue) - Math.min(red, green, blue)
    const luminance = red * 0.2126 + green * 0.7152 + blue * 0.0722
    if (alpha > 100 && luminance < 108 && spread < 58) {
      mask[index] = 1
      darkCount += 1
    }
  }
  if (darkCount < width * height * 0.002) {
    throw new Error('没有识别到足够清晰的深色墙线，请上传对比度更高的电子户型图')
  }

  const raw = [
    ...detectSegments(mask, width, height, 'horizontal'),
    ...detectSegments(mask, width, height, 'vertical'),
  ]
  if (raw.length < 4) {
    throw new Error('识别到的墙体不足，无法可靠生成空间；请上传线条完整、无遮挡的户型图')
  }

  const points = raw.flatMap(segment => [segment.start, segment.end])
  const bounds: PixelRect = {
    minX: Math.min(...points.map(point => point[0])),
    minY: Math.min(...points.map(point => point[1])),
    maxX: Math.max(...points.map(point => point[0])),
    maxY: Math.max(...points.map(point => point[1])),
  }
  if (bounds.maxX - bounds.minX < width * 0.25 || bounds.maxY - bounds.minY < height * 0.25) {
    throw new Error('户型外轮廓不完整，请上传包含完整外墙的户型图')
  }

  const bridged = bridgeDoorGaps(raw, width, height)
  const detectedRooms = findRooms(mask, width, height, bounds, bridged)
  if (!detectedRooms.length) {
    throw new Error('没有识别到闭合房间区域，请上传墙体闭合且门洞清晰的正交户型图')
  }

  const aspect = Math.max(0.55, Math.min(2.4, (bounds.maxX - bounds.minX) / (bounds.maxY - bounds.minY)))
  const widthM = Math.sqrt(areaM2 * aspect)
  const depthM = areaM2 / widthM
  const zone = detectedRooms[0] ?? largestEmptyRectangle(mask, width, height, bounds)
  const wallLongEnough = raw.filter(segment => segment.length > Math.min(width, height) * 0.12).length
  const confidence = Math.max(0.56, Math.min(0.96, 0.56 + wallLongEnough * 0.035))
  const toOriginal = (value: number) => value / scale

  const walls: FloorplanWall[] = raw.map((segment, index) => {
    const horizontal = segment.start[1] === segment.end[1]
    const length = segment.length
    const exterior =
      length > (horizontal ? bounds.maxX - bounds.minX : bounds.maxY - bounds.minY) * 0.62 ||
      Math.abs(segment.start[0] - bounds.minX) < 3 ||
      Math.abs(segment.start[0] - bounds.maxX) < 3
    return {
      id: `detected-wall-${index + 1}`,
      start: [toOriginal(segment.start[0]), toOriginal(segment.start[1])],
      end: [toOriginal(segment.end[0]), toOriginal(segment.end[1])],
      thickness: exterior ? 0.18 : 0.1,
      kind: exterior ? 'exterior' : 'interior',
    }
  })
  const functionOrder: Array<'客厅' | '卧室' | '厨房' | '卫生间' | '餐厅' | '其他'> = ['客厅', '卧室', '厨房', '卫生间', '餐厅', '其他']
  const totalRoomArea = detectedRooms.reduce((sum, room) => sum + room.count, 0)
  const rooms = detectedRooms.map((room, index) => {
    const roomFunction = functionOrder[Math.min(index, functionOrder.length - 1)]
    return {
      id: `room-${index + 1}`,
      name: roomFunction === '其他' ? `房间 ${index + 1}` : roomFunction,
      function: roomFunction,
      bounds: {
        minX: toOriginal(room.minX),
        minY: toOriginal(room.minY),
        maxX: toOriginal(room.maxX),
        maxY: toOriginal(room.maxY),
      },
      areaRatio: room.count / Math.max(1, totalRoomArea),
    }
  })

  const warnings = [
    '已自动闭合图中门洞并识别独立房间；房间名称按面积排序给出初稿，请在下一步确认或修改。',
    '入户位置暂取客厅外墙，未识别出的窗户按房间外墙自动补一个标准采光窗；可人工调整后再进入漫游。',
  ]
  if (confidence < 0.72) warnings.unshift('识别置信度偏低，请重点确认叠加的橙色墙线是否完整。')

  return {
    imageWidth: image.naturalWidth,
    imageHeight: image.naturalHeight,
    bounds: {
      minX: toOriginal(bounds.minX),
      minY: toOriginal(bounds.minY),
      maxX: toOriginal(bounds.maxX),
      maxY: toOriginal(bounds.maxY),
    },
    primaryZone: {
      minX: toOriginal(zone.minX),
      minY: toOriginal(zone.minY),
      maxX: toOriginal(zone.maxX),
      maxY: toOriginal(zone.maxY),
    },
    walls,
    rooms,
    widthM,
    depthM,
    heightM: 2.8,
    areaM2,
    confidence,
    method: 'raster-wall-vectorization',
    warnings,
  }
}
