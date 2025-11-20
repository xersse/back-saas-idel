# API Unifiée - Documentation

## Endpoints Unifiés

### **GET** `/api/imports?type=NOEMIE|BANK`
Liste tous les imports avec filtrage optionnel par type

**Headers :**
```
Authorization: Bearer <token>
```

**Query Parameters :**
- `type` (optionnel) : `NOEMIE` ou `BANK`

**Réponse :**
```json
[
  {
    "id": "uuid___filename.xml",
    "name": "filename.xml",
    "size": 12345,
    "type": "XML",
    "importType": "NOEMIE",
    "uploadedAt": "2024-01-01T00:00:00.000Z"
  },
  {
    "id": "uuid___filename.csv",
    "name": "filename.csv",
    "size": 6789,
    "type": "CSV",
    "importType": "BANK",
    "uploadedAt": "2024-01-01T00:00:00.000Z"
  }
]
```

### **GET** `/api/imports/:id`
Récupère le détail d'un import avec résumé parsé

**Headers :**
```
Authorization: Bearer <token>
```

**Réponse NOÉMIE :**
```json
{
  "id": "uuid___filename.xml",
  "name": "filename.xml",
  "size": 12345,
  "type": "XML",
  "importType": "NOEMIE",
  "uploadedAt": "2024-01-01T00:00:00.000Z",
  "status": "PARSED",
  "parsed_summary": {
    "total_operations": 45,
    "total_amount": 2500.50,
    "date_range": {
      "start": "2024-01-01",
      "end": "2024-01-31"
    },
    "insurance_provider": "CPAM",
    "status": "PROCESSED"
  }
}
```

**Réponse BANQUE :**
```json
{
  "id": "uuid___filename.csv",
  "name": "filename.csv",
  "size": 6789,
  "type": "CSV",
  "importType": "BANK",
  "uploadedAt": "2024-01-01T00:00:00.000Z",
  "status": "PARSED",
  "parsed_summary": {
    "total_transactions": 156,
    "total_inflow": 15000.00,
    "total_outflow": 8500.00,
    "date_range": {
      "start": "2024-01-01",
      "end": "2024-03-31"
    },
    "bank_name": "Banque Populaire",
    "account_type": "Compte Courant",
    "status": "PROCESSED"
  }
}
```

## Types d'Imports

### NOEMIE
- **Formats** : `.xml`, `.zip`
- **Source** : CPAM, Mutuelles
- **Résumé** : Opérations de remboursement

### BANK
- **Formats** : `.csv`, `.ofx`
- **Source** : Relevés bancaires
- **Résumé** : Transactions bancaires

## Statuts

- `PARSED` : Fichier traité avec succès
- `PENDING` : En cours de traitement
- `ERROR` : Erreur lors du traitement

## Utilisation Frontend

```typescript
// Liste tous les imports
const allImports = await getImports()

// Liste uniquement les imports NOÉMIE
const noemieImports = await getImports('NOEMIE')

// Liste uniquement les imports bancaires
const bankImports = await getImports('BANK')

// Détail d'un import
const detail = await getImportDetail('uuid___filename.xml')
```

## Avantages de l'API Unifiée

### ✅ **Cohérence**
- Même structure pour tous les types d'imports
- Endpoints standardisés

### ✅ **Flexibilité**
- Filtrage par type
- Récupération de détails enrichis

### ✅ **Extensibilité**
- Facile d'ajouter de nouveaux types
- Structure évolutive

### ✅ **Performance**
- Requêtes optimisées
- Données structurées

## Migration

Les anciens endpoints restent disponibles pour la compatibilité :
- `/api/imports/noemie` → `/api/imports?type=NOEMIE`
- `/api/imports/bank` → `/api/imports?type=BANK`
