const LEVELS = ["DEBUG", "INFO", "WARN", "ERROR"] as const
type Level = typeof LEVELS[number]

let currentLevel: string = "INFO"

export function setLogLevel(level: string): void {
  currentLevel = level
}

function shouldLog(level: string): boolean {
  const configuredIndex = LEVELS.indexOf(currentLevel as Level)
  const messageIndex = LEVELS.indexOf(level as Level)
  if (configuredIndex === -1 || messageIndex === -1) return true
  return messageIndex >= configuredIndex
}

export function log(level: string, message: string, requestId?: string, meta?: Record<string, unknown>): void {
  if (!shouldLog(level)) return
  const entry: Record<string, unknown> = { level, message, timestamp: new Date().toISOString() }
  if (requestId) {
    entry.requestId = requestId
  }
  if (meta) {
    for (const [k, v] of Object.entries(meta)) {
      entry[k] = v
    }
  }
  console.log(JSON.stringify(entry))
}

export function debug(message: string, requestId?: string, meta?: Record<string, unknown>): void {
  log("DEBUG", message, requestId, meta)
}

export function info(message: string, requestId?: string, meta?: Record<string, unknown>): void {
  log("INFO", message, requestId, meta)
}

export function warn(message: string, requestId?: string, meta?: Record<string, unknown>): void {
  log("WARN", message, requestId, meta)
}

export function error(message: string, requestId?: string, meta?: Record<string, unknown>): void {
  log("ERROR", message, requestId, meta)
}
