import { PrismaClient, InvoiceStatus, PaymentSource } from '@prisma/client';
import bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database avec données interconnectées...');

  // 1. Clean up existing data
  await prisma.payment.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.fileImport.deleteMany();
  await prisma.user.deleteMany({ where: { email: 'test@example.com' } });

  // 2. Create a test user
  const hashedPassword = await bcrypt.hash('password123', 10);
  const user = await prisma.user.create({
    data: {
      name: 'Infirmière Test',
      email: 'test@example.com',
      password: hashedPassword,
    },
  });
  console.log(`✅ Utilisateur créé: ${user.name} (${user.email})`);

  // 3. Créer des fichiers d'import fictifs (NOÉMIE et Banque)
  const noemieFile = await prisma.fileImport.create({
    data: {
      filename: 'noemie-2024-01.xml',
      originalName: 'NOEMIE_2024_01.xml',
      filePath: '/uploads/noemie-2024-01.xml',
      fileSize: 1024,
      fileType: 'XML',
      importType: 'NOEMIE',
      status: 'PARSED',
      parsed: true,
      parsedAt: new Date(),
      userId: user.id,
    },
  });

  const bankFile = await prisma.fileImport.create({
    data: {
      filename: 'releve-2024-01.csv',
      originalName: 'RELEVE_BANCAIRE_2024_01.csv',
      filePath: '/uploads/releve-2024-01.csv',
      fileSize: 2048,
      fileType: 'CSV',
      importType: 'BANK',
      status: 'PARSED',
      parsed: true,
      parsedAt: new Date(),
      userId: user.id,
    },
  });

  console.log(`✅ Fichiers d'import créés: NOÉMIE (${noemieFile.id}), Banque (${bankFile.id})`);

  // 4. Créer des factures liées au fichier NOÉMIE
  const invoicesToCreate = 20;
  const createdInvoices = [];
  const now = new Date();

  for (let i = 0; i < invoicesToCreate; i++) {
    const amountCents = Math.floor(Math.random() * (500 - 50 + 1) + 50) * 100; // 50€ to 500€
    const daysAgo = Math.floor(Math.random() * 365); // Up to 1 year ago
    const issueDate = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    const dueDate = new Date(issueDate.getTime() + Math.floor(Math.random() * 30 + 1) * 24 * 60 * 60 * 1000);

    let status: InvoiceStatus;
    if (i < 10) { // 10 PAID
      status = InvoiceStatus.PAID;
    } else if (i < 15) { // 5 OVERDUE (utiliser REJECTED comme OVERDUE)
      status = InvoiceStatus.REJECTED;
    } else { // 5 PENDING
      status = InvoiceStatus.OPEN;
    }

    const invoice = await prisma.invoice.create({
      data: {
        userId: user.id,
        number: `INV-${uuidv4().substring(0, 8).toUpperCase()}`,
        debtorName: `Patient ${Math.floor(Math.random() * 10) + 1}`,
        amountCents,
        currency: 'EUR',
        status,
        createdAt: issueDate,
        dueDate: dueDate,
        sourceFileId: noemieFile.id, // Lier au fichier NOÉMIE
        notes: `Facture générée depuis import NOÉMIE - ${status}`,
      },
    });
    createdInvoices.push(invoice);
  }

  console.log(`✅ ${createdInvoices.length} factures créées et liées au fichier NOÉMIE`);

  // 5. Créer des paiements liés aux factures et aux fichiers
  const createdPayments = [];
  const sources = [PaymentSource.CPAM, PaymentSource.MUTUELLE, PaymentSource.PATIENT, PaymentSource.BANK];

  for (let i = 0; i < createdInvoices.length; i++) {
    const invoice = createdInvoices[i];
    
    if (invoice.status === InvoiceStatus.PAID) {
      // Pour les factures payées, créer des paiements depuis NOÉMIE
      const paymentDate = new Date(invoice.dueDate!.getTime() + Math.floor(Math.random() * 5) * 24 * 60 * 60 * 1000);
      const source = sources[Math.floor(Math.random() * 3)]; // CPAM, MUTUELLE, ou PATIENT
      
      const payment = await prisma.payment.create({
        data: {
          userId: user.id,
          invoiceId: invoice.id, // Lier à la facture
          amountCents: invoice.amountCents,
          receivedAt: paymentDate,
          source,
          sourceFileId: noemieFile.id, // Lier au fichier NOÉMIE
          note: `Paiement ${source} pour facture ${invoice.number}`,
        },
      });
      createdPayments.push(payment);
    }
  }

  // 6. Créer des paiements bancaires supplémentaires (pour simuler des virements)
  const additionalBankPayments = 5;
  for (let i = 0; i < additionalBankPayments; i++) {
    const randomInvoice = createdInvoices[Math.floor(Math.random() * createdInvoices.length)];
    const amountCents = Math.floor(Math.random() * (200 - 50 + 1) + 50) * 100;
    
    const payment = await prisma.payment.create({
      data: {
        userId: user.id,
        invoiceId: randomInvoice.id,
        amountCents,
        receivedAt: new Date(now.getTime() - Math.floor(Math.random() * 30) * 24 * 60 * 60 * 1000),
        source: PaymentSource.BANK,
        sourceFileId: bankFile.id, // Lier au fichier bancaire
        note: `Virement bancaire pour facture ${randomInvoice.number}`,
      },
    });
    createdPayments.push(payment);
  }

  console.log(`✅ ${createdPayments.length} paiements créés et liés aux factures et fichiers`);

  // 7. Afficher un résumé des relations créées
  console.log('\n📊 RÉSUMÉ DES DONNÉES INTERCONNECTÉES:');
  console.log(`👤 Utilisateur: ${user.name}`);
  console.log(`📁 Fichiers d'import: ${await prisma.fileImport.count()}`);
  console.log(`📄 Factures: ${await prisma.invoice.count()}`);
  console.log(`💳 Paiements: ${await prisma.payment.count()}`);
  
  // Vérifier les liens
  const invoicesWithFiles = await prisma.invoice.count({
    where: { sourceFileId: { not: null } }
  });
  const paymentsWithInvoices = await prisma.payment.count({
    where: { invoiceId: { not: null } }
  });
  const paymentsWithFiles = await prisma.payment.count({
    where: { sourceFileId: { not: null } }
  });
  
  console.log(`🔗 Factures liées à des fichiers: ${invoicesWithFiles}`);
  console.log(`🔗 Paiements liés à des factures: ${paymentsWithInvoices}`);
  console.log(`🔗 Paiements liés à des fichiers: ${paymentsWithFiles}`);
  
  console.log('\n🎯 Seed terminé avec succès! Toutes les données sont interconnectées.');
  console.log('💡 Tu peux maintenant tester le dashboard avec des données réelles liées!');
}

main()
  .catch((e) => {
    console.error('❌ Erreur lors du seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });


