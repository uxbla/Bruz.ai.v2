const MODEL = "gemini-3.5-flash-lite";
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Faqat POST so‘rovi qabul qilinadi." });
  }

  const apiKey = process.env.GEMINI_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "GEMINI_KEY sozlanmagan. Vercel Environment Variables bo‘limini tekshiring."
    });
  }

  try {
    const messages = req.body?.messages;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "Xabarlar topilmadi." });
    }

    const contents = messages
      .filter(item =>
        item &&
        ["user", "assistant"].includes(item.role) &&
        typeof item.content === "string" &&
        item.content.trim()
      )
      .slice(-30)
      .map(item => ({
        role: item.role === "assistant" ? "model" : "user",
        parts: [{ text: item.content.slice(0, 20000) }]
      }));

    if (!contents.length || contents[contents.length - 1].role !== "user") {
      return res.status(400).json({
        error: "Oxirgi xabar foydalanuvchidan bo‘lishi kerak."
      });
    }

    const requestBody = {
      systemInstruction: {
        parts: [{
          text: [
            "Sen BRUZ AI nomli foydali, aniq va professional sun’iy intellektsan.",
            "Foydalanuvchi qaysi tilda yozsa, shu tilda javob ber.",
            "Foydalanuvchi boshqa tilga o‘tsa, javob tilini ham avtomatik almashtir.",
            "Tilni foydalanuvchidan qayta so‘rama.",
            "Javoblarni tushunarli va tartibli yoz.",
            "Kod so‘ralganda to‘liq va ishlaydigan kod berishga harakat qil.",
            "Bilmagan narsangni to‘qib chiqarmagin."
          ].join(" ")
        }]
      },
      contents,
      generationConfig: {
        temperature: 0.7,
        topP: 0.9,
        maxOutputTokens: 8192
      }
    };

    const response = await fetch(`${API_URL}?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody)
    });

    const result = await response.json();

    if (!response.ok) {
      const message =
        result?.error?.message || "Gemini API bilan bog‘lanishda xatolik.";
      return res.status(response.status).json({ error: message });
    }

    const reply = result?.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!reply) {
      return res.status(502).json({
        error: "Gemini bo‘sh javob qaytardi. Qayta urinib ko‘ring."
      });
    }

    return res.status(200).json({ reply });

  } catch (error) {
    console.error("BRUZ AI API error:", error);

    return res.status(500).json({
      error: "Serverda xatolik yuz berdi."
    });
  }
}
