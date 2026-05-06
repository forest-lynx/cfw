import { describe, it, expect } from 'vitest'
import type { ParsedConfig } from '../src/types'
import { validateIp, validateDomain, isIpInCidr, isIpAllowed, validateCidr } from '../src/validator'

function makeConfig(overrides?: Partial<ParsedConfig>): ParsedConfig {
  return {
    allowedIps: ['192.168.1.0/24'],
    allowedDomains: ['example.com'],
    telegramApiBase: 'https://api.telegram.org',
    logLevel: 'INFO',
    maxBodySize: 10485760,
    proxyTimeoutMs: 10000,
    ...overrides,
  }
}

describe('validateIp', () => {
  it('should fail when client IP is missing', () => {
    const result = validateIp(null, makeConfig())
    expect(result.ok).toBe(false)
    expect(result.reason).toBe('missing_ip')
  })

  it('should pass when IP is in allowed range', () => {
    const result = validateIp('192.168.1.1', makeConfig())
    expect(result.ok).toBe(true)
  })

  it('should fail when IP is not in allowed range', () => {
    const result = validateIp('10.0.0.1', makeConfig())
    expect(result.ok).toBe(false)
    expect(result.reason).toBe('ip_not_allowed')
  })
})

describe('validateDomain', () => {
  it('should fail when host is missing', () => {
    const result = validateDomain(null, makeConfig())
    expect(result.ok).toBe(false)
    expect(result.reason).toBe('missing_host')
  })

  it('should pass for exact domain match', () => {
    const result = validateDomain('example.com', makeConfig())
    expect(result.ok).toBe(true)
  })

  it('should pass for subdomain match', () => {
    const result = validateDomain('api.example.com', makeConfig())
    expect(result.ok).toBe(true)
  })

  it('should fail for non-allowed domain', () => {
    const result = validateDomain('evil.com', makeConfig())
    expect(result.ok).toBe(false)
    expect(result.reason).toBe('domain_not_allowed')
  })
})

describe('isIpInCidr', () => {
  it('should match IPv4 in CIDR range', () => {
    expect(isIpInCidr('192.168.1.1', '192.168.1.0/24')).toBe(true)
    expect(isIpInCidr('192.168.1.255', '192.168.1.0/24')).toBe(true)
    expect(isIpInCidr('192.168.2.1', '192.168.1.0/24')).toBe(false)
  })

  it('should handle exact IP match with /32', () => {
    expect(isIpInCidr('10.0.0.1', '10.0.0.1/32')).toBe(true)
    expect(isIpInCidr('10.0.0.2', '10.0.0.1/32')).toBe(false)
  })

  it('should handle /0 CIDR (match all)', () => {
    expect(isIpInCidr('192.168.1.1', '0.0.0.0/0')).toBe(true)
    expect(isIpInCidr('8.8.8.8', '0.0.0.0/0')).toBe(true)
  })

  it('should reject invalid CIDR format', () => {
    expect(isIpInCidr('192.168.1.1', 'invalid')).toBe(false)
    expect(isIpInCidr('192.168.1.1', '192.168.1.0')).toBe(false)
  })

  it('should match IPv6 in CIDR range', () => {
    expect(isIpInCidr('2001:db8::1', '2001:db8::/32')).toBe(true)
    expect(isIpInCidr('2001:db8:abcd::1', '2001:db8::/32')).toBe(true)
    expect(isIpInCidr('2001:db9::1', '2001:db8::/32')).toBe(false)
  })

  it('should handle IPv4-mapped IPv6 addresses', () => {
    expect(isIpInCidr('::ffff:192.168.1.1', '192.168.1.0/24')).toBe(true)
  })
})

describe('isIpAllowed', () => {
  it('should return true if any CIDR matches', () => {
    const allowed = ['192.168.1.0/24', '10.0.0.0/8']
    expect(isIpAllowed('192.168.1.1', allowed)).toBe(true)
    expect(isIpAllowed('10.0.0.1', allowed)).toBe(true)
    expect(isIpAllowed('172.16.0.1', allowed)).toBe(false)
  })

  it('should return false for empty allow list', () => {
    expect(isIpAllowed('192.168.1.1', [])).toBe(false)
  })
})

describe('validateCidr', () => {
  it('should validate valid IPv4 CIDRs', () => {
    expect(validateCidr('192.168.0.0/16')).toBe(true)
    expect(validateCidr('10.0.0.0/8')).toBe(true)
    expect(validateCidr('127.0.0.1/32')).toBe(true)
  })

  it('should validate valid IPv6 CIDRs', () => {
    expect(validateCidr('::1/128')).toBe(true)
    expect(validateCidr('2001:db8::/32')).toBe(true)
    expect(validateCidr('fe80::/10')).toBe(true)
  })

  it('should reject invalid IPv4 octets', () => {
    expect(validateCidr('999.999.999.999/24')).toBe(false)
    expect(validateCidr('300.1.1.1/16')).toBe(false)
    expect(validateCidr('192.168.1.256/24')).toBe(false)
  })

  it('should reject invalid prefix length', () => {
    expect(validateCidr('192.168.0.0/33')).toBe(false)
    expect(validateCidr('192.168.0.0/99')).toBe(false)
    expect(validateCidr('::1/129')).toBe(false)
  })

  it('should reject malformed input', () => {
    expect(validateCidr('not-a-cidr')).toBe(false)
    expect(validateCidr('192.168.0.0')).toBe(false)
    expect(validateCidr('/24')).toBe(false)
    expect(validateCidr('')).toBe(false)
  })

  it('should handle edge cases', () => {
    expect(validateCidr('0.0.0.0/0')).toBe(true)
    expect(validateCidr('255.255.255.255/32')).toBe(true)
  })
})
