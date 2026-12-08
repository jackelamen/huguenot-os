/* llm(): the one place the OS calls a model. Switching provider or model is a change here or in
   Settings > AI, not in the features. Structured output only: the model returns JSON in a fixed
   schema, so text inside notes cannot make it do anything else. The key is the Supabase secret
   ANTHROPIC_API_KEY and never reaches the browser. */
import Anthropic from 'npm:@anthropic-ai/sdk@1.18.0';
import { costUsd, DEFAULT_MODEL } from './core.ts';

export type LlmIn = {
  system: string;
  user: string;
  schema: Record<string, unknown>;
  model?: string;
  maxTokens?: number;
  pdfs?: string[]; // base64 PDFs (Drive pickup), placed before the text
};
export type LlmOut = { data: any; model: string; inputTokens: number; outputTokens: number; costUsd: number; ms: number };

type Usage = { inputTokens: number; outputTokens: number; model: string };
export class LlmError extends Error {
  code: 'no_key' | 'refused' | 'truncated' | 'bad_json' | 'rate_limited' | 'api'; usage?: Usage;
  constructor(code: LlmError['code'], message: string, usage?: Usage) { super(message); this.code = code; this.usage = usage; }
}

let client: Anthropic | null = null;
function anthropic(): Anthropic {
  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) throw new LlmError('no_key', 'ANTHROPIC_API_KEY is not set in Supabase secrets.');
  return (client ||= new Anthropic({ apiKey: key, maxRetries: 2, timeout: 120_000 }));
}

export async function llm(o: LlmIn): Promise<LlmOut> {
  const model = o.model || DEFAULT_MODEL;
  const t0 = Date.now();
  const content: Anthropic.ContentBlockParam[] = [
    ...(o.pdfs || []).map((data) => ({ type: 'document' as const, source: { type: 'base64' as const, media_type: 'application/pdf' as const, data } })),
    { type: 'text', text: o.user },
  ];
  let msg: Anthropic.Message;
  try {
    msg = await anthropic().messages.create({
      model,
      max_tokens: o.maxTokens || 16000,
      system: o.system,
      messages: [{ role: 'user', content }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: o.schema } },
    });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) throw new LlmError('rate_limited', 'The AI service is busy. Try again in a minute.');
    if (e instanceof Anthropic.APIError) throw new LlmError('api', `AI service error ${e.status ?? ''}: ${e.message}`.trim());
    throw e;
  }
  const usage = { inputTokens: msg.usage.input_tokens || 0, outputTokens: msg.usage.output_tokens || 0, model };
  if (msg.stop_reason === 'refusal') throw new LlmError('refused', 'The model declined to read these notes.', usage);
  if (msg.stop_reason === 'max_tokens') throw new LlmError('truncated', 'The notes produced more output than allowed.', usage);
  const text = msg.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map((b) => b.text).join('');
  let data: any;
  try { data = JSON.parse(text); } catch { throw new LlmError('bad_json', 'The model returned text that is not JSON.', usage); }
  return { data, model, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, costUsd: costUsd(model, usage.inputTokens, usage.outputTokens), ms: Date.now() - t0 };
}

/** One turn of a tool conversation (Ask the OS). Low effort keeps it cheap; the fixed system prompt
    and tools are cached automatically. Returns the message as is, so thinking blocks go back unchanged. */
export async function chat(o: { system: string; tools: any[]; messages: any[]; model?: string; maxTokens?: number }) {
  const model = o.model || DEFAULT_MODEL;
  try {
    return await anthropic().messages.create({
      model,
      max_tokens: o.maxTokens || 4000,
      system: o.system,
      tools: o.tools,
      tool_choice: { type: 'auto' },
      messages: o.messages,
      cache_control: { type: 'ephemeral' },
      output_config: { effort: 'low' },
    } as any) as Anthropic.Message;
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) throw new LlmError('rate_limited', 'The AI service is busy. Try again in a minute.');
    if (e instanceof Anthropic.APIError) throw new LlmError('api', `AI service error ${e.status ?? ''}: ${e.message}`.trim());
    throw e;
  }
}
