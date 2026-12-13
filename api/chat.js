
const MODEL = "gemini-3.5-flash-lite";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Faqat POST so'rovi qabul qilinadi." });
  }

  const apiKey = process.env.GEMINI_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "GEMINI_KEY sozlanmagan." });
  }

  try {
    const messages = req.body?.messages;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "Xabarlar topilmadi." });
    }

    const contents = messages
      .filter((message) =>
        message &&
        ["user", "assistant", "model"].includes(message.role) &&
        typeof message.content === "string" &&
        message.content.trim()
      )
      .map((message) => ({
        role: message.role === "assistant" ? "model" : message.role,
        parts: [{ text: message.content }]
      }));

    if (!contents.length) {
      return res.status(400).json({ error: "Yuboriladigan matn yo'q." });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: "Sen BRUZ AI yordamchisisan. Foydalanuvchiga o'zbek tilida aniq, foydali va qisqa javob ber."
            }]
          },
          contents,
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048
          }
        })
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      let message = errorText;

      try {
        const errorData = JSON.parse(errorText);
        message = errorData.error?.message || errorText;
      } catch {}

      return res.status(response.status).json({
        error: `Gemini API xatosi (${response.status}): ${message}`
      });
    }

    if (!response.body) {
      return res.status(502).json({ error: "Gemini javob oqimini qaytarmadi." });
    }

    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("X-Accel-Buffering", "no");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.startsWith("data:")) continue;

        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;

        try {
          const data = JSON.parse(payload);
          const text = data.candidates?.[0]?.content?.parts
            ?.map((part) => part.text || "")
            .join("");

          if (text) res.write(text);
        } catch {
          // Noto'liq SSE bo'lagi keyingi oqimda davom etadi.
        }
      }
    }

    const finalLine = buffer.trim();
    if (finalLine.startsWith("data:")) {
      try {
        const data = JSON.parse(finalLine.slice(5).trim());
        const text = data.candidates?.[0]?.content?.parts
          ?.map((part) => part.text || "")
          .join("");
        if (text) res.write(text);
      } catch {}
    }

    return res.end();
  } catch (error) {
    console.error("BRUZ AI server xatosi:", error);
    if (!res.headersSent) {
      return res.status(500).json({
        error: error.message || "Serverda noma'lum xatolik yuz berdi."
      });
    }
    return res.end();
  }
}
