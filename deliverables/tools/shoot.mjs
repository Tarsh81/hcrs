// Captures screenshots of the running HCRS app (http://localhost:5173) through the Chrome DevTools Protocol.
// Usage: node shoot.mjs <outDir> <light|dark>
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const OUT = process.argv[2] ?? 'shots'
const THEME = process.argv[3] ?? 'light'
const BASE = process.env.HCRS_BASE ?? 'http://localhost:5173'
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PORT = 9333
mkdirSync(OUT, { recursive: true })

const ONLY = process.env.HCRS_ONLY?.split(',')
const SHOTS_ALL = [
  { name: 'landing', path: '/', w: 1600, h: 1000 },
  { name: 'overview', path: '/app', w: 1600, h: 1000 },
  { name: 'alerts', path: '/app/alerts', w: 1600, h: 1000 },
  { name: 'investigation', path: '/app/users/U1017', w: 1600, h: 1000 },
  { name: 'evidence', path: '/app/users/U1017', w: 1600, h: 1000, click: 'Evidence' },
  { name: 'matrix', path: '/app/matrix', w: 1600, h: 1000 },
  { name: 'blast', path: '/app/blast-radius', w: 1600, h: 1000, wait: 6500 },
  { name: 'lab', path: '/app/lab', w: 1600, h: 1000 },
  { name: 'evaluation', path: '/app/evaluation', w: 1600, h: 1000 },
  { name: 'employee', path: '/app/me', w: 1600, h: 1000 },
  { name: 'privacy', path: '/app/privacy', w: 1600, h: 1000 },
  { name: 'mobile', path: '/app', w: 390, h: 844, mobile: true },
  { name: 'mobile-alerts', path: '/app/alerts', w: 390, h: 844, mobile: true },
]

const SHOTS = ONLY ? SHOTS_ALL.filter(s => ONLY.includes(s.name)) : SHOTS_ALL
const sleep = ms => new Promise(r => setTimeout(r, ms))
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, '--hide-scrollbars', '--disable-gpu',
  `--user-data-dir=${join(tmpdir(), 'hcrs-shoot-' + THEME)}`, 'about:blank',
], { stdio: 'ignore' })

let ws
for (let i = 0; i < 40 && !ws; i++) {
  await sleep(250)
  try {
    const tabs = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()
    const page = tabs.find(t => t.type === 'page')
    if (page) ws = new WebSocket(page.webSocketDebuggerUrl)
  } catch { /* not up yet */ }
}
await new Promise(r => ws.addEventListener('open', r))
let id = 0
const pending = new Map()
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
})
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })

await send('Page.enable')
await send('Runtime.enable')
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: THEME }] })
// set the theme preference once, on the app's origin
await send('Page.navigate', { url: BASE + '/' })
await sleep(1500)
await send('Runtime.evaluate', { expression: `localStorage.setItem('hcrs-theme', '${THEME}')` })

for (const s of SHOTS) {
  await send('Emulation.setDeviceMetricsOverride', { width: s.w, height: s.h, deviceScaleFactor: s.mobile ? 3 : 1.5, mobile: !!s.mobile })
  await send('Page.navigate', { url: BASE + s.path })
  await sleep(s.wait ?? 4200)
  if (s.click) {
    await send('Runtime.evaluate', { expression: `[...document.querySelectorAll('button,[role=tab]')].find(b => b.textContent.trim().startsWith(${JSON.stringify(s.click)}))?.click()` })
    await sleep(2500)
  }
  const r = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(OUT, `${s.name}.png`), Buffer.from(r.result.data, 'base64'))
  console.log('saved', s.name)
}
ws.close()
chrome.kill()
process.exit(0)
