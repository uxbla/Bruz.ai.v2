
export const config = { runtime: "nodejs" };

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Faqat POST so‘rovi mumkin." });
  }

  return res.status(501).json({
    error: "Rasm yaratish xizmati hali ulanmagan.",
    message: "Image generation API provayderi ulanishi kerak."
  });
}
