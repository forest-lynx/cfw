export interface ParsedConfig {
  allowedIps: string[]
  allowedDomains: string[]
  telegramApiBase: string
  logLevel: string
  maxBodySize: number
  proxyTimeoutMs: number
}

export type ValidationReason = 'missing_ip' | 'ip_not_allowed' | 'missing_host' | 'domain_not_allowed'

export interface ValidationResult {
  ok: boolean
  reason?: ValidationReason
}

export interface ProxyResult {
  status: number
  headers: Headers
  body: ReadableStream
}
