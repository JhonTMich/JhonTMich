import { readFile } from 'node:fs/promises'

export const languageFile = new URL('../assets/lenguajes.svg', import.meta.url)
export const combinedLanguagesMarker = '<!-- Lenguajes combinados de repositorios con contribuciones -->'

// Logotipos de Devicon y del editor de Godot, con licencias en assets/logos.
const logos = {
  Kotlin: 'kotlin', Python: 'python', 'C#': 'csharp', GDScript: 'gdscript',
  TypeScript: 'typescript', JavaScript: 'javascript', HTML: 'html5', CSS: 'css3',
  Java: 'java', Dart: 'dart', 'Jupyter Notebook': 'jupyter', Rust: 'rust',
  PLpgSQL: 'postgresql', HCL: 'terraform', PowerShell: 'powershell', Shell: 'bash', PHP: 'php',
}
const colors = {
  Kotlin: '#a788f8', Python: '#4e96c7', 'C#': '#a76ae9', GDScript: '#e89cc5',
  TypeScript: '#428ce8', JavaScript: '#e9d450', HTML: '#e4705a', CSS: '#9974c8',
  Java: '#d68e4a', Dart: '#36b7df', Rust: '#e87c57', PLpgSQL: '#5c98cf',
  HCL: '#b197fc', PowerShell: '#77a8ff', Shell: '#97ca68', PHP: '#a4a7ef',
}
const palette = ['#39caad', '#f39b73', '#bf8ff0', '#ecaed3', '#f1d26f']
const number = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 })
const percentage = share => share < 0.1 ? '<0,1 %' : `${number.format(share)} %`
const escape = value => String(value).replace(/[&<>"]/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
})[character])

async function languageLogo(name, x, y) {
  const file = Object.hasOwn(logos, name) && logos[name]
  if (file) {
    const bytes = await readFile(new URL(`../assets/logos/${file}.svg`, import.meta.url))
    return `<image x="${x - 18}" y="${y + 7}" width="36" height="36" href="data:image/svg+xml;base64,${bytes.toString('base64')}"/>`
  }
  return `<text x="${x}" y="${y + 30}" text-anchor="middle" fill="#cdd7e3" font-size="15" font-weight="650">${escape(name.slice(0, 3))}</text>`
}

export async function renderLanguageCard(totals, includesPrivate) {
  const total = totals.reduce((sum, [, bytes]) => sum + bytes, 0)
  const entries = totals.slice(0, 10).map(([name, bytes], index) => ({
    name, share: bytes / total * 100,
    color: Object.hasOwn(colors, name) ? colors[name] : palette[index % palette.length],
  }))
  const other = totals.slice(10).reduce((sum, [, bytes]) => sum + bytes, 0)
  const height = Math.max(1, Math.ceil(entries.length / 5)) * 119 + 94
  const cards = await Promise.all(entries.map(async ({ name, share, color }, index) => {
    const x = 32 + index % 5 * 181
    const y = 76 + Math.floor(index / 5) * 119
    const label = name.length > 18 ? name.slice(0, 17) + '…' : name
    return [
      `<g><title>${escape(name)} · ${escape(percentage(share))}</title>`,
      `<rect x="${x}" y="${y}" width="172" height="108" rx="11" fill="#151e2a" stroke="#303e51"/>`,
      `<rect x="${x + 61}" y="${y + 9}" width="50" height="50" rx="14" fill="${color}" fill-opacity=".12" stroke="${color}" stroke-opacity=".34"/>`,
      await languageLogo(name, x + 86, y + 9),
      `<text x="${x + 11}" y="${y + 82}" font-size="${label.length > 13 ? 11 : 13}" font-weight="600">${escape(label)}</text>`,
      `<text x="${x + 161}" y="${y + 82}" text-anchor="end" font-size="14" font-weight="700" fill="${color}">${escape(percentage(share))}</text>`,
      `<rect x="${x + 11}" y="${y + 92}" width="150" height="4" rx="2" fill="#263244"/>`,
      `<rect x="${x + 11}" y="${y + 92}" width="${Math.max(2, share * 1.5).toFixed(2)}" height="4" rx="2" fill="${color}"/>`,
      '</g>',
    ].join('\n')
  }))
  const description = entries.map(entry => `${entry.name} ${percentage(entry.share)}`).join(', ')

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="${height}" viewBox="0 0 960 ${height}" role="img" aria-labelledby="title desc">`,
    includesPrivate ? combinedLanguagesMarker : '',
    '<title id="title">Lenguajes más usados</title>',
    `<desc id="desc">${escape(description || 'Sin lenguajes registrados')}</desc>`,
    `<rect width="960" height="${height}" rx="16" fill="#0b1017"/>`,
    `<rect x="14" y="9" width="932" height="${height - 18}" rx="13" fill="#111821" stroke="#303a47"/>`,
    '<g font-family="system-ui, Segoe UI, sans-serif" fill="#e6edf3">',
    '<text x="32" y="38" font-size="20" font-weight="700">Lenguajes más usados</text>',
    '<text x="32" y="59" font-size="12" fill="#a3afbf">Código de repositorios con contribuciones · últimos 365 días</text>',
    other ? `<text x="928" y="59" text-anchor="end" font-size="12" fill="#a3afbf">Otros lenguajes · ${escape(percentage(other / total * 100))}</text>` : '',
    ...cards,
    cards.length ? '' : '<text x="32" y="105" font-size="14" fill="#a3afbf">Sin lenguajes registrados</text>',
    '</g></svg>',
    '',
  ].join('\n')
}
