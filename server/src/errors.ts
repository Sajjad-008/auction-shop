import type { Response } from 'express'

export class AppError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'AppError'
    this.status = status
    this.code = code
  }
}

export interface ErrorBody {
  code: string
  message: string
  requestId: string
}

export const messages = {
  notFound: 'مسیر درخواستی یافت نشد.',
  invalidJson: 'بدنه‌ی درخواست معتبر نیست.',
  payloadTooLarge: 'حجم درخواست بیش از حد مجاز است.',
  internal: 'خطایی در سرور رخ داد. لطفاً بعداً دوباره تلاش کنید.',
}

export const sendError = (res: Response, status: number, code: string, message: string): void => {
  const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : 'unknown'
  res.status(status).json({ code, message, requestId } satisfies ErrorBody)
}
