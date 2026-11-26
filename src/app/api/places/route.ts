import type { NextRequest } from "next/server";
import { badRequest, hasEnv, respond } from "@/lib/api";
import { parsePlaces } from "@/lib/kakao";
import { allow } from "@/lib/rateLimit";

const SOURCE = "카카오 로컬 (키워드 장소 검색)";

export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get("query") ?? "").trim();
  if (query.length < 2 || query.length > 40) return badRequest(SOURCE, "검색어는 2~40글자여야 합니다.");
  if (!hasEnv("KAKAO_REST_API_KEY")) {
    return respond({ status: "unavailable", source: SOURCE, message: "KAKAO_REST_API_KEY가 설정되지 않았습니다. .env.local에 입력해 주세요 (5단계)." });
  }
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!allow(`places:${ip}`, 60)) return respond({ status: "error", source: SOURCE, message: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." }, { status: 429 });

  const url = new URL("https://dapi.kakao.com/v2/local/search/keyword.json");
  url.searchParams.set("query", query);
  url.searchParams.set("size", "5");
  try {
    const res = await fetch(url, {
      headers: { Authorization: `KakaoAK ${process.env.KAKAO_REST_API_KEY!.trim()}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 401 || res.status === 403) {
      return respond({ status: "error", source: SOURCE, message: "카카오 인증 오류입니다. KAKAO_REST_API_KEY와 앱의 '카카오맵 사용 설정'을 확인해 주세요." }, { status: 502 });
    }
    if (res.status === 429) return respond({ status: "error", source: SOURCE, message: "카카오 API 호출 한도를 넘었습니다. 잠시 후 다시 시도해 주세요." }, { status: 502 });
    if (!res.ok) return respond({ status: "error", source: SOURCE, message: `카카오 API 오류 (HTTP ${res.status})` }, { status: 502 });
    const places = parsePlaces(await res.json());
    return respond({ status: "ok", source: SOURCE, data: { places }, basis: "카카오 장소 검색 결과 (정확도순 상위 5개)" });
  } catch {
    return respond({ status: "error", source: SOURCE, message: "장소 검색에 실패했습니다." }, { status: 502 });
  }
}
