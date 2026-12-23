#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "./config.js";
import { createServer } from "./server.js";

// stdout 은 MCP 통신에 쓰이므로 안내는 모두 stderr 로 보낸다.
const config = loadConfig();
if (!config.kiprisKey && !config.patentro) {
  console.error("인증키가 없습니다. .env.example을 .env로 복사해 KIPRIS_API_KEY를 넣으세요.");
  process.exit(1);
}
await createServer(config).connect(new StdioServerTransport());
