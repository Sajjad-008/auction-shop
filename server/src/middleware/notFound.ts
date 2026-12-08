import type { RequestHandler } from 'express'
import { messages, sendError } from '../errors.js'

export const notFound: RequestHandler = (_req, res) => {
  sendError(res, 404, 'NOT_FOUND', messages.notFound)
}
