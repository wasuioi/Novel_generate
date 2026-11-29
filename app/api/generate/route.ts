import { streamText } from "ai";
import { z } from "zod";
import { COST_DELIMITER_HEADER } from "@/lib/agents/streamMeta";
import { MAX_OUTPUT_TOKENS } from "@/lib/agents/config";
import { buildAgentCall } from "@/lib/agents/prices";
import { openRouterModel } from "@/lib/agents/openrouter";

export const runtime = "nodejs";

const Body = z.object({
  model: z.string().min(1),
  temperature: z.number().min(0).max(2),
  maxTokens: z.number().int().positive().max(MAX_OUTPUT_TOKENS),
  messages: z.array(
    z.object({
      role: z.enum(["system", "user", "assistant"]),
      content: z.string(),
    }),
  ),
});

export async function POST(req: Request) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return new Response("OPENROUTER_API_KEY is not set", { status: 500 });
  }

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) {
    return new Response("Bad request body", { status: 400 });
  }
  const { model, temperature, maxTokens, messages } = parsed.data;

  // Captured here (not thrown) because the AI SDK forwards stream errors to
  // onError and ends the text stream gracefully. Send a flag so the client
  // can distinguish a dropped stream from a completed chapter.
  let streamErrored = false;
  const result = streamText({
    model: openRouterModel(apiKey, model),
    temperature,
    maxTokens,
    messages,
    onError: () => {
      streamErrored = true;
    },
  });

  const nonce = crypto.randomUUID();
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const chunk of result.textStream) {
          controller.enqueue(encoder.encode(chunk));
        }
        const [usage, finishReason, providerMetadata] = await Promise.all([
          result.usage,
          result.finishReason,
          result.providerMetadata,
        ]);
        const { promptTokens, completionTokens } = usage;
        const hasCounts = Number.isSafeInteger(promptTokens) && promptTokens >= 0
          && Number.isSafeInteger(completionTokens) && completionTokens >= 0;
        const cost = hasCounts ? buildAgentCall("writer", model, promptTokens, completionTokens) : null;
        // Always append meta — finishReason tells the client whether the model
        // actually finished ("stop") or was cut (length/content-filter/error/…).
        // Send only an "errored" flag, never the raw upstream error text.
        const meta = {
          cost, finishReason, errored: streamErrored,
          actualUsd: providerMetadata?.openrouter?.actualUsd,
          ...(hasCounts && { promptTokens, completionTokens }),
        };
        controller.enqueue(encoder.encode(`${nonce}${JSON.stringify(meta)}`));
      } catch {
        controller.error(new Error("Writer stream interrupted."));
        return;
      }
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      [COST_DELIMITER_HEADER]: nonce,
    },
  });
}
