import { loadConfig } from "./config"
import { info, debug, warn, error } from "./logger"
import { validateIp, validateDomain } from "./validator"
import { proxyRequest } from "./proxy"
import { jsonError } from "./errors"

export default {
  async fetch(request: Request, env: Record<string, string | undefined>): Promise<Response> {
    const requestId = crypto.randomUUID()

    const config = loadConfig(env)

    debug("Handler flow: start", requestId)

    const clientIp = request.headers.get("CF-Connecting-IP")
    const host = request.headers.get("host")
    const url = new URL(request.url)
    // Redact bot token from path for logging
    const redactedPath = url.pathname.replace(/\/bot([^/]+)\//, "/bot[REDACTED]/")

    info("Incoming request", requestId, { method: request.method, path: redactedPath })

    // Validate domain
    const domainValidation = validateDomain(host, config, requestId)
    if (!domainValidation.ok) {
      return jsonError(403, "FORBIDDEN", domainValidation.reason || "Forbidden")
    }

    // Validate request body size
    const contentLengthHeader = request.headers.get("content-length")
    if (!contentLengthHeader) {
      if (["POST", "PUT", "PATCH"].includes(request.method)) {
        warn("Missing content-length header for request with body", requestId)
        return jsonError(411, "LENGTH_REQUIRED", "Content-Length header is required")
      }
    } else {
      const contentLength = parseInt(contentLengthHeader, 10)
      if (isNaN(contentLength) || contentLength < 0) {
        warn("Invalid content-length header", requestId, { contentLengthHeader })
        return jsonError(400, "BAD_REQUEST", "Invalid Content-Length header")
      }
      debug("Request content-length", requestId, { contentLength, maxBodySize: config.maxBodySize })
      if (contentLength > config.maxBodySize) {
        warn("Request body size exceeds limit", requestId, { contentLength, maxBodySize: config.maxBodySize })
        return jsonError(413, "PAYLOAD_TOO_LARGE", "Payload too large")
      }
    }

    // Request body timeout: Rely on Cloudflare's platform timeout (30s for Workers)
    // AbortSignal.timeout() for request body is not supported in Workers runtime
    debug("Request body timeout: using platform default (30s)", requestId)

    // Proxy to Telegram API
    try {
      const response = await proxyRequest(request, config, requestId)
      debug("Handler flow: proxy completed", requestId)
      return response
    } catch (err) {
      warn("Handler error", requestId, { error: String(err) })
      return jsonError(500, "INTERNAL_ERROR", "Internal server error")
    }
  }
}
