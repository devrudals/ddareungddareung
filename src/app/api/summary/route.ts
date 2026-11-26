import type { NextRequest } from "next/server";
import { generateSummary, parseSummaryInput, type AiProvider } from "@/lib/ai";
import { badRequest, hasEnv, respond } from "@/lib/api";
import { allow } from "@/lib/rateLimit";

const MAX_BODY = 8_000;

const KEY_ENV: Record<AiProvider, string> = { gemini: "GEMINI_API_KEY", openai: "OPENAI_API_KEY", openrouter: "OPENROUTER_API_KEY" };
const SOURCE_NAME: Record<AiProvider, string> = { gemini: "Google Gemini (AI 경로 설명)", openai: "OpenAI (AI 경로 설명)", openrouter: "OpenRouter (AI 경로 설명)" };

export async function POST(request: NextRequest) {
  const providerRaw = (process.env.AI_PROVIDER ?? "").trim();
  const provider = providerRaw === "gemini" || providerRaw === "openai" || providerRaw === "openrouter" ? providerRaw : null;
  const source = provider ? SOURCE_NAME[provider] : "AI 경로 설명 (선택 기능)";

  const text = await request.text();
  if (text.length > MAX_BODY) return badRequest(source, "요청이 너무 큽니다.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return badRequest(source, "JSON 형식이 올바르지 않습니다.");
  }
  const input = parseSummaryInput(body);
  if (!input) return badRequest(source, "경로·날씨 조회 결과 형식이 올바르지 않습니다.");

  const missing: string[] = [];
  if (!provider) missing.push("AI_PROVIDER(gemini, openai, openrouter 중 하나)");
  else if (!hasEnv(KEY_ENV[provider])) missing.push(KEY_ENV[provider]);
  if (!hasEnv("AI_MODEL")) missing.push("AI_MODEL");
  if (missing.length > 0 || !provider) {
    return respond({ status: "unavailable", source, message: `설정이 필요합니다: ${missing.join(", ")} (선택 기능)` });
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!allow(`summary:${ip}`)) {
    return respond({ status: "error", source, message: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." }, { status: 429 });
  }

  try {
    const summary = await generateSummary({
      provider,
      apiKey: process.env[KEY_ENV[provider]]!.trim(),
      model: process.env.AI_MODEL!.trim(),
      input,
    });
    return respond({ status: "ok", source, data: { text: summary }, basis: "입력으로 전달된 조회 결과만 사용한 AI 요약 (오류 가능)" });
  } catch (e) {
    // 키·내부 정보가 노출되지 않도록 일반화된 메시지만 반환
    const reason = e instanceof Error && /HTTP \d+/.test(e.message) ? e.message : "AI 응답을 가져오지 못했습니다.";
    return respond({ status: "error", source, message: reason }, { status: 502 });
  }
}
