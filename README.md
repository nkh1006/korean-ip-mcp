# korean-ip-mcp

한국 특허·실용신안·디자인·상표를 AI에서 조회하는 MCP 서버입니다. **KIPRIS Plus**(공보·검색)와 **특허로 웹서비스**(진행상태·기한)를 한곳에서 씁니다.

- **내 키로 직접 조회:** 인증키는 내 PC의 `.env`에만 있고, 조회할 때 KIPRIS Plus와 특허로에만 전송됩니다. 중간 서버가 없습니다.
- **조회 전용:** 서류 제출이나 수정 기능이 없습니다.
- **공보 본문 읽기:** 공보 PDF에서 글자를 뽑아 청구항까지 AI가 읽을 수 있습니다.

설계에서 고민한 점은 [docs/design.md](docs/design.md)에 정리했습니다.

## 설치

Node.js 22 이상이 필요합니다.

```bash
git clone https://github.com/nkh1006/korean-ip-mcp.git
cd korean-ip-mcp
npm install
npm run build
```

## 인증키 설정

`.env.example`을 `.env`로 복사하고 직접 발급받은 값을 넣습니다.

| 변수 | 필요 여부 | 설명 |
|---|---|---|
| `KIPRIS_API_KEY` | `kipris_*` 도구에 필요 | [KIPRIS Plus](https://plus.kipris.or.kr) 가입 후 사용할 서비스를 활용신청하고 받은 키 |
| `PATENTRO_API_KEY` | `patentro_*` 도구에 필요 | 특허로 웹서비스 인증키 |
| `PATENTRO_AGENT_CODE` | `patentro_*` 도구에 필요 | 인증키와 연결된 대리인 코드 |

키를 넣은 쪽의 도구만 켜집니다. KIPRIS 키만 있어도 쓸 수 있습니다.

> `.env`는 `.gitignore`에 들어 있습니다. 키를 이슈나 커밋에 올리지 마세요.

## 연결

**Claude Code**

```bash
claude mcp add korean-ip -- node /절대경로/korean-ip-mcp/dist/index.js
```

**Claude Desktop** (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "korean-ip": {
      "command": "node",
      "args": ["/절대경로/korean-ip-mcp/dist/index.js"]
    }
  }
}
```

## 도구

### KIPRIS Plus (11개)

| 도구 | 기능 |
|---|---|
| `kipris_search_patents` | 키워드로 특허·실용신안 검색 |
| `kipris_search_by_applicant` | 출원인 이름으로 검색 |
| `kipris_search_by_agent` | 대리인 이름으로 검색 |
| `kipris_search_by_open_number` | 공개번호로 출원번호 찾기 |
| `kipris_search_foreign_patents` | 미국·유럽·일본·중국·PCT 특허 검색 |
| `kipris_get_patent` | 특허·실용신안 서지정보 |
| `kipris_get_international_info` | 기초가 된 PCT 국제출원 정보 |
| `kipris_get_history` | 행정처리 이력 (디자인·상표 포함) |
| `kipris_get_expiration_date` | 존속기간 만료 예정일 |
| `kipris_list_documents` | 공보·결정서 PDF와 도면 링크 |
| `kipris_read_publication` | 공보 PDF 본문 읽기 |

### 특허로 (9개)

| 도구 | 기능 |
|---|---|
| `patentro_get_application` | 출원 기본정보 |
| `patentro_get_application_history` | 출원 이력 |
| `patentro_get_applicant_agent` | 출원인·대리인 정보 |
| `patentro_get_registration` | 등록 기본정보 |
| `patentro_get_registration_history` | 등록 이력 |
| `patentro_get_annual_fee` | 연차료 납부 정보 |
| `patentro_list_application_deadlines` | 출원 통지서 제출기한 |
| `patentro_list_registration_deadlines` | 등록 통지서 제출기한 |
| `patentro_list_exam_request_deadlines` | 심사청구기간 만료 예정 |

기한 도구는 설정한 대리인 코드의 건만 보여 줍니다. 조회한 내용은 연결한 AI 서비스로 전달되므로, 비공개 사건은 소속 기관의 규정을 먼저 확인하세요.

## 질문 예시

- "이차전지 음극재 특허 찾아줘"
- "10-2023-0012345 지금 어떤 상태야?"
- "이 특허 등록공보에서 독립항만 정리해줘"
- "제출기한이 가까운 통지서 보여줘"

## 한계

- 초기 버전입니다. 자동 테스트와 API 연결은 확인했지만, 실제 인증키로 모든 도구를 검증하지는 않았습니다.
- KIPRIS Plus 권한은 서비스별로 나뉩니다. 활용신청하지 않은 서비스는 오류 30이 납니다.
- 특허로 목록은 한 번에 최대 15건입니다.
- 스캔 이미지로 된 공보는 글자를 뽑을 수 없습니다.
- 기한과 권리 상태는 참고용입니다. 중요한 판단 전에는 공식 사이트에서 다시 확인하세요.

특허청, 한국특허정보원과 관련이 없는 비공식 프로젝트입니다.

## 개발

```bash
npm test
```

테스트는 인증키 없이 실행됩니다. 실제 API는 호출하지 않습니다.

## 라이선스

[MIT](LICENSE)
