import express from 'express'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { AppError } from '../errors.js'
import { createLogger } from '../logger.js'
import { createErrorHandler } from './errorHandler.js'
import { requestId } from './requestId.js'

const makeApp = () => {
  const app = express()
  app.use(requestId)
  app.get('/boom', () => {
    throw new Error('secret database detail')
  })
  app.get('/forbidden', () => {
    throw new AppError(403, 'FORBIDDEN', 'دسترسی به این بخش مجاز نیست.')
  })
  app.use(createErrorHandler(createLogger('silent')))
  return app
}

describe('error handler', () => {
  it('turns an unexpected error into INTERNAL_ERROR without leaking details', async () => {
    const res = await request(makeApp()).get('/boom')
    expect(res.status).toBe(500)
    expect(res.body.code).toBe('INTERNAL_ERROR')
    expect(JSON.stringify(res.body)).not.toContain('secret database detail')
    expect(res.body.requestId).toBe(res.headers['x-request-id'])
  })

  it('keeps the status, code and message of an AppError', async () => {
    const res = await request(makeApp()).get('/forbidden')
    expect(res.status).toBe(403)
    expect(res.body.code).toBe('FORBIDDEN')
    expect(res.body.message).toBe('دسترسی به این بخش مجاز نیست.')
  })
})
