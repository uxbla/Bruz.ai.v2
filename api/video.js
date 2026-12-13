export const config = {
  runtime: "nodejs",
  maxDuration: 60
};

const API = "https://generativelanguage.googleapis.com/v1beta";
const MODEL = "gemini-omni-1.2-flash";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const key = process.env.GEMINI_KEY;

  if (!key) {
    return res.status(500).json({
      error: "GEMINI_KEY sozlanmagan."
    });
  }

  try {
    // VIDEO HOLATINI TEKSHIRISH
    if (req.method === "GET") {
      const id = req.query?.id;

      if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) {
        return res.status(400).json({
          error: "Video ID noto‘g‘ri."
        });
      }

      const check = await fetch(
        `${API}/interactions/${encodeURIComponent(id)}`,
        {
          headers: {
            "x-goog-api-key": key
          }
        }
      );

      const result = await check.json();

      if (!check.ok) {
        return res.status(check.status).json({
          error: result.error?.message || "Video holatini tekshirib bo‘lmadi."
        });
      }

      if (result.status === "failed") {
        return res.status(502).json({
          status: "failed",
          error: result.error?.message || "Video yaratilmadi."
        });
      }

      if (result.status !== "completed") {
        return res.status(200).json({
          status: result.status || "in_progress"
        });
      }

      const steps = result.steps || [];
      const output = steps.find(
        step => step.type === "model_output"
      );

      const video = output?.content?.find(
        item => item.type === "video"
      );

      if (!video) {
        return res.status(502).json({
          error: "Video natijasi topilmadi."
        });
      }

      if (video.data) {
        return res.status(200).json({
          status: "completed",
          video: `data:${video.mime_type || "video/mp4"};base64,${video.data}`
        });
      }

      if (video.uri) {
        const fileResponse = await fetch(video.uri, {
          headers: {
            "x-goog-api-key": key
          }
        });

        if (!fileResponse.ok) {
          return res.status(502).json({
            error: "Yaratilgan videoni yuklab bo‘lmadi."
          });
        }

        const buffer = Buffer.from(
          await fileResponse.arrayBuffer()
        );

        return res.status(200).json({
          status: "completed",
          video: "data:video/mp4;base64," + buffer.toString("base64")
        });
      }

      return res.status(502).json({
        error: "Video fayli mavjud emas."
      });
    }

    // VIDEO YARATISH
    if (req.method !== "POST") {
      return res.status(405).json({
        error: "Faqat POST va GET so‘rovlari mumkin."
      });
    }

    const {
      prompt,
      aspectRatio = "16:9",
      duration = "5s",
      resolution = "720p"
    } = req.body || {};

    if (!prompt || typeof prompt !== "string") {
      return res.status(400).json({
        error: "Video tavsifini kiriting."
      });
    }

    const ratios = ["16:9", "9:16"];
    const durations = ["5s", "6s", "8s"];
    const resolutions = ["360p", "720p", "1080p"];

    const response = await fetch(
      `${API}/interactions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": key
        },
        body: JSON.stringify({
          model: MODEL,
          input: [{
            type: "text",
            text: prompt.slice(0, 4000)
          }],
          response_format: {
            type: "video",
            duration: durations.includes(duration) ? duration : "5s",
            resolution: resolutions.includes(resolution) ? resolution : "720p",
            aspect_ratio: ratios.includes(aspectRatio) ? aspectRatio : "16:9"
          },
          generation_config: {
            video_config: {
              task: "text_to_video"
            }
          },
          background: true,
          store: true
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "Video yaratish xatosi."
      });
    }

    return res.status(200).json({
      status: data.status || "in_progress",
      id: data.id
    });

  } catch (error) {
    return res.status(500).json({
      error: error.message || "Serverda xatolik."
    });
  }
      }
