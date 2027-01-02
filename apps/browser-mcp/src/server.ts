import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerBrowserTools } from './tools/register-browser-tools';
import { BridgeClient } from './transport/bridge-client';

const server = new McpServer({ name: 'irtiqa-browser', version: '0.1.0' });
registerBrowserTools(server, new BridgeClient());
await server.connect(new StdioServerTransport());
