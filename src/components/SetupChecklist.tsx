"use client";

import { useEffect, useState } from "react";
import { KEY_SPECS } from "@/lib/keyGuide";

interface StatusPayload {
  keys: Record<string, boolean>;
  provider: string | null;
  model: string | null;
}

/** 어떤 키가 필요하고 어디서 받는지 안내. 키 값은 절대 표시하지 않고 설정 여부만 보여준다. */
export function SetupChecklist() {
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/status")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: StatusPayload) => alive && setStatus(j))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <section aria-labelledby="setup-h">
      <h3 className="h3" id="setup-h">연결 체크리스트</h3>
      <p className="note" style={{ marginTop: 0, marginBottom: 8 }}>.env.local에 입력한 뒤 서버를 다시 시작하세요.</p>
      {failed && <div className="state err" role="alert">설정 상태를 확인하지 못했습니다.</div>}
      <div className="keys">
        {KEY_SPECS.map((k) => {
          const set = status?.keys[k.env];
          return (
            <div className="key" key={k.env}>
              <div className="key-top">
                <span><code>{k.env}</code>{k.optional ? " (선택)" : ""}</span>
                <span className={`pill-s ${set ? "yes" : "no"}`}>{status ? (set ? "설정됨" : "미설정") : "확인 중"}</span>
              </div>
              <p><b>{k.label}</b> · {k.stage}단계 · {k.needFor}</p>
              <p>발급처: <a href={k.url} target="_blank" rel="noreferrer noopener">{k.where}</a> — {k.how}</p>
              {k.browserExposed && <p>※ 브라우저에 노출되는 키입니다. 허용 도메인 등록이 필수입니다.</p>}
            </div>
          );
        })}
      </div>
      <p className="note">
        AI 설명: {status?.provider ?? "제공자 미설정"} / {status?.model ?? "모델 미설정"}
      </p>
    </section>
  );
}
