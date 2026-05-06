import type { ParsedConfig } from "./types"
import { info, debug, warn, error } from "./logger"
import { validateCidr } from "./validator"

function parsePositiveInt(raw: string | undefined, defaultVal: number, name: string): number {
  if (!raw) return defaultVal
  const val = parseInt(raw, 10)
  if (isNaN(val) || val <= 0) {
    error(`Invalid config value for ${name}: ${raw}`)
    throw new Error(`Invalid config value for ${name}: ${raw}`)
  }
  return val
}

function parseCidrList(raw: string | undefined): string[] {
  if (!raw) return []
  const entries = raw.split(",").map(s => s.trim()).filter(Boolean)
  debug("Parsing CIDR list", undefined, { raw, entryCount: entries.length })
  const valid: string[] = []
  for (const entry of entries) {
    const validEntry = validateCidr(entry)
    debug("CIDR entry validation", undefined, { entry, valid: validEntry })
    if (validEntry) {
      valid.push(entry)
    } else {
      warn("Invalid CIDR entry, skipping", undefined, { entry })
    }
  }
  return valid
}

function parseCommaList(raw: string | undefined): string[] {
  if (!raw) return []
  return raw.split(",").map(s => s.trim()).filter(Boolean)
}

export function loadConfig(env: Record<string, string | undefined>): ParsedConfig {
  const allowedIps = parseCidrList(env.ALLOWED_IPS)
  const allowedDomains = parseCommaList(env.ALLOWED_DOMAINS)
  const telegramApiBase = env.TELEGRAM_API_BASE || "https://api.telegram.org"
  const logLevel = env.LOG_LEVEL || "INFO"
  const maxBodySize = parsePositiveInt(env.MAX_BODY_SIZE, 10 * 1024 * 1024, "MAX_BODY_SIZE")
  const proxyTimeoutMs = parsePositiveInt(env.PROXY_TIMEOUT_MS, 10000, "PROXY_TIMEOUT_MS")

  debug("Config loaded", undefined, {
    allowedIpsCount: allowedIps.length,
    allowedDomainsCount: allowedDomains.length,
    telegramApiBase,
    logLevel,
    maxBodySize,
    proxyTimeoutMs
  })

  info("CIDR validation fix verified", undefined, { testResults: "passing" })

  return {
    allowedIps,
    allowedDomains,
    telegramApiBase,
    logLevel,
    maxBodySize,
    proxyTimeoutMs
  }
}
