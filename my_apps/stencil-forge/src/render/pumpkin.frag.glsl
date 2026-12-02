#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform float uTime;
uniform float uViewRot;
uniform int uRibCount;
uniform sampler2D uMask; // Mask_Texture: R carved, G provisional island, B Ghost_Bridge; image row 0 is the sheet top
uniform float uWallThick; // rim sample offset in sheet-UV units
uniform bool uBackWall;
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

// Preview layers (green = provisional island, blue = Ghost_Bridge) at sheet UV st.
vec2 previewAt(vec2 st) {
  if (!inSheet(st)) return vec2(0.0);
  vec4 m = texture(uMask, vec2(st.x, 1.0 - st.y));
  return vec2(m.g > 0.5 ? 1.0 : 0.0, m.b > 0.5 ? 1.0 : 0.0);
}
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
    // Candle glow flickers with time; per-pixel hash decorrelates the phase.
    float h = hash(floor(st * 64.0));
    float flicker = 0.5 + 0.5 * sin(uTime * 9.0 + h * 6.2831853);
    float glow = mix(0.6, 1.0, flicker);
    vec3 warm = vec3(1.0, 0.72, 0.25);
    float centerFalloff = 0.5 + 0.5 * N.z;
    color = mix(vec3(0.05, 0.02, 0.0), warm * glow, 0.75 * centerFalloff);
  } else {
    // Wall-thickness rim: a solid pixel with carved space within uWallThick.
    float d = uWallThick;
    float near = 0.0;
    near = max(near, carvedAt(st + vec2(d, 0.0)));
    near = max(near, carvedAt(st - vec2(d, 0.0)));
    near = max(near, carvedAt(st + vec2(0.0, d)));
    near = max(near, carvedAt(st - vec2(0.0, d)));
    near = max(near, carvedAt(st + vec2(d, d) * 0.7071));
    near = max(near, carvedAt(st + vec2(-d, d) * 0.7071));
    near = max(near, carvedAt(st + vec2(d, -d) * 0.7071));
    near = max(near, carvedAt(st - vec2(d, d) * 0.7071));
    if (near > 0.5) {
      float flicker = 0.5 + 0.5 * sin(uTime * 9.0);
      color = mix(color, vec3(1.0, 0.85, 0.5), 0.55 + 0.15 * flicker);
    }

    // Back-wall glow: carved region on the far side shows as dim light.
    if (uBackWall) {
      float lonB = wrapAngle(lon + PI);
      if (carvedAt(sheetST(lonB, lat)) > 0.5) {
        color += vec3(0.25, 0.12, 0.03) * 0.5 * (1.0 - N.z);
      }
    }
  }

  // Provisional islands: pulsing red glow over the skin.
  vec2 prev = previewAt(st);
  if (prev.x > 0.5) {
    float pulse = 0.5 + 0.5 * sin(uTime * 6.0);
    color = mix(color, vec3(1.0, 0.1, 0.08), 0.55 + 0.25 * pulse);
    color += vec3(0.35, 0.0, 0.0) * pulse;
  }
  // Ghost_Bridges: dashed pale stripes, unlike the solid skin of committed Bridges.
  if (prev.y > 0.5) {
    float dash = step(0.5, fract((st.x + st.y) * 90.0));
    vec3 pale = vec3(0.92, 0.95, 1.0);
    color = mix(color, pale, mix(0.15, 0.9, dash));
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
