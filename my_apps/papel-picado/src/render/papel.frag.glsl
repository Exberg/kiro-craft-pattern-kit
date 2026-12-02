#version 300 es
precision highp float;
uniform vec2 uResolution;   // drawing buffer size in px
uniform mat3 uInvView;      // screen px -> sheet px (column-major), Req 18.4
uniform sampler2D uStack;   // folded stack in sheet px frame, straight alpha
uniform sampler2D uOverlay; // live-preview islands + Ghost_Bridges in sheet px frame
uniform sampler2D uPanel;   // Unfolded_Preview raster
uniform vec4 uPanelRect;    // x, y, w, h in screen px (top-left origin); w = 0 hides the panel
uniform float uTime;
out vec4 outColor;

vec4 over(vec4 top, vec4 bottom) {
  float a = top.a + bottom.a * (1.0 - top.a);
  vec3 c = a > 0.0 ? (top.rgb * top.a + bottom.rgb * bottom.a * (1.0 - top.a)) / a : vec3(0.0);
  return vec4(c, a);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y);
  vec2 q = p / uResolution;
  // Marigold-night backdrop (Dia de Muertos theming, Req 22.4).
  vec3 bg = mix(vec3(0.16, 0.05, 0.22), vec3(0.32, 0.09, 0.20), q.y);
  vec4 col = vec4(bg, 1.0);

  vec2 s = (uInvView * vec3(p, 1.0)).xy / uResolution;
  if (s.x >= 0.0 && s.x <= 1.0 && s.y >= 0.0 && s.y <= 1.0) {
    vec4 stack = texture(uStack, s);
    vec4 ov = texture(uOverlay, s);
    col = over(stack, col);
    col = over(ov, col);
  }

  // Fixed vertical Fold_Line at viewport center (Req 18.1): dashed, screen space.
  float dx = abs(p.x - uResolution.x * 0.5);
  float dash = step(0.5, fract(p.y / 14.0));
  if (dx < 1.0) col = mix(col, vec4(1.0, 0.85, 0.4, 1.0), 0.55 + 0.45 * dash);

  // Unfolded_Preview corner panel at identity transform (Req 19.2).
  if (uPanelRect.z > 0.0) {
    vec2 r = (p - uPanelRect.xy) / uPanelRect.zw;
    if (r.x >= 0.0 && r.x <= 1.0 && r.y >= 0.0 && r.y <= 1.0) {
      col = texture(uPanel, r);
      vec2 e = min(r, 1.0 - r) * uPanelRect.zw;
      if (min(e.x, e.y) < 2.0) col = vec4(1.0, 0.85, 0.4, 1.0);
    }
  }
  outColor = vec4(col.rgb, 1.0);
}
