import express from 'express'
import { authenticate } from '../middlewares/auth'
import { getSummary, getTrends, getAging, getUnpaidTop } from '../controllers/dashboard.controller'

const router = express.Router()

router.get('/summary', authenticate, getSummary)
router.get('/trends', authenticate, getTrends)
router.get('/aging', authenticate, getAging)
router.get('/unpaid-top', authenticate, getUnpaidTop)

export default router


