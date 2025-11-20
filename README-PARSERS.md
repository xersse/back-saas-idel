# 🔄 Système de Parsing Automatique - SaaS IDEL

## 🎯 Vue d'ensemble

Ce système permet l'**interconnexion automatique** entre :
- 📁 **Imports de fichiers** (NOÉMIE, Banque)
- 📄 **Créances/Factures** (Invoice)
- 💳 **Paiements reçus** (Payment)
- 📊 **Dashboard temps réel**

## 🚀 Workflow automatisé

### 1. Import NOÉMIE → Créances + Paiements
```
Fichier NOÉMIE (.xml/.zip) → Parser → Invoice + Payment → Dashboard mis à jour
```

**Ce qui se passe automatiquement :**
- Le fichier est uploadé et stocké
- Le parser NOÉMIE analyse le XML
- Création automatique des factures (Invoice)
- Création automatique des paiements (Payment)
- Liaison automatique facture ↔ paiement
- Mise à jour du statut des factures

### 2. Import Banque → Rapprochement automatique
```
Relevé bancaire (.csv/.ofx) → Parser → Rapprochement Invoice → Statut mis à jour
```

**Ce qui se passe automatiquement :**
- Le fichier est uploadé et stocké
- Le parser bancaire analyse le CSV/OFX
- Identification des virements reçus
- Rapprochement intelligent avec les factures en attente
- Création automatique des paiements
- Mise à jour des statuts (PAID, PARTIALLY_PAID)

## 📁 Fichiers supportés

### NOÉMIE (CPAM/Mutuelle)
- **Formats** : `.xml`, `.zip` (contenant du XML)
- **Taille max** : 5 MB
- **Contenu attendu** : Actes facturés + remboursements

**Structure XML attendue :**
```xml
<noemie>
  <factures>
    <facture code="PAT-001" patient="MARTIN Jean">
      <actes>
        <acte code="AMI3" date="2024-01-15" montant="25.00"/>
        <acte code="AMI2" date="2024-01-15" montant="25.00"/>
      </actes>
    </facture>
  </factures>
  
  <remboursements>
    <remboursement facture="INV-PAT-001" montant="40.00" date="2024-02-01" organisme="CPAM"/>
  </remboursements>
</noemie>
```

### Relevés bancaires
- **Formats** : `.csv`, `.ofx`
- **Taille max** : 10 MB
- **Contenu attendu** : Mouvements bancaires avec dates, libellés, montants

**Structure CSV attendue :**
```csv
Date,Libellé,Crédit,Débit,Solde
15/01/2024,VIR CPAM REMB INV-001,40.00,,12000.00
16/01/2024,VIR MUTUELLE,28.00,,12028.00
```

## 🔧 Architecture technique

### Services de parsing
- **`noemie-parser.ts`** : Parse XML NOÉMIE, crée Invoice + Payment
- **`bank-parser.ts`** : Parse CSV/OFX, rapproche avec Invoice

### Base de données
- **Relations ajoutées** : `FileImport` ↔ `Invoice` ↔ `Payment`
- **Champs nouveaux** : `sourceFileId`, `invoiceId`, `parsed`, `parseError`

### Controllers modifiés
- **`import.controller.ts`** : Déclenche automatiquement le parsing après upload

## 📊 Utilisation pratique

### 1. Upload d'un fichier NOÉMIE
```bash
# Via l'interface web ou API
POST /api/imports/noemie
Content-Type: multipart/form-data
Authorization: Bearer <token>

# Le système :
# 1. Stocke le fichier
# 2. Lance automatiquement le parsing
# 3. Crée les factures et paiements
# 4. Met à jour le dashboard
```

### 2. Upload d'un relevé bancaire
```bash
# Via l'interface web ou API
POST /api/imports/bank
Content-Type: multipart/form-data
Authorization: Bearer <token>

# Le système :
# 1. Stocke le fichier
# 2. Lance automatiquement le parsing
# 3. Rapproche avec les factures en attente
# 4. Met à jour les statuts
```

### 3. Vérification des résultats
```bash
# Voir les fichiers parsés
GET /api/imports/noemie
GET /api/imports/bank

# Voir les factures créées
GET /api/invoices

# Voir les paiements reçus
GET /api/payments

# Dashboard temps réel
GET /api/dashboard/summary
```

## 🧪 Tests et validation

### Tester les parsers
```bash
# Créer des données de test
npx prisma db seed

# Tester les parsers
npx ts-node test-parsers.ts

# Vérifier les relations en base
npx prisma studio
```

### Fichiers de test fournis
- `test-files/noemie-test.xml` : Exemple NOÉMIE
- `test-files/bank-test.csv` : Exemple bancaire

## 🔍 Monitoring et debug

### Logs de parsing
```bash
# Dans les logs du serveur
🔍 Parsing fichier NOÉMIE: /path/to/file.xml
✅ Parsing NOÉMIE terminé: 5 factures, 3 paiements

🏦 Parsing fichier bancaire: /path/to/file.csv
✅ Parsing bancaire terminé: 4 crédits, 3 rapprochements
```

### Statuts des fichiers
- **PENDING** : Fichier uploadé, parsing en cours
- **PARSED** : Parsing réussi
- **ERROR** : Erreur de parsing (voir `parseError`)

### Vérification des relations
```sql
-- Factures liées à des fichiers
SELECT i.*, f.originalName 
FROM invoices i 
JOIN imports f ON i.sourceFileId = f.id;

-- Paiements liés à des factures
SELECT p.*, i.number 
FROM payments p 
JOIN invoices i ON p.invoiceId = i.id;
```

## 🚨 Gestion des erreurs

### Erreurs de parsing
- **Fichier corrompu** : Marqué comme ERROR avec message
- **Format invalide** : Parsing partiel avec données disponibles
- **Erreur base** : Rollback automatique

### Récupération
- **Re-upload** : Possible, remplace l'ancien
- **Parsing manuel** : Via interface admin (à implémenter)
- **Logs détaillés** : Console + base de données

## 🔮 Évolutions futures

### Fonctionnalités avancées
- **Parsing asynchrone** : Pour gros fichiers
- **Validation manuelle** : Interface de correction
- **Règles métier** : Configuration des mappings
- **Notifications** : Alertes parsing échoué

### Intégrations
- **Webhooks** : Notifications externes
- **API tierces** : Synchronisation CPAM/Mutuelle
- **Export** : Génération de rapports

## 📞 Support

### En cas de problème
1. **Vérifier les logs** : Console du serveur
2. **Vérifier la base** : `npx prisma studio`
3. **Tester les parsers** : `npx ts-node test-parsers.ts`
4. **Vérifier les fichiers** : Format et encodage

### Debug avancé
```bash
# Mode verbose des parsers
DEBUG=parsers npm run dev

# Vérification des relations
npx prisma studio

# Test unitaire
npx ts-node test-parsers.ts
```

---

**🎯 Objectif atteint :** Tous les modules sont maintenant interconnectés et fonctionnent de manière automatisée !
