
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Faqat POST so‘rovi mumkin." });
  }

  const action = req.body?.action;
  const memory = String(req.body?.memory || "").slice(0, 5000);

  if (action === "validate") {
    return res.status(200).json({
      valid: true,
      memory,
      length: memory.length
    });
  }

  if (action === "clear") {
    return res.status(200).json({
      success: true,
      memory: ""
    });
  }

  return res.status(400).json({
    error: "Noto‘g‘ri amal. action: validate yoki clear bo‘lishi kerak."
  });
}
