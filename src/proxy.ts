import type { ParsedConfig } from "./types"
import { info, error, debug } from "./logger"
import { jsonError } from "./errors"

const HOP_BY_HOP = [
  "connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
  "te", "trailer", "transfer-encoding", "upgrade", "content-encoding",
  "proxy-connection", "host", "cf-connecting-ip", "cf-ipcountry",
  "cf-ray", "cf-visitor", "cf-ew-via", "x-forwarded-for",
  "x-forwarded-proto", "x-real-ip"
]

export async function proxyRequest(req: Request, config: ParsedConfig, requestId?: string): Promise<Response> {
  const url = new URL(req.url)
  const targetUrl = new URL(config.telegramApiBase + url.pathname + url.search)
  const targetHost = targetUrl.hostname
  const redactedTargetUrl = targetUrl.toString().replace(/\/bot([^/]+)\//, "/bot[REDACTED]/")

  info("Proxying request", requestId, { method: req.method, targetUrl: redactedTargetUrl })
  debug("Proxy timeout configured", requestId, { timeoutMs: config.proxyTimeoutMs })

  const headers = new Headers()
  let strippedRequestHeaders = 0
  for (const [key, value] of req.headers.entries()) {
    if (HOP_BY_HOP.includes(key.toLowerCase())) {
      strippedRequestHeaders++
      continue
    }
    headers.set(key, value)
  }
  headers.set("host", targetHost)
  debug("Stripped hop-by-hop headers from request", requestId, { count: strippedRequestHeaders })

  try {
    const proxyRes = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: req.method !== "GET" && req.method !== "HEAD" ? req.body : undefined,
      signal: AbortSignal.timeout(config.proxyTimeoutMs) as AbortSignal
    })

    const responseHeaders = new Headers()
    let strippedResponseHeaders = 0
    for (const [key, value] of proxyRes.headers.entries()) {
      if (HOP_BY_HOP.includes(key.toLowerCase())) {
        strippedResponseHeaders++
        continue
      }
      responseHeaders.set(key, value)
    }
    // Add security headers
    responseHeaders.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    responseHeaders.set("X-Content-Type-Options", "nosniff")
    responseHeaders.set("X-Frame-Options", "DENY")
    debug("Stripped hop-by-hop headers from response", requestId, { count: strippedResponseHeaders })

    info("Proxy response received", requestId, { status: proxyRes.status, targetUrl: redactedTargetUrl })

    return new Response(proxyRes.body, {
      status: proxyRes.status,
      headers: responseHeaders
    })
  } catch (err) {
    const isTimeout = err instanceof DOMException && err.name === "AbortError"
    if (isTimeout) {
      error("Proxy timeout", requestId, { targetUrl: redactedTargetUrl, proxyTimeoutMs: config.proxyTimeoutMs })
      return jsonError(504, "GATEWAY_TIMEOUT", "Proxy timeout")
    }
    error("Proxy request failed", requestId, { targetUrl: redactedTargetUrl, error: String(err) })
    return jsonError(502, "BAD_GATEWAY", "Proxy error")
  }
}
