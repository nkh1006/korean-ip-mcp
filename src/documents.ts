import { extractText, getDocumentProxy } from "unpdf";
import { getBytes, UserError } from "./http.js";
import type { Json, KiprisCall } from "./kipris.js";
import { type Right, rightOf } from "./numbers.js";

interface Source { title: string; path: string; legacy?: boolean }
export interface Doc { title: string; name: string; url: string }

const PAT = "patUtiModInfoSearchSevice"; // KIPRIS 공식 경로의 철자가 Sevice 다
const GRANTED: Source = { title: "등록공보", path: `${PAT}/getAnnFullTextInfoSearch`, legacy: true };
const PUBLISHED: Source = { title: "공개공보", path: `${PAT}/getPubFullTextInfoSearch`, legacy: true };

const SOURCES: Record<Right, Source[]> = {
  patent: [
    GRANTED,
    PUBLISHED,
    { title: "명세서 XML", path: `${PAT}/patentFullTextFileInfo` },
    { title: "대표도면", path: `${PAT}/getReprsntFloorPlanInfoSearch`, legacy: true },
    { title: "거절결정서", path: "IntermediateDocumentREService/advancedSearchInfo" },
    { title: "등록결정서", path: "IntermediateDocumentRGService/bibliographicInfo" },
  ],
  trademark: [
    { title: "출원공고공보", path: "trademarkInfoSearchService/getAnnFullTextInfoSearch", legacy: true },
    { title: "등록공고공보", path: "trademarkInfoSearchService/trademarkRegGazetteInfo" },
    { title: "견본 이미지", path: "trademarkInfoSearchService/getSampleImageInfoSearch", legacy: true },
  ],
  design: [
    { title: "공개공보", path: "designInfoSearchService/designOpeningGazetteInfo" },
    { title: "등록공보", path: "designInfoSearchService/designRegistrationGazetteInfo" },
    { title: "육면도", path: "designInfoSearchService/getSixImageInfoSearch", legacy: true },
  ],
};

// 응답마다 필드 이름이 다르다. 큰 그림을 썸네일보다 먼저 고른다.
const URL_KEYS = ["largePath", "filePath", "FilePath", "path", "smallPath"];
const NAME_KEYS = ["docName", "fileName", "pdfName", "imageName", "FileName"];

export function isKiprisFile(value: unknown): value is string {
  if (typeof value !== "string" || !URL.canParse(value)) return false;
  const url = new URL(value);
  return ["http:", "https:"].includes(url.protocol) && url.hostname === "plus.kipris.or.kr" && !url.username && !url.port;
}

/** 응답의 중첩 깊이가 서비스마다 달라서, 파일 주소가 있는 행을 끝까지 내려가며 찾는다. */
export function findFiles(value: unknown, title: string): Doc[] {
  if (Array.isArray(value)) return value.flatMap((item) => findFiles(item, title));
  if (typeof value !== "object" || value === null) return [];
  const row = value as Json;
  const url = URL_KEYS.map((key) => row[key]).find(isKiprisFile);
  if (!url) return findFiles(Object.values(row), title);
  const name = NAME_KEYS.map((key) => row[key]).find((v): v is string => typeof v === "string" && v !== "") ?? "";
  return [{ title, name, url }];
}

async function collect(kipris: KiprisCall, no: string, sources: Source[]): Promise<{ documents: Doc[]; failed: string[] }> {
  const results = await Promise.allSettled(sources.map((s) => kipris(s.path, { applicationNumber: no }, s.legacy)));
  const documents = new Map<string, Doc>();
  const failed: string[] = [];
  results.forEach((result, i) => {
    const { title } = sources[i]!;
    if (result.status === "rejected") {
      failed.push(`${title}: ${result.reason instanceof UserError ? result.reason.message : "조회 실패"}`);
      return;
    }
    for (const doc of findFiles(result.value, title)) if (!documents.has(doc.url)) documents.set(doc.url, doc);
  });
  return { documents: [...documents.values()], failed };
}

export async function listDocuments(kipris: KiprisCall, no: string): Promise<Json> {
  const { documents, failed } = await collect(kipris, no, SOURCES[rightOf(no)]);
  return { applicationNumber: no, count: documents.length, documents, ...(failed.length > 0 && { failed }) };
}

export function pickPages(pages: string[], startPage: number, maxChars: number): { text: string; toPage: number } {
  let text = "";
  let toPage = startPage;
  for (let page = startPage; page <= pages.length; page++) {
    const body = `[${page}쪽]\n${pages[page - 1]!.trim().slice(0, maxChars)}\n`;
    if (text && text.length + body.length > maxChars) break;
    text += body;
    toPage = page;
  }
  return { text, toPage };
}

export async function readPublication(kipris: KiprisCall, no: string, startPage: number, gazette?: "등록" | "공개"): Promise<Json> {
  const { documents, failed } = await collect(kipris, no, [GRANTED, PUBLISHED]);
  const doc = documents.find((d) => !gazette || d.title.startsWith(gazette));
  if (!doc) {
    if (failed.length > 0) throw new UserError(`공보를 찾지 못했습니다. ${failed.join(" / ")}`);
    throw new UserError(`이 출원번호의 ${gazette ?? ""}공보 PDF가 없습니다. 공개되지 않았거나 KIPRIS에 등록되지 않은 문서입니다.`);
  }

  const bytes = await getBytes(doc.url.replace(/^http:/, "https:"), "KIPRIS 파일");
  if (new TextDecoder().decode(bytes.subarray(0, 4)) !== "%PDF") throw new UserError("KIPRIS가 PDF 대신 다른 응답을 보냈습니다.");
  const { text: pages } = await extractText(await getDocumentProxy(bytes), { mergePages: false });
  if (startPage > pages.length) throw new UserError(`이 공보는 ${pages.length}쪽입니다. startPage를 줄여 주세요.`);

  const { text, toPage } = pickPages(pages, startPage, 20_000);
  return {
    gazette: doc.title,
    link: doc.url,
    totalPages: pages.length,
    fromPage: startPage,
    toPage,
    ...(toPage < pages.length && { nextPage: toPage + 1 }),
    ...(!pages.some((p) => p.trim()) && { note: "글자를 추출하지 못했습니다. 스캔 이미지 공보일 수 있습니다." }),
    text,
  };
}
