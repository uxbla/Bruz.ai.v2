
export const config = { runtime: "nodejs" };

const MODEL = "gemini-3.5-flash-lite";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Faqat POST so‘rovi mumkin." });
  }

  const apiKey = process.env.GEMINI_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "GEMINI_KEY sozlanmagan." });
  }

  try {
    const { messages = [], persona = "", responseStyle = "balanced", memory = "" } = req.body || {};

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "Xabar topilmadi." });
    }

    const contents = messages.slice(-20).map((message) => {
      const parts = [{ text: String(message.content || "") }];

      if (Array.isArray(message.attachments)) {
        for (const file of message.attachments) {
          if (!file.data || !file.mimeType) continue;
          if (!/^(image\/(jpeg|png|webp)|application\/pdf|text\/plain)$/.test(file.mimeType)) {
            continue;
          }
          parts.push({
            inlineData: {
              mimeType: file.mimeType,
              data: file.data
            }
          });
        }
      }

      return {
        role: message.role === "assistant" ? "model" : "user",
        parts
      };
    });

    const style = {
      short: "Qisqa va lo‘nda javob ber.",
      balanced: "Aniq, tushunarli va kerakli darajada batafsil javob ber.",
      detailed: "Mavzuni batafsil, misollar bilan tushuntir."
    }[responseStyle] || "Aniq va tushunarli javob ber.";

    const systemInstruction = [
      "Sen BRUZ AI yordamchisisan.",
      "Foydalanuvchining tilida javob ber.",
      "Hech qachon mavjud bo‘lmagan imkoniyatni bor deb ko‘rsatma.",
      "Kod yozganda to‘liq va ishlatishga tayyor kod ber.",
      "Rasm yuborilsa, uni tahlil qilishga harakat qil.",
      "Javob uslubi: " + style,
      "Tanlangan xarakter: " + String(persona).slice(0, 500),
      memory ? "Foydalanuvchi xotirasi: " + String(memory).slice(0, 5000) : ""
    ].filter(Boolean).join("\n");

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }]
          },
          contents,
          generationConfig: {
            temperature: 0.8,
            maxOutputTokens: 8192
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "Gemini API xatosi."
      });
    }

    const reply = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!reply) {
      return res.status(502).json({ error: "Gemini javob qaytarmadi." });
    }

    return res.status(200).json({ reply });

  } catch (error) {
    return res.status(500).json({
      error: error.message || "Serverda xatolik."
    });
  }
}
