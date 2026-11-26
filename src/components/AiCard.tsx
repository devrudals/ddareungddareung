"use client";

import { useState } from "react";
import type { ApiEnvelope } from "@/lib/types";
import type { SummaryInput } from "@/lib/ai";

type State = { phase: "idle" } | { phase: "loading" } | { phase: "ok"; text: string; basis: string } | { phase: "unavailable"; message: string } | { phase: "error"; message: string };

interface Props {
  /** 실제 경로 조회 결과가 있을 때만 값이 있다. null이면 버튼을 비활성화한다 */
  input: SummaryInput | null;
}

export function AiCard({ input }: Props) {
  const [st, setSt] = useState<State>({ phase: "idle" });
  const [forInput, setForInput] = useState<string>("");
  const key = input ? JSON.stringify(input) : "";
  // 조회 결과가 바뀌면 이전 요약은 더 이상 맞지 않으므로 숨긴다
  const stale = st.phase === "ok" && forInput !== key;

  async function run() {
    if (!input) return;
    setSt({ phase: "loading" });
    setForInput(key);
    try {
      const r = await fetch("/api/summary", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) });
      const j = (await r.json()) as ApiEnvelope<{ text: string }>;
      if (j.status === "ok" && j.data) setSt({ phase: "ok", text: j.data.text, basis: j.basis ?? "" });
      else if (j.status === "unavailable") setSt({ phase: "unavailable", message: j.message ?? "AI 설정이 필요합니다." });
      else setSt({ phase: "error", message: j.message ?? "AI 설명을 가져오지 못했습니다." });
    } catch {
      setSt({ phase: "error", message: "서버에 연결하지 못했습니다." });
    }
  }

  return (
    <div className="ai-box" aria-live="polite">
      <div className="ai-row">
        <span>{!input ? "실제 경로를 조회하면 AI 설명을 만들 수 있습니다." : "조회 결과만 근거로 요약합니다. 틀릴 수 있습니다."}</span>
        <button className="btn ghost" onClick={run} disabled={!input || st.phase === "loading"}>
          {st.phase === "loading" ? "요약 중" : "AI 설명 만들기"}
        </button>
      </div>
      {st.phase === "ok" && !stale && (
        <>
          <p className="ai-text">{st.text}</p>
          <p>{st.basis}</p>
        </>
      )}
      {stale && <p>조회 결과가 바뀌었습니다. 설명을 다시 만들어 주세요.</p>}
      {st.phase === "unavailable" && <p>{st.message}</p>}
      {st.phase === "error" && <p style={{ color: "var(--red)" }}>AI 설명 불가: {st.message}</p>}
    </div>
  );
}
