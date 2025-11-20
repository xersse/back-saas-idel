import express from 'express'
import { authenticate } from '../middlewares/auth'
import { listInvoices, getInvoiceById, updateInvoice } from '../controllers/invoice.controller'

const router = express.Router()

router.get('/', authenticate, listInvoices)
router.get('/:id', authenticate, getInvoiceById)
router.patch('/:id', authenticate, updateInvoice)

export default router

 
