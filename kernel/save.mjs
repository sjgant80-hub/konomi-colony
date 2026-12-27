// save.mjs — THE COLONY AS ONE FILE. A header in JSON and then named blocks of raw numbers, so the file a player keeps
// loads back to the identical colony: same brains, same tank, same frame. pack() and unpack() are each other's inverse.
// Total: unpack(anything) is either a save or null, never a throw.
export const MAGIC = [0x4b, 0x43, 0x4f, 0x4c];   // 'KCOL'
export const VERSION = 1;
const KINDS = { f32: Float32Array, i32: Int32Array, u8: Uint8Array };
const kindOf = (a) => (a instanceof Float32Array ? 'f32' : a instanceof Int32Array ? 'i32' : a instanceof Uint8Array ? 'u8' : null);

/** pack(header, blocks) → Uint8Array. header: any JSON value (one JSON has no way to write, a function say, is read
 *  back as null); blocks: { name: Float32Array | Int32Array | Uint8Array }. null when the header cannot be written as
 *  JSON at all or a block is not one of the three kinds. */
export function pack(header, blocks) {
  try {
    const b = blocks instanceof Object ? blocks : {}, index = [];
    let at = 0;
    for (const name of Object.keys(b)) {
      const kind = kindOf(b[name]);
      if (kind === null) return null;
      index.push({ name, kind, at, bytes: b[name].byteLength, length: b[name].length });
      at += Math.ceil(b[name].byteLength / 4) * 4;
    }
    const head = new TextEncoder().encode(JSON.stringify({ v: VERSION, header, index })), pad = Math.ceil((12 + head.length) / 4) * 4;
    const out = new Uint8Array(pad + at), view = new DataView(out.buffer);
    out.set(MAGIC, 0); view.setUint32(4, VERSION, true); view.setUint32(8, head.length, true); out.set(head, 12);
    for (const e of index) out.set(new Uint8Array(b[e.name].buffer, b[e.name].byteOffset, e.bytes), pad + e.at);
    return out;
  } catch { return null; }
}

/** unpack(bytes) → { header, blocks } or null. Every length is checked against the file before a byte is read, and
 *  anything that reads past the end of what it was given is a refusal, not a throw. */
export function unpack(bytes) {
  if (!(bytes instanceof Uint8Array)) return null;
  try {
    for (let i = 0; i !== 4; i++) if (bytes[i] !== MAGIC[i]) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (view.getUint32(4, true) !== VERSION) return null;
    const n = view.getUint32(8, true), pad = Math.ceil((12 + n) / 4) * 4;
    if (12 + n > bytes.length) return null;
    const meta = JSON.parse(new TextDecoder().decode(bytes.subarray(12, 12 + n))), blocks = {};
    for (const e of meta.index) {
      const Kind = KINDS[e.kind];
      if (typeof e.name !== 'string') return null;
      if (!Number.isInteger(e.at)) return null;
      if (!Number.isInteger(e.length)) return null;
      if (e.at < 0) return null;
      if (e.bytes !== e.length * Kind.BYTES_PER_ELEMENT) return null;
      if (pad + e.at + e.bytes > bytes.length) return null;
      const copy = new Uint8Array(e.bytes);
      copy.set(bytes.subarray(pad + e.at, pad + e.at + e.bytes));
      blocks[e.name] = new Kind(copy.buffer, 0, e.length);
    }
    return { header: meta.header === undefined ? null : meta.header, blocks };
  } catch { return null; }
}
