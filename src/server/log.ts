/* eslint-disable no-console */
/** Ghi log phía server (stdout/stderr của container, Docker gom lại). */
export function logError(scope: string, e: unknown, extra?: Record<string, unknown>) {
  console.error(`[${new Date().toISOString()}] [${scope}]`, e instanceof Error ? (e.stack ?? e.message) : e, extra ?? '')
}

export function logInfo(scope: string, message: string, extra?: Record<string, unknown>) {
  console.info(`[${new Date().toISOString()}] [${scope}] ${message}`, extra ?? '')
}
