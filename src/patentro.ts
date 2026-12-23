import { buildUrl, getText, UserError } from "./http.js";
import type { Json } from "./kipris.js";

export type PatentroCall = (path: string, params?: Record<string, string>) => Promise<Json>;

const INTERNAL_FIELDS = ["encIv", "encyptKey", "errorType", "procResult"];
const MAX_ROWS = 15;

export function parsePatentro(text: string): Json {
  let data: Json;
  try {
    data = JSON.parse(text) as Json;
  } catch {
    throw new UserError("특허로가 예상과 다른 응답을 보냈습니다.");
  }
  const code = String(data.errorType ?? "");
  if (code === "001") return { count: 0, note: "조회된 데이터가 없거나 이 대리인 코드로 볼 수 없는 건입니다." };
  if (String(data.procResult) !== "true" || code !== "000") {
    throw new UserError(`특허로 오류 ${code}: ${String(data.errorMsg ?? "")}`);
  }

  const clean = (row: Json): Json => Object.fromEntries(Object.entries(row).filter(([key]) => !INTERNAL_FIELDS.includes(key)));
  const result = clean(data);
  if (Array.isArray(data.resultListData)) {
    result.resultListData = data.resultListData.map((row) => clean(row as Json));
    if (data.resultListData.length >= MAX_ROWS) {
      result.note = "특허로 목록은 한 번에 15건까지만 나옵니다. 실제로는 더 있을 수 있습니다.";
    }
  }
  return result;
}

export function createPatentro(key: string, agentCode: string): PatentroCall {
  return async (path, params = {}) => {
    const url = buildUrl("https://www.patent.go.kr/smart/webservice/", path, { ...params, ctfctKey: key, apagtCd: agentCode });
    return parsePatentro(await getText(url, "특허로"));
  };
}
