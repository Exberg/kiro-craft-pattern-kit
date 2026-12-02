#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform float uTime;
uniform float uViewRot;
uniform int uRibCount;
uniform sampler2D uMask; // Mask_Texture: R carved through, G scraped skin; image row 0 is the sheet top
uniform float uWallThick; // rim sample offset in sheet-UV units
uniform bool uBackWall;
uniform sampler2D uLight; // Light_Texture: candle colour per carved area, black = unlit; same layout as uMask
uniform sampler2D uSkin; // pumpkin-skin texture, repeats around the pumpkin

out vec4 outColor;

const float PI = 3.14159265358979;
const float RAD60 = 1.0471975512;
const float RAD50 = 0.8726646260;

float wrapAngle(float a) {
  return a - 2.0 * PI * floor((a + PI) / (2.0 * PI));
}

// (lon, lat) -> sheet UV (s right, t up), same mapping as src/projection.ts.
vec2 sheetST(float lon, float lat) {
  return vec2(lon / (2.0 * RAD60), lat / (2.0 * RAD50)) + 0.5;
}

bool inSheet(vec2 st) {
  return st.x >= 0.0 && st.x <= 1.0 && st.y >= 0.0 && st.y <= 1.0;
}

// Carved = 1 at sheet UV st. Sheet origin is top-left, +lat is top, so flip t
// to index the texture rows.
float carvedAt(vec2 st) {
  if (!inSheet(st)) return 0.0;
  return texture(uMask, vec2(st.x, 1.0 - st.y)).r > 0.5 ? 1.0 : 0.0;
}

// Scraped = 1 at sheet UV st: the skin is gone but the wall is still there.
float etchedAt(vec2 st) {
  if (!inSheet(st)) return 0.0;
  return texture(uMask, vec2(st.x, 1.0 - st.y)).g > 0.5 ? 1.0 : 0.0;
}
// Candle colour at sheet UV st (black outside the sheet).
vec3 lightAt(vec2 st) {
  if (!inSheet(st)) return vec3(0.0);
  return texture(uLight, vec2(st.x, 1.0 - st.y)).rgb;
}
// Candle colour at st, only where st is actually carved.
vec3 litAt(vec2 st) {
  return lightAt(st) * carvedAt(st);
}
const vec2 RIM_DIRS[8] = vec2[8](
  vec2(1.0, 0.0), vec2(-1.0, 0.0), vec2(0.0, 1.0), vec2(0.0, -1.0),
  vec2(0.7071, 0.7071), vec2(-0.7071, 0.7071), vec2(0.7071, -0.7071), vec2(-0.7071, -0.7071)
);
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  vec2 uv = (gl_FragCoord.xy / uResolution) * 2.0 - 1.0;
  float r2 = dot(uv, uv);
  if (r2 > 1.0) discard;
  float z = sqrt(1.0 - r2);
  vec3 N = normalize(vec3(uv, z));

  float lon = atan(N.x, N.z) + uViewRot;
  float lat = asin(clamp(N.y, -1.0, 1.0));
  float lonW = wrapAngle(lon);
  vec2 st = sheetST(lonW, lat);

  // Skin: orange diffuse modulated by ribs.
  float rib = 0.5 + 0.5 * cos(float(uRibCount) * lon);
  float diffuse = 0.25 + 0.75 * N.z;
  vec3 skinTex = texture(uSkin, vec2(lon / (2.0 * PI) * 2.0, lat / PI + 0.5)).rgb;
  vec3 skinBase = mix(vec3(0.95, 0.45, 0.08), skinTex, 0.7);
  vec3 skin = skinBase * diffuse * mix(0.6, 1.0, rib);

  vec3 color = skin;
  float carved = carvedAt(st);

  if (carved > 0.5) {
    // Carved areas are dark inside; a candle placed in the area lights it in the candle's colour.
    float h = hash(floor(st * 64.0));
    float flicker = 0.5 + 0.5 * sin(uTime * 9.0 + h * 6.2831853);
    float glow = mix(0.6, 1.0, flicker);
    float centerFalloff = 0.5 + 0.5 * N.z;
    vec3 dark = vec3(0.015, 0.008, 0.004);
    color = mix(dark, lightAt(st) * glow, 0.75 * centerFalloff);
  } else if (etchedAt(st) > 0.5) {
    // Scraped skin: pale flesh unlit; with a candle the thin wall glows, softer than a hole.
    float h = hash(floor(st * 64.0));
    float flicker = 0.5 + 0.5 * sin(uTime * 7.0 + h * 6.2831853);
    vec3 flesh = vec3(0.98, 0.72, 0.32) * diffuse;
    vec3 light = lightAt(st) * mix(0.75, 1.0, flicker);
    float lit = step(0.02, max(light.r, max(light.g, light.b)));
    color = mix(flesh * 0.8, mix(flesh * 0.5, light, 0.55) + light * 0.15, lit);
  } else {
    // Wall-thickness rim: a solid pixel with carved space within uWallThick. Dark if the
    // neighbouring hole is unlit; tinted with the candle colour if it is lit.
    vec3 rimLight = vec3(0.0);
    float near = 0.0;
    for (int i = 0; i < 8; i++) {
      vec2 p = st + RIM_DIRS[i] * uWallThick;
      near = max(near, carvedAt(p));
      rimLight = max(rimLight, litAt(p));
    }
    if (near > 0.5) {
      float flicker = 0.5 + 0.5 * sin(uTime * 9.0);
      float lit = step(0.02, max(rimLight.r, max(rimLight.g, rimLight.b)));
      vec3 lit_color = mix(color, rimLight, 0.6 + 0.15 * flicker);
      color = mix(color * 0.55, lit_color, lit);
    }
    // Back-wall glow: a lit carved area on the far side shows as dim light.
    if (uBackWall) {
      float lonB = wrapAngle(lon + PI);
      vec2 stB = sheetST(lonB, lat);
      color += litAt(stB) * 0.2 * (1.0 - N.z);
    }
  }
  // Carvable_Region outline (lon +-60 deg, lat +-50 deg), drawn on the skin.
  float lonAbs = abs(lonW);
  float latAbs = abs(lat);
  float edgeLon = abs(lonAbs - RAD60);
  float edgeLat = abs(latAbs - RAD50);
  float wLon = fwidth(lonW);
  float wLat = fwidth(lat);
  bool onLonEdge = edgeLon < 1.5 * wLon && latAbs <= RAD50 + 1.5 * wLat;
  bool onLatEdge = edgeLat < 1.5 * wLat && lonAbs <= RAD60 + 1.5 * wLon;
  if ((onLonEdge || onLatEdge) && wLon < 0.5) {
    color = mix(color, vec3(0.95, 0.95, 0.85), 0.85);
  }

  outColor = vec4(color, 1.0);
}
