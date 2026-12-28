// render-gpu.js — THE GLASS. Every pixel is read from a number the simulation holds: the tank is drawn straight from the
// compute buffers (soil, hardness, rock, grain, water, the seven odours), the ants from their own records, the brain from
// one ant's Kenyon rates, ring and memory columns. Nothing here is stored twice and nothing is decorative noise.
//   scene   the tank (one fullscreen triangle) + the ants (instanced) + the brain cube (raymarched), into a float target
//   bloom   bright parts of the scene, blurred at quarter size
//   final   scene + bloom, tone-mapped, onto the canvas
const RENDER_FMT = 'rgba16float';

function renderWGSL(M, WEDGES) {
  const f = (x) => (Number.isInteger(x) ? x + '.0' : String(x));
  const view = `
struct View {
  res: vec2<f32>, centre: vec2<f32>,
  zoom: f32, time: f32, day: f32, rain: f32,
  W: f32, H: f32, ground: f32, quality: f32,
  nestA: vec4<f32>, nestB: vec4<f32>,
  counts: vec4<f32>,          // larder, brood, rival larder, clock phase
  look: vec4<f32>,            // hue A, hue B, followed ant, brain mix
  cam: vec4<f32>,             // brain camera position xyz, K
  aim: vec4<f32>,             // brain camera yaw, pitch, ants in colony, layer side (cube edge)
  flags: vec4<f32>,           // own scripted, show odours, how hard the soil is packed (so the strata keep their colours), rival
};
fn hue(h: f32) -> vec3<f32> { let k = vec3<f32>(0.0, 4.0, 2.0); let p = abs(((h * 6.0 + k) % 6.0) - 3.0) - 1.0; return clamp(p, vec3<f32>(0.0), vec3<f32>(1.0)); }
fn tint(h: f32, s: f32, v: f32) -> vec3<f32> { return v * mix(vec3<f32>(1.0), hue(h), s); }
`;
  const tank = `${view}
@group(0) @binding(0) var<uniform> V: View;
@group(0) @binding(1) var<storage, read> cells: array<vec4<f32>>;      // one cell, one read: soil, hardness, rock, grain
@group(0) @binding(2) var<storage, read> fields: array<f32>;
struct VO { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32> };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO { var o: VO; let p = vec2<f32>(f32((i << 1u) & 2u), f32(i & 2u)); o.pos = vec4<f32>(p * 2.0 - 1.0, 0.0, 1.0); o.uv = vec2<f32>(p.x, 1.0 - p.y); return o; }
fn idx(c: vec2<i32>) -> u32 { return u32(clamp(c.y, 0, i32(V.H) - 1)) * u32(V.W) + u32(clamp(c.x, 0, i32(V.W) - 1)); }
fn cellAt(c: vec2<i32>) -> vec4<f32> { return cells[idx(c)]; }
fn fieldAt(k: u32, c: vec2<i32>) -> f32 { return fields[k * u32(V.W * V.H) + idx(c)]; }
// an odour between cells: the four cells round the point, weighed by how near each is
fn smooth4(k: u32, p: vec2<f32>) -> f32 {
  let q = p - 0.5; let b = vec2<i32>(floor(q)); let t = fract(q);
  return mix(mix(fieldAt(k, b), fieldAt(k, b + vec2<i32>(1, 0)), t.x), mix(fieldAt(k, b + vec2<i32>(0, 1)), fieldAt(k, b + vec2<i32>(1, 1)), t.x), t.y);
}
// soil, hardness and rock between cells: the four cells round the point, so a gallery has the round wall the ants gave it
struct Soil { v: vec4<f32>, dy: f32 };          // the cell between cells, and how fast its soil thickens downward
fn cellS(p: vec2<f32>) -> Soil {
  let q = p - 0.5; let b = vec2<i32>(floor(q)); let t = fract(q);
  let c00 = cellAt(b); let c10 = cellAt(b + vec2<i32>(1, 0)); let c01 = cellAt(b + vec2<i32>(0, 1)); let c11 = cellAt(b + vec2<i32>(1, 1));
  var o: Soil; o.v = mix(mix(c00, c10, t.x), mix(c01, c11, t.x), t.y); o.dy = mix(c01.x - c00.x, c11.x - c10.x, t.x);
  return o;
}
// an odour's light: one step of brightness for every doubling of the odour, so a faint trail and a motorway both read
fn lit(c: f32, k: f32) -> f32 { return clamp(log2(1.0 + c * k) * 0.25, 0.0, 1.0); }
// the odour through the depth of the tank: the same field seen through one, two or three layers of glass (the picture setting)
fn haze(k: u32, p: vec2<f32>, gain: f32, layers: f32) -> f32 {
  var a = lit(smooth4(k, p), gain);
  if (layers > 1.5) { a = 0.6 * a + 0.4 * lit(smooth4(k, p + (p - V.centre) * 0.012), gain); }
  if (layers > 2.5) { a = 0.75 * a + 0.25 * lit(smooth4(k, p + (p - V.centre) * 0.026), gain); }
  return a;
}
fn disc(p: vec2<f32>, c: vec2<f32>, r: f32) -> f32 { return 1.0 - smoothstep(r - 0.12, r + 0.12, length(p - c)); }
// the n-th of the things kept in a chamber (brood, stored grain), laid out on a spiral so each one is a counted one
fn spiral(n: f32, spread: f32) -> vec2<f32> { let a = n * 2.39996; return spread * sqrt(n + 0.5) * vec2<f32>(cos(a), sin(a)); }
fn chamber(p: vec2<f32>, nest: vec4<f32>, larder: f32, brood: f32, hueC: f32) -> vec4<f32> {
  var col = vec3<f32>(0.0); var a = 0.0;
  let d = p - nest.xy;
  if (length(d) > nest.z + 1.0) { return vec4<f32>(0.0); }
  // the queen: at the centre, three segments, larger than any worker
  let q = disc(d, vec2<f32>(-0.75, 0.0), 0.62) + disc(d, vec2<f32>(0.1, 0.0), 0.5) + disc(d, vec2<f32>(0.85, 0.0), 0.4);
  col += tint(hueC, 0.55, 1.5) * min(1.0, q); a = max(a, min(1.0, q));
  // brood on one side, stored grain on the other: one mark for each one counted
  let per = max(0.16, min(0.32, nest.z * 0.085));
  for (var n = 0.0; n < min(brood, 96.0); n += 1.0) { let b = disc(d, vec2<f32>(0.0, -nest.z * 0.52) + spiral(n, per), per * 0.62); col += vec3<f32>(0.95, 0.93, 0.82) * b; a = max(a, b); }
  for (var n = 0.0; n < min(larder, 96.0); n += 1.0) { let g = disc(d, vec2<f32>(0.0, nest.z * 0.52) + spiral(n, per), per * 0.5); col += vec3<f32>(1.0, 0.81, 0.42) * g; a = max(a, g); }
  return vec4<f32>(col, min(1.0, a));
}
@fragment fn fs(i: VO) -> @location(0) vec4<f32> {
  let px = i.uv * V.res; let p = V.centre + (px - V.res * 0.5) / V.zoom;      // where in the tank this pixel looks, in cells
  let inside = p.x >= 0.0 && p.y >= 0.0 && p.x < V.W && p.y < V.H;
  var col = vec3<f32>(0.006, 0.010, 0.016);
  if (inside) {
    let c = vec2<i32>(floor(p)); let sd = cellS(p); let s = sd.v; let soil = smoothstep(0.30, 0.70, s.x); let hard = 1.4 - (1.4 - s.y) / max(V.flags.z, 0.0001); let rock = smoothstep(0.35, 0.65, s.z); let grain = cellAt(c).w;
    let depth = clamp((p.y - V.ground) / (V.H - V.ground), 0.0, 1.0);
    if (p.y < V.ground - 1.0) {
      // the sky: its colour is the daylight, the sun or moon is the clock, the streaks are the rain
      let up = clamp(1.0 - p.y / max(1.0, V.ground - 1.0), 0.0, 1.0);
      col = mix(vec3<f32>(0.010, 0.014, 0.034), vec3<f32>(0.035, 0.150, 0.230), V.day) * (0.55 + 0.75 * up);
      let ph = V.counts.w; let arc = vec2<f32>(V.W * fract(ph / 0.6), (V.ground - 1.0) * (1.0 - 0.82 * sin(PI * clamp(ph / 0.6, 0.0, 1.0))));
      let moon = vec2<f32>(V.W * clamp((ph - 0.6) / 0.4, 0.0, 1.0), (V.ground - 1.0) * (1.0 - 0.82 * sin(PI * clamp((ph - 0.6) / 0.4, 0.0, 1.0))));
      col += vec3<f32>(1.0, 0.80, 0.42) * disc(p, arc, 1.6) * step(ph, 0.6) * 1.6 + vec3<f32>(0.75, 0.82, 0.95) * disc(p, moon, 1.2) * step(0.6, ph);
      let streak = fract(p.x * 0.73 + floor(p.x * 3.1) * 0.37 + p.y * 0.21 - V.time * 2.4);
      col += vec3<f32>(0.35, 0.50, 0.70) * V.rain * smoothstep(0.93, 1.0, streak) * 0.8;
    } else {
      // soil: its colour is how hard it is (the strata), its presence is how much of it is left in the cell
      let earth = mix(vec3<f32>(0.115, 0.062, 0.030), vec3<f32>(0.300, 0.190, 0.105), clamp((hard - 0.25) / 0.75, 0.0, 1.0)) * (1.0 - 0.45 * depth);
      let hollow = vec3<f32>(0.010, 0.015, 0.022) + vec3<f32>(0.012, 0.020, 0.026) * V.day * (1.0 - depth);
      col = mix(hollow, earth, soil);
      // the wall of a gallery catches the light: the band where soil gives way to air, lit from above
      let wall = smoothstep(0.18, 0.5, s.x) * (1.0 - smoothstep(0.5, 0.82, s.x));
      col += earth * wall * (0.55 + 1.3 * clamp(1.2 * sd.dy, 0.0, 1.0));                    // soil thickening downward: a floor, facing the light
      col *= 1.0 - 0.35 * (1.0 - soil) * clamp(-1.2 * sd.dy, 0.0, 1.0);                     // thinning downward: a roof, in shade
      col = mix(col, vec3<f32>(0.150, 0.168, 0.190) * (0.7 + 0.5 * hard), rock);
      col += vec3<f32>(0.10, 0.12, 0.14) * smoothstep(0.2, 0.5, s.z) * (1.0 - smoothstep(0.5, 0.8, s.z));
      // grain: a gold mark as big as the count in the cell
      if (grain > 0.0) { col += vec3<f32>(1.0, 0.80, 0.40) * disc(fract(p), vec2<f32>(0.5), 0.16 + 0.07 * sqrt(grain)) * 1.4; }
      // water: as blue as the cell is full, with a bright line where it meets air
      let w = min(1.0, smooth4(7u, p));
      if (w > 0.0) { let over = min(1.0, fieldAt(7u, c + vec2<i32>(0, -1))); col = mix(col, vec3<f32>(0.060, 0.230, 0.520), 0.75 * w) + vec3<f32>(0.5, 0.75, 1.0) * w * (1.0 - over) * smoothstep(0.75, 1.0, 1.0 - fract(p.y)) * 0.5; }
    }
    // the odours, each its own colour, as bright as the odour is strong
    if (V.flags.y > 0.0 && p.y >= V.ground - 1.0) {
      let soft = 0.30 + 0.70 * (1.0 - soil);
      let layers = V.quality + 1.0;                                                                         // FAST one layer, FINE two, FULL three
      col += vec3<f32>(0.285, 0.910, 0.785) * haze(0u, p, 1.0, layers) * 0.66 * soft;                       // trail A
      if (V.flags.x > 0.0) { col += vec3<f32>(0.200, 0.420, 0.950) * lit(smooth4(1u, p), 1.0) * 0.40 * soft; }   // home mark A (only a scripted colony lays one)
      col += vec3<f32>(1.000, 0.810, 0.415) * haze(2u, p, 2.0, min(layers, 2.0)) * 0.30 * soft;             // food odour
      col += vec3<f32>(0.560, 0.470, 0.900) * lit(smooth4(3u, p), 0.25) * 0.14 * soft;                      // nest odour A
      if (V.nestB.w > 0.0) {                                                                                // the rival's three odours: nothing to read before it arrives
        col += vec3<f32>(1.000, 0.420, 0.420) * haze(4u, p, 1.0, min(layers, 2.0)) * 0.62 * soft;           // trail B
        col += vec3<f32>(0.950, 0.330, 0.150) * lit(smooth4(5u, p), 1.0) * 0.38 * soft;                     // home mark B
        col += vec3<f32>(0.900, 0.300, 0.300) * lit(smooth4(6u, p), 0.25) * 0.11 * soft;                    // nest odour B
      }
    }
    if (V.nestA.w > 0.0) { let ch = chamber(p, V.nestA, V.counts.x, V.counts.y, V.look.x); col = mix(col, ch.rgb, ch.a); }
    if (V.nestB.w > 0.0) { let ch = chamber(p, V.nestB, V.counts.z, 0.0, V.look.y); col = mix(col, ch.rgb, ch.a); }
    // the glass: a thin bright rim, and the tank's own edge
    let edge = min(min(p.x, V.W - p.x), min(p.y, V.H - p.y));
    col += vec3<f32>(0.22, 0.30, 0.34) * (1.0 - smoothstep(0.0, 0.9, edge)) * 0.6;
  }
  return vec4<f32>(col, 1.0);
}`;
  const ant = `${view}
@group(0) @binding(0) var<uniform> V: View;
@group(0) @binding(1) var<storage, read> ants: array<f32>;
struct AO { @builtin(position) pos: vec4<f32>, @location(0) q: vec2<f32>, @location(1) a: vec4<f32>, @location(2) b: vec4<f32> };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> AO {
  var o: AO; let base = ii * 80u;
  let corner = vec2<f32>(f32(vi & 1u), f32((vi >> 1u) & 1u)) * 2.0 - 1.0;           // a quad, 6 cells long and 5 wide, round the ant
  let q = corner * vec2<f32>(3.0, 2.5);
  let th = ants[base + 2u]; let c = cos(th); let s = sin(th);
  let w = vec2<f32>(ants[base], ants[base + 1u]) + vec2<f32>(q.x * c - q.y * s, q.x * s + q.y * c);
  let px = (w - V.centre) * V.zoom + V.res * 0.5;
  o.pos = vec4<f32>(px.x / V.res.x * 2.0 - 1.0, 1.0 - px.y / V.res.y * 2.0, 0.0, 1.0);
  if (ants[base + 7u] > 0.0) { o.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0); }            // knocked out: not in the tank
  o.q = q;
  o.a = vec4<f32>(ants[base + 3u], ants[base + 8u], ants[base + 72u], ants[base + 73u]);   // laden, distance walked, value at each antenna
  o.b = vec4<f32>(f32(ii), ants[base + 15u], ants[base + 17u], ants[base + 16u]);        // which ant, searching, holds a feeder vector, stopped
  return o;
}
fn seg(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 { let pa = p - a; let ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
fn egg(p: vec2<f32>, c: vec2<f32>, r: vec2<f32>) -> f32 { return (length((p - c) / r) - 1.0) * min(r.x, r.y); }
@fragment fn fs(i: AO) -> @location(0) vec4<f32> {
  let p = i.q; let rival = V.flags.w; let h = mix(V.look.x, V.look.y, rival);
  // head, thorax, gaster: the ant is 2 cells long, as the kernel's body length says
  var d = min(min(egg(p, vec2<f32>(0.72, 0.0), vec2<f32>(0.30, 0.26)), egg(p, vec2<f32>(0.12, 0.0), vec2<f32>(0.34, 0.20))), egg(p, vec2<f32>(-0.62, 0.0), vec2<f32>(0.46, 0.33)));
  // six legs, stepping with the distance the ant has walked
  let ph = i.a.y * 5.0; var legs = 9.0;
  for (var k = 0; k < 3; k++) { let x0 = 0.34 - f32(k) * 0.24; let sw = 0.16 * sin(ph + f32(k) * 2.09);
    legs = min(legs, seg(p, vec2<f32>(x0, 0.12), vec2<f32>(x0 + sw, 0.72))); legs = min(legs, seg(p, vec2<f32>(x0, -0.12), vec2<f32>(x0 - sw, -0.72))); }
  // two antennae, reaching exactly as far and as wide as the kernel's sensors do
  let tipP = ${f(M.ANT_A)} * vec2<f32>(cos(${f(M.ANT_ALPHA)}), sin(${f(M.ANT_ALPHA)})); let tipM = vec2<f32>(tipP.x, -tipP.y);
  let feel = min(seg(p, vec2<f32>(0.95, 0.08), tipP), seg(p, vec2<f32>(0.95, -0.08), tipM));
  let aa = 1.6 / V.zoom + 0.02;
  let body = 1.0 - smoothstep(-aa, aa, d); let leg = (1.0 - smoothstep(0.035, 0.035 + aa, legs)) * 0.85; let ant = (1.0 - smoothstep(0.03, 0.03 + aa, feel)) * 0.7;
  var col = tint(h, 0.62, 0.95) * body + tint(h, 0.5, 0.55) * max(leg, ant) * (1.0 - body);
  var a = max(body, max(leg, ant));
  // each antenna tip glows with the learned value of what it smells: cyan for good, red for bad
  let gp = (1.0 - smoothstep(0.0, 0.42, length(p - tipP))); let gm = (1.0 - smoothstep(0.0, 0.42, length(p - tipM)));
  let vP = i.a.z * 14.0; let vM = i.a.w * 14.0;
  col += (vec3<f32>(0.285, 0.910, 0.785) * max(0.0, vP) + vec3<f32>(1.0, 0.42, 0.42) * max(0.0, -vP)) * gp * 2.2 + (vec3<f32>(0.285, 0.910, 0.785) * max(0.0, vM) + vec3<f32>(1.0, 0.42, 0.42) * max(0.0, -vM)) * gm * 2.2;
  a = max(a, min(1.0, abs(vP) * gp + abs(vM) * gm));
  // the grain it carries
  let load = (1.0 - smoothstep(0.16, 0.16 + aa, length(p - vec2<f32>(1.16, 0.0)))) * i.a.x;
  col = mix(col, vec3<f32>(1.0, 0.81, 0.42) * 2.0, load); a = max(a, load);
  // the followed ant wears a ring
  if (rival < 0.5 && abs(i.b.x - V.look.z) < 0.5) { let ring = 1.0 - smoothstep(0.0, 0.07 + aa, abs(length(p) - 2.2)); col += vec3<f32>(1.0, 0.81, 0.42) * ring * 1.6; a = max(a, ring); }
  return vec4<f32>(col * a, a);
}`;
  // the brain of the followed ant: two cubes of Kenyon cells (one per antenna), the ring, the memory columns
  const brain = `${view}
@group(0) @binding(0) var<uniform> V: View;
@group(0) @binding(1) var<storage, read> ants: array<f32>;
@group(0) @binding(2) var<storage, read> mem: array<f32>;
struct VO { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32> };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO { var o: VO; let p = vec2<f32>(f32((i << 1u) & 2u), f32(i & 2u)); o.pos = vec4<f32>(p * 2.0 - 1.0, 0.0, 1.0); o.uv = vec2<f32>(p.x, 1.0 - p.y); return o; }
fn rate(side: u32, k: u32) -> f32 { let K = u32(V.cam.w); return mem[u32(V.look.z) * 5u * K + (3u + side) * K + k]; }
fn morton(c: vec3<u32>) -> u32 { var k = 0u; for (var b = 0u; b < 4u; b++) { k |= ((c.x >> b) & 1u) << (3u * b); k |= ((c.y >> b) & 1u) << (3u * b + 1u); k |= ((c.z >> b) & 1u) << (3u * b + 2u); } return k; }
// one cube of Kenyon cells: walk the ray cell by cell through the lattice, and add the light of every cell it enters
fn cube(ro: vec3<f32>, rd: vec3<f32>, centre: vec3<f32>, side: u32, base: vec3<f32>) -> vec3<f32> {
  let n = V.aim.w; let o = ro - centre + vec3<f32>(n * 0.5);
  let inv = 1.0 / rd; let t0 = (vec3<f32>(0.0) - o) * inv; let t1 = (vec3<f32>(n) - o) * inv;
  let tn = max(max(min(t0.x, t1.x), min(t0.y, t1.y)), min(t0.z, t1.z)); let tf = min(min(max(t0.x, t1.x), max(t0.y, t1.y)), max(t0.z, t1.z));
  if (tf < max(tn, 0.0)) { return vec3<f32>(0.0); }
  let enter = max(tn, 0.0) + 0.0005; let p0 = o + rd * enter;
  var c = vec3<i32>(clamp(floor(p0), vec3<f32>(0.0), vec3<f32>(n - 1.0)));
  let dir = vec3<i32>(sign(rd)); let delta = abs(inv);
  var tmax = (vec3<f32>(c) + step(vec3<f32>(0.0), rd) - p0) * inv;
  var col = vec3<f32>(0.0);
  let steps = i32(n * 3.0 + 3.0); let top = i32(n);
  for (var s = 0; s < steps; s++) {
    if (c.x < 0 || c.y < 0 || c.z < 0 || c.x >= top || c.y >= top || c.z >= top) { break; }
    let a = rate(side, morton(vec3<u32>(c)));
    let m = vec3<f32>(c) + 0.5 - o; let along = dot(m, rd); let off = length(m - rd * along);      // the cell's closest approach to the ray
    let fog = exp(-0.045 * max(along, 0.0));
    col += (base * (a * (1.0 + 3.0 * a) * (3.4 * exp(-off * off * 70.0) + 0.6 * exp(-off * off * 18.0))) + mix(vec3<f32>(0.5, 0.6, 0.7), base, 0.5) * 0.085 * exp(-off * off * 150.0)) * fog;   // its rate, and the lattice point itself
    if (tmax.x < tmax.y && tmax.x < tmax.z) { c.x += dir.x; tmax.x += delta.x; } else if (tmax.y < tmax.z) { c.y += dir.y; tmax.y += delta.y; } else { c.z += dir.z; tmax.z += delta.z; }
  }
  return col;
}
fn blob(ro: vec3<f32>, rd: vec3<f32>, c: vec3<f32>, r: f32) -> f32 { let m = c - ro; let b = dot(m, rd); if (b < 0.0) { return 0.0; } let d = length(m - rd * b); return exp(-(d * d) / (r * r)) * exp(-0.05 * b); }
@fragment fn fs(i: VO) -> @location(0) vec4<f32> {
  if (V.look.w <= 0.0) { discard; }
  let uv = (i.uv * 2.0 - 1.0) * vec2<f32>(V.res.x / V.res.y, -1.0);
  let cy = cos(V.aim.x); let sy = sin(V.aim.x); let cp = cos(V.aim.y); let sp = sin(V.aim.y);
  let fwd = vec3<f32>(sy * cp, sp, -cy * cp); let rgt = vec3<f32>(cy, 0.0, sy); let upv = cross(rgt, fwd);
  let rd = normalize(fwd * 1.6 + rgt * uv.x + upv * uv.y); let ro = V.cam.xyz;
  let n = V.aim.w; let b = u32(V.look.z) * 80u;
  var col = vec3<f32>(0.0);
  // the two mushroom bodies: the antenna a positive turn swings toward in cyan, the other in gold
  col += cube(ro, rd, vec3<f32>(-(n * 0.5 + 2.0), 0.0, 0.0), 0u, vec3<f32>(0.285, 0.910, 0.785));
  col += cube(ro, rd, vec3<f32>(n * 0.5 + 2.0, 0.0, 0.0), 1u, vec3<f32>(1.000, 0.810, 0.415));
  // the compass: sixteen wedges on a ring under the cubes, each as bright as its rate; inside it the sixteen memory columns
  let R = n * 0.62 + 0.8; let yc = -(n * 0.5 + 2.2);
  for (var w = 0u; w < ${WEDGES}u; w++) {
    let a = (2.0 * PI * f32(w)) / ${WEDGES}.0; let dir = vec3<f32>(cos(a), 0.0, sin(a));
    let e = ants[b + 20u + w]; let hv = ants[b + 36u + w] - 0.5; let gv = ants[b + 52u + w] - 0.5;
    col += vec3<f32>(0.95, 0.97, 1.0) * (0.03 + 2.6 * e) * blob(ro, rd, vec3<f32>(0.0, yc, 0.0) + dir * R, 0.26 + 0.25 * e);
    col += (vec3<f32>(0.285, 0.910, 0.785) * max(0.0, hv) + vec3<f32>(1.0, 0.42, 0.42) * max(0.0, -hv)) * 5.0 * blob(ro, rd, vec3<f32>(0.0, yc, 0.0) + dir * R * (0.55 + hv), 0.18);
    col += vec3<f32>(1.0, 0.81, 0.42) * abs(gv) * 3.0 * blob(ro, rd, vec3<f32>(0.0, yc - 0.5, 0.0) + dir * R * (0.55 + gv), 0.11) * ants[b + 17u];
  }
  // the two outputs of each mushroom body: what each antenna's smell is worth
  let vP = ants[b + 72u] * 9.0; let vM = ants[b + 73u] * 9.0;
  col += (vec3<f32>(0.285, 0.910, 0.785) * max(0.0, vP) + vec3<f32>(1.0, 0.42, 0.42) * max(0.0, -vP) + vec3<f32>(0.02)) * 2.0 * blob(ro, rd, vec3<f32>(-(n * 0.5 + 2.0), n * 0.5 + 1.1, 0.0), 0.35);
  col += (vec3<f32>(0.285, 0.910, 0.785) * max(0.0, vM) + vec3<f32>(1.0, 0.42, 0.42) * max(0.0, -vM) + vec3<f32>(0.02)) * 2.0 * blob(ro, rd, vec3<f32>(n * 0.5 + 2.0, n * 0.5 + 1.1, 0.0), 0.35);
  let m = V.look.w;
  return vec4<f32>(col * m, m);
}`;
  const post = `
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var<uniform> P: vec4<f32>;       // direction or texel x, y; mode; strength
@group(0) @binding(3) var glowTex: texture_2d<f32>;
struct VO { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32> };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO { var o: VO; let p = vec2<f32>(f32((i << 1u) & 2u), f32(i & 2u)); o.pos = vec4<f32>(p * 2.0 - 1.0, 0.0, 1.0); o.uv = vec2<f32>(p.x, 1.0 - p.y); return o; }
@fragment fn bright(i: VO) -> @location(0) vec4<f32> { let c = textureSampleLevel(src, smp, i.uv, 0.0).rgb; let l = max(c.r, max(c.g, c.b)); return vec4<f32>(c * smoothstep(0.55, 1.4, l), 1.0); }
@fragment fn blur(i: VO) -> @location(0) vec4<f32> {
  var c = textureSampleLevel(src, smp, i.uv, 0.0).rgb * 0.227;
  let w = array<f32, 4>(0.1945, 0.1216, 0.0541, 0.0162);
  for (var k = 1; k < 5; k++) { let o = P.xy * f32(k) * 1.5; c += (textureSampleLevel(src, smp, i.uv + o, 0.0).rgb + textureSampleLevel(src, smp, i.uv - o, 0.0).rgb) * w[k - 1]; }
  return vec4<f32>(c, 1.0);
}
@fragment fn compose(i: VO) -> @location(0) vec4<f32> {
  var c = textureSampleLevel(src, smp, i.uv, 0.0).rgb + textureSampleLevel(glowTex, smp, i.uv, 0.0).rgb * P.w;
  c = c / (1.0 + c * 0.55);                                                            // highlights roll off, never clip
  let v = i.uv - 0.5; c *= 1.0 - 0.55 * dot(v, v);
  return vec4<f32>(pow(max(c, vec3<f32>(0.0)), vec3<f32>(0.4545)), 1.0);
}`;
  return { tank: 'const PI: f32 = 3.14159265358979;\n' + tank, ant, brain: 'const PI: f32 = 3.14159265358979;\n' + brain, post };
}

// makeGpuRender(device, canvas, sim, KERNELS) → { draw(view), resize(), setQuality(q) }
async function makeGpuRender(device, canvas, KERNELS) {
  const ctx = canvas.getContext('webgpu'), fmt = navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({ device, format: fmt, alphaMode: 'opaque' });
  const src = renderWGSL(KERNELS.MODEL, KERNELS.WEDGES), mod = {};
  for (const k of ['tank', 'ant', 'brain', 'post']) {
    mod[k] = device.createShaderModule({ code: src[k] });
    const bad = (await mod[k].getCompilationInfo()).messages.filter((m) => m.type === 'error');
    if (bad.length) return { ok: false, why: `the ${k} shader did not compile: ${bad[0].message} (line ${bad[0].lineNum})` };
  }
  const blend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
  const full = (module, entry, format, bl) => device.createRenderPipeline({ layout: 'auto', vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: entry, targets: [{ format, blend: bl }] }, primitive: { topology: 'triangle-list' } });
  const pipes = {
    tank: full(mod.tank, 'fs', RENDER_FMT), brain: full(mod.brain, 'fs', RENDER_FMT, blend),
    ant: device.createRenderPipeline({ layout: 'auto', vertex: { module: mod.ant, entryPoint: 'vs' }, fragment: { module: mod.ant, entryPoint: 'fs', targets: [{ format: RENDER_FMT, blend }] }, primitive: { topology: 'triangle-strip' } }),
    bright: full(mod.post, 'bright', RENDER_FMT), blur: full(mod.post, 'blur', RENDER_FMT), final: full(mod.post, 'compose', fmt),
  };
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const viewBuf = device.createBuffer({ size: 192, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }), viewBufB = device.createBuffer({ size: 192, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const pBuf = [0, 1, 2, 3].map(() => device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }));
  let T = null, quality = 2, scale = 1;
  const SCALES = [0.5, 0.75, 1];
  const tex = (w, h) => device.createTexture({ size: [Math.max(1, w), Math.max(1, h)], format: RENDER_FMT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.max(2, Math.floor(canvas.clientWidth * dpr)), h = Math.max(2, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    scale = SCALES[quality];
    const sw = Math.max(2, Math.floor(w * scale)), sh = Math.max(2, Math.floor(h * scale));
    if (T && T.w === sw && T.h === sh) return;
    if (T) for (const t of [T.scene, T.a, T.b]) t.destroy();
    T = { w: sw, h: sh, scene: tex(sw, sh), a: tex(sw >> 2, sh >> 2), b: tex(sw >> 2, sh >> 2) };
    T.sceneV = T.scene.createView(); T.aV = T.a.createView(); T.bV = T.b.createView();
    const pg = (pipe, view, u, glow) => device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: view }, { binding: 1, resource: sampler }, ...(u ? [{ binding: 2, resource: { buffer: u } }] : []), ...(glow ? [{ binding: 3, resource: glow }] : [])] });
    T.gBright = pg(pipes.bright, T.sceneV); T.gBlurH = pg(pipes.blur, T.aV, pBuf[0]); T.gBlurV = pg(pipes.blur, T.bV, pBuf[1]); T.gFinal = pg(pipes.final, T.sceneV, pBuf[2], T.aV);
  };
  let G = null, groups = null;
  // attach(sim): the buffers of the simulation this glass looks into
  const attach = (sim) => {
    G = sim.G; groups = {};
    for (const flip of [0, 1]) groups['tank' + flip] = device.createBindGroup({ layout: pipes.tank.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: viewBuf } }, { binding: 1, resource: { buffer: G.cells } }, { binding: 2, resource: { buffer: G.fields[flip] } }] });
    groups.antA = device.createBindGroup({ layout: pipes.ant.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: viewBuf } }, { binding: 1, resource: { buffer: G.own.ants } }] });
    if (G.rival) groups.antB = device.createBindGroup({ layout: pipes.ant.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: viewBufB } }, { binding: 1, resource: { buffer: G.rival.ants } }] });
    groups.brain = device.createBindGroup({ layout: pipes.brain.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: viewBuf } }, { binding: 1, resource: { buffer: G.own.ants } }, { binding: 2, resource: { buffer: G.own.mem } }] });
  };
  // draw(v): v is the view as numbers (see the View struct); one frame onto the canvas
  const draw = (v) => {
    if (!G) return;
    resize();
    const ab = new ArrayBuffer(192), fl = new Float32Array(ab);
    fl.set([T.w, T.h, v.cx, v.cy, v.zoom * scale * Math.min(window.devicePixelRatio || 1, 2), v.time, v.day, v.rain, v.W, v.H, v.ground, quality], 0);
    fl.set(v.nestA || [0, 0, 0, 0], 12); fl.set(v.nestB || [0, 0, 0, 0], 16); fl.set([v.larder, v.brood, v.rivalLarder, v.phase], 20);
    fl.set([v.hueA, v.hueB, v.follow, v.brain], 24); fl.set([v.camX, v.camY, v.camZ, v.K], 28); fl.set([v.yaw, v.pitch, v.N, v.edge], 32); fl.set([v.scripted ? 1 : 0, v.odours ? 1 : 0, v.pack || 1, 0], 36);
    device.queue.writeBuffer(viewBuf, 0, ab);
    const fb = new Float32Array(ab.slice(0)); fb[39] = 1; fb[26] = -1; device.queue.writeBuffer(viewBufB, 0, fb);
    device.queue.writeBuffer(pBuf[0], 0, new Float32Array([1 / (T.w >> 2), 0, 0, 0])); device.queue.writeBuffer(pBuf[1], 0, new Float32Array([0, 1 / (T.h >> 2), 0, 0])); device.queue.writeBuffer(pBuf[2], 0, new Float32Array([0, 0, 0, quality === 0 ? 0 : 0.9]));
    const enc = device.createCommandEncoder();
    const pass = (view, load) => enc.beginRenderPass({ colorAttachments: [{ view, loadOp: load, storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }] });
    let p = pass(T.sceneV, 'clear');
    if (v.brain < 0.999) {
      p.setPipeline(pipes.tank); p.setBindGroup(0, groups['tank' + G.flip]); p.draw(3);
      p.setPipeline(pipes.ant); p.setBindGroup(0, groups.antA); p.draw(4, G.own.col.N);
      if (G.rival && groups.antB) { p.setBindGroup(0, groups.antB); p.draw(4, G.rival.col.N); }
    }
    if (v.brain > 0.001) { p.setPipeline(pipes.brain); p.setBindGroup(0, groups.brain); p.draw(3); }
    p.end();
    if (quality > 0) {
      p = pass(T.aV, 'clear'); p.setPipeline(pipes.bright); p.setBindGroup(0, T.gBright); p.draw(3); p.end();
      p = pass(T.bV, 'clear'); p.setPipeline(pipes.blur); p.setBindGroup(0, T.gBlurH); p.draw(3); p.end();
      p = pass(T.aV, 'clear'); p.setPipeline(pipes.blur); p.setBindGroup(0, T.gBlurV); p.draw(3); p.end();
    }
    p = pass(ctx.getCurrentTexture().createView(), 'clear'); p.setPipeline(pipes.final); p.setBindGroup(0, T.gFinal); p.draw(3); p.end();
    device.queue.submit([enc.finish()]);
  };
  return { ok: true, draw, attach, resize, setQuality: (q) => { quality = Math.max(0, Math.min(2, q | 0)); if (T) { for (const t of [T.scene, T.a, T.b]) t.destroy(); T = null; } }, get quality() { return quality; }, source: src };
}
