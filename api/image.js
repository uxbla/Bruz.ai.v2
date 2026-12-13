
const MODEL_ID = "gemini-3.1-flash-image";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Faqat POST so‘rovi mumkin." });
  }

  const key = process.env.GEMINI_KEY;
  if (!key) {
    return res.status(500).json({ error: "GEMINI_KEY sozlanmagan." });
  }

  try {
    const prompt = String(req.body?.prompt || "").trim();
    if (!prompt) {
      return res.status(400).json({ error: "Rasm tavsifini yozing." });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_ID}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            responseModalities: ["TEXT", "IMAGE"],
            imageConfig: { aspectRatio: "1:1" }
          }
        })
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "Rasm yaratish xatosi."
      });
    }

    const parts = data.candidates?.[0]?.content?.parts || [];
    const image = parts.find(part => part.inlineData?.data);
    const description = parts.filter(part => part.text).map(part => part.text).join("\n");

    if (!image) {
      return res.status(502).json({
        error: description || "Model rasm qaytarmadi. API modelingizda rasm yaratish yoqilmagan bo‘lishi mumkin."
      });
    }

    return res.status(200).json({
      image: `data:${image.inlineData.mimeType || "image/png"};base64,${image.inlineData.data}`,
      description
    });
  } catch (error) {
    return res.status(500).json({ error: error.message || "Server xatosi." });
  }
}
