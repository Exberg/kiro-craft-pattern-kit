import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createServer } from "../src/server.js";
import { addBridgesTool, checkCuttable, validateTool } from "../src/tools.js";

const svgDoc = (...paths: string[]) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100">${paths
    .map((d) => `<path d="${d}" fill="none" stroke="#f00"/>`)
    .join("")}</svg>`;

const OUTER = "M20 20 L80 20 L80 80 L20 80 Z";
const INNER = "M40 40 L60 40 L60 60 L40 60 Z";
/** A square annulus cut: the 20 mm square in the middle is an Island. */
const ISLAND_SVG = svgDoc(OUTER, INNER);
/** A single closed cut that leaves one connected piece. */
const NO_ISLAND_SVG = svgDoc(OUTER);

const OPLOG_OK = JSON.stringify({
  schemaVersion: 1,
  sheet: { w: 100, h: 100 },
  presetName: "paper",
  ops: [
    {
      type: "gouge",
      lasso: [
        { x: 20, y: 20 },
        { x: 80, y: 20 },
        { x: 80, y: 80 },
        { x: 20, y: 80 },
      ],
    },
  ],
});

describe("pure handlers", () => {
  it("checkCuttable reports an island and failing status", () => {
    const r = checkCuttable({ svg: ISLAND_SVG, preset: "paper" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.pieceCount).toBe(2);
    expect(r.data.passing).toBe(false);
    expect(r.data.islands).toHaveLength(1);
    expect(r.text).toContain("FAIL");
  });

  it("checkCuttable passes a design without islands", () => {
    const r = checkCuttable({ svg: NO_ISLAND_SVG, preset: "paper" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.pieceCount).toBe(1);
    expect(r.data.islands).toEqual([]);
    expect(r.data.passing).toBe(true);
  });

  it("addBridgesTool joins the island into one piece", () => {
    const r = addBridgesTool({ svg: ISLAND_SVG, preset: "paper" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.pieceCount).toBe(1);
    expect(r.data.bridgeCount).toBeGreaterThanOrEqual(1);
    const again = checkCuttable({ svg: r.data.svg as string, preset: "paper" });
    expect(again.ok && again.data.pieceCount).toBe(1);
    expect(again.ok && again.data.islands).toEqual([]);
  });

  it("validateTool reports the island from an SVG", () => {
    const r = validateTool({ svg: ISLAND_SVG, preset: "paper" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const report = r.data.report as { passing: boolean; pieceCount: number };
    expect(report.pieceCount).toBe(2);
    expect(report.passing).toBe(false);
    expect(r.text).toContain("FAIL");
  });

  it("validateTool accepts a serialized Operation_Log", () => {
    const r = validateTool({ operationLog: OPLOG_OK, preset: "paper" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect((r.data.report as { pieceCount: number }).pieceCount).toBe(1);
  });

  it.each([
    ["checkCuttable", (a: { svg: string; preset: string }) => checkCuttable(a)],
    ["addBridgesTool", (a: { svg: string; preset: string }) => addBridgesTool(a)],
  ])("%s names svg and preset on invalid input", (_n, fn) => {
    const bad = fn({ svg: "<svg width='100mm'", preset: "paper" });
    expect(!bad.ok && bad.input).toBe("svg");
    const noPreset = fn({ svg: NO_ISLAND_SVG, preset: "granite" });
    expect(!noPreset.ok && noPreset.input).toBe("preset");
    expect(!noPreset.ok && noPreset.message).toContain("preset");
  });

  it("validateTool names operationLog, svg, and preset on invalid input", () => {
    const badJson = validateTool({ operationLog: "{not json", preset: "paper" });
    expect(!badJson.ok && badJson.input).toBe("operationLog");
    const badOp = validateTool({
      operationLog: JSON.stringify({
        schemaVersion: 1,
        sheet: { w: 10, h: 10 },
        presetName: "paper",
        ops: [{ type: "nope" }],
      }),
      preset: "paper",
    });
    expect(!badOp.ok && badOp.input).toBe("operationLog");
    const badSvg = validateTool({ svg: "not svg", preset: "paper" });
    expect(!badSvg.ok && badSvg.input).toBe("svg");
    const badPreset = validateTool({ svg: NO_ISLAND_SVG, preset: "granite" });
    expect(!badPreset.ok && badPreset.input).toBe("preset");
  });
});

describe("MCP server over in-memory transport", () => {
  let client: Client;

  beforeEach(async () => {
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await createServer().connect(serverTransport);
    client = new Client({ name: "test-client", version: "0.0.0" });
    await client.connect(clientTransport);
  });

  afterEach(async () => {
    await client.close();
  });

  const call = (name: string, args: Record<string, unknown>) =>
    client.callTool({ name, arguments: args }) as Promise<{
      isError?: boolean;
      content: { type: string; text: string }[];
      structuredContent?: Record<string, unknown>;
    }>;

  it("lists the three tools", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["add_bridges", "check_cuttable", "validate"]);
  });

  it("check_cuttable returns piece count, islands, and fail status", async () => {
    const r = await call("check_cuttable", { svg: ISLAND_SVG, preset: "paper" });
    expect(r.isError).toBeFalsy();
    expect(r.structuredContent).toMatchObject({ passing: false, pieceCount: 2 });
    expect((r.structuredContent!.islands as unknown[]).length).toBe(1);
  });

  it("check_cuttable passes without islands", async () => {
    const r = await call("check_cuttable", { svg: NO_ISLAND_SVG, preset: "paper" });
    expect(r.structuredContent).toMatchObject({ passing: true, pieceCount: 1, islands: [] });
  });

  it("add_bridges returns bridged SVG with one piece", async () => {
    const r = await call("add_bridges", { svg: ISLAND_SVG, preset: "paper" });
    expect(r.isError).toBeFalsy();
    expect(r.structuredContent).toMatchObject({ pieceCount: 1 });
    const svg = r.structuredContent!.svg as string;
    const check = await call("check_cuttable", { svg, preset: "paper" });
    expect(check.structuredContent).toMatchObject({ pieceCount: 1, islands: [] });
  });

  it("validate returns structured report and text summary for svg and operationLog", async () => {
    const a = await call("validate", { svg: ISLAND_SVG, preset: "paper" });
    expect(a.isError).toBeFalsy();
    expect((a.structuredContent!.report as { passing: boolean }).passing).toBe(false);
    expect(a.content[0]!.text).toContain("Pieces: 2");

    const b = await call("validate", { operationLog: OPLOG_OK, preset: "paper" });
    expect(b.isError).toBeFalsy();
    expect((b.structuredContent!.report as { pieceCount: number }).pieceCount).toBe(1);
  });

  it.each(["check_cuttable", "add_bridges", "validate"])(
    "%s returns isError naming svg for malformed SVG",
    async (tool) => {
      const r = await call(tool, { svg: "<svg width='100mm'", preset: "paper" });
      expect(r.isError).toBe(true);
      expect(r.content[0]!.text).toMatch(/svg/i);
    },
  );

  it.each(["check_cuttable", "add_bridges", "validate"])(
    "%s returns isError naming preset for unknown preset",
    async (tool) => {
      const r = await call(tool, { svg: NO_ISLAND_SVG, preset: "granite" });
      expect(r.isError).toBe(true);
      expect(r.content[0]!.text).toMatch(/preset/i);
      expect(r.content[0]!.text).toContain("granite");
    },
  );

  it("validate returns isError naming operationLog for an invalid log", async () => {
    const r = await call("validate", { operationLog: '{"schemaVersion":99}', preset: "paper" });
    expect(r.isError).toBe(true);
    expect(r.content[0]!.text).toMatch(/operationLog/);
  });
});
