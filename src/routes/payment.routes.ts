import express from 'express'
import { authenticate } from '../middlewares/auth'
import { listPayments, getPaymentById } from '../controllers/payment.controller'

const router = express.Router()

router.get('/', authenticate, listPayments)
router.get('/:id', authenticate, getPaymentById)

export default router


