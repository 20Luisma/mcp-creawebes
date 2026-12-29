import { MCP_TOOL_ROUTES, MCP_TOOLS, validateToolArguments } from '../domain/mcpTools.js';
import {
  DEFAULT_PROTOCOL_VERSION,
  GATEWAY_INSTRUCTIONS,
  GATEWAY_SERVER_NAME,
  GATEWAY_SERVER_VERSION,
  SUPPORTED_PROTOCOL_VERSIONS,
  type JsonRpcId,
  type JsonRpcResponse,
  type McpToolResult
} from '../domain/mcpTypes.js';
import { callExplorerFixtureTool } from '../infrastructure/mcpExplorerFixtures.js';
import { callFixtureTool } from '../infrastructure/mcpFixtures.js';
import type { McpUpstreamClient, PulsoToolName } from '../infrastructure/mcpUpstreams.js';
import type { SocrataExplorerClient } from '../infrastructure/socrataExplorer.js';
import { executeAnalizarZonaCatalunya } from './mcpComposite.js';

export interface McpGatewayDeps {
  readonly offlineFixtures: boolean;
  readonly upstreamClient: McpUpstreamClient;
  readonly explorerClient?: SocrataExplorerClient;
  readonly clientIp?: string;
  readonly checkToolRateLimit?: (toolName: string) => {
    readonly allowed: boolean;
    readonly retryAfterSeconds: number;
  };
}

export type McpGatewayOutcome =
  | { readonly kind: 'response'; readonly httpStatus: 200 | 400; readonly body: JsonRpcResponse }
  | { readonly kind: 'accepted' }
  | {
      readonly kind: 'rate_limited';
      readonly retryAfterSeconds: number;
      readonly body: JsonRpcResponse;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readRpcId(raw: unknown): JsonRpcId {
  if (typeof raw === 'string' || typeof raw === 'number' || raw === null) return raw;
  return null;
}

function rpcError(
  id: JsonRpcId,
  code: number,
  message: string,
  httpStatus: 200 | 400 = 200
): McpGatewayOutcome {
  return {
    kind: 'response',
    httpStatus,
    body: { jsonrpc: '2.0', id, error: { code, message } }
  };
}

function rpcSuccess(id: JsonRpcId, result: unknown): McpGatewayOutcome {
  return {
    kind: 'response',
    httpStatus: 200,
    body: { jsonrpc: '2.0', id, result }
  };
}

function negotiateProtocolVersion(params: Record<string, unknown> | undefined): string {
  const requested = params?.['protocolVersion'];
  if (typeof requested === 'string' && SUPPORTED_PROTOCOL_VERSIONS.includes(requested)) {
    return requested;
  }
  return DEFAULT_PROTOCOL_VERSION;
}

async function dispatchExplorerTool(
  toolName: string,
  args: Record<string, unknown>,
  deps: McpGatewayDeps
): Promise<McpToolResult> {
  if (deps.offlineFixtures) {
    return callExplorerFixtureTool(toolName, args);
  }
  if (!deps.explorerClient) {
    return {
      content: [{ type: 'text', text: 'Cliente del explorador estadístico no configurado.' }],
      isError: true
    };
  }
  if (toolName === 'listar_series_catalunya') {
    return deps.explorerClient.listSeries(args);
  }
  if (toolName === 'inspeccionar_serie_catalunya') {
    return deps.explorerClient.inspectSeries(args);
  }
  return deps.explorerClient.querySeries(args);
}

async function dispatchSingleTool(
  toolName: string,
  args: Record<string, unknown>,
  deps: McpGatewayDeps
): Promise<McpToolResult> {
  const backend = MCP_TOOL_ROUTES[toolName];
  if (backend === 'explorer') {
    return dispatchExplorerTool(toolName, args, deps);
  }
  if (deps.offlineFixtures) {
    return callFixtureTool(toolName, args);
  }
  if (backend === 'vivienda' || backend === 'salut' || backend === 'escola') {
    return deps.clientIp
      ? deps.upstreamClient.callMcpTool(backend, toolName, args, { clientIp: deps.clientIp })
      : deps.upstreamClient.callMcpTool(backend, toolName, args);
  }
  if (backend === 'pulso') {
    return deps.clientIp
      ? deps.upstreamClient.callPulsoTool(toolName as PulsoToolName, args, { clientIp: deps.clientIp })
      : deps.upstreamClient.callPulsoTool(toolName as PulsoToolName, args);
  }
  return {
    content: [{ type: 'text', text: `Ruta no configurada para "${toolName}".` }],
    isError: true
  };
}

async function handleToolCall(
  id: JsonRpcId,
  params: Record<string, unknown> | undefined,
  deps: McpGatewayDeps
): Promise<McpGatewayOutcome> {
  const toolName = params?.['name'];
  if (typeof toolName !== 'string' || !Object.prototype.hasOwnProperty.call(MCP_TOOL_ROUTES, toolName)) {
    return rpcError(id, -32602, `Herramienta desconocida: ${String(toolName ?? '')}`);
  }

  const validation = validateToolArguments(toolName, params?.['arguments']);
  if (!validation.ok) {
    return rpcError(id, -32602, validation.message);
  }

  if (deps.checkToolRateLimit) {
    const limit = deps.checkToolRateLimit(toolName);
    if (!limit.allowed) {
      return {
        kind: 'rate_limited',
        retryAfterSeconds: limit.retryAfterSeconds,
        body: {
          jsonrpc: '2.0',
          id,
          error: {
            code: -32029,
            message: 'Límite de consultas excedido para herramientas de datos externos. Intente nuevamente más tarde.'
          }
        }
      };
    }
  }

  const result =
    toolName === 'analizar_zona_catalunya'
      ? await executeAnalizarZonaCatalunya(validation.args, (subName, subArgs) =>
          dispatchSingleTool(subName, subArgs, deps)
        )
      : await dispatchSingleTool(toolName, validation.args, deps);

  return rpcSuccess(id, result);
}

/** Handles a parsed JSON-RPC 2.0 MCP request without HTTP coupling. */
export async function handleMcpJsonRpc(
  payload: unknown,
  deps: McpGatewayDeps
): Promise<McpGatewayOutcome> {
  if (!isRecord(payload)) {
    return rpcError(null, -32600, 'Solicitud JSON-RPC inválida.', 400);
  }

  const id = readRpcId(payload['id']);
  const method = payload['method'];
  if (payload['jsonrpc'] !== '2.0' || typeof method !== 'string' || method.length === 0) {
    return rpcError(id, -32600, 'Solicitud JSON-RPC 2.0 inválida.', 400);
  }

  const params = isRecord(payload['params']) ? payload['params'] : undefined;

  if (method === 'notifications/initialized' || (method.startsWith('notifications/') && !('id' in payload))) {
    return { kind: 'accepted' };
  }

  switch (method) {
    case 'initialize':
      return rpcSuccess(id, {
        protocolVersion: negotiateProtocolVersion(params),
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: GATEWAY_SERVER_NAME, version: GATEWAY_SERVER_VERSION },
        instructions: GATEWAY_INSTRUCTIONS
      });
    case 'ping':
      return rpcSuccess(id, {});
    case 'tools/list':
      return rpcSuccess(id, { tools: MCP_TOOLS });
    case 'tools/call':
      return handleToolCall(id, params, deps);
    default:
      return rpcError(id, -32601, `Método MCP no soportado: ${method}`);
  }
}
