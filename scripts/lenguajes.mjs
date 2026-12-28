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
const escape = value => String(value).replace(/[&<>"]/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
})[character])

async function languageLogo(name, x, y) {
  const file = Object.hasOwn(logos, name) && logos[name]
  if (file) {
    const bytes = await readFile(new URL(`../assets/logos/${file}.svg`, import.meta.url))
    return `<image x="${x - 23}" y="${y + 8}" width="46" height="46" href="data:image/svg+xml;base64,${bytes.toString('base64')}"/>`
  }
  return `<text x="${x}" y="${y + 38}" text-anchor="middle" fill="#cdd7e3" font-size="20" font-weight="650">${escape(name.slice(0, 3))}</text>`
}

export async function renderLanguageCard(ranking, includesPrivate) {
  const entries = ranking.slice(0, 5)
  const cards = await Promise.all(entries.map(async (name, index) => {
    const x = 32 + index * 181
    const center = x + 86
    const color = Object.hasOwn(colors, name) ? colors[name] : palette[index]
    const label = name.length > 18 ? name.slice(0, 17) + '…' : name
    return [
      `<g><title>${escape(name)}</title>`,
      `<rect x="${x}" y="55" width="172" height="108" rx="11" fill="#151e2a" stroke="#303e51"/>`,
      `<rect x="${center - 31}" y="65" width="62" height="62" rx="16" fill="${color}" fill-opacity=".12" stroke="${color}" stroke-opacity=".34"/>`,
      await languageLogo(name, center, 65),
      `<text x="${center}" y="149" text-anchor="middle" font-size="${label.length > 15 ? 13 : 15}" font-weight="600">${escape(label)}</text>`,
      '</g>',
    ].join('\n')
  }))
  const description = entries.join(', ')

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="182" viewBox="0 0 960 182" role="img" aria-labelledby="title desc">',
    includesPrivate ? combinedLanguagesMarker : '',
    '<title id="title">Lenguajes más usados</title>',
    `<desc id="desc">${escape(description || 'Sin lenguajes registrados')}</desc>`,
    '<rect width="960" height="182" rx="16" fill="#0b1017"/>',
    '<rect x="14" y="9" width="932" height="164" rx="13" fill="#111821" stroke="#303a47"/>',
    '<g font-family="system-ui, Segoe UI, sans-serif" fill="#e6edf3">',
    '<text x="32" y="38" font-size="20" font-weight="700">Lenguajes más usados</text>',
    ...cards,
    cards.length ? '' : '<text x="32" y="105" font-size="14" fill="#a3afbf">Sin lenguajes registrados</text>',
    '</g></svg>',
    '',
  ].join('\n')
}
