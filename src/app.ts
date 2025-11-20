import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import dotenv from 'dotenv'
import { MulterError } from 'multer'

dotenv.config()
const app = express()

app.use(cors())
app.use(helmet())
app.use(express.json())
app.use(morgan('dev'))
app.use(express.urlencoded({ extended: true }))

// Routes
import authRoutes from './routes/auth.routes'
import importRoutes from './routes/import.routes'
import invoiceRoutes from './routes/invoice.routes'
import paymentRoutes from './routes/payment.routes'
import dashboardRoutes from './routes/dashboard.routes'

app.use('/api/auth', authRoutes)
app.use('/api/imports', importRoutes)
app.use('/api/invoices', invoiceRoutes)
app.use('/api/payments', paymentRoutes)
app.use('/api/dashboard', dashboardRoutes)

// Gestion centralisée des erreurs Multer (taille, etc.)
// Répond en 400 au lieu de 500 pour les erreurs d'upload prévisibles
app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err instanceof MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File too large' })
    }
    return res.status(400).json({ error: 'Upload error', code: err.code })
  }
  return next(err)
})

export default app
