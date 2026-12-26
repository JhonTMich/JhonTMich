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

function pathToFood(neighbors, trail, food, bodyLength, random) {
  const queue = [{ trail, previous: null, distance: 0 }]
  const visited = new Set([trail.join(',')])
  const candidates = new Map()
  let nearest = Infinity

  for (let cursor = 0; cursor < queue.length; cursor++) {
    const state = queue[cursor]
    if (state.distance > nearest + 2 || candidates.size === 4) break
    const nextMoves = moves(neighbors, state.trail, bodyLength)
    const head = state.trail[0]
    if (food.has(head)) {
      if (!candidates.has(head) && (food.size === 1 || nextMoves.length > 0)) {
        nearest = Math.min(nearest, state.distance)
        candidates.set(head, state)
      }
      continue
    }
    for (const cell of nextMoves) {
      const nextTrail = [cell, ...state.trail.slice(0, bodyLength - 1)]
      const key = nextTrail.join(',')
      if (visited.has(key)) continue
      visited.add(key)
      queue.push({ trail: nextTrail, previous: state, distance: state.distance + 1 })
    }
  }
  if (!candidates.size) throw new Error('Snake no encontró una ruta hacia las contribuciones pendientes.')
  const options = [...candidates.values()]
  const path = []
  for (let step = options[Math.floor(random() * options.length)]; step.previous; step = step.previous) {
    path.push(step.trail[0])
  }
  return path.reverse()
}

function snakeRoute(neighbors, targets, start, bodyLength, random) {
  const food = new Set(targets)
  const route = [start]
  food.delete(start)
  while (food.size > 0) {
    const trail = route.slice(-bodyLength).reverse()
    for (const cell of pathToFood(neighbors, trail, food, bodyLength, random)) {
      route.push(cell)
      food.delete(cell)
    }
  }
  return route
}

const step = 0.12
const lead = 0.5
const size = 12
const center = cell => [cell.x + size / 2, cell.y + size / 2]
const tile = (cell, fill, attrs = '') =>
  `<rect x="${cell.x}" y="${cell.y}" width="${size}" height="${size}" rx="2" fill="${fill}"${attrs}/>`

function renderRound({ board, route, index, start, end, duration, colors, left, gridWidth, activeDays }) {
  const { empty, body, progress } = colors
  const percent = seconds => (seconds / duration * 100).toFixed(4) + '%'
  const cssTime = duration.toFixed(2) + 's'
  const travel = []
  const eaten = []
  const meter = []
  const cells = []
  const visited = new Set()

  for (const [indexInRoute, id] of route.entries()) {
    const cell = board[id]
    const at = percent(start + lead + indexInRoute * step)
    const [x, y] = center(cell)
    travel.push(`${at}{transform:translate(${x}px,${y}px)}`)
    if (!cell.count || visited.has(id)) continue
    visited.add(id)
    const name = `eat-${index}-${id}`
    cells.push(tile(cell, cell.fill, ` style="animation:${name} ${cssTime} steps(1,end) infinite"`))
    eaten.push(`@keyframes ${name}{0%{fill:${cell.fill}}${at},100%{fill:${empty}}}`)
    meter.push(`${at}{transform:scaleX(${(visited.size / activeDays).toFixed(5)})}`)
  }

  const [firstX, firstY] = center(board[route[0]])
  const [lastX, lastY] = center(board[route.at(-1)])
  const segments = body.map((fill, part) => {
    const side = size - part
    const delay = (part * step).toFixed(2)
    return `<rect x="${-side / 2}" y="${-side / 2}" width="${side}" height="${side}" rx="${side / 2}" fill="${fill}" transform="translate(${firstX} ${firstY})" style="animation-delay:${delay}s"/>`
  }).reverse()
  const whenVisible = `${percent(start)}{visibility:visible}${percent(end)}{visibility:hidden}`
  const styles = [
    `.round-${index}{animation:round-${index} ${cssTime} steps(1,end) infinite}`,
    `.round-${index} .snake{animation:fade-${index} ${cssTime} linear infinite}`,
    `.round-${index} .snake rect{animation:travel-${index} ${cssTime} linear infinite}`,
    `.round-${index} .progress{animation:progress-${index} ${cssTime} steps(1,end) infinite}`,
    `@keyframes round-${index}{0%{visibility:hidden}${whenVisible}}`,
    `@keyframes fade-${index}{0%,${percent(start)}{opacity:0}${percent(start + lead)},${percent(end - 0.75)}{opacity:1}${percent(end)},100%{opacity:0}}`,
    `@keyframes travel-${index}{0%{transform:translate(${firstX}px,${firstY}px)}${travel.join('')}100%{transform:translate(${lastX}px,${lastY}px)}}`,
    `@keyframes progress-${index}{0%{transform:scaleX(0)}${meter.join('')}}`,
    ...eaten,
  ]
  const markup = [
    `<g class="round round-${index}">`,
    ...cells,
    '<g class="snake">',
    ...segments,
    '</g>',
    `<g transform="translate(${left} 146)">`,
    `<rect class="progress" width="${gridWidth}" height="5" rx="2.5" fill="${progress}"/>`,
    '</g>',
    '</g>',
  ]
  return { styles, markup }
}

export function renderSnake(daily, firstWeekday, theme, seed = 0) {
  const colors = themes[theme]
  const { empty, levels, body } = colors
  const width = 960
  const height = 166
  const rows = 7
  const columns = Math.ceil((daily.length + firstWeekday) / rows)
  const stride = 17
  const left = (width - columns * stride + stride - size) / 2
  const top = 20
  const gridWidth = (columns - 1) * stride + size
  const peak = Math.max(1, ...daily)
  const board = Array.from({ length: columns * rows }, (_, index) => {
    const count = daily[index - firstWeekday] ?? 0
    const level = Math.ceil(Math.log1p(count) / Math.log1p(peak) * levels.length) - 1
    return {
      x: left + Math.floor(index / rows) * stride,
      y: top + (index % rows) * stride,
      count,
      fill: count ? levels[level] : empty,
    }
  })
  const neighbors = board.map((_, index) => {
    const row = index % rows
    return [
      index + rows < board.length ? index + rows : -1,
      row + 1 < rows ? index + 1 : -1,
      row > 0 ? index - 1 : -1,
      index >= rows ? index - rows : -1,
    ].filter(cell => cell >= 0)
  })
  const targets = board.flatMap(({ count }, index) => count > 0 ? [index] : [])
  const possibleStarts = [...targets]
  // La semilla semanal permite que ambos temas reproduzcan la misma combinación de rutas.
  let state = Math.imul(seed + 1, 0x9e3779b1)
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
  const routes = Array.from({ length: Math.min(3, targets.length) }, () => {
    const [start] = possibleStarts.splice(Math.floor(random() * possibleStarts.length), 1)
    return snakeRoute(neighbors, targets, start, body.length, random)
  })
  let duration = 0
  const rounds = routes.map(route => {
    const start = duration
    duration += lead + (route.length + body.length) * step + 1
    return { route, start, end: duration }
  })
  const animations = rounds.map((round, index) => renderRound({
    ...round, board, index, duration, colors, left, gridWidth, activeDays: targets.length,
  }))

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title">`,
    '<title id="title">Snake de contribuciones de GitHub</title>',
    '<style>',
    '.round{visibility:hidden}.round-0{visibility:visible}.progress{transform:scaleX(0)}',
    ...animations.flatMap(({ styles }) => styles),
    '@media (prefers-reduced-motion:reduce){.snake,.progress{display:none}.round,rect{animation:none!important}}',
    '</style>',
    ...board.map(cell => tile(cell, empty)),
    `<rect x="${left}" y="146" width="${gridWidth}" height="5" rx="2.5" fill="${empty}"/>`,
    ...animations.flatMap(({ markup }) => markup),
    '</svg>',
    '',
  ].join('\n')
}
