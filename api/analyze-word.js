export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY is not configured in Vercel Environment Variables.' });
  }

  try {
    const { word, sentence = '', sourceLang = 'sr' } = req.body || {};
    if (!word || typeof word !== 'string') {
      return res.status(400).json({ error: 'Missing word parameter.' });
    }

    const direction = sourceLang === 'sr'
      ? `The user clicked the Serbian (Ekavica, Latin script) word "${word}" in the sentence: "${sentence}". Translate it to English in context, and provide Serbian grammar details.`
      : `The user clicked the English word "${word}" in the sentence: "${sentence}". Translate it to the best contextual Serbian (Ekavica, Latin script) equivalent, and provide Serbian grammar details for that Serbian word.`;

    const systemPrompt = `You are an expert Serbian (Ekavica) and English language teacher helping a parent and young children learn Serbian through a storybook game.
Always write Serbian in standard Latin script (Latinica, no Cyrillic) using Ekavica dialect (e.g., mleko, dete, reka, zvezda, lepo).
Provide the Serbian word (sr), English translation (en), dictionary base form (lemma), part of speech (pos), short helpful learner notes, and 2 short child-friendly Serbian example sentences with English translations.
If the Serbian word is a Verb: include "aspect" and a complete "conjugation" object with present, past, future (persons: ja, ti, on/ona, mi, vi, oni) and imperative (persons: ti, mi, vi).
If the Serbian word is a Noun, Adjective, or Pronoun: include "gender" and a 7-case "declension" array (Nominativ, Genitiv, Dativ, Akuzativ, Vokativ, Instrumental, Lokativ) with singular (sg) and plural (pl).`;

    const payload = {
      contents: [{ parts: [{ text: direction }] }],
      systemInstruction: { parts: [{ text: systemPrompt }] },
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            sr: { type: 'STRING' },
            en: { type: 'STRING' },
            lemma: { type: 'STRING' },
            pos: { type: 'STRING' },
            gender: { type: 'STRING' },
            aspect: { type: 'STRING' },
            notes: { type: 'STRING' },
            declension: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  caseName: { type: 'STRING' },
                  sg: { type: 'STRING' },
                  pl: { type: 'STRING' }
                }
              }
            },
            conjugation: {
              type: 'OBJECT',
              properties: {
                present: { type: 'ARRAY', items: { type: 'OBJECT', properties: { person: { type: 'STRING' }, form: { type: 'STRING' } } } },
                past: { type: 'ARRAY', items: { type: 'OBJECT', properties: { person: { type: 'STRING' }, form: { type: 'STRING' } } } },
                future: { type: 'ARRAY', items: { type: 'OBJECT', properties: { person: { type: 'STRING' }, form: { type: 'STRING' } } } },
                imperative: { type: 'ARRAY', items: { type: 'OBJECT', properties: { person: { type: 'STRING' }, form: { type: 'STRING' } } } }
              }
            },
            examples: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  sr: { type: 'STRING' },
                  en: { type: 'STRING' }
                }
              }
            }
          },
          required: ['sr', 'en', 'lemma', 'pos', 'examples']
        }
      }
    };

    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;
    const geminiRes = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return res.status(geminiRes.status).json({ error: 'Gemini API error', details: errText.slice(0, 300) });
    }

    const json = await geminiRes.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return res.status(502).json({ error: 'Empty response from Gemini.' });
    }

    const parsed = JSON.parse(rawText);
    return res.status(200).json(parsed);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
}
