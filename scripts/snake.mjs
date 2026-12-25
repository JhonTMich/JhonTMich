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
  const route = []

  // Alternar el sentido permite pasar a la columna vecina sin salir del tablero.
  for (let column = 0; column < columns; column++) {
    for (let index = 0; index < rows; index++) {
      const row = column % 2 === 0 ? index : rows - 1 - index
      route.push({
        x: left + column * stride,
        y: top + row * stride,
        count: daily[column * rows + row - firstWeekday] ?? 0,
      })
    }
  }

  const step = 0.08
  const start = 0.5
  const duration = start + route.length * step + body.length * step + 1
  const percent = seconds => (seconds / duration * 100).toFixed(4) + '%'
  const center = cell => [cell.x + size / 2, cell.y + size / 2]
  const activeDays = route.filter(cell => cell.count > 0).length
  const peak = Math.max(1, ...daily)
  const travel = []
  const eaten = []
  const meter = []
  const cells = []

  for (const [index, cell] of route.entries()) {
    const at = percent(start + index * step)
    const [x, y] = center(cell)
    travel.push(`${at}{transform:translate(${x}px,${y}px)}`)
    const level = Math.ceil(Math.log1p(cell.count) / Math.log1p(peak) * levels.length) - 1
    const fill = cell.count ? levels[level] : empty
    const attrs = cell.count ? ` style="animation:eat-${index} ${duration}s steps(1,end) infinite"` : ''
    cells.push(`<rect x="${cell.x}" y="${cell.y}" width="${size}" height="${size}" rx="2" fill="${fill}"${attrs}/>`)
    if (cell.count) {
      eaten.push(`@keyframes eat-${index}{0%{fill:${fill}}${at},100%{fill:${empty}}}`)
      meter.push(`${at}{transform:scaleX(${(eaten.length / activeDays).toFixed(5)})}`)
    }
  }

  const [firstX, firstY] = center(route[0])
  const [lastX, lastY] = center(route.at(-1))
  const segments = body.map((fill, index) => {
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
