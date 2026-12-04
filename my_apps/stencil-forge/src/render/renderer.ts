import * as twgl from 'twgl.js';
import vertSrc from './pumpkin.vert.glsl?raw';
import fragSrc from './pumpkin.frag.glsl?raw';

export interface FrameParams {
  /** Seconds, drives candle flicker. */
  time: number;
  /** View_Rotation in radians. */
  viewRot: number;
  ribCount: number;
  /** Rim sample offset in sheet-UV units (0..1 across the sheet). */
  wallThick: number;
  backWall: boolean;
  night?: boolean;
}

export interface PumpkinRenderer {
  /** Upload a Mask_Texture (carved = white). Row 0 is the sheet top. */
  setMask(source: HTMLCanvasElement | ImageData | ImageBitmap): void;
  /** Upload the Light_Texture: each carved area painted in its candle colour, black = unlit. Same layout as the mask. */
  setLight(source: HTMLCanvasElement): void;
  /** Upload the pumpkin skin texture (Req 16: sampled in the fragment shader). */
  setSkin(image: HTMLImageElement | HTMLCanvasElement): void;
  render(params: FrameParams): void;
  dispose(): void;
}

/**
 * Create the full-screen-quad pumpkin renderer. Returns null (after logging to
 * the console) when WebGL2 is unavailable or the shaders fail to compile/link.
 */
export function createRenderer(canvas: HTMLCanvasElement): PumpkinRenderer | null {
  const gl = canvas.getContext('webgl2');
  if (!gl) {
    console.error('[pumpkin-carving-simulator] WebGL2 is not available.');
    return null;
  }

  let failed = false;
  const programInfo = twgl.createProgramInfo(gl, [vertSrc, fragSrc], (msg: string) => {
    failed = true;
    console.error('[pumpkin-carving-simulator] Shader compile/link error:\n' + msg);
  });
  if (failed || !programInfo) {
    if (!failed) console.error('[pumpkin-carving-simulator] Shader compile/link error: program creation failed.');
    return null;
  }

  const quad = twgl.createBufferInfoFromArrays(gl, {
    position: { numComponents: 2, data: [-1, -1, 1, -1, -1, 1, 1, 1] },
  });

  let maskTex = twgl.createTexture(gl, {
    min: gl.LINEAR,
    mag: gl.LINEAR,
    wrap: gl.CLAMP_TO_EDGE,
    src: [0, 0, 0, 255],
    width: 1,
    height: 1,
  });

  let lightTex = twgl.createTexture(gl, {
    min: gl.LINEAR,
    mag: gl.LINEAR,
    wrap: gl.CLAMP_TO_EDGE,
    src: [0, 0, 0, 255],
    width: 1,
    height: 1,
  });
  let skinTex = twgl.createTexture(gl, {
    min: gl.LINEAR,
    mag: gl.LINEAR,
    wrap: gl.REPEAT,
    src: [232, 116, 26, 255],
    width: 1,
    height: 1,
  });
  return {
    setSkin(image) {
      gl.deleteTexture(skinTex);
      skinTex = twgl.createTexture(gl, {
        min: gl.LINEAR,
        mag: gl.LINEAR,
        wrap: gl.REPEAT,
        src: image,
      });
    },
    setMask(source) {
      gl.deleteTexture(maskTex);
      maskTex = twgl.createTexture(gl, {
        min: gl.LINEAR,
        mag: gl.LINEAR,
        wrapS: gl.REPEAT,
        wrapT: gl.CLAMP_TO_EDGE,
        flipY: 0,
        src: source as HTMLCanvasElement,
      });
    },
    setLight(source) {
      gl.deleteTexture(lightTex);
      lightTex = twgl.createTexture(gl, {
        min: gl.LINEAR,
        mag: gl.LINEAR,
        wrapS: gl.REPEAT,
        wrapT: gl.CLAMP_TO_EDGE,
        flipY: 0,
        src: source,
      });
    },
    render(p) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clearColor(0, 0, 0, 0); // transparent: the themed scene background shows around the pumpkin
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(programInfo.program);
      twgl.setBuffersAndAttributes(gl, programInfo, quad);
      twgl.setUniforms(programInfo, {
        uResolution: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        uTime: p.time,
        uViewRot: p.viewRot,
        uRibCount: p.ribCount,
        uMask: maskTex,
        uSkin: skinTex,
        uLight: lightTex,
        uWallThick: p.wallThick,
        uBackWall: p.backWall,
        uNight: p.night ?? false,
      });
      twgl.drawBufferInfo(gl, quad, gl.TRIANGLE_STRIP);
    },
    dispose() {
      gl.deleteTexture(maskTex);
      gl.deleteTexture(skinTex);
      gl.deleteTexture(lightTex);
      gl.deleteProgram(programInfo.program);
    },
  };
}
