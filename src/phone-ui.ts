type Status = 'connecting' | 'listening' | 'error'

let statusEl: HTMLDivElement
let previewEl: HTMLPreElement

export function mountPhoneUi(): void {
  const app = document.querySelector<HTMLDivElement>('#app')!
  app.innerHTML = `
    <main class="panel">
      <h1>Even Tuner</h1>
      <div id="status" class="status">Connecting...</div>
      <pre id="preview"></pre>
      <footer>Tap glasses: switch mode · Swipe: target string · Double-tap: exit</footer>
    </main>
  `
  statusEl = app.querySelector<HTMLDivElement>('#status')!
  previewEl = app.querySelector<HTMLPreElement>('#preview')!
  injectStyles()
}

export function setPhoneStatus(kind: Status, text: string): void {
  if (!statusEl) return
  statusEl.className = `status status-${kind}`
  statusEl.textContent = text
}

export function setPreview(content: string): void {
  if (previewEl) previewEl.textContent = content
}

function injectStyles(): void {
  const css = `
    :root { color-scheme: dark; }
    html, body { margin: 0; height: 100%; background: #232323; color: #E5E5E5;
      font: 16px/1.4 -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
      touch-action: manipulation; -webkit-text-size-adjust: 100%;
      overscroll-behavior: none; }
    #app { display: flex; height: 100%; }
    .panel { display: flex; flex-direction: column; gap: 16px;
      width: 100%; max-width: 640px; margin: 0 auto; padding: 24px; box-sizing: border-box; }
    h1 { font-size: 18px; font-weight: 600; margin: 0; letter-spacing: 0.02em; }
    .status { font-size: 12px; padding: 4px 10px; border-radius: 999px;
      border: 1px solid #3E3E3E; color: #A7A7A7; letter-spacing: 0.04em;
      text-transform: uppercase; align-self: flex-start; }
    .status-listening { color: #3CFA44; border-color: #3CFA44;
      background: rgba(60,250,68,0.08); }
    .status-error { color: #FF453A; border-color: #FF453A;
      background: rgba(255,69,58,0.08); }
    pre { flex: 1; overflow: auto; background: #2E2E2E; border: 1px solid #3E3E3E;
      color: #3CFA44; border-radius: 12px; padding: 20px; font-size: 18px;
      line-height: 1.5; min-height: 180px; white-space: pre-wrap; }
    footer { font-size: 12px; color: #7B7B7B; text-align: center; }
  `
  const style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)
}
