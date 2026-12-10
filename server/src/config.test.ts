import { describe, expect, it } from 'vitest'
import { ConfigError, loadConfig, loadDatabaseConfig } from './config.js'

const valid = {
  CLIENT_ORIGIN: 'http://localhost:5173',
  DATABASE_URL: 'postgres://user:topsecret@localhost:5432/ojbaha',
}

describe('loadConfig', () => {
  it('applies defaults for optional values', () => {
    const config = loadConfig(valid)
    expect(config.PORT).toBe(3000)
    expect(config.NODE_ENV).toBe('development')
    expect(config.LOG_LEVEL).toBe('info')
  })

  it('reads a numeric PORT from text', () => {
    expect(loadConfig({ ...valid, PORT: '4000' }).PORT).toBe(4000)
  })

  it('names every invalid or missing variable', () => {
    const attempt = () => loadConfig({ PORT: 'abc' })
    expect(attempt).toThrowError(/PORT/)
    expect(attempt).toThrowError(/DATABASE_URL/)
    expect(attempt).toThrowError(/CLIENT_ORIGIN/)
  })

  it('rejects a port outside the valid range', () => {
    expect(() => loadConfig({ ...valid, PORT: '70000' })).toThrowError(ConfigError)
  })

  it('rejects an origin that is not a URL', () => {
    expect(() => loadConfig({ ...valid, CLIENT_ORIGIN: 'not a url' })).toThrowError(
      /CLIENT_ORIGIN/,
    )
  })

  it('never prints variable values', () => {
    let message = ''
    try {
      loadConfig({ ...valid, PORT: 'abc-secret-value' })
    } catch (error) {
      message = error instanceof Error ? error.message : ''
    }
    expect(message).toContain('PORT')
    expect(message).not.toContain('abc-secret-value')
    expect(message).not.toContain('topsecret')
  })
})

describe('loadDatabaseConfig', () => {
  it('needs only DATABASE_URL', () => {
    expect(loadDatabaseConfig({ DATABASE_URL: valid.DATABASE_URL }).DATABASE_URL).toBe(
      valid.DATABASE_URL,
    )
  })

  it('rejects a missing DATABASE_URL', () => {
    expect(() => loadDatabaseConfig({})).toThrowError(/DATABASE_URL/)
  })
})
