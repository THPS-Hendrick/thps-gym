export default async function handler(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
      nodeVersion: process.version
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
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

    const {
      title = 'Our Special Adventure',
      level = 'age3',
      genre = 'rhyming',
      images = []
    } = body || {};

    if (!Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: 'Please add at least one photo.' });
    }

    const levelGuide = level === 'age3'
      ? 'Age 3 comprehension level: very short, simple, joyful sentences (1 to 2 short sentences per page, ~10-20 words per page), concrete everyday words, easy for a 3-year-old to follow.'
      : 'Age 4 comprehension level: warm, engaging picture-book sentences (2 to 3 sentences per page, ~20-35 words per page), playful descriptive words, gentle curiosity and excitement.';

    const genreMap = {
      rhyming: 'Dr. Seuss-style bouncy rhyming book! Every page MUST have a fun, rhythmic, playful rhyme (AABB or ABCB) that sounds delightful when read aloud.',
      story: 'Classic warm children\'s storybook narrative with a clear beginning, middle, and happy ending that connects all the photos into one cohesive story.',
      bedtime: 'Gentle, soothing, cozy bedtime lullaby story that winds down softly toward sleepy time by the final page.',
      silly: 'Laugh-out-loud silly adventure story with playful sound effects, giggles, and funny observations about what is in the photos.'
    };
    const genreGuide = genreMap[genre] || genreMap.story;

    const promptText = `You are a beloved children's picture-book author writing a personalized bilingual English & Serbian (Ekavica) picture book for two young sisters.

Book Title: "${title}"
Number of Photo Pages: ${images.length}
Reading Level: ${levelGuide}
Genre / Style: ${genreGuide}

Instructions:
1. Look carefully at EVERY photo provided in exact order (Photo 1 through Photo ${images.length}).
2. Write ONE cohesive, connected story across all ${images.length} pages where each page's text directly describes and weaves in what is actually visible in that specific photo!
3. For every page, provide:
   - "pageNumber" (1 to ${images.length})
   - "textEn": the English page text
   - "textSr": a natural, warm Serbian translation in Ekavica dialect using Latin script (Latinica, NO Cyrillic). If the genre is rhyming, try to keep the Serbian rhythmic and playful too!
4. Also provide "titleSr": the natural Serbian (Ekavica, Latinica) translation of the book title "${title}".
5. Return EXACTLY ${images.length} pages in the "pages" array.`;

    const parts = [{ text: promptText }];
    images.forEach((imgDataUrl, idx) => {
      const cleanBase64 = String(imgDataUrl).replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
      parts.push({ text: `Photo ${idx + 1}:` });
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: cleanBase64
        }
      });
    });

    const payload = {
      contents: [{ parts }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            titleEn: { type: 'STRING' },
            titleSr: { type: 'STRING' },
            pages: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  pageNumber: { type: 'INTEGER' },
                  textEn: { type: 'STRING' },
                  textSr: { type: 'STRING' }
                },
                required: ['pageNumber', 'textEn', 'textSr']
              }
            }
          },
          required: ['titleEn', 'titleSr', 'pages']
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
      console.error('Gemini API error:', geminiRes.status, errText);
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
    console.error('generate-book error:', err);
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
}
