import type { ParsedConfig, ValidationResult, ValidationReason } from "./types"
import { debug, info, warn } from "./logger"

export function isIpInCidr(ip: string, cidr: string): boolean {
  const [range, bitsStr] = cidr.split("/")
  const bits = parseInt(bitsStr, 10)
  if (isNaN(bits)) return false

  if (ip.includes(":")) {
    return isIpv6InCidr(ip, range, bits)
  }
  return isIpv4InCidr(ip, range, bits)
}

export function validateCidr(cidr: string): boolean {
  debug("Validating CIDR", undefined, { cidr })

  const slashIdx = cidr.indexOf("/")
  if (slashIdx === -1) {
    debug("CIDR validation result", undefined, { cidr, valid: false })
    return false
  }

  const ip = cidr.substring(0, slashIdx)
  const prefixStr = cidr.substring(slashIdx + 1)
  const prefix = parseInt(prefixStr, 10)

  if (prefixStr === "" || isNaN(prefix) || String(prefix) !== prefixStr.trim()) {
    debug("CIDR validation result", undefined, { cidr, valid: false })
    return false
  }

  if (ip.includes(":")) {
    if (prefix < 0 || prefix > 128) {
      debug("CIDR validation result", undefined, { cidr, valid: false })
      return false
    }
    try {
      ipv6ToBigInt(ip)
    } catch {
      debug("CIDR validation result", undefined, { cidr, valid: false })
      return false
    }
  } else {
    if (prefix < 0 || prefix > 32) {
      debug("CIDR validation result", undefined, { cidr, valid: false })
      return false
    }
    const octets = ip.split(".")
    if (octets.length !== 4) {
      debug("CIDR validation result", undefined, { cidr, valid: false })
      return false
    }
    for (const octet of octets) {
      const num = parseInt(octet, 10)
      if (isNaN(num) || String(num) !== octet || num < 0 || num > 255) {
        debug("CIDR validation result", undefined, { cidr, valid: false })
        return false
      }
    }
  }

  debug("CIDR validation result", undefined, { cidr, valid: true })
  return true
}

export function isIpAllowed(ip: string, allowedCidrs: string[]): boolean {
  return allowedCidrs.some(cidr => isIpInCidr(ip, cidr))
}

function ipv4ToNumber(ip: string): number {
  return ip.split(".").reduce((acc, octet) => (acc << 8) + parseInt(octet, 10),0) >>>0
}

function isIpv4InCidr(ip: string, range: string, bits: number): boolean {
  const ipNum = ipv4ToNumber(ip)
  const rangeNum = ipv4ToNumber(range)
  const mask = bits === 0 ?0 : (~0 << (32 - bits)) >>>0
  return (ipNum & mask) === (rangeNum & mask)
}

function ipv6ToBigInt(ip: string): bigint {
  if (ip.includes("::")) {
    const parts = ip.split("::")
    const left = parts[0] ? parts[0].split(":").filter(Boolean) : []
    const right = parts[1] ? parts[1].split(":").filter(Boolean) : []
    const missing = 8 - left.length - right.length
    const zeros = Array(missing).fill("0")
    const full = [...left, ...zeros, ...right]
    return full.reduce((acc, hex) => (acc << 16n) + BigInt(parseInt(hex, 16)), 0n)
  }
  const parts = ip.split(":")
  return parts.reduce((acc, hex) => (acc << 16n) + BigInt(parseInt(hex, 16)), 0n)
}

function isIpv6InCidr(ip: string, range: string, bits: number): boolean {
  const ipNum = ipv6ToBigInt(ip)
  const rangeNum = ipv6ToBigInt(range)
  const mask = bits === 0 ? 0n : ((1n << 128n) - 1n) << (128n - BigInt(bits))
  return (ipNum & mask) === (rangeNum & mask)
}

export function validateIp(clientIp: string | null, config: ParsedConfig, requestId?: string): ValidationResult {
  if (!clientIp) {
    warn("IP validation failed: missing client IP", requestId, { clientIp })
    return { ok: false, reason: 'missing_ip' as ValidationReason }
  }

  const allowed = isIpAllowed(clientIp, config.allowedIps)
  if (!allowed) {
    warn("IP validation failed: IP not allowed", requestId, { clientIp })
    return { ok: false, reason: 'ip_not_allowed' as ValidationReason }
  }

  info("IP validation passed", requestId, { clientIp })
  return { ok: true }
}

export function validateDomain(host: string | null, config: ParsedConfig, requestId?: string): ValidationResult {
  if (!host) {
    warn("Domain validation failed: missing host", requestId, { host })
    return { ok: false, reason: 'missing_host' as ValidationReason }
  }

  if (host.endsWith(".workers.dev")) {
    info("Domain validation auto-allowed: system workers.dev domain", requestId, { host })
    return { ok: true }
  }

  const allowed = config.allowedDomains.some(domain => host === domain || host.endsWith("." + domain))
  if (!allowed) {
    warn("Domain validation failed: domain not allowed", requestId, { host })
    return { ok: false, reason: 'domain_not_allowed' as ValidationReason }
  }

  info("Domain validation passed", requestId, { host })
  return { ok: true }
}
