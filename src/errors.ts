import { error, warn } from "./logger"

function addSecurityHeaders(headers: Headers): void {
  headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
  headers.set("X-Content-Type-Options", "nosniff")
  headers.set("X-Frame-Options", "DENY")
}

export function jsonError(status: number, code: string, message: string): Response {
  if (status >= 500) {
    error(`Error response: ${code}`, undefined, { status, code, message })
  } else {
    warn(`Error response: ${code}`, undefined, { status, code, message })
  }
  const headers = new Headers({
    "Content-Type": "application/json"
  })
  addSecurityHeaders(headers)
  return new Response(JSON.stringify({ error: true, code, message }), {
    status,
    headers
  })
}
