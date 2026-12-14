// PostHog log export for the crawler. Only lines emitted through `plog` leave the machine:
// this is a dedicated logger, not attached to console or any other logger.
// To also ship the crawler's existing console output, call plog.info(...) / plog.warn(...) next to it.
import { LoggerProvider, BatchLogRecordProcessor } from '@opentelemetry/sdk-logs'
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http'
import { resourceFromAttributes } from '@opentelemetry/resources'

const TOKEN = process.env.POSTHOG_PROJECT_TOKEN
const HOST = process.env.POSTHOG_HOST

let provider = null
let logger = null

if (TOKEN && HOST) {
  try {
    provider = new LoggerProvider({
      resource: resourceFromAttributes({ 'service.name': 'unclaimed-crawler' }),
      processors: [
        new BatchLogRecordProcessor(new OTLPLogExporter({
          url: `${HOST.replace(/\/$/, '')}/i/v1/logs`,
          headers: { Authorization: `Bearer ${TOKEN}` },
        })),
      ],
    })
    // taken from the provider we built, not the global `logs` API, which can stay a no-op
    logger = provider.getLogger('unclaimed-crawler')
  } catch (e) {
    console.warn(`PostHog log export disabled: ${e.message}`)
  }
} else if (process.env.NODE_ENV !== 'production') {
  const missing = [!TOKEN && 'POSTHOG_PROJECT_TOKEN', !HOST && 'POSTHOG_HOST'].filter(Boolean)
  for (const v of missing) {
    console.warn(`${v} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${v} is configured`)
  }
}

const emit = (severityText, body, attributes = {}) => {
  try { logger?.emit({ severityText, body, attributes }) } catch {}
}

export const plog = {
  info: (body, attributes) => emit('info', body, attributes),
  warn: (body, attributes) => emit('warn', body, attributes),
  error: (body, attributes) => emit('error', body, attributes),
}

// Call once, when the process is about to exit. Bounded so a slow PostHog host can't hang CI.
export async function shutdownLogs(timeoutMs = 3000) {
  if (!provider) return
  let timer
  const timeout = new Promise(r => { timer = setTimeout(r, timeoutMs); timer.unref?.() })
  try { await Promise.race([provider.shutdown(), timeout]) } catch {} finally { clearTimeout(timer) }
}
