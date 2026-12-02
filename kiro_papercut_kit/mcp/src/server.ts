// MCP_Server: check_cuttable, add_bridges, validate over stdio.
// Never write to stdout except through the transport; stdout carries the protocol.
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import * as core from "@paper-cut-kit/core";
import { z } from "zod";
import { addBridgesTool, checkCuttable, validateTool, type ToolResult } from "./tools.js";

export const SERVER_NAME = "paper-cut-kit";

/** Names of the public Core_Library exports available to the tools. */
export function coreExports(): string[] {
  return Object.keys(core);
}

function toMcp(r: ToolResult) {
  if (!r.ok) return { isError: true, content: [{ type: "text" as const, text: r.message }] };
  return {
    content: [
      { type: "text" as const, text: r.text },
      { type: "text" as const, text: JSON.stringify(r.data) },
    ],
    structuredContent: r.data,
  };
}

export function createServer(): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: "0.1.0" });
  const preset = z.string().describe("Material_Preset name: paper, cardstock, or pumpkin");
  const svg = z.string().describe("Cutting_SVG markup (mm units, one path per cut boundary)");

  server.registerTool(
    "check_cuttable",
    {
      description: "Report piece count, island locations, and pass/fail for a Cutting_SVG.",
      inputSchema: { svg, preset },
    },
    (args) => toMcp(checkCuttable(args)),
  );
  server.registerTool(
    "add_bridges",
    {
      description: "Insert bridges so a Cutting_SVG becomes one piece; returns new SVG and piece count.",
      inputSchema: { svg, preset },
    },
    (args) => toMcp(addBridgesTool(args)),
  );
  server.registerTool(
    "validate",
    {
      description:
        "Return the full Validation_Report (JSON) and a text summary for a Cutting_SVG or a serialized Operation_Log.",
      inputSchema: {
        svg: svg.optional(),
        operationLog: z.string().optional().describe("Serialized Operation_Log JSON"),
        preset,
      },
    },
    (args) => toMcp(validateTool(args)),
  );
  return server;
}

export async function main(): Promise<void> {
  await createServer().connect(new StdioServerTransport());
}

const entry = process.argv[1];
if (entry && realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url))) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
