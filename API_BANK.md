# API Bancaire - Documentation

## Endpoints

### **POST** `/api/imports/bank` (multipart)
Import d'un fichier bancaire (.csv/.ofx)

**Headers :**
```
Authorization: Bearer <token>
Content-Type: multipart/form-data
```

**Body :**
```
file: <fichier .csv ou .ofx>
```

**Réponse :**
```json
{
  "import_id": "uuid",
  "status": "ok",
  "file": {
    "id": "uuid___filename.csv",
    "name": "filename.csv",
    "size": 12345,
    "type": "CSV",
    "uploadedAt": "2024-01-01T00:00:00.000Z"
  }
}
```

### **GET** `/api/imports/bank`
Liste tous les fichiers bancaires importés

**Headers :**
```
Authorization: Bearer <token>
```

**Réponse :**
```json
[
  {
    "id": "uuid___filename.csv",
    "name": "filename.csv",
    "size": 12345,
    "type": "CSV",
    "uploadedAt": "2024-01-01T00:00:00.000Z"
  }
]
```

### **DELETE** `/api/imports/bank/:id`
Supprime un fichier bancaire

**Headers :**
```
Authorization: Bearer <token>
```

**Réponse :**
```json
{
  "success": true,
  "id": "uuid___filename.csv"
}
```

### **GET** `/api/imports/bank/:id/download`
Télécharge un fichier bancaire

**Headers :**
```
Authorization: Bearer <token>
```

**Réponse :** Fichier binaire

## Formats supportés

- **CSV** : Fichiers de relevés bancaires au format CSV
- **OFX** : Fichiers de relevés bancaires au format OFX (Open Financial Exchange)

## Sécurité

- ✅ Authentification requise (Bearer token)
- ✅ Validation des types de fichiers
- ✅ Sanitisation des noms de fichiers
- ✅ Stockage sécurisé avec UUID

## Utilisation Frontend

```typescript
// Upload d'un fichier
const uploadBank = async (file: File) => {
  const formData = new FormData()
  formData.append("file", file)
  
  const res = await fetch('/api/imports/bank', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData
  })
  
  return res.json()
}

// Liste des fichiers
const getBankImports = async () => {
  const res = await fetch('/api/imports/bank')
  return res.json()
}

// Suppression
const deleteBankImport = async (id: string) => {
  const res = await fetch(`/api/imports/bank/${id}`, {
    method: 'DELETE'
  })
  return res.json()
}
```

## Erreurs possibles

- `400` : Aucun fichier uploadé
- `400` : Type de fichier non supporté (seulement .csv/.ofx)
- `404` : Fichier introuvable
- `500` : Erreur serveur
