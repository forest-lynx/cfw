import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { ParsedConfig } from '../src/types'

// Mock the logger module
vi.mock('../src/logger', () => ({
  info: vi.fn(),
  error: vi.fn(),
  debug: vi.fn(),
  warn: vi.fn(),
}))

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

describe('proxyRequest', () => {
  it('should forward request and return response', async () => {
    const { proxyRequest } = await import('../src/proxy')
    const config = makeConfig()

    const mockResponse = new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })

    globalThis.fetch = vi.fn().mockResolvedValue(mockResponse)

    const request = new Request('https://proxy.example.com/bot123/getMe')
    const response = await proxyRequest(request, config)

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.ok).toBe(true)
  })

  it('should strip hop-by-hop headers from request', async () => {
    const { proxyRequest } = await import('../src/proxy')
    const config = makeConfig()

    let capturedUrl: string | undefined
    let capturedHeaders: Headers | undefined

    globalThis.fetch = vi.fn().mockImplementation((url, init) => {
      capturedUrl = url as string
      capturedHeaders = (init as RequestInit)?.headers as Headers
      return Promise.resolve(new Response('ok', { status: 200 }))
    })

    const request = new Request('https://proxy.example.com/bot123/getMe', {
      headers: {
        'host': 'should-be-overridden',
        'x-forwarded-for': '1.2.3.4',
        'content-type': 'application/json',
      },
    })

    await proxyRequest(request, config)

    expect(capturedHeaders?.get('host')).toBe('api.telegram.org')
    expect(capturedHeaders?.has('x-forwarded-for')).toBe(false)
  })

  it('should return 504 on timeout', async () => {
    const { proxyRequest } = await import('../src/proxy')
    const config = makeConfig({ proxyTimeoutMs: 1 })

    globalThis.fetch = vi.fn().mockImplementation(() => {
      const err = new DOMException('The operation was aborted', 'AbortError')
      return Promise.reject(err)
    })

    const request = new Request('https://proxy.example.com/bot123/getMe')
    const response = await proxyRequest(request, config)

    expect(response.status).toBe(504)
    const body = await response.json()
    expect(body.error).toBe(true)
    expect(body.code).toBe('GATEWAY_TIMEOUT')
  })
})
