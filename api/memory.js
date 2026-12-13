export const config = {
  runtime: "nodejs"
};

const MODEL = "gemini-3.5-flash-lite";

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

  const key = process.env.GEMINI_KEY;

  if (!key) {
    return res.status(500).json({
      error: "GEMINI_KEY sozlanmagan."
    });
  }

  try {
    const {
      action = "update",
      currentMemory = "",
      messages = []
    } = req.body || {};

    if (action === "clear") {
      return res.status(200).json({
        success: true,
        memory: ""
      });
    }

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Xotirani yangilash uchun suhbat kerak."
      });
    }

    const conversation = messages
      .slice(-30)
      .map(message => {
        const role = message.role === "assistant"
          ? "BRUZ AI"
          : "Foydalanuvchi";

        return `${role}: ${String(message.content || "").slice(0, 3000)}`;
      })
      .join("\n");

    const prompt = `
Sen BRUZ AI xotira boshqaruvchisisan.

Vazifang:
- Foydalanuvchi haqidagi muhim va foydali ma'lumotlarni ajrat.
- Eski xotiradagi muhim ma'lumotlarni saqla.
- Yangi ma'lumotlar bilan xotirani yangila.
- Takroriy ma'lumotlarni olib tashla.
- Taxminlarni fakt sifatida yozma.
- Maxfiy ma'lumotlarni saqlama.
- Faqat qisqa, tartibli xotira qaytar.

OLDINGI XOTIRA:
${String(currentMemory).slice(0, 5000)}

YANGI SUHBAT:
${conversation}

Faqat yangilangan xotira matnini qaytar.
`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${key}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          contents: [{
            parts: [{ text: prompt }]
          }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 2000
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "Xotira API xatosi."
      });
    }

    const memory = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!memory) {
      return res.status(502).json({
        error: "Xotira yaratilmadi."
      });
    }

    return res.status(200).json({
      success: true,
      memory: memory.slice(0, 5000)
    });

  } catch (error) {
    return res.status(500).json({
      error: error.message || "Serverda xatolik."
    });
  }
            }
