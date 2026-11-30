import { MCPAdapter } from '@langchain/mcp-adapters';
import { env } from '../../config/env.js';
import { getUserContext, setUserContext } from './memory.tool.js';
import { searchDocuments } from './document.tool.js';

/** @type {Promise<import('@langchain/core/tools').StructuredToolInterface[]> | null} */
let mcpToolsPromise = null;

/**
 * Connects to the optional Tavily MCP server once and caches its tools.
 * Web search is an optional capability: when TAVILY_URL is missing or the
 * server is unreachable, the agent still runs with its memory tools only.
 */
async function loadMcpTools() {
  if (!env.TAVILY_URL) {
    console.warn('TAVILY_URL is not set; web search is disabled.');
    return [];
  }
  try {
    const adapter = new MCPAdapter({ servers: { tavily: { url: env.TAVILY_URL } } });
    const tools = await adapter.listTools();
    console.info(`Loaded ${tools.length} MCP tool(s) from Tavily.`);
    return tools;
  } catch (error) {
    console.warn('Could not connect to the Tavily MCP server; web search is disabled.', error.message);
    // Allow a later request to retry instead of caching the failure forever.
    mcpToolsPromise = null;
    return [];
  }
}

/**
 * @returns {Promise<import('@langchain/core/tools').StructuredToolInterface[]>} Every tool the agent may call.
 */
export async function getAgentTools() {
  mcpToolsPromise ??= loadMcpTools();
  const mcpTools = await mcpToolsPromise;
  return [ getUserContext, setUserContext, searchDocuments, ...mcpTools ];
}
