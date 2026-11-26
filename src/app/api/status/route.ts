import { connection } from "next/server";
import { hasEnv } from "@/lib/api";
import { KEY_SPECS } from "@/lib/keyGuide";

/** 키 설정 여부(true/false)만 반환한다. 키 값은 절대 반환하지 않는다. */
export async function GET() {
  await connection(); // 빌드 시점에 고정되지 않고 요청마다 환경변수를 확인
  const keys = Object.fromEntries(KEY_SPECS.map((k) => [k.env, hasEnv(k.env)]));
  const p = (process.env.AI_PROVIDER ?? "").trim();
  const provider = p === "gemini" || p === "openai" || p === "openrouter" ? p : null;
  const model = hasEnv("AI_MODEL") ? process.env.AI_MODEL!.trim() : null;
  return Response.json({ keys, provider, model });
}
