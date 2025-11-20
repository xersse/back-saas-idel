
import express from "express"
import multer from "multer"
import { authenticate } from "../middlewares/auth"
import {
  handleNoemieUpload,
  handleBankUpload,
  listNoemieFiles,
  deleteNoemieFile,
  downloadNoemieFile,
  listBankFiles,
  deleteBankFile,
  downloadBankFile,
  listImports,
  getImportDetail,
} from "../controllers/import.controller"

const router = express.Router()

// Configure deux uploaders avec des limites dédiées par type
const uploadNoemie = multer({
  dest: "uploads/",
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
})

const uploadBank = multer({
  dest: "uploads/",
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
})

// Routes NOÉMIE (protégées)
router.post('/noemie', authenticate, uploadNoemie.array('files'), handleNoemieUpload)
router.get("/noemie", authenticate, listNoemieFiles)
router.delete("/noemie/:id", authenticate, deleteNoemieFile)
router.get("/noemie/:id/download", authenticate, downloadNoemieFile)

// Routes BANQUE (protégées)
router.post("/bank", authenticate, uploadBank.single("file"), handleBankUpload)
router.get("/bank", authenticate, listBankFiles)
router.delete("/bank/:id", authenticate, deleteBankFile)
router.get("/bank/:id/download", authenticate, downloadBankFile)

// Routes UNIFIÉES (API v1) (protégées)
router.get("/", authenticate, listImports) // GET /api/imports?type=NOEMIE|BANK
router.get("/:id", authenticate, getImportDetail) // GET /api/imports/:id

export default router
