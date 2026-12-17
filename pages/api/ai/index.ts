import { env } from "cloudflare:workers";
import type { NextApiRequest, NextApiResponse } from "next";
import OpenAI from "openai";
import { authenticate, methodNotAllowed } from "@/lib/api-auth";
import { aiRequestSchema } from "@/lib/schemas";

const SYSTEM_PROMPTS = {
  summarize:
    "You summarize personal notes. Return a concise markdown summary with a short overview and key points. Be faithful to the note; do not invent facts. Keep it under 180 words.",
  tasks:
    "Extract actionable tasks from the note. Return ONLY a plain list, one task per line, with no numbering, bullets, markdown, or commentary. Each line must be under 100 characters and start with an imperative verb. Return at most 20 lines.",
} as const;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const user = await authenticate(req, res);
  if (!user) return;

  if (req.method !== "POST") {
    methodNotAllowed(res, ["POST"]);
    return;
  }

  const parsed = aiRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid input",
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }
  const { action, text } = parsed.data;

  const { success } = await env.AI_RATE_LIMITER.limit({ key: user.sub });
  if (!success) {
    res.setHeader("Retry-After", "60");
    res.status(429).json({
      error: "AI rate limit reached. Please wait a minute and try again.",
    });
    return;
  }

  const apiKey = env.OPENAI_API_KEY;
  if (!apiKey) {
    res.status(500).json({ error: "OPENAI_API_KEY is not configured" });
    return;
  }

  try {
    const openai = new OpenAI({ apiKey });
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      stream: true,
      max_tokens: action === "summarize" ? 450 : 400,
      temperature: 0.2,
      messages: [
        { role: "system", content: SYSTEM_PROMPTS[action] },
        { role: "user", content: text },
      ],
    });

    res.status(200);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "no-store, no-transform");
    res.setHeader("X-Content-Type-Options", "nosniff");

    for await (const chunk of completion) {
      const token = chunk.choices[0]?.delta?.content;
      if (token) res.write(token);
    }
    res.end();
  } catch (error) {
    console.error("AI error:", error);
    if (!res.headersSent) {
      res.status(502).json({ error: "AI service unavailable. Please try again." });
    } else if (!res.writableEnded) {
      res.end();
    }
  }
}
