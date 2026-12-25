const themes = {
  dark: {
    empty: '#1C2029',
    levels: ['#4B327B', '#7145AD', '#A272E8', '#D8B4FE'],
    body: ['#E9D5FF', '#C5A0FA', '#A77BEC', '#8959D5', '#6F43BC'],
    progress: '#9B71E8',
  },
  light: {
    empty: '#EDE9F2',
    levels: ['#DFCAF9', '#BA91ED', '#9254D0', '#6532A2'],
    body: ['#5B2F94', '#7842BA', '#9664D7', '#AD83E5', '#C09DEF'],
    progress: '#7946BE',
  },
}

function moves(neighbors, trail, bodyLength) {
  const occupied = trail.slice(0, bodyLength - 1)
  return neighbors[trail[0]].filter(cell => !occupied.includes(cell))
}

function pathToFood(neighbors, trail, food, bodyLength) {
  const queue = [{ trail, previous: null }]
  const visited = new Set([trail.join(',')])

  for (let cursor = 0; cursor < queue.length; cursor++) {
    const state = queue[cursor]
    const nextMoves = moves(neighbors, state.trail, bodyLength)
    if (food.has(state.trail[0]) && (food.size === 1 || nextMoves.length > 0)) {
      const path = []
      for (let step = state; step.previous; step = step.previous) path.push(step.trail[0])
      return path.reverse()
    }
    for (const cell of nextMoves) {
      const nextTrail = [cell, ...state.trail.slice(0, bodyLength - 1)]
      const key = nextTrail.join(',')
      if (visited.has(key)) continue
      visited.add(key)
      queue.push({ trail: nextTrail, previous: state })
    }
  }
  throw new Error('Snake no encontró una ruta hacia las contribuciones pendientes.')
}

export function renderSnake(daily, firstWeekday, theme) {
  const { empty, levels, body, progress } = themes[theme]
  const width = 960
  const height = 166
  const rows = 7
  const columns = Math.ceil((daily.length + firstWeekday) / rows)
  const stride = 17
  const size = 12
  const left = (width - columns * stride + stride - size) / 2
  const top = 20
  const gridWidth = (columns - 1) * stride + size
  const board = Array.from({ length: columns * rows }, (_, index) => ({
    x: left + Math.floor(index / rows) * stride,
    y: top + (index % rows) * stride,
    count: daily[index - firstWeekday] ?? 0,
  }))
  const neighbors = board.map((_, index) => {
    const row = index % rows
    return [
      index + rows < board.length ? index + rows : -1,
      row + 1 < rows ? index + 1 : -1,
      row > 0 ? index - 1 : -1,
      index >= rows ? index - rows : -1,
    ].filter(cell => cell >= 0)
  })
  const food = new Set()
  for (const [cell, { count }] of board.entries()) {
    if (count > 0) food.add(cell)
  }
  const activeDays = food.size
  const startCell = food.values().next().value ?? 0
  const route = [startCell]
  food.delete(startCell)

  while (food.size > 0) {
    const trail = route.slice(-body.length).reverse()
    for (const cell of pathToFood(neighbors, trail, food, body.length)) {
      route.push(cell)
      food.delete(cell)
    }
  }

  const step = 0.12
  const start = 0.5
  const duration = start + route.length * step + body.length * step + 1
  const percent = seconds => (seconds / duration * 100).toFixed(4) + '%'
  const center = cell => [cell.x + size / 2, cell.y + size / 2]
  const peak = Math.max(1, ...daily)
  const travel = []
  const eaten = []
  const meter = []
  const arrivals = new Map()

  for (const [index, id] of route.entries()) {
    const cell = board[id]
    const at = percent(start + index * step)
    const [x, y] = center(cell)
    travel.push(`${at}{transform:translate(${x}px,${y}px)}`)
    if (cell.count && !arrivals.has(id)) {
      arrivals.set(id, at)
      meter.push(`${at}{transform:scaleX(${(arrivals.size / activeDays).toFixed(5)})}`)
    }
  }

  const cells = board.map((cell, id) => {
    const level = Math.ceil(Math.log1p(cell.count) / Math.log1p(peak) * levels.length) - 1
    const fill = cell.count ? levels[level] : empty
    const at = arrivals.get(id)
    const attrs = at ? ` style="animation:eat-${id} ${duration}s steps(1,end) infinite"` : ''
    if (at) {
      eaten.push(`@keyframes eat-${id}{0%{fill:${fill}}${at},100%{fill:${empty}}}`)
    }
    return `<rect x="${cell.x}" y="${cell.y}" width="${size}" height="${size}" rx="2" fill="${fill}"${attrs}/>`
  })

  const [firstX, firstY] = center(board[route[0]])
  const [lastX, lastY] = center(board[route.at(-1)])
  const segments = (activeDays ? body : []).map((fill, index) => {
    const side = size - index
    const delay = (index * step).toFixed(2)
    return `<rect x="${-side / 2}" y="${-side / 2}" width="${side}" height="${side}" rx="${side / 2}" fill="${fill}" transform="translate(${firstX} ${firstY})" style="animation-delay:${delay}s"/>`
  }).reverse()
  const fadeOut = percent(duration - 0.75)

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title">`,
    '<title id="title">Snake de contribuciones de GitHub</title>',
    '<style>',
    `.snake{animation:visibility ${duration}s linear infinite}`,
    `.snake rect{animation:travel ${duration}s linear infinite}`,
    `.progress{transform:scaleX(0);animation:progress ${duration}s steps(1,end) infinite}`,
    `@keyframes visibility{0%,100%{opacity:0}${percent(start)},${fadeOut}{opacity:1}}`,
    `@keyframes travel{0%{transform:translate(${firstX}px,${firstY}px)}${travel.join('')}100%{transform:translate(${lastX}px,${lastY}px)}}`,
    `@keyframes progress{0%{transform:scaleX(0)}${meter.join('')}}`,
    ...eaten,
    '@media (prefers-reduced-motion:reduce){.snake,.progress{display:none}rect{animation:none!important}}',
    '</style>',
    ...cells,
    '<g class="snake">',
    ...segments,
    '</g>',
    `<g transform="translate(${left} 146)">`,
    `<rect width="${gridWidth}" height="5" rx="2.5" fill="${empty}"/>`,
    `<rect class="progress" width="${gridWidth}" height="5" rx="2.5" fill="${progress}"/>`,
    '</g>',
    '</svg>',
    '',
  ].join('\n')
}
