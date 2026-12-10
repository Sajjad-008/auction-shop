import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import { loadConfig } from './config.js'
import { createLogger } from './logger.js'

const ORIGIN = 'http://localhost:5173'

const config = loadConfig({
  CLIENT_ORIGIN: ORIGIN,
  DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
  LOG_LEVEL: 'silent',
})

const makeApp = (checkDb: () => Promise<boolean> = async () => true) =>
  createApp({ config, checkDb, logger: createLogger('silent') })

describe('unknown routes', () => {
  it('return the JSON 404 envelope with the request id', async () => {
    const res = await request(makeApp()).get('/api/v1/nothing')
    expect(res.status).toBe(404)
    expect(res.body.code).toBe('NOT_FOUND')
    expect(typeof res.body.message).toBe('string')
    expect(res.body.requestId).toBe(res.headers['x-request-id'])
  })
})

describe('request id', () => {
  it('is generated when the client sends none', async () => {
    const res = await request(makeApp()).get('/api/v1/health')
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('reuses a valid incoming id', async () => {
    const res = await request(makeApp()).get('/api/v1/health').set('X-Request-Id', 'abc-12345-xyz')
    expect(res.headers['x-request-id']).toBe('abc-12345-xyz')
  })

  it('replaces an invalid incoming id', async () => {
    const res = await request(makeApp()).get('/api/v1/health').set('X-Request-Id', 'bad id!')
    expect(res.headers['x-request-id']).not.toBe('bad id!')
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/)
  })
})

describe('request bodies', () => {
  it('answers malformed JSON with INVALID_JSON', async () => {
    const res = await request(makeApp())
      .post('/api/v1/anything')
      .set('Content-Type', 'application/json')
      .send('{"broken"')
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('INVALID_JSON')
  })

  it('answers an oversized body with PAYLOAD_TOO_LARGE', async () => {
    const res = await request(makeApp())
      .post('/api/v1/anything')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ data: 'x'.repeat(200_000) }))
    expect(res.status).toBe(413)
    expect(res.body.code).toBe('PAYLOAD_TOO_LARGE')
  })
})

describe('GET /api/v1/health', () => {
  it('reports ok when the database answers', async () => {
    const res = await request(makeApp()).get('/api/v1/health')
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('ok')
    expect(res.body.db).toBe('up')
    expect(new Date(res.body.time).toISOString()).toBe(res.body.time)
  })

  it('exposes nothing but status, db and time', async () => {
    const res = await request(makeApp()).get('/api/v1/health')
    expect(Object.keys(res.body).sort()).toEqual(['db', 'status', 'time'])
  })

  it('reports degraded when the database check returns false', async () => {
    const res = await request(makeApp(async () => false)).get('/api/v1/health')
    expect(res.status).toBe(503)
    expect(res.body.status).toBe('degraded')
    expect(res.body.db).toBe('down')
  })

  it('reports degraded when the database check throws', async () => {
    const failing = async (): Promise<boolean> => {
      throw new Error('connection refused')
    }
    const res = await request(makeApp(failing)).get('/api/v1/health')
    expect(res.status).toBe(503)
    expect(JSON.stringify(res.body)).not.toContain('connection refused')
  })
})

describe('security headers and CORS', () => {
  it('sets standard security headers', async () => {
    const res = await request(makeApp()).get('/api/v1/health')
    expect(res.headers['x-content-type-options']).toBe('nosniff')
  })

  it('allows the configured origin with credentials', async () => {
    const res = await request(makeApp()).get('/api/v1/health').set('Origin', ORIGIN)
    expect(res.headers['access-control-allow-origin']).toBe(ORIGIN)
    expect(res.headers['access-control-allow-credentials']).toBe('true')
  })

  it('sends no CORS headers to other origins', async () => {
    for (const origin of ['https://evil.example', 'http://localhost:3000']) {
      const res = await request(makeApp()).get('/api/v1/health').set('Origin', origin)
      expect(res.headers['access-control-allow-origin']).toBeUndefined()
    }
  })

  it('answers a preflight request from the allowed origin', async () => {
    const res = await request(makeApp())
      .options('/api/v1/health')
      .set('Origin', ORIGIN)
      .set('Access-Control-Request-Method', 'GET')
    expect(res.status).toBe(204)
    expect(res.headers['access-control-allow-origin']).toBe(ORIGIN)
  })
})
