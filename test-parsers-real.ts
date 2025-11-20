import { parseNoemieFile } from './src/services/noemie-parser';
import { parseBankFile } from './src/services/bank-parser';
import { PrismaClient } from '@prisma/client';
import path from 'path';

const prisma = new PrismaClient();

async function testParsersWithRealData() {
  console.log('🧪 Test des parsers avec de vraies données de la base...\n');

  try {
    // 1. Récupérer un utilisateur existant
    const user = await prisma.user.findFirst();
    if (!user) {
      console.log('❌ Aucun utilisateur trouvé. Lance d\'abord le seed: npx prisma db seed');
      return;
    }
    console.log(`✅ Utilisateur trouvé: ${user.name} (${user.email})`);

    // 2. Créer un fichier d'import de test
    const testFileImport = await prisma.fileImport.create({
      data: {
        filename: 'test-parser.xml',
        originalName: 'test-parser.xml',
        filePath: path.join(__dirname, 'test-files', 'noemie-test.xml'),
        fileSize: 1024,
        fileType: 'XML',
        importType: 'NOEMIE',
        status: 'PENDING',
        userId: user.id,
      }
    });
    console.log(`✅ Fichier d'import de test créé: ${testFileImport.id}`);

    // 3. Tester le parser NOÉMIE
    console.log('\n📋 Test 1: Parser NOÉMIE');
    console.log('========================');
    
    const noemieTestFile = path.join(__dirname, 'test-files', 'noemie-test.xml');
    const noemieResult = await parseNoemieFile(noemieTestFile, user.id, testFileImport.id);
    
    console.log('Résultat:', noemieResult);
    console.log('✅ Parser NOÉMIE testé\n');

    // 4. Créer un fichier bancaire de test
    const testBankFileImport = await prisma.fileImport.create({
      data: {
        filename: 'test-bank.csv',
        originalName: 'test-bank.csv',
        filePath: path.join(__dirname, 'test-files', 'bank-test.csv'),
        fileSize: 2048,
        fileType: 'CSV',
        importType: 'BANK',
        status: 'PENDING',
        userId: user.id,
      }
    });
    console.log(`✅ Fichier bancaire de test créé: ${testBankFileImport.id}`);

    // 5. Tester le parser Banque
    console.log('🏦 Test 2: Parser Banque');
    console.log('========================');
    
    const bankTestFile = path.join(__dirname, 'test-files', 'bank-test.csv');
    const bankResult = await parseBankFile(bankTestFile, user.id, testBankFileImport.id);
    
    console.log('Résultat:', bankResult);
    console.log('✅ Parser Banque testé\n');

    // 6. Vérifier les données en base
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
testParsersWithRealData().catch(console.error);
