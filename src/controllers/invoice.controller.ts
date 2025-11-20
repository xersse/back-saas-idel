import { Request, Response } from 'express'
import { PrismaClient, InvoiceStatus } from '@prisma/client'
import { AuthenticatedRequest } from '../middlewares/auth'

const prisma = new PrismaClient()

// GET /api/invoices?status=OPEN|PARTIALLY_PAID|...&page=1&pageSize=50
export async function listInvoices(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.userId!
    const { status, page = '1', pageSize = '50' } = req.query as Record<string, string>

    const where: any = { userId }
    if (status) {
      if (!Object.keys(InvoiceStatus).includes(status)) {
        return res.status(400).json({ error: 'Invalid status' })
      }
      where.status = status
    }

    const take = Math.min(Math.max(parseInt(pageSize, 10) || 50, 1), 100)
    const skip = (Math.max(parseInt(page, 10) || 1, 1) - 1) * take

    const [items, total] = await Promise.all([
      prisma.invoice.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
      prisma.invoice.count({ where })
    ])

    return res.json({ items, total, page: Number(page) || 1, pageSize: take })
  } catch (err) {
    console.error('listInvoices error', err)
    return res.status(500).json({ error: 'Server error' })
  }
}

// GET /api/invoices/:id
export async function getInvoiceById(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.userId!
    const { id } = req.params
    const inv = await prisma.invoice.findFirst({ where: { id, userId } })
    if (!inv) return res.status(404).json({ error: 'Invoice not found' })
    return res.json(inv)
  } catch (err) {
    console.error('getInvoiceById error', err)
    return res.status(500).json({ error: 'Server error' })
  }
}

// PATCH /api/invoices/:id  (MVP: marquer REJECTED, notes)
export async function updateInvoice(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.userId!
    const { id } = req.params
    const { status, notes } = req.body as { status?: keyof typeof InvoiceStatus; notes?: string }

    const existing = await prisma.invoice.findFirst({ where: { id, userId } })
    if (!existing) return res.status(404).json({ error: 'Invoice not found' })

    const data: any = {}
    if (typeof notes === 'string') data.notes = notes
    if (status) {
      if (!Object.keys(InvoiceStatus).includes(status)) {
        return res.status(400).json({ error: 'Invalid status' })
      }
      data.status = status
    }

    const updated = await prisma.invoice.update({ where: { id }, data })
    return res.json(updated)
  } catch (err) {
    console.error('updateInvoice error', err)
    return res.status(500).json({ error: 'Server error' })
  }
}


