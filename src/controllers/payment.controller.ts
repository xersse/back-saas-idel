import { Request, Response } from 'express'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

// GET /api/v1/payments?source=CPAM|MUTUELLE|PATIENT&from=&to=
export async function listPayments(req: Request, res: Response) {
  try {
    const userId = (req as any).userId as string
    if (!userId) return res.status(401).json({ error: 'Unauthorized' })

    const { source, from, to, page = '1', pageSize = '50' } = req.query as Record<string, string>

    const where: any = { userId }
    if (source && ['CPAM', 'MUTUELLE', 'PATIENT'].includes(source)) {
      where.source = source
    }
    if (from || to) {
      where.receivedAt = {}
      if (from) where.receivedAt.gte = new Date(from)
      if (to) where.receivedAt.lte = new Date(to)
    }

    const pageNum = Math.max(parseInt(page || '1', 10), 1)
    const sizeNum = Math.max(parseInt(pageSize || '50', 10), 1)

    const [total, items] = await Promise.all([
      prisma.payment.count({ where }),
      prisma.payment.findMany({
        where,
        orderBy: { receivedAt: 'desc' },
        skip: (pageNum - 1) * sizeNum,
        take: sizeNum,
      }),
    ])

    return res.json({ total, page: pageNum, pageSize: sizeNum, items })
  } catch (err: any) {
    console.error('listPayments error', err)
    return res.status(500).json({ error: 'Erreur lors du listing des paiements' })
  }
}

// GET /api/v1/payments/:id
export async function getPaymentById(req: Request, res: Response) {
  try {
    const userId = (req as any).userId as string
    const { id } = req.params

    const payment = await prisma.payment.findFirst({ where: { id, userId } })
    if (!payment) return res.status(404).json({ error: 'Paiement introuvable' })

    return res.json(payment)
  } catch (err: any) {
    console.error('getPaymentById error', err)
    return res.status(500).json({ error: 'Erreur lors de la récupération du paiement' })
  }
}


