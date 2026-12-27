import { readFile } from 'node:fs/promises'

export const languageFile = new URL('../assets/lenguajes.svg', import.meta.url)
export const combinedLanguagesMarker = '<!-- Porcentajes combinados de lenguajes -->'

// Logotipos de Devicon y del editor de Godot, con licencias en assets/logos.
const logos = {
  Kotlin: 'kotlin', Python: 'python', 'C#': 'csharp', GDScript: 'gdscript',
  TypeScript: 'typescript', JavaScript: 'javascript', HTML: 'html5', CSS: 'css3',
  Java: 'java', Dart: 'dart', 'Jupyter Notebook': 'jupyter', Rust: 'rust',
  'PLpgSQL': 'postgresql',
}
const colors = {
  Kotlin: '#a788f8', Python: '#4e96c7', 'C#': '#a76ae9', GDScript: '#e89cc5',
  TypeScript: '#428ce8', JavaScript: '#e9d450', HTML: '#e4705a', CSS: '#9974c8',
  Java: '#d68e4a', Dart: '#36b7df', Rust: '#e87c57', Otros: '#8490a0',
}
const palette = ['#39caad', '#f39b73', '#bf8ff0', '#ecaed3']
const escape = value => String(value).replace(/[&<>"]/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
})[character])

async function languageLogo(name, x) {
  const file = Object.hasOwn(logos, name) && logos[name]
  if (file) {
    const bytes = await readFile(new URL(`../assets/logos/${file}.svg`, import.meta.url))
    return `<image x="${x + 8}" y="88" width="26" height="26" href="data:image/svg+xml;base64,${bytes.toString('base64')}"/>`
  }
  if (name === 'Otros') {
    return [12, 21, 30].map(dx => `<circle cx="${x + dx}" cy="101" r="2.3" fill="#a3afbf"/>`).join('')
  }
  return `<text x="${x + 21}" y="106" text-anchor="middle" fill="#a3afbf" font-size="12" font-weight="650">${escape(name.slice(0, 3))}</text>`
}

export async function renderLanguageCard(totals, includesPrivate) {
  const total = totals.reduce((sum, [, bytes]) => sum + bytes, 0)
  const groups = totals.slice(0, 4)
  const other = totals.slice(4).reduce((sum, [, bytes]) => sum + bytes, 0)
  if (other) groups.push(['Otros', other])

  const entries = groups.map(([name, bytes], index) => {
    const share = bytes / total * 100
    return {
      name, share,
      percentage: share < 1 ? '<1 %' : `${Math.round(share)} %`,
      color: Object.hasOwn(colors, name) ? colors[name] : palette[index],
    }
  })
  let barX = 40
  const bar = entries.map(({ color, share }) => {
    const width = share / 100 * 880
    const segment = `<rect x="${barX.toFixed(3)}" y="54" width="${width.toFixed(3)}" height="8" fill="${color}"/>`
    barX += width
    return segment
  })
  const cards = await Promise.all(entries.map(async ({ name, percentage }, index) => {
    const x = 40 + index * 176
    return [
      `<rect x="${x}" y="80" width="42" height="42" rx="10" fill="#1a2330" stroke="#303a47"/>`,
      await languageLogo(name, x),
      `<text x="${x + 52}" y="94" font-size="${name.length > 16 ? 12 : 14}" fill="#a3afbf">${escape(name)}</text>`,
      `<text x="${x + 52}" y="117" font-size="19" font-weight="650">${escape(percentage)}</text>`,
    ].join('\n')
  }))
  const description = entries.map(entry => `${entry.name} ${entry.percentage}`).join(', ')

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="154" viewBox="0 0 960 154" role="img" aria-labelledby="title desc">',
    includesPrivate ? combinedLanguagesMarker : '',
    '<title id="title">Lenguajes más usados</title>',
    `<desc id="desc">${escape(description || 'Sin lenguajes registrados')}</desc>`,
    '<rect width="960" height="154" rx="16" fill="#0b1017"/>',
    '<rect x="14" y="10" width="932" height="134" rx="13" fill="#111821" stroke="#303a47"/>',
    '<g font-family="system-ui, Segoe UI, sans-serif" fill="#e6edf3">',
    '<text x="40" y="38" font-size="17" font-weight="650">Lenguajes más usados</text>',
    '<defs><clipPath id="language-bar"><rect x="40" y="54" width="880" height="8" rx="4"/></clipPath></defs>',
    '<rect x="40" y="54" width="880" height="8" rx="4" fill="#26313d"/>',
    '<g clip-path="url(#language-bar)">',
    ...bar,
    '</g>',
    ...cards,
    cards.length ? '' : '<text x="40" y="105" font-size="14" fill="#a3afbf">Sin lenguajes registrados</text>',
    '</g></svg>',
    '',
  ].join('\n')
}
