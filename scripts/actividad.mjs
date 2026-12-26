import { readFile, writeFile } from 'node:fs/promises'
import { renderSnake } from './snake.mjs'

const login = process.env.GITHUB_REPOSITORY_OWNER ?? 'JhonTMich'
const day = 86_400_000
const today = Date.parse(new Date().toISOString().slice(0, 10))
const start = today - 364 * day
const date = time => new Date(time).toISOString().slice(0, 10)
const number = value => new Intl.NumberFormat('es-ES', { useGrouping: 'always' }).format(value)
const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const panelFile = new URL('../assets/actividad.svg', import.meta.url)
const languageSummaryMarker = '<!-- Porcentajes combinados de lenguajes -->'

async function request(url, headers) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) })
    if (response.ok) return response
    const reason = response.headers.get('content-type')?.includes('application/json')
      ? (await response.json()).message
      : ''
    const rateLimited = response.status === 429 || (response.status === 403 &&
      (response.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(reason)))
    if (attempt < 4 && rateLimited) {
      const retryAfter = Number(response.headers.get('retry-after'))
      const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000 - Date.now()
      const pause = retryAfter > 0 ? retryAfter * 1000 : (reset > 0 ? reset : 60_000)
      if (pause <= 120_000) {
        console.log(`Límite temporal de GitHub. Reintento en ${Math.ceil(pause / 1000)} s.`)
        await new Promise(resolve => setTimeout(resolve, pause + 1500))
        continue
      }
    }
    if (attempt < 4 && response.status >= 500) {
      await new Promise(resolve => setTimeout(resolve, attempt * 1500))
      continue
    }
    throw new Error(`GitHub devolvió ${response.status} en ${url.pathname ?? url}${reason ? ': ' + reason : ''}`)
  }
}

async function api(path, params, token = process.env.GH_TOKEN) {
  const url = new URL(path, 'https://api.github.com')
  url.search = new URLSearchParams(params).toString()
  const headers = { Accept: 'application/vnd.github+json' }
  if (token) headers.Authorization = `Bearer ${token}`
  return (await request(url, headers)).json()
}

async function calendar() {
  const html = await (await request(
    `https://github.com/users/${encodeURIComponent(login)}/contributions`,
    { 'Accept-Language': 'en-US' },
  )).text()
  const tooltips = new Map()
  for (const [, id, label] of html.matchAll(/<tool-tip\b[^>]*\bfor="(contribution-day-component-[^"]+)"[^>]*>\s*([^<]+)<\/tool-tip>/g)) {
    const count = /^(No|[\d,]+) contributions?\b/i.exec(label.trim())?.[1]
    if (count) tooltips.set(id, count === 'No' ? 0 : Number(count.replaceAll(',', '')))
  }
  const dates = new Map()
  for (const [tag] of html.matchAll(/<td\b[^>]*\bdata-date="[\d-]+"[^>]*>/g)) {
    const stamp = /data-date="([\d-]+)"/.exec(tag)[1]
    const id = /\bid="([^"]+)"/.exec(tag)?.[1]
    if (tooltips.has(id)) dates.set(stamp, tooltips.get(id))
  }
  return dates
}

async function publicCommits(from, to) {
  const q = `author:${login} is:public author-date:${date(from)}..${date(to)}`
  const first = await api('/search/commits', { q, per_page: 100 })
  const commits = first.items
  let complete = first.total_count <= 1000 && !first.incomplete_results
  for (let page = 2; complete && page <= Math.ceil(first.total_count / 100); page++) {
    const result = await api('/search/commits', { q, per_page: 100, page })
    complete = !result.incomplete_results
    commits.push(...result.items)
  }
  if (complete && commits.length === first.total_count) return commits
  if (from === to) throw new Error(`Búsqueda incompleta de commits para ${date(from)}`)
  const middle = from + Math.floor((to - from) / day / 2) * day
  return [...await publicCommits(from, middle), ...await publicCommits(middle + day, to)]
}

async function publicPullRequests(from, to) {
  const q = `author:${login} is:public is:pr created:${date(from)}..${date(to)}`
  const result = await api('/search/issues', { q, per_page: 1 })
  if (!result.incomplete_results) return result.total_count
  if (from === to) throw new Error(`Búsqueda incompleta de pull requests para ${date(from)}`)
  const middle = from + Math.floor((to - from) / day / 2) * day
  return await publicPullRequests(from, middle) + await publicPullRequests(middle + day, to)
}

async function repositoryLanguages(path, filter, isPrivate, token) {
  const languages = new Map()
  for (let page = 1; ; page++) {
    const repos = await api(path, { ...filter, per_page: 100, page }, token)
    for (const repo of repos) {
      if (repo.fork || repo.private !== isPrivate || repo.owner.login.toLowerCase() !== login.toLowerCase()) continue
      const repoLanguages = await api(`/repos/${repo.full_name}/languages`, undefined, token)
      for (const [name, bytes] of Object.entries(repoLanguages)) {
        languages.set(name, (languages.get(name) ?? 0) + bytes)
      }
    }
    if (repos.length < 100) break
  }
  return languages
}

async function profileLanguages() {
  const previous = await readFile(panelFile, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return ''
    throw error
  })
  const snapshot = previous.split(languageSummaryMarker)[1]?.trim()
  const token = process.env.PROFILE_LANGUAGES_TOKEN
  if (!token && snapshot) return { snapshot }

  const languages = await repositoryLanguages(`/users/${encodeURIComponent(login)}/repos`, { type: 'owner' }, false)
  if (token) {
    try {
      const privateLanguages = await repositoryLanguages('/user/repos', { visibility: 'private', affiliation: 'owner' }, true, token)
      if (!privateLanguages.size) throw new Error('No hay lenguajes privados accesibles.')
      for (const [name, bytes] of privateLanguages) {
        languages.set(name, (languages.get(name) ?? 0) + bytes)
      }
    } catch {
      // Las respuestas de la API privada pueden identificar repositorios.
      const message = 'No se pudieron consultar los lenguajes de los repositorios privados.'
      if (!snapshot) throw new Error(message)
      console.warn(message + ' Se conservan los porcentajes publicados.')
      return { snapshot }
    }
  }
  return { totals: [...languages].sort((a, b) => b[1] - a[1]), includesPrivate: Boolean(token) }
}

const [counts, commits, pullRequests, languages] = await Promise.all([
  calendar(),
  publicCommits(start, today),
  publicPullRequests(start, today),
  profileLanguages(),
])

const days = Array.from({ length: 365 }, (_, index) => start + index * day)
const daily = days.map(time => {
  const count = counts.get(date(time))
  if (count === undefined) throw new Error(`Falta la actividad del ${date(time)}`)
  return count
})

let streak = 0
let longest = 0
for (const count of daily) {
  streak = count > 0 ? streak + 1 : 0
  longest = Math.max(streak, longest)
}
let current = 0
for (let index = daily.length - (daily.at(-1) ? 1 : 2); index >= 0 && daily[index] > 0; index--) {
  current++
}

const weeks = []
const firstWeekday = (new Date(start).getUTCDay() + 6) % 7
for (const [index, count] of daily.entries()) {
  const week = Math.floor((index + firstWeekday) / 7)
  weeks[week] = (weeks[week] ?? 0) + count
}

const byRepo = new Map()
const hours = Array.from({ length: 7 }, () => Array(24).fill(0))
const seen = new Set()
for (const item of commits) {
  const repo = item.repository.full_name
  const stamp = new Date(item.commit.author.date)
  if (!Number.isFinite(stamp.getTime())) throw new Error('Fecha de commit no válida')
  if (stamp < start || stamp >= today + day) continue
  const key = `${repo}:${item.sha}`
  if (seen.has(key)) continue
  seen.add(key)
  byRepo.set(repo, (byRepo.get(repo) ?? 0) + 1)
  hours[(stamp.getUTCDay() + 6) % 7][stamp.getUTCHours()]++
}
const topRepos = [...byRepo].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5)
const hourTotals = hours[0].map((_, hour) => hours.reduce((sum, row) => sum + row[hour], 0))
const peak = hourTotals.indexOf(Math.max(...hourTotals))
const contributionTotal = daily.reduce((sum, count) => sum + count, 0)
const escape = value => String(value).replace(/[&<>"]/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
})[char])
const text = (x, y, value, attributes = '') => `<text x="${x}" y="${y}" ${attributes}>${escape(value)}</text>`
const rect = (x, y, w, h, r, fill, stroke = 'none') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`
const dot = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`
const muted = 'fill="#a3afbf" font-size="12"'
const heading = 'font-size="17" font-weight="650"'
const end = 'text-anchor="end"'
const green = '#3fb950'
const edge = '#303a47'
const track = '#26313d'
const card = '#111821'

const svg = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="549" viewBox="0 0 960 549" role="img" aria-labelledby="title desc">',
  '<title id="title">Actividad en GitHub de ' + escape(login) + '</title>',
  '<desc id="desc">' + escape(`${number(contributionTotal)} contribuciones en los últimos 365 días. ${seen.size} commits públicos indexados en la distribución.`) + '</desc>',
  rect(0, 0, 960, 549, 16, '#0b1017'),
  '<g transform="translate(0 -37)" font-family="system-ui, Segoe UI, sans-serif" font-size="14" fill="#e6edf3">',
  rect(14, 51, 932, 262, 13, card, edge),
  rect(14, 325, 460, 246, 13, card, edge),
  rect(486, 325, 460, 246, 13, card, edge),
]

const metrics = [
  [number(contributionTotal), 'Contribuciones'],
  [number(daily.filter(Boolean).length), 'Días activos'],
  [`${current} d`, 'Racha actual'],
  [`${longest} d`, 'Mejor racha'],
  [number(pullRequests), 'Pull requests públicos'],
]
for (const [index, [value, label]] of metrics.entries()) {
  const x = 39 + index * 181
  svg.push(text(x, 104, value, 'font-size="32" font-weight="650"'), text(x, 125, label, muted))
}

const maxWeek = Math.max(1, ...weeks)
const weekWidth = 882 / weeks.length
for (const [index, count] of weeks.entries()) {
  const height = count ? Math.max(3, Math.round(count / maxWeek * 69)) : 2
  svg.push(rect((40 + index * weekWidth).toFixed(2), 215 - height, (weekWidth - 3).toFixed(2),
    height, 2, count ? green : track))
}
for (const [index, time] of days.entries()) {
  const stamp = new Date(time)
  if (stamp.getUTCDate() !== 1 || index > 351) continue
  const x = 40 + Math.floor((index + firstWeekday) / 7) * weekWidth
  svg.push(text(Math.round(x), 235, months[stamp.getUTCMonth()], muted))
}

const languageColors = {
  Python: '#4e96c7', Kotlin: '#a788f8', TypeScript: '#428ce8', JavaScript: '#e9d450',
  HTML: '#e4705a', CSS: '#9974c8', Java: '#d68e4a', Dart: '#36b7df', Otros: '#8490a0',
}
const palette = ['#39caad', '#f39b73', '#bf8ff0', '#ecaed3']

function renderLanguages({ snapshot, totals, includesPrivate }) {
  if (snapshot) return [languageSummaryMarker, snapshot, languageSummaryMarker]
  const totalBytes = totals.reduce((sum, [, bytes]) => sum + bytes, 0)
  const groups = totals.slice(0, 4)
  const other = totals.slice(4).reduce((sum, [, bytes]) => sum + bytes, 0)
  if (other) groups.push(['Otros', other])
  const segments = groups.map(([name, bytes], index) => ({
    name, share: bytes / totalBytes * 100, color: languageColors[name] ?? palette[index],
  }))

  const summary = [
    text(39, 259, 'Lenguajes en repositorios propios', muted),
    '<defs><clipPath id="languages"><rect x="40" y="269" width="880" height="8" rx="4"/></clipPath></defs>',
    '<g clip-path="url(#languages)">',
    rect(40, 269, 880, 8, 4, track),
  ]
  let xBar = 40
  for (const { share, color } of segments) {
    const width = share / 100 * 880
    summary.push(rect(xBar.toFixed(3), 269, width.toFixed(3), 8, 0, color))
    xBar += width
  }
  summary.push('</g>')
  for (const [index, { name, share, color }] of segments.entries()) {
    const x = 43 + index * 176
    summary.push(dot(x, 293, 4, color),
      text(x + 11, 297, `${name}  ${share < 1 ? '<1' : Math.round(share)} %`, muted))
  }
  if (!segments.length) summary.push(text(40, 297, 'Sin lenguajes registrados', muted))
  return includesPrivate ? [languageSummaryMarker, ...summary, languageSummaryMarker] : summary
}
svg.push(...renderLanguages(languages))

svg.push(text(38, 359, 'Dónde hago commits', heading), text(450, 359, 'Repositorios públicos', `${muted} ${end}`))
for (const [index, [name, count]] of topRepos.entries()) {
  const y = 389 + index * 31
  const label = name.toLowerCase().startsWith(login.toLowerCase() + '/') ? name.split('/')[1] : name
  const display = label.length > 46 ? label.slice(0, 45) + '…' : label
  svg.push(`<g><title>${escape(name)}</title>${text(38, y, display)}</g>`, text(450, y, number(count), `${muted} ${end}`),
    rect(38, y + 6, 412, 4, 2, track), rect(38, y + 6, 412 * count / topRepos[0][1], 4, 2, green))
}
if (!topRepos.length) svg.push(text(38, 391, 'Sin commits públicos indexados', muted))
svg.push(text(38, 551, `${number(seen.size)} commits públicos indexados en total`, muted))

svg.push(text(510, 359, 'Cuándo hago commits', heading), text(922, 359, 'UTC', `${muted} ${end}`))
const maxHour = Math.max(1, ...hours.flat())
const weekdays = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom']
for (const [weekday, row] of hours.entries()) {
  const y = 385 + weekday * 21
  svg.push(text(510, y + 4, weekdays[weekday], muted))
  for (const [hour, count] of row.entries()) {
    const shade = count ? green : track
    const size = count ? 1.8 + 4.8 * Math.sqrt(count / maxHour) : 1.35
    svg.push(dot((553 + hour * 15.75).toFixed(2), y, size.toFixed(2), shade))
  }
}
for (const hour of [0, 6, 12, 18, 23]) {
  svg.push(text(553 + hour * 15.75, 534, String(hour).padStart(2, '0'), `${muted} text-anchor="middle"`))
}
svg.push(text(510, 551, seen.size ? `Hora más activa · ${String(peak).padStart(2, '0')}:00` : 'Sin horario registrado', muted))
svg.push('</g></svg>', '')

const weekSeed = Math.floor((today + 3 * day) / (7 * day))
await Promise.all([
  writeFile(panelFile, svg.join('\n'), 'utf8'),
  ...['dark', 'light'].map(theme => writeFile(
    new URL(`../assets/snake-${theme}.svg`, import.meta.url), renderSnake(daily, firstWeekday, theme, weekSeed), 'utf8',
  )),
])
console.log(`${login} · ${contributionTotal} contribuciones · ${seen.size} commits · ${pullRequests} PRs`)
