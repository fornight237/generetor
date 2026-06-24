require('dotenv').config();
const express = require('express');
const multer = require('multer');
const cors = require('cors');
const fs = require('fs');
const { GoogleGenAI } = require('@google/genai');

const app = express();
app.use(cors());
app.use(express.json());

// Configuration de Multer pour gérer les fichiers audio/images
const upload = multer({ dest: 'uploads/' });

// Initialisation de l'API Google Gemini
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// Fonction utilitaire pour convertir un fichier local en format compatible Gemini
function fileToGenerativePart(path, mimeType) {
  return {
    inlineData: {
      data: Buffer.from(fs.readFileSync(path)).toString("base64"),
      mimeType
    },
  };
}

/**
 * 🩺 ROUTE DE SÉCURITÉ / TEST
 */
app.get('/api/health', (req, res) => {
  res.json({ status: "ok", message: "Backend ICT202 G2 opérationnel avec Gemini !" });
});

/**
 * 📝 CORE 1: Context Reader (Analyse de texte)
 */
app.post('/api/context-reader', async (req, res) => {
  const { text } = req.body;
  if (!text) return res.status(400).json({ error: 'Texte manquant.' });

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        {
          role: 'user',
          parts: [{
            text: `Tu es un générateur de mèmes. Analyse cette situation ou discussion : "${text}". 
            Génère une punchline courte (Top Text / Bottom Text) et décris l'image de fond idéale.
            Tu DOIS répondre EXCLUSIVEMENT sous la forme d'un objet JSON valide, sans markdown, sans texte autour.
            Format JSON exigé : {"topText": "...", "bottomText": "...", "imagePrompt": "..."}.
            Bonus : Adapte l'humour au contexte culturel africain/camerounais (argot local comme 'le ndem', 'ma copine', 'on dit quoi') si pertinent.`
          }]
        }
      ]
    });

    // Nettoyage de la réponse au cas où Gemini ajoute des balises ```json
    let cleanJson = response.text.replace(/```json/g, '').replace(/```/g, '').trim();
    res.json(JSON.parse(cleanJson));

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 🎙️ CORE 2: Voice-to-Meme (Analyse Audio Directe)
 * Note : Gemini 2.5 Flash est nativement multimodal et comprend directement l'audio !
 */
app.post('/api/voice-to-meme', upload.single('audio'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Fichier audio manquant.' });

  try {
    // Détection automatique ou forçage du mimeType (React Native CLI envoie souvent du m4a/audio)
    const audioPart = fileToGenerativePart(req.file.path, "audio/wav"); 

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        audioPart,
        {
          text: `Écoute cet enregistrement audio. 
          1. Transcris fidèlement ce qui est dit.
          2. Crée un concept de mème humoristique basé dessus.
          Réponds EXCLUSIVEMENT au format JSON strict : {"transcription": "...", "meme": {"topText": "...", "bottomText": "..."}}.
          Pas de markdown, pas de texte explicatif avant ou après.`
        }
      ]
    });

    // Suppression du fichier temporaire du serveur
    fs.unlinkSync(req.file.path);

    let cleanJson = response.text.replace(/```json/g, '').replace(/```/g, '').trim();
    res.json(JSON.parse(cleanJson));

  } catch (error) {
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    res.status(500).json({ error: error.message });
  }
});

/**
 * 🎨 BONUS: Génération d'image par IA (Gemini "Nano Banana")
 */
app.post('/api/generate-image', async (req, res) => {
  const { prompt } = req.body;
  if (!prompt) return res.status(400).json({ error: 'Prompt manquant.' });

  try {
    const fullPrompt = `Crée une image de fond pour un meme humoristique (style photo réaliste ou illustration), sur le thème suivant : "${prompt}". Pas de texte écrit dans l'image, juste le visuel.`;
    const seed = Math.floor(Math.random() * 1000000);
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(fullPrompt)}?width=1024&height=1024&seed=${seed}&nologo=true`;

    const response = await fetch(url);
    if (!response.ok) throw new Error(`Pollinations a renvoyé ${response.status}`);

    const arrayBuffer = await response.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString('base64');

    res.json({ image: `data:image/png;base64,${base64}` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Serveur Gemini démarré sur http://localhost:${PORT}`));