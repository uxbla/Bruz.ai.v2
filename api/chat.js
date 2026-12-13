export const config = { runtime: "nodejs" };

const DEFAULT_MODEL = "gemini-3.5-flash-lite";

const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "text/plain",
  "video/mp4",
  "video/webm",
  "video/quicktime"
];

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Faqat POST so‘rovi mumkin."
    });
  }

  const apiKey = process.env.GEMINI_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "GEMINI_KEY sozlanmagan."
    });
  }

  try {
    const {
      messages = [],
      persona = "",
      responseStyle = "balanced",
      replyLanguage = "auto",
      memory = "",
      model = DEFAULT_MODEL,
      temperature = 0.8
    } = req.body || {};

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Xabar topilmadi."
      });
    }

    const selectedModel =
      /^[a-zA-Z0-9.-]+$/.test(model) ? model : DEFAULT_MODEL;

    const styles = {
      short: "Qisqa va lo‘nda javob ber.",
      balanced: "Aniq va tushunarli javob ber.",
      detailed: "Batafsil, misollar bilan tushuntir."
    };

    const systemInstruction = [
      "Sen BRUZ AI yordamchisisan.",
      "Foydalanuvchiga doimo hurmat bilan javob ber.",
      "Mavjud bo‘lmagan imkoniyatni bor deb ko‘rsatma.",
      "Kod yozganda to‘liq va ishlatishga tayyor kod ber.",
      "Yuborilgan rasmlarni tahlil qil.",
      "Javob tili: " + String(replyLanguage).slice(0, 30),
      styles[responseStyle] || styles.balanced,
      "Tanlangan xarakter: " + String(persona).slice(0, 500),
      memory ? "Xotira: " + String(memory).slice(0, 5000) : ""
    ].filter(Boolean).join("\n");

    const contents = messages.slice(-20).map(message => {
      const parts = [];

      if (message.content) {
        parts.push({
          text: String(message.content).slice(0, 30000)
        });
      }

      if (Array.isArray(message.attachments)) {
        for (const file of message.attachments.slice(0, 5)) {
          if (!file.data || !file.mimeType) continue;
          if (!ALLOWED_TYPES.includes(file.mimeType)) continue;

          const base64 = String(file.data).replace(
            /^data:[^;]+;base64,/,
            ""
          );

          if (!/^[A-Za-z0-9+/=\s]+$/.test(base64)) continue;

          parts.push({
            inlineData: {
              mimeType: file.mimeType,
              data: base64.replace(/\s/g, "")
            }
          });
        }
      }

      return {
        role: message.role === "assistant" ? "model" : "user",
        parts: parts.length ? parts : [{ text: " " }]
      };
    });

    const safeTemperature = Math.max(
      0,
      Math.min(1, Number(temperature) || 0.8)
    );

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }]
          },
          contents,
          generationConfig: {
            temperature: safeTemperature,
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
      return res.status(502).json({
        error: "Gemini javob qaytarmadi."
      });
    }

    return res.status(200).json({ reply });

  } catch (error) {
    return res.status(500).json({
      error: error.message || "Serverda xatolik."
    });
  }
}
