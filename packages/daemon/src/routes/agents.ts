import {
  GetAgentsQuerySchema,
  PutAgentConfigRequestSchema,
  type GetAgentsResponse,
  type PutAgentConfigResponse,
} from '@csspicker/shared';
import { readJson, sendJson, sendZodError } from '../http/json.js';
import type { Route } from '../http/router.js';
import { selectActiveAgent, type AgentConfigStore } from '../runner/agent-config-store.js';
import { toDetectedAgent, type AgentDiscovery } from '../runner/discovery.js';
import { FORBIDDEN_BODY } from '../security.js';

// INT-20261215-140846 FR-01·FR-02 — GET /agents · PUT /agents/config (토큰 인증 기본 경로).
export type AgentsRouteDeps = {
  readonly discovery: AgentDiscovery;
  readonly config: AgentConfigStore;
};

const AGENT_CONFIG_BODY_LIMIT_BYTES = 16 * 1024;

const queryObject = (url: URL): Record<string, string> => Object.fromEntries(url.searchParams);

export const createAgentsRoutes = ({ discovery, config }: AgentsRouteDeps): Route[] => [
  {
    method: 'GET',
    path: '/agents',
    handler: async ({ res, url }) => {
      const parsed = GetAgentsQuerySchema.safeParse(queryObject(url));
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      const agents = (await discovery.list({ refresh: parsed.data.refresh !== undefined })).map(
        toDetectedAgent,
      );
      const preference = config.get();
      const body: GetAgentsResponse = {
        agents,
        preference,
        activeAgentId: selectActiveAgent(preference, agents),
      };
      sendJson(res, 200, body);
    },
  },
  {
    method: 'PUT',
    path: '/agents/config',
    handler: async ({ req, res, client }) => {
      // 상태 변경은 Extension 전용(MCP 403 — 에이전트 재귀 실행·설정 변조 방지).
      if (client !== 'extension') {
        sendJson(res, 403, FORBIDDEN_BODY);
        return;
      }
      const parsed = PutAgentConfigRequestSchema.safeParse(
        await readJson(req, AGENT_CONFIG_BODY_LIMIT_BYTES),
      );
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      await config.set(parsed.data.preference);
      const agents = (await discovery.list()).map(toDetectedAgent);
      const body: PutAgentConfigResponse = {
        preference: parsed.data.preference,
        activeAgentId: selectActiveAgent(parsed.data.preference, agents),
      };
      sendJson(res, 200, body);
    },
  },
];
