import { isAbsoluteWorkspacePath } from '@deepseek-ai/dsh-util-workspace-path'
import { BROWSER_RECEIPT_PREFIX } from '../browser-activity.ts'

const BROWSER_COMMAND = /^(?:ego-browser(?:\.exe)?|["'][^"'\r\n]*[/\\]ego-browser(?:\.exe)?["'])[ \t]+nodejs(?=\s|<|$)/iu

export function isBrowserCommand(name: string, command: string | undefined): boolean {
  return (name === 'bash' || name === 'pwsh') && !!command && BROWSER_COMMAND.test(command.trimStart())
}

function isScreenshotPath(path: unknown): path is string {
  return typeof path === 'string' && /\.(?:png|jpe?g|webp)$/iu.test(path)
    && !/[\u0000-\u001f]/u.test(path) && isAbsoluteWorkspacePath(path)
}

export function browserScreenshotOutput(command: string, output: string): string | undefined {
  return /\.screenshot\s*\(/u.test(command) ? output : undefined
}

export function hasBrowserScreenshotPath(output: string | undefined, path: string | undefined): boolean {
  if (!output || !isScreenshotPath(path)) return false
  return output.includes(JSON.stringify(path)) || output.includes("'" + path + "'")
    || output.split(/\r?\n/u).some(line => line.trim() === path || line.trimEnd().endsWith(' ' + path))
}

type BrowserReceipt = { preview?: string; finished?: true; summary?: string }

export function readBrowserReceipt(output: string, command: string): BrowserReceipt {
  const receipt: BrowserReceipt = {}
  if (/^\s*await\s+[$\w]+\.finish\s*\(/mu.test(command)) receipt.finished = true
  let cursor = 0
  for (;;) {
    // Ego Browser relays the script's console output through stderr.
    const start = output.indexOf(BROWSER_RECEIPT_PREFIX, cursor)
    if (start === -1) break
    cursor = start + BROWSER_RECEIPT_PREFIX.length
    if (start > 0 && output[start - 1] !== '\n') continue
    const newline = output.indexOf('\n', cursor)
    const end = newline === -1 ? output.length : newline - Number(output[newline - 1] === '\r')
    if (end - start > 4096) continue
    try {
      const value: {
        preview?: unknown; finished?: unknown; summary?: unknown
      } | null = JSON.parse(output.slice(cursor, end))
      const path = value?.preview
      if (isScreenshotPath(path)) receipt.preview = path
      if (value?.finished === true) {
        receipt.finished = true
        if (typeof value.summary === 'string') {
          receipt.summary = value.summary.replace(/\s+/gu, ' ').trim().slice(0, 160) || undefined
        }
      }
    } catch { /* A partial receipt cannot pair a preview. */ }
  }
  return receipt
}
