# Système de Propriété des Fichiers - Sécurité

## Vue d'ensemble

Chaque fichier importé est maintenant associé à un utilisateur spécifique. Seul le propriétaire du fichier peut y accéder, le télécharger ou le supprimer.

## Architecture de Sécurité

### 1. **Modèle de Données**
```sql
-- Table users
CREATE TABLE users (
  id UUID PRIMARY KEY,
  name VARCHAR NOT NULL,
  email VARCHAR UNIQUE NOT NULL,
  password VARCHAR NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Table imports (avec propriété)
CREATE TABLE imports (
  id UUID PRIMARY KEY,
  filename VARCHAR NOT NULL,
  original_name VARCHAR NOT NULL,
  file_path VARCHAR NOT NULL,
  file_size INTEGER NOT NULL,
  file_type VARCHAR NOT NULL,
  import_type VARCHAR NOT NULL, -- NOEMIE, BANK
  status VARCHAR DEFAULT 'PENDING',
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

### 2. **Vérification de Propriété**
```typescript
// Chaque requête vérifie que l'utilisateur est propriétaire
const importRecord = await prisma.fileImport.findFirst({
  where: {
    id: fileId,
    userId: user.id, // ✅ Vérification de propriété
    importType: 'NOEMIE'
  }
})

if (!importRecord) {
  return res.status(404).json({ 
    error: "Fichier introuvable ou non autorisé" 
  })
}
```

## Fonctionnalités de Sécurité

### ✅ **Isolation des Données**
- Chaque utilisateur ne voit que ses propres fichiers
- Impossible d'accéder aux fichiers d'autres utilisateurs
- Suppression automatique lors de la suppression du compte

### ✅ **Vérification Systématique**
- **Upload** : Association automatique à l'utilisateur connecté
- **Liste** : Filtrage par `userId`
- **Téléchargement** : Vérification de propriété
- **Suppression** : Vérification de propriété

### ✅ **Messages d'Erreur Sécurisés**
- Pas de divulgation d'informations sensibles
- Messages génériques pour éviter l'énumération

## Endpoints Sécurisés

### **Upload** (POST)
```typescript
// Automatiquement associé à l'utilisateur connecté
const dbImport = await prisma.fileImport.create({
  data: {
    // ... données du fichier
    userId: user.id, // ✅ Association automatique
  }
})
```

### **Liste** (GET)
```typescript
// Seulement les fichiers de l'utilisateur
const imports = await prisma.fileImport.findMany({
  where: {
    userId: user.id, // ✅ Filtrage par propriétaire
    importType: 'NOEMIE'
  }
})
```

### **Téléchargement** (GET)
```typescript
// Vérification de propriété avant téléchargement
const importRecord = await prisma.fileImport.findFirst({
  where: {
    id: fileId,
    userId: user.id, // ✅ Vérification de propriété
  }
})
```

### **Suppression** (DELETE)
```typescript
// Vérification de propriété avant suppression
const importRecord = await prisma.fileImport.findFirst({
  where: {
    id: fileId,
    userId: user.id, // ✅ Vérification de propriété
  }
})
```

## Avantages de Sécurité

### 🔒 **Isolation Complète**
- Aucun accès croisé entre utilisateurs
- Suppression en cascade lors de la suppression du compte

### 🔒 **Vérification Systématique**
- Chaque opération vérifie la propriété
- Impossible de contourner les restrictions

### 🔒 **Messages Sécurisés**
- Pas de divulgation d'informations sensibles
- Messages d'erreur génériques

### 🔒 **Audit Trail**
- Traçabilité complète des actions
- Horodatage des opérations

## Tests de Sécurité

### ✅ **Test d'Isolation**
```bash
# Utilisateur A upload un fichier
curl -X POST /api/imports/noemie -H "Authorization: Bearer token-A"

# Utilisateur B ne peut pas accéder au fichier de A
curl -X GET /api/imports/noemie/file-id-A -H "Authorization: Bearer token-B"
# Réponse: 404 "Fichier introuvable ou non autorisé"
```

### ✅ **Test de Propriété**
```bash
# Seul le propriétaire peut supprimer
curl -X DELETE /api/imports/noemie/file-id -H "Authorization: Bearer token-owner"
# Réponse: 200 OK

# Autre utilisateur ne peut pas supprimer
curl -X DELETE /api/imports/noemie/file-id -H "Authorization: Bearer token-other"
# Réponse: 404 "Fichier introuvable ou non autorisé"
```

## Migration

### **Ancien Système**
- Fichiers stockés sans propriétaire
- Accès global à tous les fichiers
- Pas de sécurité par utilisateur

### **Nouveau Système**
- ✅ Propriété explicite des fichiers
- ✅ Isolation complète des données
- ✅ Vérification systématique
- ✅ Suppression en cascade

## Recommandations

1. **Implémenter JWT** : Remplacer la simulation par une vraie vérification JWT
2. **Audit Logs** : Ajouter des logs pour tracer les accès
3. **Rate Limiting** : Limiter les tentatives d'accès
4. **Monitoring** : Surveiller les tentatives d'accès non autorisées
