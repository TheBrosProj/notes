import { env } from "cloudflare:workers";
import type { NextApiRequest, NextApiResponse } from "next";
import OpenAI from "openai";
import { requireFirebaseUser } from "@/lib/api-auth";

// summarize the text
const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  const user = await requireFirebaseUser(req, res);
  if (!user) return;

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const text = req.body?.text;
  if (typeof text !== "string" || !text.trim()) {
    return res.status(400).json({ error: "text is required" });
  }

  const apiKey = env.OPENAI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "OPENAI_API_KEY is not configured" });
  }

  try {
    const openai = new OpenAI({ apiKey });
    const assistant = await openai.beta.assistants.retrieve("asst_8DrT3ynB7KtJoQgw63nno19i");
    const thread = await openai.beta.threads.create();
    await openai.beta.threads.messages.create(thread.id, {
      role: "user",
      content: text,
    });
    const run = await openai.beta.threads.runs.createAndPoll(thread.id, {
      assistant_id: assistant.id,
      instructions: "refrain from using explicit language",
    });

    if (run.status !== "completed") {
      console.error("OpenAI run did not complete:", run.status);
      return res.status(502).json({ error: "Summarization failed" });
    }

    const messages = await openai.beta.threads.messages.list(run.thread_id);
    const message = messages.data
      .slice()
      .reverse()
      .find((m) => m.role === "assistant");
    const content = message?.content?.[0];

    if (content?.type === "text") {
      return res.status(200).json({ text: content.text.value });
    }
    return res.status(502).json({ error: "Unexpected response from OpenAI" });
  } catch (error) {
    console.error("Summarization error:", error);
    return res.status(502).json({ error: "Failed to summarize text" });
  }
};

export default handler;
