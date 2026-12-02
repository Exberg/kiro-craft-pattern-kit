import * as twgl from 'twgl.js';
import { invert } from '@paper-cut-kit/core';
import type { Design, FoldState, GhostBridge, Polygon } from '@paper-cut-kit/core';
import { fitFrame, rasterizeOverlay, rasterizePanel, rasterizeStack } from '../raster';
import { viewMatrix } from '../view';
import vertSrc from './papel.vert.glsl?raw';
import fragSrc from './papel.frag.glsl?raw';

export interface Scene {
  design: Design;
  foldState: FoldState;
  /** Selected tissue swatch color (CSS color). */
  swatchColor: string;
  /** Live_Preview: provisional islands (red glow). */
  islands?: Polygon[];
  /** Live_Preview: Ghost_Bridges. */
  ghostBridges?: GhostBridge[];
}

export interface FrameParams {
  /** View_Rotation in radians. */
  viewRot: number;
  time?: number;
}

export interface PapelRenderer {
  /** Replace the scene; rasters are rebuilt lazily on the next render. */
  setScene(scene: Scene): void;
  render(params: FrameParams): void;
  dispose(): void;
}

const PANEL_PX = 180;
const PANEL_MARGIN = 14;

/** Create the full-screen-quad renderer. Returns null (after logging) on WebGL2/shader failure. */
export function createRenderer(canvas: HTMLCanvasElement): PapelRenderer | null {
  const gl = canvas.getContext('webgl2');
  if (!gl) {
    console.error('[papel-picado] WebGL2 is not available.');
    return null;
  }
  let failed = false;
  const programInfo = twgl.createProgramInfo(gl, [vertSrc, fragSrc], (msg: string) => {
    failed = true;
    console.error('[papel-picado] Shader compile/link error:\n' + msg);
  });
  if (failed || !programInfo) {
    if (!failed) console.error('[papel-picado] Shader compile/link error: program creation failed.');
    return null;
  }
  const quad = twgl.createBufferInfoFromArrays(gl, {
    position: { numComponents: 2, data: [-1, -1, 1, -1, -1, 1, 1, 1] },
  });
  const texOpts = { min: gl.LINEAR, mag: gl.LINEAR, wrap: gl.CLAMP_TO_EDGE, flipY: 0 } as const;
  const blank = () => twgl.createTexture(gl, { ...texOpts, src: [0, 0, 0, 0], width: 1, height: 1 });
  let stackTex = blank();
  let overlayTex = blank();
  let panelTex = blank();
  let scene: Scene | null = null;
  let dirty = true;
  let rasterW = 0;
  let rasterH = 0;

  const upload = (old: WebGLTexture, src: HTMLCanvasElement | null): WebGLTexture => {
    if (!src) return old;
    gl.deleteTexture(old);
    return twgl.createTexture(gl, { ...texOpts, src });
  };

  const rebuild = (w: number, h: number): void => {
    if (!scene) return;
    const frame = fitFrame(scene.foldState.sheet, w, h);
    stackTex = upload(stackTex, rasterizeStack(scene.design, scene.foldState, scene.swatchColor, frame, w, h));
    overlayTex = upload(
      overlayTex,
      rasterizeOverlay(scene.islands ?? [], scene.ghostBridges ?? [], scene.foldState, frame, w, h),
    );
    panelTex = upload(
      panelTex,
      rasterizePanel(scene.design, scene.foldState.sheet, scene.swatchColor, PANEL_PX, PANEL_PX),
    );
    rasterW = w;
    rasterH = h;
    dirty = false;
  };

  return {
    setScene(s) {
      scene = s;
      dirty = true;
    },
    render(p) {
      const w = gl.drawingBufferWidth;
      const h = gl.drawingBufferHeight;
      if (dirty || w !== rasterW || h !== rasterH) rebuild(w, h);
      // Unfolded_Preview shows only while the paper is folded (Req 19.2).
      const folded = !!scene && scene.foldState.stack.length > 0;
      const inv = invert(viewMatrix({ width: w, height: h }, p.viewRot));
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(programInfo.program);
      twgl.setBuffersAndAttributes(gl, programInfo, quad);
      twgl.setUniforms(programInfo, {
        uResolution: [w, h],
        // Row-major Mat3 -> column-major mat3 uniform.
        uInvView: [inv[0], inv[3], 0, inv[1], inv[4], 0, inv[2], inv[5], 1],
        uStack: stackTex,
        uOverlay: overlayTex,
        uPanel: panelTex,
        uPanelRect: folded ? [w - PANEL_PX - PANEL_MARGIN, PANEL_MARGIN, PANEL_PX, PANEL_PX] : [0, 0, 0, 0],
        uTime: p.time ?? 0,
      });
      twgl.drawBufferInfo(gl, quad, gl.TRIANGLE_STRIP);
    },
    dispose() {
      gl.deleteTexture(stackTex);
      gl.deleteTexture(overlayTex);
      gl.deleteTexture(panelTex);
      gl.deleteProgram(programInfo.program);
    },
  };
}
