import { Request, Response } from 'express'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import { PrismaClient, Prisma } from '@prisma/client'

const prisma = new PrismaClient()

export const register = async (req: Request, res: Response) => {
  console.log('>>> REGISTER called')
  const { name, email, password } = req.body

  try {
    const hashed = await bcrypt.hash(password, 10)

    const user = await prisma.user.create({
      data: { name, email, password: hashed },
    })

    res.json({ message: 'Registered', user })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2002') {
        // Conflit d’unicité (email déjà pris)
        return res.status(409).json({ error: 'Email already in use' })
      }
    }

    console.error('Erreur inconnue lors du register:', err)
    return res.status(500).json({ error: 'Server error' })
  }
}

export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body
  const user = await prisma.user.findUnique({ where: { email } })
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ error: 'Invalid credentials' })
  }
  const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET!, { expiresIn: '2h' })
  res.json({ token })
}

export const getMe = async (req: Request, res: Response) => {
  const userId = (req as any).userId
  if (!userId) return res.status(401).json({ error: "Unauthorized" })

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true }, // Pas le password !
  })

  if (!user) return res.status(404).json({ error: "User not found" })

  res.json(user)
}
