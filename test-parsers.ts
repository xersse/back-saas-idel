import { parseNoemieFile } from './src/services/noemie-parser';
import { parseBankFile } from './src/services/bank-parser';
import { PrismaClient } from '@prisma/client';
import path from 'path';

const prisma = new PrismaClient();

async function testParsers() {
  console.log('🧪 Test des parsers NOÉMIE et Banque...\n');

  try {
    // Test 1: Parser NOÉMIE
    console.log('📋 Test 1: Parser NOÉMIE');
    console.log('========================');
    
    const noemieTestFile = path.join(__dirname, 'test-files', 'noemie-test.xml');
    const noemieResult = await parseNoemieFile(noemieTestFile, 'test-user-id', 'test-file-id');
    
    console.log('Résultat:', noemieResult);
    console.log('✅ Parser NOÉMIE testé\n');

    // Test 2: Parser Banque
    console.log('🏦 Test 2: Parser Banque');
    console.log('========================');
    
    const bankTestFile = path.join(__dirname, 'test-files', 'bank-test.csv');
    const bankResult = await parseBankFile(bankTestFile, 'test-user-id', 'test-file-id');
    
    console.log('Résultat:', bankResult);
    console.log('✅ Parser Banque testé\n');

    // Test 3: Vérifier les données en base
    console.log('📊 Test 3: Vérification des données en base');
    console.log('==========================================');
    
    const invoices = await prisma.invoice.count();
    const payments = await prisma.payment.count();
    const files = await prisma.fileImport.count();
    
    console.log(`📄 Factures en base: ${invoices}`);
    console.log(`💳 Paiements en base: ${payments}`);
    console.log(`📁 Fichiers en base: ${files}`);
    
    // Vérifier les relations
    const invoicesWithFiles = await prisma.invoice.count({
      where: { sourceFileId: { not: null } }
    });
    const paymentsWithInvoices = await prisma.payment.count({
      where: { invoiceId: { not: null } }
    });
    
    console.log(`🔗 Factures liées à des fichiers: ${invoicesWithFiles}`);
    console.log(`🔗 Paiements liés à des factures: ${paymentsWithInvoices}`);
    
    console.log('\n🎯 Tous les tests terminés avec succès!');

  } catch (error) {
    console.error('❌ Erreur lors des tests:', error);
  } finally {
    await prisma.$disconnect();
  }
}

// Lancer les tests
testParsers().catch(console.error);
