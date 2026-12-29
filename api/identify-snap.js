export default async function handler(req, res) {
  // Quick browser health-check: visit https://thps-gym.vercel.app/api/identify-snap
  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
      keyPrefix: process.env.GEMINI_API_KEY ? process.env.GEMINI_API_KEY.slice(0, 6) + '...' : null,
      nodeVersion: process.version
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error('GEMINI_API_KEY is missing in process.env');
    return res.status(500).json({ error: 'GEMINI_API_KEY is not configured in Vercel Environment Variables.' });
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      body = JSON.parse(body);
    } else if (!body) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    }

    const { imageBase64, targetColor = '' } = body || {};
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      console.error('Missing imageBase64 in request body');
      return res.status(400).json({ error: 'Missing imageBase64 parameter.' });
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');

    const promptText = targetColor
      ? `Look at the main object in the center of this photo taken by a young child during a Colour Hunt game looking for "${targetColor}".
1. Identify the main everyday object and its primary colour (keep it very simple and toddler-friendly, e.g., "Red spoon", "Blue cup", "Yellow banana", "Green toy car").
2. Translate that colour + object phrase into natural Serbian (Ekavica dialect, Latin script / Latinica, NO Cyrillic) with correct Serbian grammatical gender agreement (e.g., "Crvena kašika", "Plava šolja", "Žuta banana", "Zeleni autić").
3. Set matchesTarget to true if the main object in the center—or a prominent object clearly visible in the center—is reasonably "${targetColor}" (be generous for a toddler!). Otherwise false.`
      : `Look at the main object in the center of this photo taken by a young child.
1. Identify the main everyday object and its primary colour (keep it very simple and toddler-friendly, e.g., "Red spoon", "Blue cup").
2. Translate that colour + object phrase into natural Serbian (Ekavica dialect, Latin script / Latinica, NO Cyrillic) with correct grammatical gender agreement (e.g., "Crvena kašika", "Plava šolja").
3. Set matchesTarget to true.`;

    const payload = {
      contents: [{
        parts: [
          { text: promptText },
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: cleanBase64
            }
          }
        ]
      }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            en: { type: 'STRING' },
            sr: { type: 'STRING' },
            colorEn: { type: 'STRING' },
            colorSr: { type: 'STRING' },
            objectEn: { type: 'STRING' },
            objectSr: { type: 'STRING' },
            matchesTarget: { type: 'BOOLEAN' }
          },
          required: ['en', 'sr', 'matchesTarget']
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
      console.error('Gemini API HTTP error:', geminiRes.status, errText);
      return res.status(geminiRes.status).json({ error: 'Gemini API error', details: errText.slice(0, 300) });
    }

    const json = await geminiRes.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      console.error('Empty Gemini response:', JSON.stringify(json));
      return res.status(502).json({ error: 'Empty response from Gemini.' });
    }

    const parsed = JSON.parse(rawText);
    return res.status(200).json(parsed);
  } catch (err) {
    console.error('identify-snap handler error:', err);
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
}
