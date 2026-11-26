"use client";

import { useEffect, useRef, useState } from "react";
import type { Hotspot, RoutePath, Station } from "@/lib/types";

/* eslint-disable @typescript-eslint/no-explicit-any -- 카카오 SDK는 전역 객체라 타입 선언 없이 최소한으로만 사용한다 */
declare global {
  interface Window {
    kakao?: any;
  }
}

interface Props {
  appKey: string;
  center: { lat: number; lng: number };
  stations: Station[];
  selectedId: string | null;
  radiusM: number;
  routes: RoutePath[] | null;
  hotspots: Hotspot[];
  origin: { lat: number; lng: number } | null;
  dest: { name: string; lat: number; lng: number } | null;
  onSelect: (id: string) => void;
  onLoadError: () => void;
}

let sdkPromise: Promise<void> | null = null;

/** SDK를 autoload=false로 한 번만 불러온다 (kakao.maps.load 콜백 이후에만 지도 객체 사용 가능) */
function loadKakao(appKey: string): Promise<void> {
  if (window.kakao?.maps?.Map) return Promise.resolve();
  if (!sdkPromise) {
    sdkPromise = new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(appKey)}&autoload=false`;
      s.async = true;
      s.onload = () => (window.kakao?.maps?.load ? window.kakao.maps.load(() => resolve()) : reject(new Error("kakao.maps.load 없음")));
      s.onerror = () => {
        sdkPromise = null;
        reject(new Error("SDK 로드 실패"));
      };
      document.head.appendChild(s);
    });
  }
  return sdkPromise;
}

// 경로 비교 패널(ROUTE_COLOR)과 같은 색. 밝은 지도 위에서 보이도록 흰 테두리 선을 먼저 깐다
const ROUTE_STYLE: Record<string, { color: string; weight: number }> = {
  "bike-only": { color: "#12824a", weight: 7 },
  shortest: { color: "#b8235a", weight: 5 },
};

/** 떠 있는 패널에 가리지 않도록 화면 너비에 맞춘 여백(px): 위, 오른쪽, 아래, 왼쪽 */
function viewPadding(): [number, number, number, number] {
  const w = window.innerWidth;
  if (w >= 1280) return [96, 420, 80, 400];
  if (w >= 1024) return [96, 380, 80, 360];
  return [72, 24, 24, 24];
}

export function KakaoMap({ appKey, center, stations, selectedId, radiusM, routes, hotspots, origin, dest, onSelect, onLoadError }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const layers = useRef<{ stations: any[]; circle: any; routes: any[]; marks: any[]; hotspots: any[] }>({ stations: [], circle: null, routes: [], marks: [], hotspots: [] });
  const [ready, setReady] = useState(false);

  // 1) SDK 로드 + 지도 생성
  useEffect(() => {
    let cancelled = false;
    loadKakao(appKey)
      .then(() => {
        if (cancelled || !box.current) return;
        const k = window.kakao.maps;
        map.current = new k.Map(box.current, { center: new k.LatLng(center.lat, center.lng), level: 5 });
        // 카카오 로고·저작권 표시는 가리면 안 되므로 패널이 없는 왼쪽 아래에 둔다
        if (k.CopyrightPosition && map.current.setCopyrightPosition) map.current.setCopyrightPosition(k.CopyrightPosition.BOTTOMLEFT, true);
        setReady(true);
      })
      .catch(() => !cancelled && onLoadError());
    return () => {
      cancelled = true;
    };
    // 지도는 한 번만 만든다 (center는 최초 중심 좌표일 뿐)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appKey]);

  // 1-2) 창 크기가 바뀌면 지도 다시 그리기
  useEffect(() => {
    if (!ready || !box.current) return;
    const ro = new ResizeObserver(() => map.current?.relayout());
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [ready]);

  // 2) 반경 원 + 대여소 마커
  useEffect(() => {
    if (!ready || !map.current) return;
    const k = window.kakao.maps;
    const L = layers.current;
    L.stations.forEach((o) => o.setMap(null));
    L.stations = [];
    L.circle?.setMap(null);

    L.circle = new k.Circle({
      center: new k.LatLng(center.lat, center.lng),
      radius: radiusM,
      strokeWeight: 1,
      strokeColor: "#12824a",
      strokeOpacity: 0.7,
      strokeStyle: "dash",
      fillColor: "#12824a",
      fillOpacity: 0.06,
    });
    L.circle.setMap(map.current);

    for (const s of stations) {
      const el = document.createElement("button");
      const active = s.id === selectedId;
      el.type = "button";
      // 키보드 사용자는 같은 내용의 ① 목록을 쓰므로, 지도 위 표시 수십 개를 Tab 순서에서 뺀다
      el.tabIndex = -1;
      el.setAttribute("aria-label", `${s.name} 대여 가능 ${s.bikes === null ? "정보 없음" : s.bikes + "대"}`);
      el.textContent = s.bikes === null ? "?" : String(s.bikes);
      el.className = `mk${s.bikes === null ? " none" : s.bikes === 0 ? " zero" : ""}${active ? " on" : ""}`;
      el.addEventListener("click", () => onSelect(s.id));
      const ov = new k.CustomOverlay({ position: new k.LatLng(s.lat, s.lng), content: el, yAnchor: 0.5, xAnchor: 0.5, zIndex: active ? 5 : 3 });
      ov.setMap(map.current);
      L.stations.push(ov);
    }
  }, [ready, stations, selectedId, radiusM, center.lat, center.lng, onSelect]);

  // 2-2) 사고다발지역 표시 (주황 경고 표시, 과거 통계)
  useEffect(() => {
    if (!ready || !map.current) return;
    const k = window.kakao.maps;
    const L = layers.current;
    L.hotspots.forEach((o) => o.setMap(null));
    L.hotspots = hotspots.map((h) => {
      const el = document.createElement("div");
      el.textContent = "!";
      el.title = `${h.name} · ${h.year}년 ${h.accidents ?? "?"}건 (과거 통계)`;
      el.className = "mk-hs";
      const ov = new k.CustomOverlay({ position: new k.LatLng(h.lat, h.lng), content: el, zIndex: 2 });
      ov.setMap(map.current);
      return ov;
    });
  }, [ready, hotspots]);

  // 3) 경로 + 출발/도착 표시, 화면 맞추기
  useEffect(() => {
    if (!ready || !map.current) return;
    const k = window.kakao.maps;
    const L = layers.current;
    L.routes.forEach((o) => o.setMap(null));
    L.marks.forEach((o) => o.setMap(null));
    L.routes = [];
    L.marks = [];

    const bounds = new k.LatLngBounds();
    let hasPath = false;
    for (const r of routes ?? []) {
      if (!r.path || r.path.length < 2) continue;
      const path = r.path.map((p) => new k.LatLng(p.lat, p.lng));
      const st = ROUTE_STYLE[r.id] ?? ROUTE_STYLE.shortest;
      const casing = new k.Polyline({ path, strokeWeight: st.weight + 4, strokeColor: "#ffffff", strokeOpacity: 0.95 });
      const line = new k.Polyline({ path, strokeWeight: st.weight, strokeColor: st.color, strokeOpacity: 0.95 });
      casing.setMap(map.current);
      line.setMap(map.current);
      L.routes.push(casing, line);
      path.forEach((p: any) => bounds.extend(p));
      hasPath = true;
    }
    const label = (text: string, p: { lat: number; lng: number }, cls: string) => {
      const el = document.createElement("div");
      el.textContent = text;
      el.className = `mk-label ${cls}`;
      const ov = new k.CustomOverlay({ position: new k.LatLng(p.lat, p.lng), content: el, yAnchor: 2.2, zIndex: 10 });
      ov.setMap(map.current);
      L.marks.push(ov);
      bounds.extend(new k.LatLng(p.lat, p.lng));
    };
    if (hasPath && origin) label("출발", origin, "start");
    if (hasPath && dest) label(`도착 ${dest.name}`, dest, "");
    const [t, r, b, l] = viewPadding();
    if (hasPath) map.current.setBounds(bounds, t, r, b, l);
    else if (L.circle) map.current.setBounds(L.circle.getBounds(), t, r, b, l);
  }, [ready, routes, origin, dest, radiusM]);

  return <div ref={box} className="map-canvas" role="region" aria-label="카카오 지도. 대여소 표시를 누르면 출발 대여소로 선택됩니다" />;
}
