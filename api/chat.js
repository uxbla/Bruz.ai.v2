
const MODEL = "gemini-3.5-flash-lite";

const SYSTEM_PROMPT = `
Sen BRUZ AI yordamchisisan.
Foydalanuvchiga o'zbek tilida javob ber.
Javoblaring aniq, tushunarli va foydali bo'lsin.
Kod so'ralsa, to'liq va tartibli kod yoz.
`;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Faqat POST so'rovi qabul qilinadi."
    });
  }

  const apiKey = process.env.GEMINI_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "GEMINI_KEY sozlanmagan. Vercel Environment Variables ni tekshiring."
    });
  }

  try {
    const { messages } = req.body || {};

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Xabarlar topilmadi."
      });
    }

    const contents = messages
      .filter(message =>
        message &&
        ["user", "assistant"].includes(message.role) &&
        typeof message.content === "string"
      )
      .slice(-20)
      .map(message => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.content.trim().slice(0, 12000) }]
      }))
      .filter(message => message.parts[0].text.length > 0);

    if (!contents.length) {
      return res.status(400).json({
        error: "Yaroqli xabar topilmadi."
      });
    }

    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:streamGenerateContent?alt=sse&key=${apiKey}`;

    let response;

    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: SYSTEM_PROMPT }]
          },
          contents,
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 4096
          }
        }),
        signal: AbortSignal.timeout(60000)
      });
    } catch (error) {
      console.error("GEMINI CONNECTION ERROR:", error);
      return res.status(502).json({
        error: "Gemini serveriga ulanib bo'lmadi. Internet yoki server sozlamasini tekshiring."
      });
    }

    if (!response.ok) {
      const errorDetails = await response.text();
      let message = "Noma'lum Gemini xatosi.";

      try {
        const parsed = JSON.parse(errorDetails);
        message = parsed.error?.message || message;
      } catch {
        message = errorDetails.slice(0, 500) || message;
      }

      console.error("GEMINI API ERROR:", response.status, message);

      return res.status(502).json({
        error: `Gemini API xatosi (${response.status}): ${message}`
      });
    }

    if (!response.body) {
      return res.status(502).json({
        error: "Gemini javobi bo'sh qaytdi."
      });
    }

    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("X-Content-Type-Options", "nosniff");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    function sendSseLine(line) {
      if (!line.startsWith("data:")) return;

      const data = line.slice(5).trim();
      if (!data || data === "[DONE]") return;

      try {
        const chunk = JSON.parse(data);
        const text = chunk.candidates?.[0]?.content?.parts
          ?.map(part => part.text || "")
          .join("");

        if (text) res.write(text);
      } catch (error) {
        console.error("GEMINI STREAM PARSE ERROR:", error);
      }
    }

    try {
      while (true) {
        const { value, done } = await reader.read();

        buffer += decoder.decode(value, { stream: !done });

        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          sendSseLine(line);
        }

        if (done) break;
      }

      if (buffer.trim()) {
        sendSseLine(buffer);
      }

      return res.end();
    } catch (error) {
      console.error("GEMINI STREAM ERROR:", error);

      if (!res.headersSent) {
        return res.status(502).json({
          error: "Gemini javobini olishda xatolik yuz berdi."
        });
      }

      return res.end();
    } finally {
      reader.releaseLock();
    }
  } catch (error) {
    console.error("BRUZ AI SERVER ERROR:", error);

    if (!res.headersSent) {
      return res.status(500).json({
        error: "Serverda kutilmagan xatolik yuz berdi."
      });
    }

    return res.end();
  }
}
