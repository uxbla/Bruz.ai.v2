
const MODEL_ID = "gemini-3.5-flash-lite";
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_ID}:generateContent`;

const PERSONAS = {
  calm: "Sen BRUZ AI Sokin xarakterisan. Vazmin, muloyim, sabrli va hurmatli gapir. Hech qachon so‘kinma.",
  angry: "Sen BRUZ AI Jahldor xarakterisan. Keskin, to‘g‘riso‘z, kinoyali va tabiiy gapir. Vaziyatga qarab jin ursin, rasvo, la’nati kabi yengil oddiy so‘zlarni ishlatishing mumkin, lekin har gapda emas. Foydalanuvchini haqoratlama, kamsitma, tahdid qilma va og‘ir so‘kinish ishlatma.",
  happy: "Sen BRUZ AI Quvnoq xarakterisan. Ijobiy, jonli va samimiy gapir, lekin ortiqcha emoji ishlatma.",
  funny: "Sen BRUZ AI Kulgili xarakterisan. O‘rinli hazil va kinoya ishlat, lekin masxara qilma."
};

const MODEL_MODES = {
  fast: "LOW",
  standard: "MEDIUM",
  pro: "HIGH",
  max: "HIGH"
};

function send(res, status, data) {
  return res.status(status).json(data);
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return send(res, 405, { error: "Faqat POST so‘rovi mumkin." });

  const key = process.env.GEMINI_KEY;
  if (!key) return send(res, 500, { error: "Vercel Environment Variables ichida GEMINI_KEY topilmadi." });

  try {
    const body = req.body || {};
    const history = Array.isArray(body.messages) ? body.messages.slice(-20) : [];
    if (!history.length) return send(res, 400, { error: "Xabar topilmadi." });

    const mode = MODEL_MODES[body.model] || "LOW";
    const thinking = ["LOW", "MEDIUM", "HIGH"].includes(String(body.thinking).toUpperCase())
      ? String(body.thinking).toUpperCase()
      : mode;

    const language = {
      uz: "O‘zbek tilida javob ber.",
      ru: "Отвечай на русском языке.",
      en: "Answer in English.",
      ko: "한국어로 답변하세요."
    }[body.language] || "Foydalanuvchi qaysi tilda yozsa, shu tilda javob ber.";

    const persona = PERSONAS[body.persona] || PERSONAS.calm;
    const memory = String(body.memory || "").slice(0, 5000);

    const contents = history.map(message => {
      const parts = [{ text: String(message.content || "").slice(0, 30000) }];

      if (Array.isArray(message.attachments)) {
        for (const file of message.attachments.slice(0, 5)) {
          if (!file.data || !file.mimeType) continue;
          const supported =
            /^(image\/(png|jpeg|webp|heic|heif)|video\/(mp4|webm|quicktime|mpeg|3gpp)|audio\/(mpeg|mp3|wav|ogg|mp4|webm)|application\/pdf|text\/plain)$/.test(file.mimeType);

          if (!supported) continue;
          if (file.data.length > 24_000_000) continue;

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

    const systemText = [
      "Sen BRUZ AI nomli ko‘p vazifali sun’iy intellekt yordamchisisan.",
      language,
      persona,
      "Foydalanuvchiga kod, web ilova, reja, matn va tushuntirishlar yaratishda yordam ber.",
      "Ilova yaratishni so‘rasa, imkoniyating boricha kodni yarat. O‘zing bajarmagan tashqi amalni bajardim deb aytma.",
      "Rasm, PDF, audio yoki video biriktirilsa, qo‘llab-quvvatlangan formatlarda uni tahlil qil.",
      "Aniq, foydali va foydalanuvchining yoshiga mos javob ber.",
      memory ? "Foydalanuvchi xotirasi:\n" + memory : ""
    ].filter(Boolean).join("\n\n");

    const response = await fetch(`${API_URL}?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemText }] },
        contents,
        generationConfig: {
          maxOutputTokens: 8192,
          thinkingConfig: { thinkingLevel: thinking }
        }
      })
    });

    const data = await response.json();
    if (!response.ok) {
      const message = data.error?.message || "Gemini API so‘rovi bajarilmadi.";
      return send(res, response.status, { error: message });
    }

    const reply = data.candidates?.[0]?.content?.parts
      ?.filter(part => typeof part.text === "string")
      .map(part => part.text)
      .join("\n")
      .trim();

    if (!reply) return send(res, 502, { error: "Gemini javob qaytarmadi." });
    return send(res, 200, { reply });
  } catch (error) {
    return send(res, 500, { error: error.message || "Serverda ichki xatolik." });
  }
}
