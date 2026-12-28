// render-gl.js — THE GLASS, WHERE THERE IS NO WEBGPU. The same picture as render-gpu.js, drawn by WebGL2 from the gated
// kernel's own arrays: the tank from soil, hardness, rock, grain, water and the seven odours; the ants from their
// records; the brain from one ant's Kenyon rates, ring and memory columns. Every pixel is still a number the
// simulation holds. The kernel runs on the CPU on this path, so the colony is smaller; what is drawn is not simpler.
function makeGlRender(canvas, KERNELS) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return { ok: false, why: 'this browser has neither WebGPU nor WebGL2' };
  const { MODEL, WEDGES, B } = KERNELS, f = (x) => (Number.isInteger(x) ? x + '.0' : String(x));
  const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\nconst float PI = 3.14159265358979;\n';
  const VIEW = `uniform vec2 res, centre; uniform float zoom, time, day, rain, W, H, ground, quality; uniform vec4 nestA, nestB, counts, look, cam, aim, flags;
vec3 hue(float h) { vec3 k = vec3(0.0, 4.0, 2.0); vec3 p = abs(mod(h * 6.0 + k, 6.0) - 3.0) - 1.0; return clamp(p, 0.0, 1.0); }
vec3 tint(float h, float s, float v) { return v * mix(vec3(1.0), hue(h), s); }
`;
  const FULL_VS = HEAD + 'out vec2 uv; void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); uv = vec2(p.x, 1.0 - p.y); }';
  const TANK_FS = HEAD + VIEW + `uniform sampler2D cells, fa, fb; in vec2 uv; out vec4 o;
ivec2 cl(ivec2 c) { return clamp(c, ivec2(0), ivec2(int(W) - 1, int(H) - 1)); }
vec4 cellAt(ivec2 c) { return texelFetch(cells, cl(c), 0); }
// the odours between cells: the four cells round the point, weighed by how near each is
void odours(vec2 p, out vec4 A, out vec4 Bq) {
  vec2 q = p - 0.5; ivec2 b = ivec2(floor(q)); vec2 t = fract(q);
  A = mix(mix(texelFetch(fa, cl(b), 0), texelFetch(fa, cl(b + ivec2(1, 0)), 0), t.x), mix(texelFetch(fa, cl(b + ivec2(0, 1)), 0), texelFetch(fa, cl(b + ivec2(1, 1)), 0), t.x), t.y);
  Bq = mix(mix(texelFetch(fb, cl(b), 0), texelFetch(fb, cl(b + ivec2(1, 0)), 0), t.x), mix(texelFetch(fb, cl(b + ivec2(0, 1)), 0), texelFetch(fb, cl(b + ivec2(1, 1)), 0), t.x), t.y);
}
// soil, hardness and rock between cells, so a gallery has the round wall the ants gave it
vec4 cellS(vec2 p, out float dy) { vec2 q = p - 0.5; ivec2 b = ivec2(floor(q)); vec2 t = fract(q); vec4 c00 = cellAt(b), c10 = cellAt(b + ivec2(1, 0)), c01 = cellAt(b + ivec2(0, 1)), c11 = cellAt(b + ivec2(1, 1)); dy = mix(c01.x - c00.x, c11.x - c10.x, t.x); return mix(mix(c00, c10, t.x), mix(c01, c11, t.x), t.y); }
// an odour's light: one step of brightness for every doubling of the odour
float lit(float c, float k) { return clamp(log2(1.0 + c * k) * 0.25, 0.0, 1.0); }
float disc(vec2 p, vec2 c, float r) { return 1.0 - smoothstep(r - 0.12, r + 0.12, length(p - c)); }
vec2 spiral(float n, float spread) { float a = n * 2.39996; return spread * sqrt(n + 0.5) * vec2(cos(a), sin(a)); }
vec4 chamber(vec2 p, vec4 nest, float larder, float brood, float hueC) {
  vec3 col = vec3(0.0); float a = 0.0; vec2 d = p - nest.xy;
  if (length(d) > nest.z + 1.0) return vec4(0.0);
  float q = disc(d, vec2(-0.75, 0.0), 0.62) + disc(d, vec2(0.1, 0.0), 0.5) + disc(d, vec2(0.85, 0.0), 0.4);
  col += tint(hueC, 0.55, 1.5) * min(1.0, q); a = max(a, min(1.0, q));
  float per = max(0.16, min(0.32, nest.z * 0.085));
  for (float n = 0.0; n < 96.0; n += 1.0) { if (n >= brood) break; float b = disc(d, vec2(0.0, -nest.z * 0.52) + spiral(n, per), per * 0.62); col += vec3(0.95, 0.93, 0.82) * b; a = max(a, b); }
  for (float n = 0.0; n < 96.0; n += 1.0) { if (n >= larder) break; float g = disc(d, vec2(0.0, nest.z * 0.52) + spiral(n, per), per * 0.5); col += vec3(1.0, 0.81, 0.42) * g; a = max(a, g); }
  return vec4(col, min(1.0, a));
}
void main() {
  vec2 px = uv * res; vec2 p = centre + (px - res * 0.5) / zoom;
  bool inside = p.x >= 0.0 && p.y >= 0.0 && p.x < W && p.y < H;
  vec3 col = vec3(0.006, 0.010, 0.016);
  if (inside) {
    ivec2 c = ivec2(floor(p)); float dy; vec4 s = cellS(p, dy); float soil = smoothstep(0.30, 0.70, s.x), hard = 1.4 - (1.4 - s.y) / max(flags.z, 0.0001), rock = smoothstep(0.35, 0.65, s.z), grain = cellAt(c).w;
    float depth = clamp((p.y - ground) / (H - ground), 0.0, 1.0);
    vec4 A, Bq; odours(p, A, Bq);
    if (p.y < ground - 1.0) {
      float up = clamp(1.0 - p.y / max(1.0, ground - 1.0), 0.0, 1.0);
      col = mix(vec3(0.010, 0.014, 0.034), vec3(0.035, 0.150, 0.230), day) * (0.55 + 0.75 * up);
      float ph = counts.w; vec2 arc = vec2(W * fract(ph / 0.6), (ground - 1.0) * (1.0 - 0.82 * sin(PI * clamp(ph / 0.6, 0.0, 1.0))));
      vec2 moon = vec2(W * clamp((ph - 0.6) / 0.4, 0.0, 1.0), (ground - 1.0) * (1.0 - 0.82 * sin(PI * clamp((ph - 0.6) / 0.4, 0.0, 1.0))));
      col += vec3(1.0, 0.80, 0.42) * disc(p, arc, 1.6) * step(ph, 0.6) * 1.6 + vec3(0.75, 0.82, 0.95) * disc(p, moon, 1.2) * step(0.6, ph);
      float streak = fract(p.x * 0.73 + floor(p.x * 3.1) * 0.37 + p.y * 0.21 - time * 2.4);
      col += vec3(0.35, 0.50, 0.70) * rain * smoothstep(0.93, 1.0, streak) * 0.8;
    } else {
      vec3 earth = mix(vec3(0.115, 0.062, 0.030), vec3(0.300, 0.190, 0.105), clamp((hard - 0.25) / 0.75, 0.0, 1.0)) * (1.0 - 0.45 * depth);
      vec3 hollow = vec3(0.010, 0.015, 0.022) + vec3(0.012, 0.020, 0.026) * day * (1.0 - depth);
      col = mix(hollow, earth, soil);
      float wall = smoothstep(0.18, 0.5, s.x) * (1.0 - smoothstep(0.5, 0.82, s.x));
      col += earth * wall * (0.55 + 1.3 * clamp(1.2 * dy, 0.0, 1.0));
      col *= 1.0 - 0.35 * (1.0 - soil) * clamp(-1.2 * dy, 0.0, 1.0);
      col = mix(col, vec3(0.150, 0.168, 0.190) * (0.7 + 0.5 * hard), rock);
      col += vec3(0.10, 0.12, 0.14) * smoothstep(0.2, 0.5, s.z) * (1.0 - smoothstep(0.5, 0.8, s.z));
      if (grain > 0.0) col += vec3(1.0, 0.80, 0.40) * disc(fract(p), vec2(0.5), 0.16 + 0.07 * sqrt(grain)) * 1.4;
      float w = min(1.0, Bq.w);
      if (w > 0.0) { float over = min(1.0, texelFetch(fb, cl(c + ivec2(0, -1)), 0).w); col = mix(col, vec3(0.060, 0.230, 0.520), 0.75 * w) + vec3(0.5, 0.75, 1.0) * w * (1.0 - over) * smoothstep(0.75, 1.0, 1.0 - fract(p.y)) * 0.5; }
    }
    if (flags.y > 0.0 && p.y >= ground - 1.0) {
      float soft = 0.30 + 0.70 * (1.0 - soil);
      // the odour through the depth of the tank: the same field seen through one, two or three layers of glass
      float tA = lit(A.x, 1.0), fo = lit(A.z, 2.0), tB = lit(Bq.x, 1.0);
      if (quality > 0.5) { vec4 A2, B2; odours(p + (p - centre) * 0.012, A2, B2); tA = 0.6 * tA + 0.4 * lit(A2.x, 1.0); fo = 0.6 * fo + 0.4 * lit(A2.z, 2.0); tB = 0.6 * tB + 0.4 * lit(B2.x, 1.0); }
      if (quality > 1.5) { vec4 A3, B3; odours(p + (p - centre) * 0.026, A3, B3); tA = 0.75 * tA + 0.25 * lit(A3.x, 1.0); fo = 0.75 * fo + 0.25 * lit(A3.z, 2.0); tB = 0.75 * tB + 0.25 * lit(B3.x, 1.0); }
      col += vec3(0.285, 0.910, 0.785) * tA * 0.66 * soft;
      col += vec3(0.200, 0.420, 0.950) * lit(A.y, 1.0) * 0.40 * soft * flags.x;
      col += vec3(1.000, 0.810, 0.415) * fo * 0.30 * soft;
      col += vec3(0.560, 0.470, 0.900) * lit(A.w, 0.25) * 0.14 * soft;
      col += vec3(1.000, 0.420, 0.420) * tB * 0.62 * soft;
      col += vec3(0.950, 0.330, 0.150) * lit(Bq.y, 1.0) * 0.38 * soft;
      col += vec3(0.900, 0.300, 0.300) * lit(Bq.z, 0.25) * 0.11 * soft;
    }
    if (nestA.w > 0.0) { vec4 ch = chamber(p, nestA, counts.x, counts.y, look.x); col = mix(col, ch.rgb, ch.a); }
    if (nestB.w > 0.0) { vec4 ch = chamber(p, nestB, counts.z, 0.0, look.y); col = mix(col, ch.rgb, ch.a); }
    float edge = min(min(p.x, W - p.x), min(p.y, H - p.y));
    col += vec3(0.22, 0.30, 0.34) * (1.0 - smoothstep(0.0, 0.9, edge)) * 0.6;
  }
  o = vec4(col, 1.0);
}`;
  const ANT_VS = HEAD + VIEW + `uniform sampler2D ants; out vec2 q; out vec4 a; out vec4 b;
void main() {
  int ii = gl_InstanceID; vec4 t0 = texelFetch(ants, ivec2(0, ii), 0), t1 = texelFetch(ants, ivec2(1, ii), 0), t2 = texelFetch(ants, ivec2(2, ii), 0), t3 = texelFetch(ants, ivec2(3, ii), 0), t4 = texelFetch(ants, ivec2(4, ii), 0), t5 = texelFetch(ants, ivec2(5, ii), 0);
  vec2 corner = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 2.0 - 1.0;
  q = corner * vec2(3.0, 2.5);
  float c = cos(t0.z), s = sin(t0.z);
  vec2 w = t0.xy + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  vec2 px = (w - centre) * zoom + res * 0.5;
  gl_Position = vec4(px.x / res.x * 2.0 - 1.0, 1.0 - px.y / res.y * 2.0, 0.0, 1.0);
  if (t1.w > 0.0) gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
  a = vec4(t0.w, t2.x, t5.x, t5.y); b = vec4(float(ii), t3.w, t4.y, t4.x);
}`;
  const ANT_FS = HEAD + VIEW + `in vec2 q; in vec4 a; in vec4 b; out vec4 o;
float seg(vec2 p, vec2 a0, vec2 b0) { vec2 pa = p - a0, ba = b0 - a0; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
float egg(vec2 p, vec2 c, vec2 r) { return (length((p - c) / r) - 1.0) * min(r.x, r.y); }
void main() {
  vec2 p = q; float rival = flags.w; float h = mix(look.x, look.y, rival);
  float d = min(min(egg(p, vec2(0.72, 0.0), vec2(0.30, 0.26)), egg(p, vec2(0.12, 0.0), vec2(0.34, 0.20))), egg(p, vec2(-0.62, 0.0), vec2(0.46, 0.33)));
  float ph = a.y * 5.0; float legs = 9.0;
  for (int k = 0; k < 3; k++) { float x0 = 0.34 - float(k) * 0.24; float sw = 0.16 * sin(ph + float(k) * 2.09);
    legs = min(legs, seg(p, vec2(x0, 0.12), vec2(x0 + sw, 0.72))); legs = min(legs, seg(p, vec2(x0, -0.12), vec2(x0 - sw, -0.72))); }
  vec2 tipP = ${f(MODEL.ANT_A)} * vec2(cos(${f(MODEL.ANT_ALPHA)}), sin(${f(MODEL.ANT_ALPHA)})); vec2 tipM = vec2(tipP.x, -tipP.y);
  float feel = min(seg(p, vec2(0.95, 0.08), tipP), seg(p, vec2(0.95, -0.08), tipM));
  float aa = 1.6 / zoom + 0.02;
  float body = 1.0 - smoothstep(-aa, aa, d); float leg = (1.0 - smoothstep(0.035, 0.035 + aa, legs)) * 0.85; float ant = (1.0 - smoothstep(0.03, 0.03 + aa, feel)) * 0.7;
  vec3 col = tint(h, 0.62, 0.95) * body + tint(h, 0.5, 0.55) * max(leg, ant) * (1.0 - body);
  float al = max(body, max(leg, ant));
  float gp = 1.0 - smoothstep(0.0, 0.42, length(p - tipP)); float gm = 1.0 - smoothstep(0.0, 0.42, length(p - tipM));
  float vP = a.z * 14.0, vM = a.w * 14.0;
  col += (vec3(0.285, 0.910, 0.785) * max(0.0, vP) + vec3(1.0, 0.42, 0.42) * max(0.0, -vP)) * gp * 2.2 + (vec3(0.285, 0.910, 0.785) * max(0.0, vM) + vec3(1.0, 0.42, 0.42) * max(0.0, -vM)) * gm * 2.2;
  al = max(al, min(1.0, abs(vP) * gp + abs(vM) * gm));
  float load = (1.0 - smoothstep(0.16, 0.16 + aa, length(p - vec2(1.16, 0.0)))) * a.x;
  col = mix(col, vec3(1.0, 0.81, 0.42) * 2.0, load); al = max(al, load);
  if (rival < 0.5 && abs(b.x - look.z) < 0.5) { float ring = 1.0 - smoothstep(0.0, 0.07 + aa, abs(length(p) - 2.2)); col += vec3(1.0, 0.81, 0.42) * ring * 1.6; al = max(al, ring); }
  o = vec4(col * al, al);
}`;
  // the brain texture: one row of 64 for the ring (0..15), the memory columns (16..31), the feeder copy (32..47), the two
  // values (48, 49) and whether a feeder vector is held (50); then the 2K Kenyon rates, 64 to a row
  const BRAIN_FS = HEAD + VIEW + `uniform sampler2D mind; in vec2 uv; out vec4 o;
float at(int i) { return texelFetch(mind, ivec2(i & 63, i >> 6), 0).r; }
float rate(int side, int k) { return at(64 + side * int(cam.w) + k); }
int morton(ivec3 c) { int k = 0; for (int b = 0; b < 4; b++) { k |= ((c.x >> b) & 1) << (3 * b); k |= ((c.y >> b) & 1) << (3 * b + 1); k |= ((c.z >> b) & 1) << (3 * b + 2); } return k; }
vec3 cube(vec3 ro, vec3 rd, vec3 centreC, int side, vec3 base) {
  float n = aim.w; vec3 og = ro - centreC + vec3(n * 0.5);
  vec3 inv = 1.0 / rd; vec3 t0 = (vec3(0.0) - og) * inv; vec3 t1 = (vec3(n) - og) * inv;
  float tn = max(max(min(t0.x, t1.x), min(t0.y, t1.y)), min(t0.z, t1.z)); float tf = min(min(max(t0.x, t1.x), max(t0.y, t1.y)), max(t0.z, t1.z));
  if (tf < max(tn, 0.0)) return vec3(0.0);
  float enter = max(tn, 0.0) + 0.0005; vec3 p0 = og + rd * enter;
  ivec3 c = ivec3(clamp(floor(p0), vec3(0.0), vec3(n - 1.0)));
  ivec3 dir = ivec3(sign(rd)); vec3 delta = abs(inv);
  vec3 tmax = (vec3(c) + step(vec3(0.0), rd) - p0) * inv;
  vec3 col = vec3(0.0); int top = int(n);
  for (int s = 0; s < 51; s++) {
    if (s >= top * 3 + 3) break;
    if (c.x < 0 || c.y < 0 || c.z < 0 || c.x >= top || c.y >= top || c.z >= top) break;
    float r = rate(side, morton(c));
    vec3 m = vec3(c) + 0.5 - og; float along = dot(m, rd); float off = length(m - rd * along);
    float fog = exp(-0.045 * max(along, 0.0));
    col += (base * (r * (1.0 + 3.0 * r) * (3.4 * exp(-off * off * 70.0) + 0.6 * exp(-off * off * 18.0))) + mix(vec3(0.5, 0.6, 0.7), base, 0.5) * 0.085 * exp(-off * off * 150.0)) * fog;
    if (tmax.x < tmax.y && tmax.x < tmax.z) { c.x += dir.x; tmax.x += delta.x; } else if (tmax.y < tmax.z) { c.y += dir.y; tmax.y += delta.y; } else { c.z += dir.z; tmax.z += delta.z; }
  }
  return col;
}
float blob(vec3 ro, vec3 rd, vec3 c, float r) { vec3 m = c - ro; float b = dot(m, rd); if (b < 0.0) return 0.0; float d = length(m - rd * b); return exp(-(d * d) / (r * r)) * exp(-0.05 * b); }
void main() {
  if (look.w <= 0.0) discard;
  vec2 v = (uv * 2.0 - 1.0) * vec2(res.x / res.y, -1.0);
  float cy = cos(aim.x), sy = sin(aim.x), cp = cos(aim.y), sp = sin(aim.y);
  vec3 fwd = vec3(sy * cp, sp, -cy * cp), rgt = vec3(cy, 0.0, sy), upv = cross(rgt, fwd);
  vec3 rd = normalize(fwd * 1.6 + rgt * v.x + upv * v.y), ro = cam.xyz;
  float n = aim.w; vec3 col = vec3(0.0);
  col += cube(ro, rd, vec3(-(n * 0.5 + 2.0), 0.0, 0.0), 0, vec3(0.285, 0.910, 0.785));
  col += cube(ro, rd, vec3(n * 0.5 + 2.0, 0.0, 0.0), 1, vec3(1.000, 0.810, 0.415));
  float R = n * 0.62 + 0.8, yc = -(n * 0.5 + 2.2);
  for (int w = 0; w < ${WEDGES}; w++) {
    float ang = (2.0 * PI * float(w)) / ${WEDGES}.0; vec3 dir = vec3(cos(ang), 0.0, sin(ang));
    float e = at(w), hv = at(16 + w) - 0.5, gv = at(32 + w) - 0.5;
    col += vec3(0.95, 0.97, 1.0) * (0.03 + 2.6 * e) * blob(ro, rd, vec3(0.0, yc, 0.0) + dir * R, 0.26 + 0.25 * e);
    col += (vec3(0.285, 0.910, 0.785) * max(0.0, hv) + vec3(1.0, 0.42, 0.42) * max(0.0, -hv)) * 5.0 * blob(ro, rd, vec3(0.0, yc, 0.0) + dir * R * (0.55 + hv), 0.18);
    col += vec3(1.0, 0.81, 0.42) * abs(gv) * 3.0 * blob(ro, rd, vec3(0.0, yc - 0.5, 0.0) + dir * R * (0.55 + gv), 0.11) * at(50);
  }
  float vP = at(48) * 9.0, vM = at(49) * 9.0;
  col += (vec3(0.285, 0.910, 0.785) * max(0.0, vP) + vec3(1.0, 0.42, 0.42) * max(0.0, -vP) + vec3(0.02)) * 2.0 * blob(ro, rd, vec3(-(n * 0.5 + 2.0), n * 0.5 + 1.1, 0.0), 0.35);
  col += (vec3(0.285, 0.910, 0.785) * max(0.0, vM) + vec3(1.0, 0.42, 0.42) * max(0.0, -vM) + vec3(0.02)) * 2.0 * blob(ro, rd, vec3(n * 0.5 + 2.0, n * 0.5 + 1.1, 0.0), 0.35);
  float m = look.w; o = vec4(col * m, m);
}`;
  // scene → screen: the scene's own blurred copies (its mip chain) are the bloom; highlights roll off, never clip
  const POST_FS = HEAD + `uniform sampler2D scene; uniform float bloom; in vec2 uv; out vec4 o;
void main() {
  vec2 t = vec2(uv.x, 1.0 - uv.y);
  vec3 c = texture(scene, t).rgb;
  vec3 g = textureLod(scene, t, 3.0).rgb * 0.5 + textureLod(scene, t, 4.5).rgb * 0.5; float l = max(g.r, max(g.g, g.b));
  c += g * smoothstep(0.18, 0.9, l) * bloom * 1.4;
  c = c / (1.0 + c * 0.55);
  vec2 v = uv - 0.5; c *= 1.0 - 0.55 * dot(v, v);
  o = vec4(pow(max(c, vec3(0.0)), vec3(0.4545)), 1.0);
}`;
  const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'a shader did not compile'); return s; };
  const program = (vs, fs) => {
    const p = gl.createProgram(); gl.attachShader(p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'a program did not link');
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  };
  let P;
  try { P = { tank: program(FULL_VS, TANK_FS), ant: program(ANT_VS, ANT_FS), brain: program(FULL_VS, BRAIN_FS), post: program(FULL_VS, POST_FS) }; } catch (e) { return { ok: false, why: 'the WebGL2 shaders did not compile: ' + String(e && e.message).slice(0, 200) }; }
  const half = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
  const vao = gl.createVertexArray();
  const tex = (unit) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const T = { cells: tex(0), fa: tex(1), fb: tex(2), antsA: tex(3), antsB: tex(4), mind: tex(5), scene: tex(6) };
  gl.bindTexture(gl.TEXTURE_2D, T.scene); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const fbo = gl.createFramebuffer();
  let world = null, own = null, rival = null, quality = 2, sw = 0, sh = 0, cellBuf = null, faBuf = null, fbBuf = null, antBuf = [null, null], mindBuf = null;
  const SCALES = [0.5, 0.75, 1];
  const attach = (w, o, r) => { world = w; own = o; rival = r; cellBuf = new Float32Array(w.n * 4); faBuf = new Float32Array(w.n * 4); fbBuf = new Float32Array(w.n * 4); antBuf = [new Float32Array(o.N * 24), r ? new Float32Array(r.N * 24) : null]; mindBuf = new Float32Array(64 * (1 + Math.ceil((2 * o.K) / 64))); };
  const put = (unit, t, w, h, fmt, internal, data) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, fmt, gl.FLOAT, data); };
  const size = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.max(2, Math.floor(canvas.clientWidth * dpr)), h = Math.max(2, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const nw = Math.max(2, Math.floor(w * SCALES[quality])), nh = Math.max(2, Math.floor(h * SCALES[quality]));
    if (nw === sw && nh === sh) return;
    sw = nw; sh = nh;
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, T.scene);
    if (half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, sw, sh, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, sw, sh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.scene, 0);
  };
  const ants = (col, buf) => { const body = col.body; for (let i = 0; i < col.N; i++) { buf.set(body.subarray(i * B.SIZE, (i + 1) * B.SIZE), i * 24); buf[i * 24 + 20] = col.val[i * 2]; buf[i * 24 + 21] = col.val[i * 2 + 1]; } return buf; };
  const uniforms = (prog, v, side) => {
    const u = prog.u, s = SCALES[quality] * Math.min(window.devicePixelRatio || 1, 2);
    gl.uniform2f(u.res, sw, sh); gl.uniform2f(u.centre, v.cx, v.cy);
    gl.uniform1f(u.zoom, v.zoom * s); gl.uniform1f(u.time, v.time); gl.uniform1f(u.day, v.day); gl.uniform1f(u.rain, v.rain); gl.uniform1f(u.W, v.W); gl.uniform1f(u.H, v.H); gl.uniform1f(u.ground, v.ground); gl.uniform1f(u.quality, quality);
    gl.uniform4fv(u.nestA, v.nestA); gl.uniform4fv(u.nestB, v.nestB); gl.uniform4f(u.counts, v.larder, v.brood, v.rivalLarder, v.phase);
    gl.uniform4f(u.look, v.hueA, v.hueB, side === 1 ? -1 : v.follow, v.brain); gl.uniform4f(u.cam, v.camX, v.camY, v.camZ, v.K); gl.uniform4f(u.aim, v.yaw, v.pitch, v.N, v.edge);
    gl.uniform4f(u.flags, v.scripted ? 1 : 0, v.odours ? 1 : 0, v.pack || 1, side === 1 ? 1 : 0);
  };
  const draw = (v) => {
    if (!world) return;
    size();
    const n = world.n, fl = world.f, wa = world.water;
    for (let i = 0; i < n; i++) { const o = i * 4; cellBuf[o] = world.soil[i]; cellBuf[o + 1] = world.hard[i]; cellBuf[o + 2] = world.rock[i]; cellBuf[o + 3] = world.grain[i]; faBuf[o] = fl[i]; faBuf[o + 1] = fl[n + i]; faBuf[o + 2] = fl[2 * n + i]; faBuf[o + 3] = fl[3 * n + i]; fbBuf[o] = fl[4 * n + i]; fbBuf[o + 1] = fl[5 * n + i]; fbBuf[o + 2] = fl[6 * n + i]; fbBuf[o + 3] = wa[i]; }
    put(0, T.cells, world.W, world.H, gl.RGBA, gl.RGBA32F, cellBuf); put(1, T.fa, world.W, world.H, gl.RGBA, gl.RGBA32F, faBuf); put(2, T.fb, world.W, world.H, gl.RGBA, gl.RGBA32F, fbBuf);
    put(3, T.antsA, 6, own.N, gl.RGBA, gl.RGBA32F, ants(own, antBuf[0]));
    if (rival && antBuf[1]) put(4, T.antsB, 6, rival.N, gl.RGBA, gl.RGBA32F, ants(rival, antBuf[1]));
    const a = Math.max(0, Math.min(own.N - 1, v.follow | 0)), view = own.v[a];
    mindBuf.set(view.e, 0); mindBuf.set(view.h, 16); mindBuf.set(view.goal, 32); mindBuf[48] = own.val[a * 2]; mindBuf[49] = own.val[a * 2 + 1]; mindBuf[50] = own.body[a * B.SIZE + B.GOAL]; mindBuf.set(view.ap, 64); mindBuf.set(view.am, 64 + own.K);
    put(5, T.mind, 64, mindBuf.length / 64, gl.RED, gl.R32F, mindBuf);
    gl.bindVertexArray(vao); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, sw, sh);
    gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    if (v.brain < 0.999) {
      gl.useProgram(P.tank.p); uniforms(P.tank, v, 0); gl.uniform1i(P.tank.u.cells, 0); gl.uniform1i(P.tank.u.fa, 1); gl.uniform1i(P.tank.u.fb, 2); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(P.ant.p); uniforms(P.ant, v, 0); gl.uniform1i(P.ant.u.ants, 3); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, own.N);
      if (rival && antBuf[1]) { uniforms(P.ant, v, 1); gl.uniform1i(P.ant.u.ants, 4); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, rival.N); }
    }
    if (v.brain > 0.001) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(P.brain.p); uniforms(P.brain, v, 0); gl.uniform1i(P.brain.u.mind, 5); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, T.scene); if (quality > 0) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, quality > 0 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.useProgram(P.post.p); gl.uniform1i(P.post.u.scene, 6); gl.uniform1f(P.post.u.bloom, quality > 0 ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  return { ok: true, draw, attach, setQuality: (q) => { quality = Math.max(0, Math.min(2, q | 0)); sw = 0; }, get quality() { return quality; }, source: { TANK_FS, ANT_FS, BRAIN_FS } };
}
