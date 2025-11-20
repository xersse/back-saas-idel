import { PrismaClient, PaymentSource } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import csv from 'csv-parser';

const prisma = new PrismaClient();

export interface BankTransaction {
  date: Date;
  libelle: string;
  montant: number;
  type: 'CREDIT' | 'DEBIT';
  reference?: string;
}

export interface BankReconciliation {
  transaction: BankTransaction;
  invoice?: any; // Invoice trouvée
  confidence: number; // 0-100% de confiance dans le rapprochement
}

/**
 * Parse un fichier bancaire (CSV ou OFX) et rapproche avec les factures
 */
export async function parseBankFile(
  filePath: string, 
  userId: string, 
  fileImportId: string
): Promise<{ success: boolean; transactionsFound: number; reconciliations: number; error?: string }> {
  try {
    console.log(`🏦 Parsing fichier bancaire: ${filePath}`);
    
    const fileExt = path.extname(filePath).toLowerCase();
    let transactions: BankTransaction[] = [];
    
    if (fileExt === '.csv') {
      transactions = await parseCsvFile(filePath);
    } else if (fileExt === '.ofx') {
      transactions = await parseOfxFile(filePath);
    } else {
      throw new Error('Format de fichier bancaire non supporté (CSV ou OFX requis)');
    }
    
    // Filtrer seulement les crédits (virements reçus)
    const credits = transactions.filter(t => t.type === 'CREDIT');
    
    // Rapprocher avec les factures en attente
    const reconciliations = await reconcileTransactionsWithInvoices(credits, userId);
    
    // Créer les paiements pour les rapprochements confirmés
    const paymentsCreated = await createPaymentsFromReconciliations(
      reconciliations, 
      userId, 
      fileImportId
    );
    
    // Marquer le fichier comme parsé
    await prisma.fileImport.update({
      where: { id: fileImportId },
      data: { 
        status: 'PARSED'
      }
    });
    
    console.log(`✅ Parsing bancaire terminé: ${credits.length} crédits, ${paymentsCreated} paiements créés`);
    
    return {
      success: true,
      transactionsFound: credits.length,
      reconciliations: paymentsCreated
    };
    
  } catch (error) {
    console.error('❌ Erreur parsing bancaire:', error);
    
    // Marquer le fichier comme en erreur
    await prisma.fileImport.update({
      where: { id: fileImportId },
      data: { 
        status: 'ERROR'
      }
    });
    
    return {
      success: false,
      transactionsFound: 0,
      reconciliations: 0,
      error: error instanceof Error ? error.message : 'Erreur inconnue'
    };
  }
}

/**
 * Parse un fichier CSV bancaire
 */
async function parseCsvFile(filePath: string): Promise<BankTransaction[]> {
  return new Promise((resolve, reject) => {
    const transactions: BankTransaction[] = [];
    
    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', (row: any) => {
        try {
          // Adapter selon le format de ta banque
          const date = parseDate(row.Date || row.date || row.DATE);
          const libelle = row.Libellé || row.libelle || row.Libelle || row.Description || '';
          const credit = parseFloat(row.Crédit || row.credit || row.Credit || '0') || 0;
          const debit = parseFloat(row.Débit || row.debit || row.Debit || '0') || 0;
          
          if (credit > 0) {
            transactions.push({
              date,
              libelle,
              montant: credit,
              type: 'CREDIT',
              reference: extractReferenceFromLibelle(libelle)
            });
          } else if (debit > 0) {
            transactions.push({
              date,
              libelle,
              montant: debit,
              type: 'DEBIT',
              reference: extractReferenceFromLibelle(libelle)
            });
          }
        } catch (error) {
          console.warn('⚠️ Ligne CSV ignorée:', row, error);
        }
      })
      .on('end', () => resolve(transactions))
      .on('error', reject);
  });
}

/**
 * Parse un fichier OFX bancaire (format standard bancaire)
 */
async function parseOfxFile(filePath: string): Promise<BankTransaction[]> {
  // Pour l'instant, on lit comme du texte et on cherche les balises OFX
  const content = fs.readFileSync(filePath, 'utf-8');
  const transactions: BankTransaction[] = [];
  
  // Parsing basique OFX - à améliorer selon tes besoins
  const stmttrnMatches = content.match(/<STMTTRN>([\s\S]*?)<\/STMTTRN>/g);
  
  if (stmttrnMatches) {
    stmttrnMatches.forEach(match => {
      try {
        const amount = extractOfxTag(match, 'TRNAMT');
        const date = extractOfxTag(match, 'DTPOSTED');
        const memo = extractOfxTag(match, 'MEMO') || extractOfxTag(match, 'NAME');
        
        if (amount && date) {
          const amountNum = parseFloat(amount);
          if (amountNum !== 0) {
            transactions.push({
              date: parseOfxDate(date),
              libelle: memo || 'Transaction OFX',
              montant: Math.abs(amountNum),
              type: amountNum > 0 ? 'CREDIT' : 'DEBIT',
              reference: extractReferenceFromLibelle(memo || '')
            });
          }
        }
      } catch (error) {
        console.warn('⚠️ Transaction OFX ignorée:', match, error);
      }
    });
  }
  
  return transactions;
}

/**
 * Extrait une balise OFX
 */
function extractOfxTag(content: string, tag: string): string | null {
  const regex = new RegExp(`<${tag}>([^<]*)</${tag}>`);
  const match = content.match(regex);
  return match ? match[1] : null;
}

/**
 * Parse une date OFX (format: YYYYMMDDHHMMSS)
 */
function parseOfxDate(ofxDate: string): Date {
  const year = parseInt(ofxDate.substring(0, 4));
  const month = parseInt(ofxDate.substring(4, 6)) - 1;
  const day = parseInt(ofxDate.substring(6, 8));
  const hour = parseInt(ofxDate.substring(8, 10));
  const minute = parseInt(ofxDate.substring(10, 12));
  const second = parseInt(ofxDate.substring(12, 14));
  
  return new Date(year, month, day, hour, minute, second);
}

/**
 * Parse une date depuis un string (formats français courants)
 */
function parseDate(dateStr: string): Date {
  // Formats: DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD
  if (dateStr.includes('/')) {
    const [day, month, year] = dateStr.split('/');
    return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
  } else if (dateStr.includes('-')) {
    if (dateStr.length === 10) { // YYYY-MM-DD
      return new Date(dateStr);
    } else { // DD-MM-YYYY
      const [day, month, year] = dateStr.split('-');
      return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
    }
  }
  
  // Fallback
  return new Date(dateStr);
}

/**
 * Extrait une référence de facture depuis le libellé bancaire
 */
function extractReferenceFromLibelle(libelle: string): string | undefined {
  // Chercher des patterns comme "INV-2024-001", "FACTURE 123", etc.
  const patterns = [
    /(?:INV|FACTURE?|REF)[\s\-]*([A-Z0-9\-]+)/i,
    /([A-Z]{2,3}[\-]?\d{4}[\-]?\d+)/i,
    /(\d{4}[\-]?\d+)/i
  ];
  
  for (const pattern of patterns) {
    const match = libelle.match(pattern);
    if (match) {
      return match[1];
    }
  }
  
  return undefined;
}

/**
 * Rapproche les transactions bancaires avec les factures en attente
 */
async function reconcileTransactionsWithInvoices(
  transactions: BankTransaction[], 
  userId: string
): Promise<BankReconciliation[]> {
  const reconciliations: BankReconciliation[] = [];
  
  // Récupérer toutes les factures en attente
  const pendingInvoices = await prisma.invoice.findMany({
    where: {
      userId,
      status: { in: ['OPEN', 'PARTIALLY_PAID'] }
    },
    orderBy: { dueDate: 'asc' }
  });
  
  for (const transaction of transactions) {
    let bestMatch: any = null;
    let bestConfidence = 0;
    
    // Stratégie 1: Correspondance exacte par référence
    if (transaction.reference) {
      const exactMatch = pendingInvoices.find(inv => 
        inv.number.includes(transaction.reference!) || 
        transaction.reference!.includes(inv.number)
      );
      if (exactMatch) {
        bestMatch = exactMatch;
        bestConfidence = 95;
      }
    }
    
    // Stratégie 2: Correspondance par montant + date
    if (!bestMatch) {
      for (const invoice of pendingInvoices) {
        const amountMatch = Math.abs(transaction.montant - (invoice.amountCents / 100)) < 0.01;
        const dateMatch = Math.abs(
          transaction.date.getTime() - invoice.dueDate!.getTime()
        ) < 30 * 24 * 60 * 60 * 1000; // ±30 jours
        
        if (amountMatch && dateMatch) {
          const confidence = amountMatch ? 80 : 60;
          if (confidence > bestConfidence) {
            bestMatch = invoice;
            bestConfidence = confidence;
          }
        }
      }
    }
    
    // Stratégie 3: Correspondance par montant seulement (faible confiance)
    if (!bestMatch) {
      for (const invoice of pendingInvoices) {
        const amountMatch = Math.abs(transaction.montant - (invoice.amountCents / 100)) < 0.01;
        if (amountMatch) {
          const confidence = 40;
          if (confidence > bestConfidence) {
            bestMatch = invoice;
            bestConfidence = confidence;
          }
        }
      }
    }
    
    reconciliations.push({
      transaction,
      invoice: bestMatch,
      confidence: bestConfidence
    });
  }
  
  return reconciliations;
}

/**
 * Crée les paiements à partir des rapprochements bancaires
 */
async function createPaymentsFromReconciliations(
  reconciliations: BankReconciliation[], 
  userId: string, 
  fileImportId: string
): Promise<number> {
  let created = 0;
  
  for (const reconciliation of reconciliations) {
    try {
      // Créer le paiement
      const payment = await prisma.payment.create({
        data: {
          userId,
          source: PaymentSource.BANK,
          amountCents: Math.round(reconciliation.transaction.montant * 100),
          currency: 'EUR',
          receivedAt: reconciliation.transaction.date,
          note: `Virement bancaire: ${reconciliation.transaction.libelle} (confiance: ${reconciliation.confidence}%)`,
        }
      });
      
      // Si facture trouvée avec bonne confiance, mettre à jour son statut
      if (reconciliation.invoice && reconciliation.confidence >= 60) {
        const invoice = reconciliation.invoice;
        const totalPaid = await prisma.payment.aggregate({
          where: { invoiceId: invoice.id },
          _sum: { amountCents: true }
        });
        
        const totalPaidAmount = (totalPaid._sum.amountCents || 0) / 100;
        const invoiceAmount = invoice.amountCents / 100;
        
        if (totalPaidAmount >= invoiceAmount) {
          await prisma.invoice.update({
            where: { id: invoice.id },
            data: { status: 'PAID' }
          });
        } else if (totalPaidAmount > 0) {
          await prisma.invoice.update({
            where: { id: invoice.id },
            data: { status: 'PARTIALLY_PAID' }
          });
        }
      }
      
      created++;
    } catch (error) {
      console.error('❌ Erreur création paiement bancaire:', error);
    }
  }
  
  return created;
}
