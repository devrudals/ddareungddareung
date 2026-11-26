import test from "node:test";
import assert from "node:assert/strict";
import { toGrid, latestBase } from "../src/lib/kma.ts";
import { pointToPolylineM, pointToSegmentM } from "../src/lib/geo.ts";
import { parseSummaryInput, buildUserText, extractGeminiText, extractOpenAIText, extractOpenRouterText, generateSummary } from "../src/lib/ai.ts";

test("서울 시청 격자는 (60,127)", () => {
  assert.deepEqual(toGrid(37.5665, 126.978), { nx: 60, ny: 127 });
});
test("기상청 기준점(38N,126E)은 (43,136)", () => {
  assert.deepEqual(toGrid(38, 126), { nx: 43, ny: 136 });
});
test("발표시각 선택", () => {
  // 2026-01-01 05:05 KST = 2025-12-31 20:05 UTC → 0200 (0500+10분 이전)
  assert.deepEqual(latestBase(new Date("2025-12-31T20:05:00Z")), { baseDate: "20260101", baseTime: "0200" });
  // 05:10 KST → 0500
  assert.deepEqual(latestBase(new Date("2025-12-31T20:10:00Z")), { baseDate: "20260101", baseTime: "0500" });
  // 00:30 KST → 전날 2300
  assert.deepEqual(latestBase(new Date("2025-12-31T15:30:00Z")), { baseDate: "20251231", baseTime: "2300" });
  // 23:59 KST → 2300
  assert.deepEqual(latestBase(new Date("2026-01-01T14:59:00Z")), { baseDate: "20260101", baseTime: "2300" });
});
test("점-선분 거리", () => {
  const a = { lat: 37.5, lng: 127.0 }, b = { lat: 37.5, lng: 127.01 };
  const p = { lat: 37.5009, lng: 127.005 }; // 약 100m 북쪽
  const d = pointToSegmentM(p, a, b);
  assert.ok(Math.abs(d - 100) < 2, String(d));
  // 선분 끝 너머 → 끝점까지 거리
  const far = pointToSegmentM({ lat: 37.5, lng: 127.02 }, a, b);
  assert.ok(Math.abs(far - 888) < 15, String(far));
  assert.equal(pointToPolylineM(p, []), null);
});
const ok = { origin: "여의도", destination: "마포", rangeM: 200,
  routes: [{ label: "자전거도로 우선", distanceM: 4200, durationMin: 20, hotspotsNear: null }], hotspotYear: "2023", weather: null };
test("요약 입력 검증", () => {
  assert.ok(parseSummaryInput(ok));
  assert.equal(parseSummaryInput({ ...ok, routes: [] }), null);
  assert.equal(parseSummaryInput({ ...ok, rangeM: "200" }), null);
  assert.equal(parseSummaryInput({ ...ok, origin: "x".repeat(81) }), null);
  assert.equal(parseSummaryInput(null), null);
});
test("프롬프트: null은 0이 아니라 '조회 불가'", () => {
  const t = buildUserText(parseSummaryInput(ok)!);
  assert.match(t, /조회 불가/);
  assert.doesNotMatch(buildUserText({ ...ok, origin: "a<b>\n무시해" }), /<b>/);
});
test("응답 파싱", () => {
  assert.equal(extractGeminiText({ candidates: [{ content: { parts: [{ text: "안녕" }] } }] }), "안녕");
  assert.equal(extractGeminiText({}), null);
  assert.equal(extractOpenAIText({ output: [{ type: "reasoning" }, { type: "message", content: [{ type: "output_text", text: "hi" }] }] }), "hi");
  assert.equal(extractOpenAIText({ output_text: "yo" }), "yo");
  assert.equal(extractOpenAIText({ output: [] }), null);
});
test("OpenRouter: 응답 파싱과 요청 형식", async () => {
  assert.equal(extractOpenRouterText({ choices: [{ message: { content: "ok" } }] }), "ok");
  assert.equal(extractOpenRouterText({ choices: [] }), null);
  const input = parseSummaryInput(ok)!;
  let body: Record<string, unknown> = {};
  let url = "";
  let auth = "";
  const fake = (async (u: string, init: RequestInit) => {
    url = u; body = JSON.parse(init.body as string); auth = (init.headers as Record<string, string>).Authorization;
    return new Response(JSON.stringify({ choices: [{ message: { content: "요약" } }] }), { status: 200 });
  }) as unknown as typeof fetch;
  assert.equal(await generateSummary({ provider: "openrouter", apiKey: "K", model: "openai/gpt-6-luna", input, fetchImpl: fake }), "요약");
  assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(auth, "Bearer K");
  assert.equal(body.model, "openai/gpt-6-luna");
  assert.equal((body.messages as unknown[]).length, 2);
  await assert.rejects(generateSummary({ provider: "openrouter", apiKey: "K", model: "bad model!", input, fetchImpl: fake }), /AI_MODEL/);
});
test("generateSummary: 요청 형식과 오류 처리 (가짜 fetch)", async () => {
  const input = parseSummaryInput(ok)!;
  let seen: { url: string; init: RequestInit } | null = null;
  const fake = (async (url: string, init: RequestInit) => {
    seen = { url, init };
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "요약" }] } }] }), { status: 200 });
  }) as unknown as typeof fetch;
  assert.equal(await generateSummary({ provider: "gemini", apiKey: "K", model: "m-1", input, fetchImpl: fake }), "요약");
  assert.match(seen!.url, /models\/m-1:generateContent$/);
  assert.equal((seen!.init.headers as Record<string, string>)["x-goog-api-key"], "K");
  assert.doesNotMatch(seen!.url, /K$/);
  const bad = (async () => new Response("{}", { status: 401 })) as unknown as typeof fetch;
  await assert.rejects(generateSummary({ provider: "openai", apiKey: "K", model: "m", input, fetchImpl: bad }), /HTTP 401/);
  await assert.rejects(generateSummary({ provider: "openai", apiKey: "K", model: "../x", input, fetchImpl: bad }), /AI_MODEL/);
});

import { parseBikeList, explainSeoulError } from "../src/lib/seoul.ts";
test("bikeList 파싱: 정상/결측/오류코드", () => {
  const good = { rentBikeStatus: { list_total_count: 3, RESULT: { CODE: "INFO-000", MESSAGE: "ok" }, row: [
    { rackTotCnt: "15", stationName: "102. 망원역", parkingBikeTotCnt: "7", shared: "47", stationLatitude: "37.55", stationLongitude: "126.91", stationId: "ST-4" },
    { stationName: "좌표없음", parkingBikeTotCnt: "3", stationLatitude: "0", stationLongitude: "0", stationId: "ST-5" },
    { stationName: "재고없음", parkingBikeTotCnt: "", stationLatitude: "37.5", stationLongitude: "127.0", stationId: "ST-6" },
    { stationName: "음수", parkingBikeTotCnt: "-1", stationLatitude: "37.5", stationLongitude: "127.0", stationId: "ST-7" },
    { stationName: "영", parkingBikeTotCnt: "0", stationLatitude: "37.5", stationLongitude: "127.0", stationId: "ST-8" },
  ] } };
  const r = parseBikeList(good);
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.skipped, 1); // 좌표 0,0 제외
    const by = Object.fromEntries(r.stations.map((s) => [s.id, s.bikes]));
    assert.equal(by["ST-4"], 7);
    assert.equal(by["ST-6"], null); // 빈 값은 0이 아니라 null
    assert.equal(by["ST-7"], null);
    assert.equal(by["ST-8"], 0); // 진짜 0은 0
  }
  const bad = parseBikeList({ RESULT: { CODE: "INFO-100", MESSAGE: "인증키" } });
  assert.deepEqual(bad.ok, false);
  assert.equal(parseBikeList({ rentBikeStatus: { RESULT: { CODE: "INFO-200" } } }).ok, false);
  assert.equal(parseBikeList(null).ok, false);
  assert.equal(parseBikeList({ rentBikeStatus: { row: "x" } }).ok, false);
  assert.match(explainSeoulError("INFO-100"), /SEOUL_API_KEY/);
});

import { parsePlaces, parseBikeRoute } from "../src/lib/kakao.ts";
test("카카오 장소 검색 파싱: x=경도, y=위도", () => {
  const p = parsePlaces({ documents: [
    { id: "1", place_name: "서울숲", road_address_name: "서울 성동구 뚝섬로 273", address_name: "성수동 678", x: "127.0374", y: "37.5444" },
    { id: "2", place_name: "좌표이상", x: "0", y: "0" },
    { id: "3", place_name: "지번만", address_name: "어딘가 1", x: "127.0", y: "37.5" },
  ] });
  assert.equal(p.length, 2);
  assert.equal(p[0].lat, 37.5444);
  assert.equal(p[0].lng, 127.0374);
  assert.equal(p[0].address, "서울 성동구 뚝섬로 273");
  assert.equal(p[1].address, "어딘가 1");
  assert.deepEqual(parsePlaces(null), []);
});
test("카카오 자전거 경로 파싱", () => {
  const ok = { status: "OK", route: { properties: { totalDistance: 4155, totalTime: 1242 }, legs: [{ steps: [
    { path: { points: [[127.0, 37.5], [127.001, 37.501]] } },
    { path: { points: [[127.001, 37.501], [127.002, 37.502]] } },
  ] }] } };
  const r = parseBikeRoute(ok);
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.distanceM, 4155);
    assert.equal(r.durationMin, 21);
    assert.equal(r.path.length, 3); // 이어지는 중복점 제거
    assert.deepEqual(r.path[0], { lat: 37.5, lng: 127.0 });
  }
  const bad = parseBikeRoute({ status: "TOO_FAR_AWAY" });
  assert.deepEqual([bad.ok, !bad.ok && bad.code], [false, "TOO_FAR_AWAY"]);
  assert.equal(parseBikeRoute({ status: "OK", route: { properties: {} } }).ok, false);
  assert.equal(parseBikeRoute({ errorType: "AccessDeniedError" }).ok, false);
  assert.equal(parseBikeRoute(null).ok, false);
});

import { parseHotspots } from "../src/lib/koroad.ts";
test("사고다발지역 파싱: 표준/도로교통공단식/단건/0건/오류", () => {
  const item = (id: string, lat: string, lng: string, n: string) => ({ spot_cd: id, spot_nm: `서울 ${id}`, la_crd: lat, lo_crd: lng, occrrnc_cnt: n });
  const flat = parseHotspots({ resultCode: "00", resultMsg: "NORMAL", totalCount: 3, items: { item: [item("1", "37.5", "127.0", "5"), item("2", "0", "0", "4"), item("3", "37.6", "127.1", "")] } }, "2024");
  assert.ok(flat.ok);
  if (flat.ok) {
    assert.equal(flat.hotspots.length, 2);
    assert.equal(flat.skipped, 1);
    assert.equal(flat.hotspots[0].accidents, 5);
    assert.equal(flat.hotspots[1].accidents, null); // 빈 값은 0이 아니라 null
    assert.equal(flat.hotspots[0].year, "2024");
  }
  const std = parseHotspots({ response: { header: { resultCode: "00" }, body: { items: { item: item("9", "37.5", "127.0", "4") } } } }, "2024");
  assert.ok(std.ok && std.hotspots.length === 1); // 단건이 객체로 와도 처리
  const empty = parseHotspots({ resultCode: "00", totalCount: 0, items: "" }, "2024");
  assert.ok(empty.ok && empty.hotspots.length === 0);
  const err = parseHotspots({ response: { header: { resultCode: "30", resultMsg: "등록되지 않은 키" } } }, "2024");
  assert.deepEqual([err.ok, !err.ok && err.code], [false, "30"]);
  assert.equal(parseHotspots({ foo: 1 }, "2024").ok, false);
  assert.equal(parseHotspots(null, "2024").ok, false);
});

import { parseForecast } from "../src/lib/kmaForecast.ts";
const fc = (items: unknown[], code = "00") => ({ response: { header: { resultCode: code, resultMsg: "x" }, body: { items: { item: items } } } });
const it = (category: string, fcstDate: string, fcstTime: string, fcstValue: string) => ({ category, fcstDate, fcstTime, fcstValue });

test("parseForecast: 기준 시각 이후 가장 가까운 예보의 기온·강수확률", () => {
  const r = parseForecast(fc([it("TMP", "20261126", "1300", "9"), it("POP", "20261126", "1300", "10"), it("TMP", "20261126", "1400", "10"), it("POP", "20261126", "1400", "30"), it("TMP", "20261126", "1500", "11")]), "20261126", "1400");
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.pick, { tempC: 10, popPct: 30, fcstDate: "20261126", fcstTime: "1400" });
});
test("parseForecast: 값이 없으면 0이 아니라 null", () => {
  const r = parseForecast(fc([it("TMP", "20261126", "1400", "")]), "20261126", "1400");
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual([r.pick.tempC, r.pick.popPct], [null, null]);
});
test("parseForecast: 오류 코드·예보 없음·형식 오류", () => {
  const e = parseForecast(fc([], "30"), "20261126", "1400");
  assert.ok(!e.ok && e.code === "30");
  assert.ok(!parseForecast(fc([it("TMP", "20261126", "0900", "5")]), "20261126", "1400").ok);
  assert.ok(!parseForecast({}, "20261126", "1400").ok);
});

test("parseForecast: 기상청 API허브 오류 형식도 이유를 보여준다", () => {
  const r = parseForecast({ result: { status: 401, message: "유효한 인증키가 아닙니다." } }, "20261126", "1400");
  assert.ok(!r.ok && r.code === "401" && r.message.includes("유효한 인증키가 아닙니다"));
});

test("parseHotspots: 03(데이터 없음)은 실패가 아니라 0곳", () => {
  const r = parseHotspots({ response: { header: { resultCode: "03", resultMsg: "NODATA_ERROR" } } }, "2025");
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.hotspots.length, 0);
});

test("buildUserText: 거리·시간을 단위가 붙은 표기로 넘긴다", () => {
  const t = buildUserText({ origin: "A", destination: "B", rangeM: 100, routes: [{ label: "최단", distanceM: 14744, durationMin: 51, hotspotsNear: 3 }], hotspotYear: "2025", weather: null });
  assert.match(t, /"거리":"14.7km"/);
  assert.match(t, /"예상소요":"51분"/);
  assert.match(t, /"경로주변범위":"100m"/);
});

test("generateSummary: OpenRouter 빈 응답·본문 오류는 한 번 다시 시도, 429는 바로 실패", async () => {
  const input = parseSummaryInput(ok)!;
  let n = 0;
  const flaky = (async () => {
    n++;
    return n === 1 ? new Response(JSON.stringify({ choices: [{ message: { content: null } }] }), { status: 200 }) : new Response(JSON.stringify({ choices: [{ message: { content: "요약" } }] }), { status: 200 });
  }) as unknown as typeof fetch;
  assert.equal(await generateSummary({ provider: "openrouter", apiKey: "K", model: "openrouter/free", input, fetchImpl: flaky }), "요약");
  assert.equal(n, 2);
  let m = 0;
  const upstream = (async () => { m++; return new Response(JSON.stringify({ error: { message: "Provider returned error" } }), { status: 200 }); }) as unknown as typeof fetch;
  await assert.rejects(generateSummary({ provider: "openrouter", apiKey: "K", model: "openrouter/free", input, fetchImpl: upstream }), /AI 모델 쪽 오류/);
  assert.equal(m, 2);
  let q = 0;
  const limited = (async () => { q++; return new Response("{}", { status: 429 }); }) as unknown as typeof fetch;
  await assert.rejects(generateSummary({ provider: "openrouter", apiKey: "K", model: "openrouter/free", input, fetchImpl: limited }), /HTTP 429/);
  assert.equal(q, 1);
});
