const hits = new Map<string, number[]>();

/**
 * 아주 단순한 메모리 기반 제한. 서버리스(Vercel)에서는 인스턴스마다 따로 세므로 완벽하지 않다.
 * AI 키 비용을 보호하는 최소 장치일 뿐이며, 공개 배포 시에는 플랫폼의 요청 제한 기능을 함께 쓰는 것이 좋다.
 */
export function allow(key: string, max = 10, windowMs = 10 * 60_000, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
}
