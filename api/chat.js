
const MODEL = "gemini-2.5-flash";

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
      error: "GEMINI_KEY sozlanmagan."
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
        parts: [{ text: message.content.slice(0, 12000) }]
      }));

    if (!contents.length) {
      return res.status(400).json({
        error: "Yaroqli xabar topilmadi."
      });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:streamGenerateContent?alt=sse&key=${apiKey}`,
      {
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
        })
      }
    );

    if (!response.ok) {
      if (response.status === 429) {
        return res.status(429).json({
          error: "Gemini so'rov limiti tugadi."
        });
      }

      return res.status(502).json({
        error: "Gemini API bilan bog'lanishda xatolik."
      });
    }

    if (!response.body) {
      return res.status(502).json({
        error: "Gemini javobi bo'sh."
      });
    }

    res.setHeader(
      "Content-Type",
      "text/plain; charset=utf-8"
    );
    res.setHeader(
      "Cache-Control",
      "no-cache, no-transform"
    );
    res.setHeader(
      "X-Content-Type-Options",
      "nosniff"
    );

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();

      buffer += decoder.decode(value, {
        stream: !done
      });

      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.startsWith("data:")) continue;

        const data = line.slice(5).trim();

        if (!data || data === "[DONE]") continue;

        try {
          const chunk = JSON.parse(data);
          const text = chunk.candidates?.[0]?.content?.parts
            ?.map(part => part.text || "")
            .join("");

          if (text) res.write(text);
        } catch {
          // Noto'g'ri SSE bo'lagi o'tkazib yuboriladi.
        }
      }

      if (done) break;
    }

    if (buffer.startsWith("data:")) {
      try {
        const chunk = JSON.parse(buffer.slice(5).trim());
        const text = chunk.candidates?.[0]?.content?.parts
          ?.map(part => part.text || "")
          .join("");

        if (text) res.write(text);
      } catch {
        // Yakuniy SSE bo'lagi o'tkazib yuboriladi.
      }
    }

    return res.end();

  } catch (error) {
    console.error("BRUZ AI API error:", error);

    if (!res.headersSent) {
      return res.status(500).json({
        error: "Serverda kutilmagan xatolik yuz berdi."
      });
    }

    return res.end();
  }
}
