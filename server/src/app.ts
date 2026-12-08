import cors from 'cors'
import express from 'express'
import type { Express } from 'express'
import helmet from 'helmet'
import type { Config } from './config.js'
import { createLogger } from './logger.js'
import type { Logger } from './logger.js'
import { createErrorHandler } from './middleware/errorHandler.js'
import { notFound } from './middleware/notFound.js'
import { requestId } from './middleware/requestId.js'
import { createRequestLogger } from './middleware/requestLogger.js'
import { createHealthRouter } from './modules/health/health.router.js'

export interface AppDeps {
  config: Config
  checkDb: () => Promise<boolean>
  logger?: Logger
}

export const createApp = ({
  config,
  checkDb,
  logger = createLogger(config.LOG_LEVEL),
}: AppDeps): Express => {
  const app = express()

  app.use(requestId)
  app.use(createRequestLogger(logger))
  app.use(helmet())
  app.use(
    cors({
      // فقط یک مبدأ مجاز است؛ برای بقیه هیچ هدر CORS فرستاده نمی‌شود
      origin: (origin, callback) => callback(null, origin === config.CLIENT_ORIGIN),
      credentials: true,
    }),
  )
  app.use(express.json({ limit: '100kb' }))

  app.use('/api/v1/health', createHealthRouter(checkDb))

  app.use(notFound)
  app.use(createErrorHandler(logger))

  return app
}
