import type { RequestHandler } from 'express'
import type { Logger } from '../logger.js'

export const createRequestLogger =
  (logger: Logger): RequestHandler =>
  (req, res, next) => {
    const started = Date.now()
    res.on('finish', () => {
      logger.info('request', {
        requestId: res.locals.requestId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        ms: Date.now() - started,
      })
    })
    next()
  }
