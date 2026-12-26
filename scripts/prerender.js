import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { PassThrough } from 'node:stream'
import path from 'node:path'
import { createElement } from 'react'
import { renderToPipeableStream } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { createServer } from 'vite'
import { generateSitemap } from './sitemap.js'
import { baseUrl, pages, languageAlternates } from '../src/siteData.js'

const escape = value => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const decode = text => text.replace(/&#(x[0-9a-f]+|\d+);/gi, (_, code) => String.fromCodePoint(code[0] === 'x' ? parseInt(code.slice(1), 16) : Number(code))).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ')
function mainText(html) {
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1] || ''
  return decode(main.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '').replace(/<\/(h[1-6]|p|li|section|tr|caption)>/g, '\n\n').replace(/<(h[1-6])\b[^>]*>/g, (_, tag) => '\n' + '#'.repeat(Number(tag[1])) + ' ').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n */g, '\n').replace(/\n{3,}/g, '\n\n')).trim()
}

function renderMarkup(element) {
  return new Promise((resolve, reject) => {
    const chunks = []
    const output = new PassThrough()
    let renderError
    let stream
    output.on('data', chunk => chunks.push(chunk))
    output.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    output.on('error', reject)
    stream = renderToPipeableStream(element, {
      onAllReady() {
        if (renderError) return reject(renderError)
        stream.pipe(output)
      },
      onShellError: reject,
      onError(error) { renderError ??= error },
    })
  })
}

const server = await createServer({ configFile: path.resolve('vite.config.js'), server: { middlewareMode: true }, appType: 'custom' })
try {
  const { AppRoutes, preloadRoutes } = await server.ssrLoadModule('/src/App.jsx')
  await preloadRoutes()
  const template = await readFile('dist/index.html', 'utf8')
  const manifest = JSON.parse(await readFile('dist/.vite/manifest.json', 'utf8'))
  // Load route styles before first paint, even when JavaScript is disabled.
  function routeAssets(route) {
    const name = ({ '/': 'Observatory', '/demo': 'Observatory', '/report': 'Reports', '/express': 'Express', '/admin': 'Admin' })[route]
    if (!name) return ''
    const entry = Object.values(manifest).find(chunk => chunk.name === name)
    if (!entry) throw new Error('Missing route assets for ' + route)
    const chunks = new Set()
    function collect(chunk) {
      if (chunk.isEntry || chunks.has(chunk)) return
      chunks.add(chunk)
      for (const key of chunk.imports || []) collect(manifest[key])
    }
    collect(entry)
    const styles = new Set([...chunks].flatMap(chunk => chunk.css || []))
    return [...Array.from(styles, file => `<link rel="stylesheet" href="/${file}">`),
      ...[...chunks].filter(chunk => !template.includes('href="/' + chunk.file + '"'))
        .map(chunk => `<link rel="modulepreload" href="/${chunk.file}">`)].join('\n')
  }
  const notFoundApp = await renderMarkup(createElement(MemoryRouter, { initialEntries: ['/404'] }, createElement(AppRoutes)))
  await writeFile('dist/404.html', template.replace('<div id="root"></div>', `<div id="root">${notFoundApp}</div>`).replace(/<title>[^<]*<\/title>/, '<title>Страница не найдена — Axiom AI</title>').replace('</head>', '<meta name="robots" content="noindex"></head>'))
  const fullText = ['# Axiom AI (axiom-ai.su), GEO-агентство / GEO agency', '> Полный текст опубликованных страниц. Generated from the same rendered content as the website. No indexing or ranking guarantee.']
  for (const page of pages) {
    const app = await renderMarkup(createElement(MemoryRouter, { initialEntries: [page.path] }, createElement(AppRoutes)))
    const canonical = `${baseUrl}${page.path}`
    const alternateLinks = languageAlternates(page).map(item => `<link rel="alternate" hreflang="${item.lang}" href="${baseUrl}${item.path}" />`).join('\n    ')
    const html = template
      .replace('</title>', app.includes('/brand/axiom-wordmark-approved.webp')
        ? '</title><link rel="preload" href="/brand/axiom-wordmark-approved.webp" as="image" fetchpriority="high">'
        : '</title>')
      .replace('</head>', () => routeAssets(page.path) + '</head>')
      .replace('<div id="root"></div>', `<div id="root">${app}</div>`)
      .replace('</head>', page.private ? '<meta name="robots" content="noindex,nofollow"></head>' : '</head>')
      .replace('<html lang="ru">', `<html lang="${page.lang}">`)
      .replace(/<title>[^<]*<\/title>/, `<title>${escape(page.title)}</title>`)
      .replace(/<meta name="description" content="[^"]*"\s*\/>/, `<meta name="description" content="${escape(page.description)}" />`)
      .replace(/<link rel="canonical" href="[^"]*"\s*\/>/, `<link rel="canonical" href="${canonical}" />\n    ${alternateLinks}`)
      .replace(/<meta property="og:title" content="[^"]*"\s*\/>/, `<meta property="og:title" content="${escape(page.title)}" />`)
      .replace(/<meta property="og:description" content="[^"]*"\s*\/>/, `<meta property="og:description" content="${escape(page.description)}" />`)
      .replace(/<meta property="og:url" content="[^"]*"\s*\/>/, `<meta property="og:url" content="${canonical}" />`)
      .replace(/<meta property="og:locale" content="[^"]*"\s*\/>/, `<meta property="og:locale" content="${page.lang === 'en' ? 'en_US' : 'ru_RU'}" />`)
      .replace(/<meta name="twitter:title" content="[^"]*"\s*\/>/, `<meta name="twitter:title" content="${escape(page.title)}" />`)
      .replace(/<meta name="twitter:description" content="[^"]*"\s*\/>/, `<meta name="twitter:description" content="${escape(page.description)}" />`)
    const out = page.path === '/' ? 'dist/index.html' : path.join('dist', page.path.slice(1), 'index.html')
    await mkdir(path.dirname(out), { recursive: true })
    await writeFile(out, html)
    if(page.path === '/report') {
      const technicalApp = await renderMarkup(createElement(MemoryRouter, { initialEntries: ['/report?view=technical'] }, createElement(AppRoutes)))
      await writeFile('dist/report/technical-view.html', html.replace(`<div id="root">${app}</div>`, `<div id="root">${technicalApp}</div>`))
    }

    if(!page.private) fullText.push(`\n---\n\nURL: ${canonical}\nLanguage: ${page.lang}\n\n${mainText(app)}`)
  }
  await writeFile('dist/llms-full.txt', fullText.join('\n\n') + '\n')
  await generateSitemap(pages, baseUrl)
  console.log(`Prerendered ${pages.length} pages; generated sitemap.xml and llms-full.txt.`)
} finally {
  await server.close()
}
