import assert from "node:assert/strict";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { readConfig } from "../dist/config.js";
import { findFiles, isKiprisFile, pickPages } from "../dist/documents.js";
import { parseKipris } from "../dist/kipris.js";
import { normalizeNumber, patentNumber } from "../dist/numbers.js";
import { parsePatentro } from "../dist/patentro.js";
import { createServer, toResultText } from "../dist/server.js";

test("번호를 13자리로 맞춘다", () => {
  assert.equal(normalizeNumber("10-2023-0012345"), "1020230012345");
  assert.equal(normalizeNumber("10-1234567"), "1012345670000");
  assert.throws(() => normalizeNumber("12345"));
  assert.throws(() => patentNumber("40-2020-0012345"), /특허나 실용신안/);
});

test("KIPRIS 응답: 앞자리 0 유지, 결과 없음, 오류", () => {
  const xml = (code, body) => `<?xml version="1.0"?><response><header><resultCode>${code}</resultCode><resultMsg>M</resultMsg></header>${body}</response>`;
  assert.deepEqual(parseKipris(xml("00", "<body><n>0012</n></body>")), { n: "0012" });
  assert.deepEqual(parseKipris(xml("", "<body><n>1</n></body>")), { n: "1" });
  assert.deepEqual(parseKipris(xml("20", "")), {});
  assert.throws(() => parseKipris(xml("30", "")), /활용신청/);
  assert.throws(() => parseKipris("<html><p>점검</p></html>"), /예상과 다른/);
});

test("특허로 응답: 내부 필드 제거, 결과 없음, 15건 안내, 오류", () => {
  const ok = parsePatentro(JSON.stringify({ procResult: "true", errorType: "000", resultListData: Array(15).fill({ a: 1, encIv: "x" }) }));
  assert.deepEqual(ok.resultListData[0], { a: 1 });
  assert.match(ok.note, /15건/);
  assert.equal(parsePatentro('{"procResult":"false","errorType":"001"}').count, 0);
  assert.throws(() => parsePatentro('{"procResult":"false","errorType":"002","errorMsg":"E"}'), /002/);
});

test("KIPRIS 파일 주소만 받는다", () => {
  const url = "http://plus.kipris.or.kr/a.pdf";
  assert.ok(isKiprisFile(url));
  for (const bad of ["http://evil.test/a.pdf", "http://plus.kipris.or.kr.evil.test/a", "http://u@plus.kipris.or.kr/a", "file:///etc/passwd"]) assert.ok(!isKiprisFile(bad));
  assert.deepEqual(findFiles({ items: { item: [{ docName: "a.pdf", path: url }] } }, "공보"), [{ title: "공보", name: "a.pdf", url }]);
});

test("공보를 쪽 단위로 나눈다", () => {
  assert.equal(pickPages(["a".repeat(50), "b".repeat(50)], 1, 80).toPage, 1);
  assert.equal(pickPages(["a", "b"], 1, 80).toPage, 2);
});

test("결과에서 키를 가린다", () => {
  assert.ok(!toResultText({ url: "?accessKey=ab%2Fcd&x=ab/cd" }, ["ab/cd"]).match(/ab(%2F|\/)cd/));
});

test("설정한 키에 맞는 도구만 조회 전용으로 노출한다", async () => {
  const names = async (env) => {
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "1" });
    await Promise.all([createServer(readConfig(env)).connect(a), client.connect(b)]);
    const { tools } = await client.listTools();
    assert.ok(tools.every((t) => t.annotations?.readOnlyHint));
    const bad = await client.callTool({ name: tools[0].name, arguments: {} });
    assert.ok(bad.isError);
    await client.close();
    return tools.map((t) => t.name);
  };
  const kipris = await names({ KIPRIS_API_KEY: "k", PATENTRO_API_KEY: "대리인 코드 없음" });
  assert.equal(kipris.length, 11);
  assert.ok(kipris.every((n) => n.startsWith("kipris_")));
  assert.equal((await names({ KIPRIS_API_KEY: "k", PATENTRO_API_KEY: "p", PATENTRO_AGENT_CODE: "9" })).length, 20);
});
