export const vertexShader = /* glsl */ `
precision highp float;
attribute float aIndex;   // which thread
attribute float aKind;    // 0 warp (runs down), 1 weft (runs across)
attribute float aSeed;

uniform float uTime, uFront, uSwap, uPulse, uWarps, uWefts, uAmp;
uniform vec2 uSize;       // cloth width and height
uniform vec3 uAnchor;     // where loose threads come from
uniform vec3 uPointer;    // x, y on the cloth, z strength
uniform float uLoose;     // how far unwoven threads roam

varying vec2 vUv;
varying float vAcross, vAlong, vWoven, vHeight, vSeed, vKind, vFade;
varying vec3 vSide, vUp, vTangent, vView;

float wave(float a, float b, float t) {
  return sin(a * 1.7 + t) * 0.6 + sin(a * 0.6 - b * 1.3 + t * 0.7) * 0.4;
}

// Billowing of the finished cloth
float billow(vec2 p) {
  float h = sin(p.x * 1.5 + uTime * 0.55) * 0.11 + sin(p.y * 2.1 - uTime * 0.42 + p.x * 0.8) * 0.08;
  float d = distance(p, uPointer.xy);
  h += uPointer.z * 0.30 * exp(-d * d * 3.2);
  h += uPointer.z * 0.05 * sin(d * 13.0 - uTime * 5.0) * exp(-d * 1.8);
  return h;
}

vec3 place(float t, out float woven, out vec2 uv, out float height) {
  bool weft = aKind > 0.5;
  float count = weft ? uWefts : uWarps;
  float across = (aIndex + 0.5) / count;
  float swapRow, over;
  vec3 p;

  if (!weft) {
    // Warp: hangs from above the cloth to its foot, then leaves for the anchor
    float v = mix(-0.02, 1.9, t);
    uv = vec2(across, v);
    float x = (across - 0.5) * uSize.x;
    float y = (0.5 - v) * uSize.y;
    woven = 1.0 - smoothstep(0.0, 0.16, v - uFront);
    over = sin(3.14159 * (v * uWefts + aIndex));
    vec3 flat_ = vec3(x, y, billow(vec2(x, y)) + over * uAmp * woven);

    float away = max(0.0, v - uFront) / max(0.001, 1.9 - uFront);
    float k = away * away * (3.0 - 2.0 * away);
    vec3 home = vec3((across - 0.5) * uSize.x, (0.5 - uFront) * uSize.y, 0.0);
    vec3 end = uAnchor + vec3((aSeed - 0.5) * 0.5, (fract(aSeed * 7.3) - 0.5) * 0.35, (fract(aSeed * 3.7) - 0.5) * 0.4);
    vec3 loose = mix(home, end, k);
    float belly = sin(away * 3.14159);
    loose.y -= belly * (0.28 + aSeed * 0.5) * uLoose;
    loose.z += belly * (0.35 + wave(aSeed * 9.0, away * 4.0, uTime * 0.6) * 0.55) * uLoose;
    loose.x += belly * wave(aSeed * 14.0, away * 6.0, uTime * 0.5) * 0.28 * uLoose;
    // A pluck runs up the thread, from the prompt to the cloth
    float run = 1.0 - away;
    loose.z += uPulse * 0.16 * belly * sin((run - uTime * 1.5) * 26.0 + aSeed * 6.0);
    p = mix(loose, flat_, woven);
    swapRow = v;
  } else {
    // Weft: flies in from the right and lands in its row
    float v = across;
    float inside = clamp((uFront - v) * uWefts * 0.12 + 0.02, 0.0, 1.0);
    inside = inside * inside * (3.0 - 2.0 * inside);
    float u = mix(-0.012, 1.012, t);
    uv = vec2(u, v);
    float x = (u - 0.5) * uSize.x;
    float y = (0.5 - v) * uSize.y;
    over = -sin(3.14159 * (aIndex + 0.5 + u * uWarps - 0.5));
    vec3 flat_ = vec3(x, y, billow(vec2(x, y)) + over * uAmp);
    vec3 loose = flat_;
    loose.x += uSize.x * (1.15 + aSeed * 0.8);
    loose.y = mix(y, (0.5 - uFront) * uSize.y, 0.75) + wave(u * 5.0 + aSeed * 7.0, aSeed * 5.0, uTime * 0.8) * 0.28;
    loose.z += 0.3 + wave(u * 4.0, aSeed * 9.0, uTime * 0.7) * 0.4;
    woven = inside;
    p = mix(loose, flat_, inside);
    swapRow = v;
  }

  // While the design changes, the rows being rewoven lift off the cloth
  float band = exp(-pow((swapRow - uSwap) * 9.0, 2.0)) * step(0.001, uSwap) * step(uSwap, 1.199);
  p.z += band * woven * (0.16 + 0.34 * aSeed);
  p.x += band * woven * (aSeed - 0.5) * 0.16;
  height = over;
  return p;
}

void main() {
  float w0, h0; vec2 uv0;
  float t = position.y;
  vec3 p = place(t, w0, uv0, h0);
  float w1, h1; vec2 uv1;
  vec3 q = place(t + 0.004, w1, uv1, h1);

  vec3 tangent = normalize(q - p);
  vec3 view = normalize(cameraPosition - (modelMatrix * vec4(p, 1.0)).xyz);
  vec3 localView = normalize((vec4(view, 0.0) * modelMatrix).xyz);
  // Loose threads turn to face the viewer; woven ones lie in the cloth
  vec3 clothUp = vec3(0.0, 0.0, 1.0);
  vec3 up = normalize(mix(localView, clothUp, w0 * 0.85));
  vec3 side = normalize(cross(tangent, up));
  up = normalize(cross(side, tangent));

  bool weft = aKind > 0.5;
  float pitch = weft ? uSize.y / uWefts : uSize.x / uWarps;
  float halfWidth = pitch * mix(0.34, 0.56, w0);
  vec3 pos = p + side * position.x * halfWidth;

  vAcross = position.x;
  vAlong = t * (weft ? uSize.x : uSize.y * 1.9);
  vWoven = w0;
  vHeight = h0;
  vSeed = aSeed;
  vKind = aKind;
  vUv = uv0 + (weft ? vec2(0.0, -side.y * position.x * halfWidth / uSize.y) : vec2(side.x * position.x * halfWidth / uSize.x, 0.0));
  // Fade the far ends so threads do not stop dead
  vFade = weft ? 1.0 : 1.0 - smoothstep(0.94, 1.0, t);
  vSide = normalize(mat3(modelMatrix) * side);
  vUp = normalize(mat3(modelMatrix) * up);
  vTangent = normalize(mat3(modelMatrix) * tangent);
  vView = view;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`

export const fragmentShader = /* glsl */ `
precision highp float;
uniform sampler2D uMapA, uMapB;
uniform float uSwap;
uniform vec3 uDyes[6];

varying vec2 vUv;
varying float vAcross, vAlong, vWoven, vHeight, vSeed, vKind, vFade;
varying vec3 vSide, vUp, vTangent, vView;

void main() {
  if (vFade < 0.02) discard;
  vec2 uv = clamp(vUv, 0.002, 0.998);
  vec2 tuv = vec2(uv.x, 1.0 - uv.y);
  vec3 design = mix(texture2D(uMapA, tuv).rgb, texture2D(uMapB, tuv).rgb, step(uv.y, uSwap));

  int dye = int(floor(vSeed * 5.999));
  vec3 thread = uDyes[0];
  if (dye == 1) thread = uDyes[1];
  else if (dye == 2) thread = uDyes[2];
  else if (dye == 3) thread = uDyes[3];
  else if (dye == 4) thread = uDyes[4];
  else if (dye == 5) thread = uDyes[5];

  vec3 base = mix(thread, design, smoothstep(0.25, 0.85, vWoven));

  // Round cross-section with the twist of spun silk
  float s = clamp(vAcross, -1.0, 1.0);
  vec3 n = normalize(vSide * s * 0.95 + vUp * sqrt(max(0.0, 1.0 - s * s)) );
  float twist = sin(vAlong * 260.0 + s * 3.2);
  float detail = 1.0 - smoothstep(0.35, 1.2, fwidth(vAlong * 260.0 + s * 3.2));
  base *= 1.0 + twist * 0.10 * detail;

  vec3 light = normalize(vec3(-0.45, 0.75, 0.75));
  float diffuse = 0.62 + 0.46 * max(0.0, dot(n, light));
  vec3 h = normalize(light + vView);
  float th = dot(normalize(vTangent), h);
  float silk = pow(max(0.0, sqrt(1.0 - th * th)), 42.0) * max(0.0, dot(n, h));
  float edge = pow(1.0 - max(0.0, dot(n, vView)), 2.0);

  // Threads passing underneath sit in shadow
  float occlusion = mix(1.0, mix(0.60, 1.05, smoothstep(-1.0, 0.7, vHeight)), vWoven);
  vec3 color = base * diffuse * occlusion;
  color += (base * 0.6 + 0.4) * silk * 0.34;
  color -= base * edge * 0.12;

  gl_FragColor = vec4(color, vFade);
  #include <colorspace_fragment>
}
`
