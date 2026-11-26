"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { haversineM, pointToPolylineM } from "@/lib/geo";
import { BASE, SAMPLE_HOTSPOTS, SAMPLE_ROUTES, SAMPLE_SOURCES, SAMPLE_STATIONS, SAMPLE_WEATHER } from "@/lib/sample";
import type { ApiEnvelope, Hotspot, Place, PreviewState, RoutePath, SourceRow } from "@/lib/types";
import { Hotspots } from "./Hotspots";
import { KakaoMap } from "./KakaoMap";
import { MapPanel } from "./MapPanel";
import { RouteCompare } from "./RouteCompare";
import { SetupChecklist } from "./SetupChecklist";
import { SourceDock } from "./SourceTable";
import { Step, type StepState } from "./Step";
import { Bike, Search, Settings2 } from "lucide-react";
import { StationList, type StationWithDistance } from "./StationList";
import { WeatherPill } from "./WeatherCard";
import { AiCard } from "./AiCard";
import type { SummaryInput } from "@/lib/ai";
import type { Weather } from "@/lib/types";

const PREVIEWS: { id: PreviewState; label: string }[] = [
  { id: "normal", label: "정상" },
  { id: "loading", label: "로딩" },
  { id: "error", label: "오류" },
  { id: "empty", label: "없음" },
];

// 시각은 모두 'HH:MM KST'로 통일한다
const KST = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const kstNow = () => KST.format(new Date()) + " KST";

type LiveStations =
  | { phase: "loading" }
  | { phase: "unavailable" } // 키 없음 → 예시 데이터로 화면 확인
  | { phase: "error"; message: string } // 키는 있는데 실패 → 예시로 대체하지 않고 '조회 불가'
  | { phase: "ok"; stations: StationWithDistance[]; fetchedAt: string };

type LiveHotspots =
  | { phase: "loading" }
  | { phase: "unavailable" }
  | { phase: "error"; message: string }
  | { phase: "ok"; items: Hotspot[]; year: string; fetchedAt: string; basis: string; failedGu: string[] };

const kstTime = (iso: string) => KST.format(new Date(iso)) + " KST";

export function Dashboard() {
  const [preview, setPreview] = useState<PreviewState>("normal");
  const [radiusM, setRadiusM] = useState(1000);
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dest, setDest] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [routeStep, setRouteStep] = useState<"idle" | "loading" | "done">("idle");
  const [rangeM, setRangeM] = useState(100);
  const [queriedAt, setQueriedAt] = useState<string | null>(null);
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [destPlace, setDestPlace] = useState<Place | null>(null);
  const [routeData, setRouteData] = useState<RoutePath[]>(SAMPLE_ROUTES);
  const [routeIsSample, setRouteIsSample] = useState(true);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [mapFailed, setMapFailed] = useState(false);
  const jsKey = process.env.NEXT_PUBLIC_KAKAO_JS_KEY?.trim() ?? "";
  const [hs, setHs] = useState<LiveHotspots>({ phase: "loading" });
  const [wx, setWx] = useState<{ phase: "loading" } | { phase: "unavailable" } | { phase: "error"; message: string } | { phase: "ok"; data: Weather; basis: string; fetchedAt: string }>({ phase: "loading" });
  const [routeFetchedAt, setRouteFetchedAt] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 응답이 어느 반경 요청의 결과인지 함께 저장해, 반경이 바뀌면 자동으로 '로딩'으로 본다
  const [liveRes, setLiveRes] = useState<{ radius: number; res: Exclude<LiveStations, { phase: "loading" }> } | null>(null);
  const live = useMemo<LiveStations>(() => (liveRes && liveRes.radius === radiusM ? liveRes.res : { phase: "loading" }), [liveRes, radiusM]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // 출발지(BASE) 기준 기상예보
  useEffect(() => {
    const ac = new AbortController();
    fetch(`/api/weather?lat=${BASE.lat}&lng=${BASE.lng}`, { signal: ac.signal })
      .then((r) => r.json() as Promise<ApiEnvelope<Weather>>)
      .then((j) => {
        if (j.status === "ok" && j.data) setWx({ phase: "ok", data: j.data, basis: j.basis ?? "", fetchedAt: j.fetchedAt });
        else if (j.status === "unavailable") setWx({ phase: "unavailable" });
        else setWx({ phase: "error", message: j.message ?? "기상예보를 가져오지 못했습니다." });
      })
      .catch((e) => {
        if (e?.name !== "AbortError") setWx({ phase: "error", message: "서버에 연결하지 못했습니다." });
      });
    return () => ac.abort();
  }, []);

  // 사고다발지역은 서울 전체를 한 번만 불러온다 (서버가 하루 캐시)
  useEffect(() => {
    const ac = new AbortController();
    fetch("/api/hotspots", { signal: ac.signal })
      .then((r) => r.json() as Promise<ApiEnvelope<{ hotspots: Hotspot[]; year: string; failedGu?: string[] }>>)
      .then((j) => {
        if (j.status === "ok" && j.data) setHs({ phase: "ok", items: j.data.hotspots, year: j.data.year, fetchedAt: j.fetchedAt, basis: j.basis ?? "", failedGu: j.data.failedGu ?? [] });
        else if (j.status === "unavailable") setHs({ phase: "unavailable" });
        else setHs({ phase: "error", message: j.message ?? "사고다발지역을 가져오지 못했습니다." });
      })
      .catch((e) => {
        if (e?.name !== "AbortError") setHs({ phase: "error", message: "서버에 연결하지 못했습니다." });
      });
    return () => ac.abort();
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    fetch(`/api/stations?lat=${BASE.lat}&lng=${BASE.lng}&radius=${radiusM}`, { signal: ac.signal })
      .then((r) => r.json() as Promise<ApiEnvelope<{ stations: StationWithDistance[] }>>)
      .then((j) => {
        if (j.status === "ok" && j.data) setLiveRes({ radius: radiusM, res: { phase: "ok", stations: j.data.stations, fetchedAt: j.fetchedAt } });
        else if (j.status === "unavailable") setLiveRes({ radius: radiusM, res: { phase: "unavailable" } });
        else setLiveRes({ radius: radiusM, res: { phase: "error", message: j.message ?? "대여소 정보를 가져오지 못했습니다." } });
      })
      .catch((e) => {
        if (e?.name !== "AbortError") setLiveRes({ radius: radiusM, res: { phase: "error", message: "서버에 연결하지 못했습니다." } });
      });
    return () => ac.abort();
  }, [radiusM]);

  const stations: StationWithDistance[] = useMemo(() => {
    if (live.phase === "error" || live.phase === "loading") return [];
    const base: StationWithDistance[] =
      live.phase === "ok"
        ? live.stations
        : SAMPLE_STATIONS.map((s) => ({ ...s, distanceM: haversineM(BASE.lat, BASE.lng, s.lat, s.lng) })).filter((s) => s.distanceM <= radiusM);
    return base.filter((s) => !onlyAvailable || (s.bikes !== null && s.bikes > 0)).sort((a, b) => a.distanceM - b.distanceM);
  }, [live, radiusM, onlyAvailable]);

  // 개발용 미리보기가 '정상'일 때만 실제 상태를 따른다
  const stationState: PreviewState = preview !== "normal" ? preview : live.phase === "loading" ? "loading" : live.phase === "error" ? "error" : "normal";

  const selected = stations.find((s) => s.id === selectedId) ?? null;

  function sampleRoute() {
    setRouteData(SAMPLE_ROUTES);
    setRouteIsSample(true);
    setQueriedAt(kstNow());
    setRouteStep("done");
  }

  async function runRoute(place: Place) {
    if (!selected) return;
    setRouteStep("loading");
    setRouteError(null);
    try {
      const q = new URLSearchParams({ originLat: String(selected.lat), originLng: String(selected.lng), destLat: String(place.lat), destLng: String(place.lng) });
      const j = (await (await fetch(`/api/routes?${q}`)).json()) as ApiEnvelope<{ routes: RoutePath[]; failed: { label: string; message: string }[] }>;
      if (j.status === "ok" && j.data) {
        setRouteData(j.data.routes);
        setRouteIsSample(false);
        setQueriedAt(kstTime(j.fetchedAt));
        setRouteFetchedAt(j.fetchedAt);
        const failed = j.data.failed;
        if (failed.length > 0) setRouteError(`${failed.map((f) => f.label).join(", ")} 경로는 가져오지 못했습니다: ${failed[0].message}`);
        setRouteStep("done");
      } else if (j.status === "unavailable") {
        sampleRoute();
      } else {
        setRouteStep("idle");
        setRouteError(j.message ?? "경로를 가져오지 못했습니다.");
      }
    } catch {
      setRouteStep("idle");
      setRouteError("서버에 연결하지 못했습니다.");
    }
  }

  async function findRoute() {
    setFormError(null);
    setRouteError(null);
    if (!selected) return setFormError("출발 대여소를 목록이나 지도에서 먼저 선택해 주세요.");
    const q = dest.trim();
    if (q.length < 2) return setFormError("목적지를 2글자 이상 입력해 주세요.");
    if (destPlace) return runRoute(destPlace);

    setRouteStep("loading");
    try {
      const j = (await (await fetch(`/api/places?query=${encodeURIComponent(q)}`)).json()) as ApiEnvelope<{ places: Place[] }>;
      if (j.status === "unavailable") return sampleRoute(); // 카카오 키 없음 → 예시 경로로 화면 확인
      setRouteStep("idle");
      if (j.status !== "ok" || !j.data) return setFormError(j.message ?? "장소 검색에 실패했습니다.");
      if (j.data.places.length === 0) return setFormError("검색 결과가 없습니다. 다른 이름으로 검색해 보세요.");
      setPlaces(j.data.places);
      setFormError("목적지를 아래 목록에서 골라 주세요.");
    } catch {
      setRouteStep("idle");
      setFormError("서버에 연결하지 못했습니다.");
    }
  }

  function pickPlace(p: Place) {
    setDestPlace(p);
    setDest(p.name);
    setPlaces(null);
    setFormError(null);
    void runRoute(p);
  }

  const mapRoutes = routeStep === "done" && !routeIsSample && preview === "normal" ? routeData : null;

  // 실제 경로가 있고 사고다발지역도 실제로 불러왔을 때만 경로-사고지점 거리를 계산한다. 하나라도 없으면 null(조회 불가)
  const routesForCompare: RoutePath[] = useMemo(() => {
    if (routeIsSample) return routeData;
    return routeData.map((r) => {
      if (hs.phase !== "ok" || !r.path || r.path.length < 2) return { ...r, hotspotDistancesM: null };
      const d = hs.items.map((h) => pointToPolylineM(h, r.path!)).filter((x): x is number => x !== null && x <= 1000);
      return { ...r, hotspotDistancesM: d };
    });
  }, [routeData, routeIsSample, hs]);

  // 사고다발지역 패널: 경로가 있으면 경로 주변, 없으면 기준 위치 반경 안
  const hsView = useMemo(() => {
    if (hs.phase !== "ok") return { items: SAMPLE_HOTSPOTS, label: "" };
    if (mapRoutes) {
      const items = hs.items
        .map((h) => {
          const ds = mapRoutes.map((r) => (r.path ? pointToPolylineM(h, r.path) : null)).filter((x): x is number => x !== null);
          return ds.length ? { ...h, distanceM: Math.min(...ds) } : null;
        })
        .filter((h): h is Hotspot & { distanceM: number } => h !== null && h.distanceM <= rangeM)
        .sort((a, b) => a.distanceM - b.distanceM);
      return { items, label: "경로에서" };
    }
    const items = hs.items
      .map((h) => ({ ...h, distanceM: haversineM(BASE.lat, BASE.lng, h.lat, h.lng) }))
      .filter((h) => h.distanceM <= Math.max(radiusM, 2000))
      .sort((a, b) => a.distanceM - b.distanceM);
    return { items, label: "기준 위치에서" };
  }, [hs, mapRoutes, rangeM, radiusM]);
  const hsState: PreviewState = preview !== "normal" ? preview : hs.phase === "loading" ? "loading" : hs.phase === "error" ? "error" : "normal";

  // AI 요약 입력: 실제(예시 아님) 경로 조회 결과가 있을 때만 만든다. 사고다발지역·날씨를 못 불러왔으면 '조회 불가'(null)로 전달
  const aiInput: SummaryInput | null = useMemo(() => {
    if (routeStep !== "done" || routeIsSample || preview !== "normal" || routesForCompare.length === 0) return null;
    return {
      origin: (selected ? selected.name : BASE.name).slice(0, 80),
      destination: (destPlace?.name ?? "").slice(0, 80),
      rangeM,
      routes: routesForCompare.slice(0, 4).map((r) => ({
        label: r.label.slice(0, 30),
        distanceM: r.distanceM,
        durationMin: r.durationMin,
        hotspotsNear: r.hotspotDistancesM === null ? null : r.hotspotDistancesM.filter((x) => x <= rangeM).length,
      })),
      hotspotYear: hs.phase === "ok" ? hs.year : null,
      weather: wx.phase === "ok" ? wx.data : null,
    };
  }, [routeStep, routeIsSample, preview, routesForCompare, selected, destPlace, rangeM, hs, wx]);

  const sources: SourceRow[] = [
    live.phase === "ok"
      ? { name: "따릉이 대여소·잔여 수량", provider: "서울 열린데이터광장", basis: "서울시 실시간 대여정보 (현장과 다를 수 있음)", fetchedAt: kstTime(live.fetchedAt), status: "ok" }
      : live.phase === "error"
        ? { ...SAMPLE_SOURCES[0], basis: live.message, status: "error" }
        : SAMPLE_SOURCES[0],
    routeIsSample
      ? routeError
        ? { ...SAMPLE_SOURCES[1], basis: routeError, status: "error" }
        : routeStep === "done"
          ? SAMPLE_SOURCES[1]
          : { ...SAMPLE_SOURCES[1], basis: "경로를 찾으면 표시됩니다", status: "pending" }
      : { name: "자전거 경로", provider: "카카오 모빌리티", basis: "조회 시점 기준 경로", fetchedAt: routeFetchedAt ? kstTime(routeFetchedAt) : null, status: "ok" },
    hs.phase === "ok"
      ? { name: "사고다발지역", provider: "도로교통공단", basis: `${hs.year}년 통계 (과거 통계, 서버 하루 캐시)${hs.failedGu.length ? `. 누락: ${hs.failedGu.join(", ")}` : ""}`, fetchedAt: kstTime(hs.fetchedAt), status: "ok" }
      : hs.phase === "error"
        ? { ...SAMPLE_SOURCES[2], basis: hs.message, status: "error" }
        : SAMPLE_SOURCES[2],
    wx.phase === "ok"
      ? { name: "기상예보", provider: "기상청 단기예보", basis: `${wx.data.announcedAt} 기준 예보값`, fetchedAt: kstTime(wx.fetchedAt), status: "ok" }
      : wx.phase === "error"
        ? { ...SAMPLE_SOURCES[3], basis: wx.message, status: "error" }
        : SAMPLE_SOURCES[3],
  ];

  // 입력 순서: ① 출발 대여소 → ② 목적지 → ③ 경로 비교 → ④ 경로 주변 사고다발지역
  const done = [selected !== null, destPlace !== null || (routeStep === "done" && routeIsSample), routeStep === "done", routeStep === "done"];
  const current = done.findIndex((x) => !x);
  const stepOf = (i: number): StepState => (done[i] ? (i === 3 ? "now" : "done") : i === current ? "now" : "todo");
  const liveCount = sources.filter((r) => r.status === "ok").length;

  return (
    <div className="app">
      <div className="map-layer">
        {jsKey && !mapFailed ? (
          <KakaoMap
            appKey={jsKey}
            center={{ lat: BASE.lat, lng: BASE.lng }}
            stations={stations}
            selectedId={selectedId}
            radiusM={radiusM}
            routes={mapRoutes}
            hotspots={hs.phase === "ok" ? hsView.items : []}
            origin={selected ? { lat: selected.lat, lng: selected.lng } : null}
            dest={destPlace}
            onSelect={setSelectedId}
            onLoadError={() => setMapFailed(true)}
          />
        ) : (
          <MapPanel stations={stations} selectedId={selectedId} radiusM={radiusM} showRoutes={routeStep === "done" && preview === "normal"} onSelect={setSelectedId} />
        )}
      </div>

      {(!jsKey || mapFailed) && (
        <p className="map-alert glass" role={mapFailed ? "alert" : "note"}>
          {mapFailed
            ? "카카오 지도를 불러오지 못해 예시 지도를 보여줍니다. NEXT_PUBLIC_KAKAO_JS_KEY와 JavaScript SDK 도메인 등록을 확인해 주세요."
            : "카카오 지도 키가 없어 예시 지도를 보여줍니다. 위치와 경로는 실제가 아닙니다."}
        </p>
      )}

      <header className="topbar">
        <div className="pill glass brand">
          <span className="brand-mark" aria-hidden="true"><Bike size={18} strokeWidth={2.4} /></span>
          <span>
            <h1 className="brand-name">DDAREUNGI</h1>
            <span className="brand-status">{liveCount === 0 ? "예시 데이터로 보는 중" : `실제 데이터 ${liveCount}/${sources.length}개 연결`}</span>
          </span>
        </div>
        <div className="top-r">
          <WeatherPill
            phase={preview === "loading" || wx.phase === "loading" ? "loading" : preview === "error" || wx.phase === "error" ? "error" : wx.phase === "ok" ? "ok" : "sample"}
            weather={wx.phase === "ok" ? wx.data : SAMPLE_WEATHER}
            message={wx.phase === "error" ? wx.message : undefined}
          />
          <details className="dev">
            <summary className="icon-btn glass" aria-label="연결 설정과 화면 상태 미리보기"><Settings2 size={20} aria-hidden="true" /></summary>
            <div className="dev-pop glass strong">
              <section aria-labelledby="pv-h">
                <h3 className="h3" id="pv-h">화면 상태 미리보기 (개발용)</h3>
                <div className="seg" role="group" aria-label="화면 상태 미리보기">
                  {PREVIEWS.map((p) => (
                    <button key={p.id} aria-pressed={preview === p.id} onClick={() => setPreview(p.id)}>{p.label}</button>
                  ))}
                </div>
              </section>
              <SetupChecklist />
            </div>
          </details>
        </div>
      </header>

      <div className="sheet">
        <aside className="rail rail-l" aria-label="출발지와 목적지 입력">
          <StationList
            step={stepOf(0)}
            state={stationState}
            stations={stations}
            selectedId={selectedId}
            radiusM={radiusM}
            onlyAvailable={onlyAvailable}
            basis={live.phase === "ok" ? `${kstTime(live.fetchedAt).replace(" KST", "")} 기준` : live.phase === "unavailable" ? "예시" : ""}
            errorText={live.phase === "error" ? live.message : undefined}
            onRadius={setRadiusM}
            onOnlyAvailable={setOnlyAvailable}
            onSelect={setSelectedId}
          />

          <section className="panel glass" aria-labelledby="q-h">
            <div className="phead">
              <Step n={2} state={stepOf(1)} />
              <h2 id="q-h">목적지</h2>
            </div>
            <p className="origin">
              <span className="muted">출발</span>
              {selected ? <b>{selected.name}</b> : <span className="muted">위 목록이나 지도에서 대여소를 고르세요</span>}
            </p>
            <div className="input-wrap">
              <Search size={18} aria-hidden="true" />
              <label htmlFor="dest" className="sr">목적지</label>
              <input id="dest" className="input" placeholder="예: 서울숲, 광화문" value={dest} onChange={(e) => { setDest(e.target.value); setDestPlace(null); setPlaces(null); }} onKeyDown={(e) => e.key === "Enter" && findRoute()} />
            </div>
            {formError && <p role="alert" className="msg">{formError}</p>}
            {places && (
              <ul className="list" style={{ marginBottom: 10, maxHeight: 200, overflowY: "auto" }}>
                {places.map((p) => (
                  <li key={p.id}>
                    <button className="row" onClick={() => pickPlace(p)}>
                      <span>
                        <span className="row-name">{p.name}</span>
                        <span className="row-sub">{p.address || "주소 정보 없음"}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {routeError && <p role="alert" className="msg">{routeError}</p>}
            <button className="btn" onClick={findRoute} disabled={routeStep === "loading"}>
              {routeStep === "loading" ? "경로 찾는 중" : "경로 찾기"}
            </button>
          </section>
        </aside>

        <aside className="rail rail-r" aria-label="경로 비교 결과">
          <RouteCompare step={stepOf(2)} state={preview} phase={routeStep} routes={routesForCompare} sample={routeIsSample} partial={hs.phase === "ok" && hs.failedGu.length > 0} rangeM={rangeM} onRange={setRangeM} queriedAt={queriedAt?.replace(" KST", "") ?? null}>
            <AiCard input={aiInput} />
          </RouteCompare>
          <Hotspots step={stepOf(3)} state={hsState} items={hsView.items} onRoute={hsView.label === "경로에서"} sample={hs.phase !== "ok"} year={hs.phase === "ok" ? hs.year : undefined} missing={hs.phase === "ok" ? hs.failedGu : []} errorText={hs.phase === "error" ? hs.message : undefined} />
        </aside>

        <SourceDock rows={sources} />
      </div>
    </div>
  );
}
