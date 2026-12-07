import { createServer } from 'vite'
import { createRequire } from 'node:module'
import { spawn, execFileSync } from 'node:child_process'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const appPort = Number(process.env.CAPTURE_APP_PORT || 5184)
const automationPort = Number(process.env.CAPTURE_AUTOMATION_PORT || 9899)
const api = `http://127.0.0.1:${automationPort}`
const rawDir = resolve(root, 'docs/screens/app-store')
const fixtureCode = await readFile(resolve(root, 'scripts/screenshot-fixtures.js'), 'utf8')
const simulatorPackage = JSON.parse(await readFile(resolve(root, 'node_modules/@evenrealities/evenhub-simulator/package.json'), 'utf8'))
const require = createRequire(import.meta.url)
const executable = require.resolve(`@evenrealities/sim-${process.platform}-${process.arch}/bin/evenhub-simulator${process.platform === 'win32' ? '.exe' : ''}`)
const names = ['tuner-ok', 'tuner-flat', 'chords', 'library', 'library-f', 'exercise', 'scales', 'scales-major', 'scales-bass', 'metronome', 'exercise-done']
let command = null
const ready = new Map()

const server = await createServer({
  root,
  server: { host: '127.0.0.1', port: appPort, strictPort: true, open: false },
  plugins: [{
    name: 'fretlens-screenshot-fixtures',
    enforce: 'post',
    transform(code, id) {
      if (id.split('?')[0] === resolve(root, 'src/main.ts')) return `${code}\n${fixtureCode}`
    },
    configureServer(vite) {
      vite.middlewares.use(async (req, res, next) => {
        if (req.url === '/__screenshots/command') {
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('Cache-Control', 'no-store')
          res.end(JSON.stringify(command))
        } else if (req.url === '/__screenshots/ready' && req.method === 'POST') {
          let body = ''
          for await (const chunk of req) body += chunk
          const result = JSON.parse(body)
          ready.set(result.id, result)
          res.end('ok')
        } else next()
      })
    },
  }],
})

let simulator
let simulatorOutput = ''
async function waitUntil(check, label, timeout = 30000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (simulator && simulator.exitCode !== null) throw new Error(`Simulator exited: ${simulatorOutput}`)
    if (await check()) return
    await delay(100)
  }
  throw new Error(`Timed out waiting for ${label}: ${simulatorOutput}`)
}

try {
  // Check the only extra capture dependency before launching native windows.
  execFileSync('python3', ['-c', 'from PIL import Image'])
  await mkdir(rawDir, { recursive: true })
  await server.listen()
  simulator = spawn(executable, [`http://127.0.0.1:${appPort}`, '--automation-port', String(automationPort), '--no-glow'], { cwd: root })
  simulator.on('error', error => { simulatorOutput += String(error) })
  for (const stream of [simulator.stdout, simulator.stderr]) stream.on('data', chunk => {
    simulatorOutput = (simulatorOutput + chunk).slice(-10000)
  })
  await waitUntil(async () => {
    try { return (await fetch(`${api}/api/ping`)).ok } catch { return false }
  }, 'simulator API')

  const captures = []
  for (const [index, name] of names.entries()) {
    command = { id: index + 1, name }
    await waitUntil(() => ready.has(command.id), `${name} to render`)
    const result = ready.get(command.id)
    if (result.error) throw new Error(result.error)
    await delay(180)
    const response = await fetch(`${api}/api/screenshot/glasses`)
    if (!response.ok) throw new Error(`Screenshot failed: ${response.status}`)
    await writeFile(resolve(rawDir, `${name}.png`), new Uint8Array(await response.arrayBuffer()))
    captures.push({ name, content: result.content })
    console.log(`Captured ${name}`)
  }

  const consoleResponse = await fetch(`${api}/api/console`).then(response => response.json())
  const errors = consoleResponse.entries.filter(entry => entry.level === 'error')
  if (errors.length) throw new Error(`Simulator console errors: ${JSON.stringify(errors)}`)
  await writeFile(resolve(root, 'docs/screens/captures.json'), JSON.stringify({
    capturedAt: new Date().toISOString(), simulator: simulatorPackage.version,
    size: [576, 288], source: 'Unmodified simulator glasses framebuffer exports',
    demoInput: 'Deterministic synthesized audio, exercise progress and configuration; production app module and SDK renderer',
    captures,
  }, null, 2) + '\n')
  execFileSync('python3', [resolve(root, 'scripts/prepare-screenshots.py')], { cwd: root, stdio: 'inherit' })
} finally {
  simulator?.kill('SIGTERM')
  await server.close()
}
