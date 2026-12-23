/** 사용자에게 그대로 보여 줘도 되는 오류. 인증키가 든 URL 은 절대 담지 않는다. */
export class UserError extends Error {}

/** 1초에 limit 회까지만 통과시킨다. */
export class RateLimiter {
  private times: number[] = [];
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly limit: number, private readonly windowMs = 1000) {}

  wait(): Promise<void> {
    this.queue = this.queue.then(async () => {
      if (this.times.length >= this.limit) {
        const delay = this.times[0]! + this.windowMs - Date.now();
        if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
        this.times.shift();
      }
      this.times.push(Date.now());
    });
    return this.queue;
  }
}

export function buildUrl(base: string, path: string, params: Record<string, string>): string {
  return `${base}${path}?${new URLSearchParams(params)}`;
}

/** 키가 쿼리스트링에 실리므로 다른 주소로 넘기는 리다이렉트는 따라가지 않는다. */
export async function getBytes(url: string, service: string, maxBytes = 40 * 1024 * 1024): Promise<Uint8Array> {
  try {
    const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new UserError(`${service} 호출에 실패했습니다 (HTTP ${res.status}).`);
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of res.body ?? []) {
      size += chunk.length;
      if (size > maxBytes) throw new UserError(`${service} 응답이 너무 큽니다.`);
      chunks.push(chunk);
    }
    return new Uint8Array(Buffer.concat(chunks));
  } catch (error) {
    if (error instanceof UserError) throw error;
    throw new UserError(`${service}에 연결하지 못했습니다. 잠시 후 다시 시도하세요.`);
  }
}

export async function getText(url: string, service: string): Promise<string> {
  return new TextDecoder().decode(await getBytes(url, service));
}
