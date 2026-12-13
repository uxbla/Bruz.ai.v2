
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
      return res.status(400).json({ error: "Video tavsifini yozing." });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/interactions?key=${encodeURIComponent(key)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gemini-omni-1.2-flash",
          store: false,
          input: [{ type: "text", text: prompt }],
          response_format: [{
            type: "video",
            delivery: "inline",
            mime_type: "video/mp4"
          }]
        })
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message ||
          "Video API hozir ushbu Gemini hisobida mavjud emas."
      });
    }

    const steps = data.steps || [];
    let video = null;

    for (const step of steps) {
      for (const item of step.content || []) {
        if (item.type === "video" && item.data) {
          video = item;
          break;
        }
      }
      if (video) break;
    }

    if (!video) {
      return res.status(502).json({
        error: "Video tayyor javobi topilmadi. API qaytargan formatni tekshirish kerak."
      });
    }

    return res.status(200).json({
      video: `data:${video.mime_type || "video/mp4"};base64,${video.data}`
    });
  } catch (error) {
    return res.status(500).json({
      error: error.message || "Video yaratishda server xatosi."
    });
  }
}
