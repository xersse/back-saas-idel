-- AlterTable
ALTER TABLE "public"."imports" ADD COLUMN     "parseError" TEXT,
ADD COLUMN     "parsed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "parsedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "public"."invoices" ADD COLUMN     "sourceFileId" TEXT;

-- AlterTable
ALTER TABLE "public"."payments" ADD COLUMN     "invoiceId" TEXT,
ADD COLUMN     "sourceFileId" TEXT;

-- CreateIndex
CREATE INDEX "invoices_sourceFileId_idx" ON "public"."invoices"("sourceFileId");

-- CreateIndex
CREATE INDEX "payments_invoiceId_idx" ON "public"."payments"("invoiceId");

-- CreateIndex
CREATE INDEX "payments_sourceFileId_idx" ON "public"."payments"("sourceFileId");

-- AddForeignKey
ALTER TABLE "public"."invoices" ADD CONSTRAINT "invoices_sourceFileId_fkey" FOREIGN KEY ("sourceFileId") REFERENCES "public"."imports"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."payments" ADD CONSTRAINT "payments_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "public"."invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."payments" ADD CONSTRAINT "payments_sourceFileId_fkey" FOREIGN KEY ("sourceFileId") REFERENCES "public"."imports"("id") ON DELETE SET NULL ON UPDATE CASCADE;
