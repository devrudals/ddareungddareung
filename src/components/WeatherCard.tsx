import { CloudSun } from "lucide-react";
import type { Weather } from "@/lib/types";

interface Props {
  phase: "loading" | "ok" | "sample" | "error";
  weather: Weather;
  message?: string;
}

/** 상단 오른쪽 기상예보 알약. 예보값이며 현재 실측값이 아니다 */
export function WeatherPill({ phase, weather, message }: Props) {
  if (phase === "loading") return <div className="pill glass wx" aria-busy="true"><CloudSun size={20} aria-hidden="true" /><span className="wx-meta">예보 불러오는 중</span></div>;
  if (phase === "error") return <div className="pill glass wx err" role="alert" title={message}><CloudSun size={20} aria-hidden="true" />예보 조회 불가</div>;
  return (
    <div className="pill glass wx" aria-label="출발지 기상예보">
      <CloudSun size={22} aria-hidden="true" />
      <span className="wx-temp num">{weather.tempC === null ? "—" : `${weather.tempC}°`}</span>
      <span className="wx-pop num">강수 {weather.popPct === null ? "—" : `${weather.popPct}%`}</span>
      <span className="wx-meta">
        {weather.targetAt}
        <br />
        {weather.announcedAt}
      </span>
      {phase === "sample" && <span className="tag">예시</span>}
    </div>
  );
}
