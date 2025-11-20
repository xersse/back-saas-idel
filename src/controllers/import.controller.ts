import { Request, Response } from 'express'
import path from 'path'
import fs from 'fs'
import { v4 as uuidv4 } from 'uuid'
import { PrismaClient } from '@prisma/client'
import jwt from 'jsonwebtoken'
import { parseNoemieFile } from '../services/noemie-parser'
import { parseBankFile } from '../services/bank-parser'

const prisma = new PrismaClient()
const UPLOAD_DIR = path.join(__dirname, "..", "..", "uploads")

// Fonction utilitaire pour obtenir l'utilisateur depuis le token JWT
async function getCurrentUser(req: Request) {
  const token = req.headers.authorization?.replace('Bearer ', '')
  if (!token) throw new Error('Token manquant')

  try {
    // Vérifier et décoder le token JWT
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as { userId: string }
    
    // Récupérer l'utilisateur depuis la base de données
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId }
    })

    if (!user) {
      throw new Error('Utilisateur introuvable')
    }

    return user
  } catch (error) {
    console.error("Erreur lors de la vérification du token:", error)
    throw new Error('Token invalide ou expiré')
  }
}

// === NOÉMIE MULTI UPLOAD ===
export const handleNoemieUpload = async (req: Request, res: Response) => {
  try {
    const user = await getCurrentUser(req)
    const files = req.files as Express.Multer.File[]

    if (!files || files.length === 0) {
      return res.status(400).json({ error: 'No files uploaded' })
    }

    const import_id = uuidv4()
    const savedFiles = []

    for (const file of files) {
      const ext = path.extname(file.originalname).toLowerCase()

      if (ext !== '.xml' && ext !== '.zip') {
        console.warn(`Fichier ignoré (non .xml/.zip) : ${file.originalname}`)
        continue
      }

      // Défense en profondeur: limite de taille (5MB)
      if (file.size > 5 * 1024 * 1024) {
        console.warn(`Fichier ignoré (taille > 5MB) : ${file.originalname}`)
        continue
      }

      const sanitizedOriginal = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, "_")
      const newFilename = `${uuidv4()}___${sanitizedOriginal}`
      const newPath = path.join(UPLOAD_DIR, newFilename)

      fs.renameSync(file.path, newPath)

      // Sauvegarder en base de données
      const dbImport = await prisma.fileImport.create({
        data: {
          filename: newFilename,
          originalName: sanitizedOriginal,
          filePath: newPath,
          fileSize: file.size,
          fileType: ext.toUpperCase(),
          importType: 'NOEMIE',
          status: 'PENDING',
          userId: user.id,
        }
      })

      savedFiles.push({
        id: dbImport.id,
        name: sanitizedOriginal,
        size: file.size,
        type: ext,
        uploadedAt: dbImport.createdAt,
      })

      console.log(`Fichier NOÉMIE reçu : ${file.originalname}`)
      
      // NOUVEAU: Déclencher le parsing automatiquement en arrière-plan
      try {
        console.log(`🚀 Démarrage parsing automatique pour: ${file.originalname}`)
        const parseResult = await parseNoemieFile(newPath, user.id, dbImport.id)
        
        if (parseResult.success) {
          console.log(`✅ Parsing réussi: ${parseResult.invoicesCreated} factures, ${parseResult.paymentsCreated} paiements`)
        } else {
          console.error(`❌ Parsing échoué: ${parseResult.error}`)
        }
      } catch (parseError) {
        console.error(`❌ Erreur lors du parsing automatique:`, parseError)
        // Ne pas faire échouer l'upload si le parsing échoue
      }
    }

    return res.json({ 
      import_id, 
      status: 'ok', 
      files: savedFiles,
      message: 'Fichiers uploadés et parsing automatique lancé'
    })
  } catch (error) {
    console.error('Erreur lors de l\'upload NOÉMIE:', error)
    return res.status(500).json({ error: 'Erreur lors de l\'upload' })
  }
}

export const listNoemieFiles = async (req: Request, res: Response) => {
  try {
    const user = await getCurrentUser(req)

    const imports = await prisma.fileImport.findMany({
      where: {
        userId: user.id,
        importType: 'NOEMIE'
      },
      orderBy: {
        createdAt: 'desc'
      }
    })

    const data = imports.map((imp: any) => ({
      id: imp.id,
      name: imp.originalName,
      size: imp.fileSize,
      type: imp.fileType,
      uploadedAt: imp.createdAt,
    }))

    res.json(data)
  } catch (err) {
    res.status(500).json({ error: "Erreur de lecture des fichiers" })
  }
}

export const deleteNoemieFile = async (req: Request, res: Response) => {
  try {
    const user = await getCurrentUser(req)
  const fileId = req.params.id

    const importRecord = await prisma.fileImport.findFirst({
      where: {
        id: fileId,
        userId: user.id,
        importType: 'NOEMIE'
      }
    })

    if (!importRecord) {
      return res.status(404).json({ error: "Fichier introuvable ou non autorisé" })
    }

    // Supprimer le fichier physique
    if (fs.existsSync(importRecord.filePath)) {
      fs.unlinkSync(importRecord.filePath)
    }

    // Supprimer de la base de données
    await prisma.fileImport.delete({
      where: { id: fileId }
    })

    res.json({ success: true, id: fileId })
  } catch (err) {
    res.status(500).json({ error: "Erreur lors de la suppression" })
  }
}

export const downloadNoemieFile = async (req: Request, res: Response) => {
  try {
    const user = await getCurrentUser(req)
  const fileId = req.params.id

    const importRecord = await prisma.fileImport.findFirst({
      where: {
        id: fileId,
        userId: user.id,
        importType: 'NOEMIE'
      }
    })

    if (!importRecord) {
      return res.status(404).json({ error: "Fichier introuvable ou non autorisé" })
    }

    if (!fs.existsSync(importRecord.filePath)) {
    return res.status(404).json({ error: "Fichier introuvable" })
  }

    res.download(importRecord.filePath, importRecord.originalName)
  } catch (err) {
    res.status(500).json({ error: "Erreur lors du téléchargement" })
  }
}

// === BANQUE SINGLE UPLOAD ===
export const handleBankUpload = async (req: Request, res: Response) => {
  try {
    const user = await getCurrentUser(req)
    const file = req.file

    if (!file) {
      return res.status(400).json({ error: 'No file uploaded' })
    }

    const ext = path.extname(file.originalname).toLowerCase()

    if (ext !== '.csv' && ext !== '.ofx') {
      return res.status(400).json({ error: 'Only .csv and .ofx files are allowed' })
    }

    // Défense en profondeur: limite de taille (10MB)
    if (file.size > 10 * 1024 * 1024) {
      return res.status(400).json({ error: 'File too large (max 10MB)' })
    }

    const import_id = uuidv4()
    const sanitizedOriginal = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, "_")
    const newFilename = `${uuidv4()}___${sanitizedOriginal}`
    const newPath = path.join(UPLOAD_DIR, newFilename)

    fs.renameSync(file.path, newPath)

    // Sauvegarder en base de données
    const dbImport = await prisma.fileImport.create({
      data: {
        filename: newFilename,
        originalName: sanitizedOriginal,
        filePath: newPath,
        fileSize: file.size,
        fileType: ext.toUpperCase(),
        importType: 'BANK',
        status: 'PENDING',
        userId: user.id,
      }
    })

    const savedFile = {
      id: dbImport.id,
      name: sanitizedOriginal,
      size: file.size,
      type: ext.toUpperCase(),
      uploadedAt: dbImport.createdAt,
    }

    console.log(`Fichier bancaire reçu : ${file.originalname} (${ext.toUpperCase()})`)

    // NOUVEAU: Déclencher le parsing automatiquement en arrière-plan
    try {
      console.log(`🏦 Démarrage parsing bancaire automatique pour: ${file.originalname}`)
      const parseResult = await parseBankFile(newPath, user.id, dbImport.id)
      
      if (parseResult.success) {
        console.log(`✅ Parsing bancaire réussi: ${parseResult.transactionsFound} transactions, ${parseResult.reconciliations} rapprochements`)
      } else {
        console.error(`❌ Parsing bancaire échoué: ${parseResult.error}`)
      }
    } catch (parseError) {
      console.error(`❌ Erreur lors du parsing bancaire automatique:`, parseError)
      // Ne pas faire échouer l'upload si le parsing échoue
    }

    return res.json({
      import_id, 
      status: 'ok',
      file: savedFile,
      message: 'Fichier uploadé et parsing automatique lancé'
    })
  } catch (error) {
    console.error('Erreur lors du traitement du fichier bancaire:', error)
    return res.status(500).json({ error: 'Erreur lors du traitement du fichier' })
  }
}

export const listBankFiles = async (req: Request, res: Response) => {
  try {
    const user = await getCurrentUser(req)

    // Pagination type-safe avec valeurs par défaut
    const pageParam = Array.isArray(req.query.page) ? req.query.page[0] : req.query.page
    const pageSizeParam = Array.isArray(req.query.pageSize) ? req.query.pageSize[0] : req.query.pageSize
    const page = Math.max(Number.parseInt((pageParam as string) || '1', 10), 1)
    const pageSize = Math.max(Number.parseInt((pageSizeParam as string) || '50', 10), 1)

    const imports = await prisma.fileImport.findMany({
      where: {
        userId: user.id,
        importType: 'BANK'
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    })

    const data = imports.map((imp: any) => ({
      id: imp.id,
      name: imp.originalName,
      size: imp.fileSize,
      type: imp.fileType,
      uploadedAt: imp.createdAt,
    }))

    // Structure identique à NOÉMIE: retourne uniquement le tableau (parité)
    res.json(data)
  } catch (err) {
    res.status(500).json({ error: "Erreur de lecture des fichiers bancaires" })
  }
}

export const deleteBankFile = async (req: Request, res: Response) => {
  try {
    const user = await getCurrentUser(req)
    const fileId = req.params.id

    const importRecord = await prisma.fileImport.findFirst({
      where: {
        id: fileId,
        userId: user.id,
        importType: 'BANK'
      }
    })

    if (!importRecord) {
      return res.status(404).json({ error: "Fichier introuvable ou non autorisé" })
    }

    // Supprimer le fichier physique
    if (fs.existsSync(importRecord.filePath)) {
      fs.unlinkSync(importRecord.filePath)
    }

    // Supprimer de la base de données
    await prisma.fileImport.delete({
      where: { id: fileId }
    })

    res.json({ success: true, id: fileId })
  } catch (err) {
    res.status(500).json({ error: "Erreur lors de la suppression du fichier bancaire" })
  }
}

export const downloadBankFile = async (req: Request, res: Response) => {
  try {
    const user = await getCurrentUser(req)
    const fileId = req.params.id

    const importRecord = await prisma.fileImport.findFirst({
      where: {
        id: fileId,
        userId: user.id,
        importType: 'BANK'
      }
    })

    if (!importRecord) {
      return res.status(404).json({ error: "Fichier introuvable ou non autorisé" })
    }

    if (!fs.existsSync(importRecord.filePath)) {
      return res.status(404).json({ error: "Fichier introuvable" })
    }

    res.download(importRecord.filePath, importRecord.originalName)
  } catch (err) {
    res.status(500).json({ error: "Erreur lors du téléchargement" })
  }
}

// === API UNIFIÉE ===
export const listImports = async (req: Request, res: Response) => {
  try {
    const user = await getCurrentUser(req)
    const { type } = req.query

    const whereClause: any = {
      userId: user.id
    }

    if (type === 'NOEMIE') {
      whereClause.importType = 'NOEMIE'
    } else if (type === 'BANK') {
      whereClause.importType = 'BANK'
    }

    const imports = await prisma.fileImport.findMany({
      where: whereClause,
      orderBy: {
        createdAt: 'desc'
      }
    })

    const data = imports.map((imp: any) => ({
      id: imp.id,
      name: imp.originalName,
      size: imp.fileSize,
      type: imp.fileType,
      importType: imp.importType,
      uploadedAt: imp.createdAt,
    }))

    res.json(data)
  } catch (err) {
    res.status(500).json({ error: "Erreur de lecture des imports" })
  }
}

export const getImportDetail = async (req: Request, res: Response) => {
  try {
    const user = await getCurrentUser(req)
    const { id } = req.params

    const importRecord = await prisma.fileImport.findFirst({
      where: {
        id,
        userId: user.id
      }
    })

    if (!importRecord) {
      return res.status(404).json({ error: "Import introuvable ou non autorisé" })
    }

    // Générer un résumé parsé (simulation)
    const parsed_summary = generateParsedSummary(importRecord.importType, importRecord.originalName, importRecord.fileSize)

    const detail = {
      id: importRecord.id,
      name: importRecord.originalName,
      size: importRecord.fileSize,
      type: importRecord.fileType,
      importType: importRecord.importType,
      uploadedAt: importRecord.createdAt,
      parsed_summary,
      status: importRecord.status,
    }

    res.json(detail)
  } catch (err) {
    res.status(500).json({ error: "Erreur lors de la récupération du détail" })
  }
}

// Fonction utilitaire pour générer un résumé parsé
function generateParsedSummary(importType: string, filename: string, size: number): any {
  if (importType === 'NOEMIE') {
    return {
      total_operations: Math.floor(Math.random() * 100) + 10,
      total_amount: Math.floor(Math.random() * 10000) + 1000,
      date_range: {
        start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        end: new Date().toISOString().split('T')[0]
      },
      insurance_provider: filename.includes('CPAM') ? 'CPAM' : 'Mutuelle',
      status: 'PROCESSED'
    }
  } else if (importType === 'BANK') {
    return {
      total_transactions: Math.floor(Math.random() * 500) + 50,
      total_inflow: Math.floor(Math.random() * 50000) + 10000,
      total_outflow: Math.floor(Math.random() * 30000) + 5000,
      date_range: {
        start: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        end: new Date().toISOString().split('T')[0]
      },
      bank_name: 'Banque Populaire',
      account_type: 'Compte Courant',
      status: 'PROCESSED'
    }
  }

  return {
    status: 'UNKNOWN',
    message: 'Type d\'import non reconnu'
  }
}
