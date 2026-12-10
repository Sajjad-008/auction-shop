export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent'

type LogData = Record<string, unknown>

export interface Logger {
  debug(event: string, data?: LogData): void
  info(event: string, data?: LogData): void
  warn(event: string, data?: LogData): void
  error(event: string, data?: LogData): void
}

const order: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 }

// هر رویداد یک خط JSON است؛ هرگز رمز یا توکن در آن نوشته نمی‌شود
export const createLogger = (level: LogLevel): Logger => {
  const write = (current: Exclude<LogLevel, 'silent'>, event: string, data: LogData = {}) => {
    if (order[current] < order[level]) return
    console.log(JSON.stringify({ level: current, time: new Date().toISOString(), event, ...data }))
  }

  return {
    debug: (event, data) => write('debug', event, data),
    info: (event, data) => write('info', event, data),
    warn: (event, data) => write('warn', event, data),
    error: (event, data) => write('error', event, data),
  }
}
