import { XMLParser } from "fast-xml-parser";
import { buildUrl, getText, RateLimiter, UserError } from "./http.js";

export type Json = Record<string, unknown>;
export type KiprisCall = (path: string, params: Record<string, string>, legacy?: boolean) => Promise<Json>;

// 번호의 앞자리 0 이 사라지지 않도록 모든 값을 문자열로 둔다.
const parser = new XMLParser({ parseTagValue: false, ignoreAttributes: true });

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

function findText(value: unknown, key: string): string | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findText(item, key);
      if (found) return found;
    }
  } else if (isObject(value)) {
    if (typeof value[key] === "string" && value[key]) return value[key];
    return findText(Object.values(value), key);
  }
  return undefined;
}

export function parseKipris(xml: string): Json {
  let parsed: Json;
  try {
    parsed = parser.parse(xml) as Json;
  } catch {
    throw new UserError("KIPRIS Plus 응답을 읽지 못했습니다.");
  }
  const root = Object.entries(parsed).find(([key]) => !key.startsWith("?"))?.[1];
  if (!isObject(root)) throw new UserError("KIPRIS Plus가 예상과 다른 응답을 보냈습니다.");

  const code = findText(root.header ?? root.cmmMsgHeader, "resultCode") ?? findText(root.cmmMsgHeader, "returnReasonCode");
  if (code === "20") return {};
  if (code && code !== "00") {
    const message = findText(root.header, "resultMsg") ?? findText(root.cmmMsgHeader, "returnAuthMsg") ?? "";
    const hint = code === "30" ? " 인증키가 맞는지, 이 서비스를 활용신청했는지 확인하세요." : "";
    throw new UserError(`KIPRIS Plus 오류 ${code}: ${message}${hint}`);
  }
  if (!("header" in root) && !("body" in root)) throw new UserError("KIPRIS Plus가 예상과 다른 응답을 보냈습니다.");
  return isObject(root.body) ? root.body : {};
}

/**
 * KIPRIS Plus 는 서비스마다 주소와 키 파라미터 이름이 다르다.
 * 새 주소는 openapi/rest + accessKey, 옛 주소는 kipo-api/kipi + ServiceKey 를 쓴다.
 */
export function createKipris(key: string): KiprisCall {
  const limiter = new RateLimiter(10);
  return async (path, params, legacy = false) => {
    await limiter.wait();
    const base = `https://plus.kipris.or.kr/${legacy ? "kipo-api/kipi" : "openapi/rest"}/`;
    const url = buildUrl(base, path, { ...params, [legacy ? "ServiceKey" : "accessKey"]: key });
    return parseKipris(await getText(url, "KIPRIS Plus"));
  };
}
