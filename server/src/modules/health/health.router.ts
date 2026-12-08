import { Router } from 'express'

export const createHealthRouter = (checkDb: () => Promise<boolean>) => {
  const router = Router()

  router.get('/', async (_req, res) => {
    let dbUp = false
    try {
      dbUp = await checkDb()
    } catch {
      dbUp = false
    }
    res.status(dbUp ? 200 : 503).json({
      status: dbUp ? 'ok' : 'degraded',
      db: dbUp ? 'up' : 'down',
      time: new Date().toISOString(),
    })
  })

  return router
}
