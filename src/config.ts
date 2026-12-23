import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

export interface Config {
  kiprisKey?: string;
  patentro?: { key: string; agentCode: string };
}

export function readConfig(env: NodeJS.ProcessEnv): Config {
  const value = (name: string) => env[name]?.trim() || undefined;
  const key = value("PATENTRO_API_KEY");
  const agentCode = value("PATENTRO_AGENT_CODE");
  return {
    kiprisKey: value("KIPRIS_API_KEY"),
    patentro: key && agentCode ? { key, agentCode } : undefined,
  };
}

/** MCP 클라이언트마다 실행 폴더가 다르므로 .env 는 항상 프로젝트 폴더에서 찾는다. */
export function loadConfig(): Config {
  const envFile = fileURLToPath(new URL("../.env", import.meta.url));
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  return readConfig(process.env);
}
