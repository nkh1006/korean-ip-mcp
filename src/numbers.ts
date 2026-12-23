import { UserError } from "./http.js";

export type Right = "patent" | "design" | "trademark";

const RIGHTS: Record<string, Right> = { "10": "patent", "20": "patent", "30": "design", "40": "trademark" };

/** 하이픈 등을 떼고 13자리로 맞춘다. 9자리 등록번호(10-1234567)는 뒤에 0000 을 붙인다. */
export function normalizeNumber(input: string): string {
  let digits = input.replace(/[\s.-]/g, "");
  if (/^\d{9}$/.test(digits)) digits += "0000";
  if (!/^\d{13}$/.test(digits)) {
    throw new UserError("번호를 알아볼 수 없습니다. 입력 예: 출원·공개번호 10-2023-0012345, 등록번호 10-1234567");
  }
  return digits;
}

export function rightOf(applicationNumber: string): Right {
  const right = RIGHTS[applicationNumber.slice(0, 2)];
  if (!right) throw new UserError("지원하지 않는 출원번호입니다. 첫 두 자리가 10, 20, 30, 40 중 하나여야 합니다.");
  return right;
}

export function patentNumber(input: string): string {
  const no = normalizeNumber(input);
  if (rightOf(no) !== "patent") throw new UserError("특허나 실용신안 출원번호(10 또는 20으로 시작)를 넣어 주세요.");
  return no;
}
