import { Request, Response } from 'express'
import { PrismaClient } from '@prisma/client'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import { globalCache } from '../utils/cache'

dayjs.extend(utc)

const prisma = new PrismaClient()

function parsePeriod(query: any) {
  const now = dayjs()
  const startOfMonth = now.startOf('month')
  const from = query.from ? dayjs(query.from) : startOfMonth
  const to = query.to ? dayjs(query.to) : now
  return { from: from.toDate(), to: to.toDate() }
}

function buildCacheKey(userId: string, path: string, query: any): string {
  return `${userId}:${path}:${JSON.stringify(query)}`
}

export async function getSummary(req: Request, res: Response) {
  try {
    const userId = (req as any).userId as string
    if (!userId) return res.status(401).json({ error: 'Unauthorized' })

    const { from, to } = parsePeriod(req.query)
    const source = (req.query.source as string) || undefined

    const cacheKey = buildCacheKey(userId, 'summary', req.query)
    const cached = globalCache.get<any>(cacheKey)
    if (cached) return res.json(cached)

    // Revenue (sommes encaissements dans la période)
    const paymentsWhere: any = { userId, receivedAt: { gte: from, lte: to } }
    if (source) paymentsWhere.source = source
    const revenueAgg = await prisma.payment.aggregate({
      _sum: { amountCents: true },
      where: paymentsWhere,
    })
    const revenue = revenueAgg._sum?.amountCents ?? 0

    // Outstanding (impayés)
    const outstandingAgg = await prisma.invoice.aggregate({
      _sum: { amountCents: true },
      where: {
        userId,
        status: { in: ['OPEN', 'PARTIALLY_PAID', 'REJECTED'] },
      },
    })
    const outstanding = outstandingAgg._sum.amountCents || 0

    const collectionBase = revenue + outstanding
    const collectionRate = collectionBase > 0 ? Math.round((revenue * 10000) / collectionBase) / 100 : 0

    // DSO (approx, moyenne des deltas paiement - issueDate, pour paiements période)
    // DSO non disponible sans lien Payment->Invoice dans le schéma actuel
    const dso = 0

    const result = { revenue, outstanding, collectionRate, dso, period: { from, to } }
    globalCache.set(cacheKey, result, 60_000)
    return res.json(result)
  } catch (err) {
    console.error('getSummary error', err)
    return res.status(500).json({ error: 'Erreur calcul summary' })
  }
}

export async function getTrends(req: Request, res: Response) {
  try {
    const userId = (req as any).userId as string
    if (!userId) return res.status(401).json({ error: 'Unauthorized' })

    const { from, to } = parsePeriod(req.query)
    const source = (req.query.source as string) || undefined
    const granularity = ((req.query.granularity as string) || 'day') as 'day' | 'week' | 'month'

    const cacheKey = buildCacheKey(userId, 'trends', req.query)
    const cached = globalCache.get<any>(cacheKey)
    if (cached) return res.json(cached)

    // revenueByDay/week/month: agrégation simple par date tronquée
    const paymentsWhere2: any = { userId, receivedAt: { gte: from, lte: to } }
    if (source) paymentsWhere2.source = source
    const payments = await prisma.payment.findMany({
      where: paymentsWhere2,
      select: { receivedAt: true, amountCents: true },
    })

    const bucketFormat = granularity === 'day' ? 'YYYY-MM-DD' : granularity === 'week' ? 'GGGG-[W]WW' : 'YYYY-MM'
    const revenueMap = new Map<string, number>()
    const payerMap = new Map<string, number>()
    for (const p of payments) {
      const key = dayjs(p.receivedAt).format(bucketFormat)
      revenueMap.set(key, (revenueMap.get(key) || 0) + p.amountCents)
      const payer = 'Inconnu'
      payerMap.set(payer, (payerMap.get(payer) || 0) + p.amountCents)
    }
    const revenueByDay = Array.from(revenueMap.entries()).sort((a, b) => a[0].localeCompare(b[0])).map(([date, amount]) => ({ date, amount }))
    const paymentsByPayer = Array.from(payerMap.entries()).sort((a, b) => b[1] - a[1]).map(([payerName, amount]) => ({ payerName, amount }))

    // statusBreakdown pour invoices dans la période (par issueDate approx)
    const invoices = await prisma.invoice.findMany({
      where: { userId, createdAt: { gte: from, lte: to } },
      select: { status: true },
    })
    const paidCount = invoices.filter((i) => i.status === 'PAID').length
    const partialCount = invoices.filter((i) => i.status === 'PARTIALLY_PAID').length
    const unpaidCount = invoices.length - paidCount - partialCount

    const result = { revenueByDay, paymentsByPayer, statusBreakdown: { paidCount, unpaidCount, partialCount } }
    globalCache.set(cacheKey, result, 60_000)
    return res.json(result)
  } catch (err) {
    console.error('getTrends error', err)
    return res.status(500).json({ error: 'Erreur calcul trends' })
  }
}

export async function getAging(req: Request, res: Response) {
  try {
    const userId = (req as any).userId as string
    if (!userId) return res.status(401).json({ error: 'Unauthorized' })

    const now = new Date()
    const openInvoices = await prisma.invoice.findMany({
      where: { userId, status: { in: ['OPEN', 'PARTIALLY_PAID', 'REJECTED'] } },
      select: { dueDate: true, amountCents: true, id: true },
    })
    let bucket_0_30 = { amount: 0, count: 0 }
    let bucket_31_60 = { amount: 0, count: 0 }
    let bucket_61_90 = { amount: 0, count: 0 }
    let bucket_90_plus = { amount: 0, count: 0 }
    for (const inv of openInvoices) {
      const lateDays = inv.dueDate ? Math.max(0, Math.round((+now - +inv.dueDate) / (1000 * 60 * 60 * 24))) : 0
      if (lateDays <= 30) { bucket_0_30.amount += inv.amountCents; bucket_0_30.count += 1 }
      else if (lateDays <= 60) { bucket_31_60.amount += inv.amountCents; bucket_31_60.count += 1 }
      else if (lateDays <= 90) { bucket_61_90.amount += inv.amountCents; bucket_61_90.count += 1 }
      else { bucket_90_plus.amount += inv.amountCents; bucket_90_plus.count += 1 }
    }
    return res.json({ bucket_0_30, bucket_31_60, bucket_61_90, bucket_90_plus })
  } catch (err) {
    console.error('getAging error', err)
    return res.status(500).json({ error: 'Erreur calcul aging' })
  }
}

export async function getUnpaidTop(req: Request, res: Response) {
  try {
    const userId = (req as any).userId as string
    if (!userId) return res.status(401).json({ error: 'Unauthorized' })

    const limitParam = Array.isArray(req.query.limit) ? req.query.limit[0] : req.query.limit
    const limit = Math.max(1, Math.min(100, Number.parseInt((limitParam as string) || '10', 10)))

    const now = new Date()
    const invoices = await prisma.invoice.findMany({
      where: { userId, status: { in: ['OPEN', 'PARTIALLY_PAID', 'REJECTED'] } },
      orderBy: { amountCents: 'desc' },
      take: limit,
      select: { id: true, debtorName: true, createdAt: true, dueDate: true, amountCents: true },
    })
    const items = invoices.map((inv) => ({
      invoiceId: inv.id,
      payer: inv.debtorName,
      issuedAt: inv.createdAt,
      dueDate: inv.dueDate,
      total: inv.amountCents,
      daysLate: inv.dueDate ? Math.max(0, Math.round((+now - +inv.dueDate) / (1000 * 60 * 60 * 24))) : 0,
    }))
    return res.json(items)
  } catch (err) {
    console.error('getUnpaidTop error', err)
    return res.status(500).json({ error: 'Erreur calcul unpaid-top' })
  }
}


