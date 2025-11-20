const fs = require('fs');
const path = require('path');

// Créer un fichier de test
const testFile = path.join(__dirname, 'test-file.xml');
fs.writeFileSync(testFile, '<test>Hello World</test>');

// Test de l'upload
const FormData = require('form-data');

async function testUpload() {
  try {
    const form = new FormData();
    form.append('files', fs.createReadStream(testFile));

    const response = await fetch('http://localhost:3000/api/imports/noemie', {
      method: 'POST',
      headers: {
        ...form.getHeaders(),
        'Authorization': 'Bearer test-token'
      },
      body: form
    });

    const result = await response.json();
    console.log('Réponse:', result);
    
    if (response.ok) {
      console.log('✅ Upload réussi!');
    } else {
      console.log('❌ Erreur:', result);
    }
  } catch (error) {
    console.error('❌ Erreur de connexion:', error.message);
  } finally {
    // Nettoyer le fichier de test
    if (fs.existsSync(testFile)) {
      fs.unlinkSync(testFile);
    }
  }
}

// Attendre que le serveur démarre
setTimeout(testUpload, 2000);
