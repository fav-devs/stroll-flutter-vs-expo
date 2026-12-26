// src/wire.ts
var decoder = typeof TextDecoder === "function" ? new TextDecoder() : null;
function decodeUtf8(bytes, from, to) {
  let out = "";
  let ascii = true;
  for (let i = from; i < to; i++) {
    if (bytes[i] > 127) {
      ascii = false;
      break;
    }
  }
  if (ascii && to - from < 1024) {
    for (let i = from; i < to; i++) out += String.fromCharCode(bytes[i]);
    return out;
  }
  if (decoder) return decoder.decode(bytes.subarray(from, to));
  for (let i = from; i < to; ) {
    const b = bytes[i++];
    let point = b;
    if (b >= 240) point = (b & 7) << 18 | (bytes[i++] & 63) << 12 | (bytes[i++] & 63) << 6 | bytes[i++] & 63;
    else if (b >= 224) point = (b & 15) << 12 | (bytes[i++] & 63) << 6 | bytes[i++] & 63;
    else if (b >= 192) point = (b & 31) << 6 | bytes[i++] & 63;
    out += String.fromCodePoint(point);
  }
  return out;
}
function encodeUtf8(text2) {
  const out = [];
  for (let i = 0; i < text2.length; i++) {
    let point = text2.charCodeAt(i);
    if (point < 128) {
      out.push(point);
      continue;
    }
    if (point >= 55296 && point < 56320 && i + 1 < text2.length) {
      point = 65536 + (point - 55296 << 10) + (text2.charCodeAt(++i) - 56320);
    }
    if (point < 2048) out.push(192 | point >> 6, 128 | point & 63);
    else if (point < 65536) out.push(224 | point >> 12, 128 | point >> 6 & 63, 128 | point & 63);
    else out.push(240 | point >> 18, 128 | point >> 12 & 63, 128 | point >> 6 & 63, 128 | point & 63);
  }
  return out;
}
var scratchF32 = new Float32Array(1);
var scratchU32 = new Uint32Array(scratchF32.buffer);
var HEADER = 3;
var Writer = class {
  words = new Uint32Array(256);
  bytes = new Uint8Array(this.words.buffer);
  length = HEADER;
  get empty() {
    return this.length === HEADER;
  }
  clear() {
    this.length = HEADER;
  }
  stamp() {
    const time = Date.now();
    this.words[0] = time % 4294967296;
    this.words[1] = Math.floor(time / 4294967296);
    this.words[2] = -new Date(time).getTimezoneOffset();
  }
  word(value) {
    if (this.length === this.words.length) {
      const next = new Uint32Array(this.words.length * 2);
      next.set(this.words);
      this.words = next;
      this.bytes = new Uint8Array(next.buffer);
    }
    this.words[this.length++] = value;
  }
  num(value) {
    scratchF32[0] = value;
    this.word(scratchU32[0]);
  }
  str(text2) {
    const bytes = encodeUtf8(text2);
    this.word(bytes.length);
    for (let i = 0; i < bytes.length; i += 4) {
      this.word((bytes[i] | bytes[i + 1] << 8 | bytes[i + 2] << 16 | bytes[i + 3] << 24) >>> 0);
    }
  }
};
var Output = class {
  at = 0;
  length = 0;
  words;
  floats;
  bytes;
  constructor(size2) {
    const buffer = new ArrayBuffer(size2 + 3 & ~3);
    this.words = new Uint32Array(buffer);
    this.floats = new Float32Array(buffer);
    this.bytes = new Uint8Array(buffer);
  }
  begin(byteLength) {
    this.at = 0;
    this.length = byteLength >> 2;
  }
  word() {
    return this.words[this.at++];
  }
  num() {
    return this.floats[this.at++];
  }
  str() {
    const size2 = this.words[this.at++];
    const from = this.at * 4;
    this.at += size2 + 3 >> 2;
    return decodeUtf8(this.bytes, from, from + size2);
  }
};

// src/engine.ts
var START = 64 * 1024;
function readAscii(bytes, size2) {
  let text2 = "";
  for (let i = 0; i < size2; i++) text2 += String.fromCharCode(bytes[i]);
  return text2;
}
function writeAscii(text2) {
  const bytes = new Uint8Array(text2.length);
  for (let i = 0; i < text2.length; i++) bytes[i] = text2.charCodeAt(i);
  return bytes;
}
var CompiledEngine = class {
  constructor(app, kind) {
    this.app = app;
    this.kind = kind;
    app.__wasm_call_ctors();
    this.input = app.blood_alloc(this.inputSize, 16) >>> 0;
    this.output = app.blood_alloc(this.outputSize, 16) >>> 0;
    this.guard(() => app.bn_open(this.output, 8));
    const words = new Uint32Array(app.memory.buffer, this.output, 2);
    this.lo = words[0];
    this.hi = words[1];
  }
  app;
  kind;
  input = 0;
  inputSize = START;
  output = 0;
  outputSize = START * 2;
  lo = 0;
  hi = 0;
  guard(run) {
    try {
      return run();
    } catch (error) {
      throw new Error(this.trapMessage() ?? String(error?.message ?? error));
    }
  }
  trapMessage() {
    const at = this.app.__blood_last_trap_ptr?.() ?? 0;
    if (!at) return null;
    const bytes = new Uint8Array(this.app.memory.buffer);
    let text2 = "";
    for (let i = at >>> 0; bytes[i] && text2.length < 400; i++) text2 += String.fromCharCode(bytes[i]);
    return text2 ? `Blood trapped: ${text2}` : null;
  }
  put(source) {
    if (source.length > this.inputSize) {
      this.app.blood_free(this.input, this.inputSize);
      this.inputSize = source.length * 2;
      this.input = this.app.blood_alloc(this.inputSize, 16) >>> 0;
    }
    new Uint8Array(this.app.memory.buffer).set(source, this.input);
  }
  grow(size2) {
    this.app.blood_free(this.output, this.outputSize);
    this.outputSize = size2 * 2;
    this.output = this.app.blood_alloc(this.outputSize, 16) >>> 0;
  }
  step(input, output) {
    this.put(input.bytes.subarray(0, input.length * 4));
    let size2 = this.guard(
      () => this.app.bn_step(this.lo, this.hi, this.input, input.length * 4, this.output, this.outputSize)
    );
    if (size2 > this.outputSize) {
      this.grow(size2);
      size2 = this.app.bn_rest(this.lo, this.hi, this.output, this.outputSize);
    }
    const length = size2 & ~3;
    const target = length > output.bytes.length ? new Output(length * 2) : output;
    target.bytes.set(new Uint8Array(this.app.memory.buffer, this.output, length));
    target.begin(length);
    return target;
  }
  save() {
    let size2 = this.app.bn_save(this.lo, this.hi, this.output, this.outputSize);
    if (size2 > this.outputSize) {
      this.grow(size2);
      size2 = this.app.bn_save(this.lo, this.hi, this.output, this.outputSize);
    }
    if (!size2) return null;
    return readAscii(new Uint8Array(this.app.memory.buffer, this.output, size2), size2);
  }
  load(state) {
    const bytes = writeAscii(state);
    this.put(bytes);
    return this.app.bn_load(this.lo, this.hi, this.input, bytes.length) !== 0;
  }
  close() {
    this.app.bn_close(this.lo, this.hi);
  }
};

// src/fabric.ts
var METHODS = [
  "createNode",
  "cloneNodeWithNewProps",
  "cloneNodeWithNewChildren",
  "cloneNodeWithNewChildrenAndProps",
  "appendChild",
  "createChildSet",
  "appendChildToSet",
  "completeRoot",
  "dispatchCommand",
  "getBoundingClientRect",
  "configureNextLayoutAnimation"
];
var Handle = class {
  constructor(slot, receive) {
    this.slot = slot;
    this.receive = receive;
  }
  slot;
  receive;
  alive = true;
};
var lastTag = 2 ** 30;
function nextTag() {
  lastTag += 2;
  return lastTag;
}
var shared = null;
function openFabric(share) {
  if (shared) return shared;
  const raw = globalThis.nativeFabricUIManager;
  if (!raw) throw new Error("Blood Native needs the New Architecture: nativeFabricUIManager is missing.");
  const fabric = {};
  for (const name of METHODS) {
    const method = raw[name];
    if (typeof method === "function") fabric[name] = method.bind(raw);
  }
  let react = null;
  share?.((handler) => {
    react = handler;
  });
  const register = raw.registerEventHandler.bind(raw);
  register((handle, type, event) => {
    try {
      if (handle instanceof Handle) {
        if (handle.alive) handle.receive(handle.slot, type, event);
      } else {
        react?.(handle, type, event);
      }
    } catch (error) {
      console.error(error);
    }
  });
  shared = fabric;
  return shared;
}

// src/foreign.ts
var Foreign = class {
  constructor(name, tag, device) {
    this.name = name;
    this.tag = tag;
    this.device = device;
    this.found = device.view(name);
  }
  name;
  tag;
  device;
  found;
  events = /* @__PURE__ */ new Map();
  objects = /* @__PURE__ */ new Map();
  get view() {
    return this.found?.view ?? "View";
  }
  get missing() {
    return !this.found;
  }
  event(type) {
    return this.events.get(type);
  }
  prop(key, id, value, described) {
    this.objects.get(key)?.release?.();
    this.objects.delete(key);
    const type = `top${key.slice(2)}`;
    if (key.startsWith("on") && value === true) this.events.set(type, id);
    else this.events.delete(type);
    if (!described) return value;
    const object = this.found && this.device.object(value);
    if (!object) return null;
    this.objects.set(key, object);
    const shared2 = object.__expo_shared_object_id__;
    return typeof shared2 === "number" ? shared2 : object;
  }
  async call(name, json, dispatch) {
    if (!this.found) return;
    const { functions } = this.found;
    const [prop, method] = name.split(".");
    const object = this.objects.get(prop);
    try {
      const args = JSON.parse(json);
      if (object && method in object) {
        if (typeof object[method] === "function") await object[method](...args);
        else object[method] = args[0];
      } else if (!functions) {
        dispatch(args);
      } else if (functions[name]) {
        await functions[name].apply({ nativeTag: this.tag }, args);
      } else {
        throw new Error("there is no such function");
      }
    } catch (error) {
      console.warn(`Blood Native: ${name} of ${this.name} failed: ${error.message}`);
    }
  }
  close() {
    for (const object of this.objects.values()) object.release?.();
    this.objects.clear();
  }
};

// src/host.ts
var REORDER = 256;
var BOUNCY = 1;
var SCREEN_COMES = 2;
var SCREEN_GOES = 4;
var FADE = { type: "easeInEaseOut", property: "opacity" };
var ROOT_VIEW = "RNCSafeAreaProvider";
var Host = class {
  constructor(rootTag, engine2, device, fail2, kept = null) {
    this.rootTag = rootTag;
    this.engine = engine2;
    this.device = device;
    this.fail = fail2;
    this.kept = kept;
  }
  rootTag;
  engine;
  device;
  fail;
  kept;
  stats = { steps: 0, operations: 0, commits: 0, engineMs: 0, hostMs: 0 };
  fabric = openFabric();
  input = new Writer();
  output = new Output(128 * 1024);
  names = [];
  nodes = [];
  handles = [];
  foreign = /* @__PURE__ */ new Map();
  listening = /* @__PURE__ */ new Map();
  timers = /* @__PURE__ */ new Map();
  calls = /* @__PURE__ */ new Map();
  queued = false;
  running = false;
  stopped = false;
  lastFrame = 0;
  back = null;
  shown = null;
  get root() {
    return this.shown;
  }
  start() {
    this.input.word(1 /* Start */);
    this.device.write(this.input);
    this.flush();
    this.device.watch(() => {
      this.input.word(2 /* Env */);
      this.device.write(this.input);
      this.flush();
    });
  }
  stop() {
    this.stopped = true;
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    for (const stop of this.calls.values()) stop?.();
    this.calls.clear();
    for (const foreign of this.foreign.values()) foreign.close();
    this.back?.remove();
    this.back = null;
    this.device.unwatch();
    this.engine.close();
  }
  redraw() {
    this.input.word(8 /* Redraw */);
    this.flush();
  }
  flush() {
    if (this.running) {
      this.queued = true;
      return;
    }
    this.running = true;
    try {
      do {
        this.queued = false;
        const from = now();
        this.input.stamp();
        this.output = this.engine.step(this.input, this.output);
        const mid = now();
        this.input.clear();
        this.run(this.output);
        this.stats.steps++;
        this.stats.engineMs += mid - from;
        this.stats.hostMs += now() - mid;
      } while ((this.queued || !this.input.empty) && !this.stopped);
    } catch (error) {
      this.input.clear();
      this.fail(error);
    } finally {
      this.running = false;
    }
  }
  receive = (slot, type, event) => {
    if (this.stopped) return;
    const foreign = this.foreign.get(slot);
    if (foreign) {
      const name = foreign.event(type);
      if (name !== void 0) this.tell(name, slot, event);
      if (!type.startsWith("topTouch")) return;
    }
    if (type === "topInsetsChange") this.device.measured(event);
    const listener = this.listening.get(type);
    if (!listener) return;
    const input = this.input;
    input.word(3 /* Native */);
    input.word(listener.name);
    input.word(slot);
    input.word(listener.fields.length);
    for (const path of listener.fields) {
      let value = event;
      for (const step of path) value = value?.[step];
      if (typeof value === "number") {
        input.word(1);
        input.num(value);
      } else if (typeof value === "boolean") {
        input.word(1);
        input.num(value ? 1 : 0);
      } else if (typeof value === "string") {
        input.word(2);
        input.str(value);
      } else {
        input.word(0);
      }
    }
    this.flush();
  };
  tell(name, slot, event) {
    this.input.word(11 /* Foreign */);
    this.input.word(name);
    this.input.word(slot);
    this.input.str(JSON.stringify(event));
    this.flush();
  }
  frame = () => {
    if (this.stopped) return;
    const time = now();
    this.input.word(5 /* Frame */);
    this.input.num(Math.min(time - this.lastFrame, 64));
    this.lastFrame = time;
    this.flush();
  };
  reply(token, ok, status, body, more = false) {
    if (this.stopped || !this.calls.has(token)) return;
    if (!more) this.calls.delete(token);
    this.input.word(7 /* Reply */);
    this.input.word(token);
    this.input.word(ok ? 1 : 0);
    this.input.word(status);
    this.input.str(body);
    this.flush();
  }
  color(argb) {
    return this.device.android ? argb | 0 : argb >>> 0;
  }
  props(out, foreign) {
    const props = {};
    const count = out.word();
    for (let i = 0; i < count; i++) {
      const head = out.word();
      const key = this.names[head & 65535];
      const kind = head >>> 16;
      const value = this.value(out, kind);
      props[key] = foreign ? foreign.prop(key, head & 65535, value, kind === 21 /* Object */) : value;
    }
    return props;
  }
  value(out, kind) {
    switch (kind) {
      case 1 /* Num */:
        return out.num();
      case 2 /* True */:
        return true;
      case 3 /* False */:
        return false;
      case 4 /* Str */:
      case 21 /* Object */:
        return out.str();
      case 5 /* Color */:
        return this.color(out.word());
      case 6 /* Json */:
        return JSON.parse(out.str());
      case 7 /* Name */:
        return this.names[out.word()];
      case 8 /* Percent */:
        return `${out.num()}%`;
      case 9 /* Auto */:
        return "auto";
      case 10 /* Transform */: {
        const x = out.num();
        const y = out.num();
        const scale = out.num();
        const turn = out.num();
        const list = [];
        if (x) list.push({ translateX: x });
        if (y) list.push({ translateY: y });
        if (turn) list.push({ rotate: `${turn}deg` });
        if (scale !== 1) list.push({ scale });
        return list;
      }
      case 11 /* Shadow */: {
        const offsetY = out.num();
        const blurRadius = out.num();
        return [{ offsetX: 0, offsetY, blurRadius, spreadDistance: 0, color: this.color(out.word()), inset: false }];
      }
      case 12 /* Gradient */: {
        const from = this.color(out.word());
        const to = this.color(out.word());
        return [
          {
            type: "linear-gradient",
            direction: { type: "angle", value: out.num() },
            colorStops: [
              { color: from, position: null },
              { color: to, position: null }
            ]
          }
        ];
      }
      case 13 /* NameList */: {
        const list = [];
        for (let n = out.word(); n > 0; n--) list.push(this.names[out.word()]);
        return list;
      }
      case 14 /* Asset */:
        return this.device.asset(out.str());
      case 20 /* Picture */:
        return this.device.asset(out.str())[0] ?? null;
      case 15 /* Colors */:
        return [this.color(out.word())];
      case 16 /* BrushNone */:
        return { type: 0, payload: 0 };
      case 17 /* BrushCurrent */:
        return { type: 2 };
      case 18 /* Brush */:
        return { type: 0, payload: this.color(out.word()) };
      default:
        return null;
    }
  }
  children(out) {
    const count = out.word();
    const list = new Array(count);
    for (let i = 0; i < count; i++) list[i] = this.nodes[out.word()];
    return list;
  }
  run(out) {
    const { fabric, nodes } = this;
    while (out.at < out.length) {
      const head = out.word();
      const op = head & 255;
      this.stats.operations++;
      switch (op) {
        case 1 /* Names */: {
          const base = out.word();
          const list = out.str().split("\n");
          for (let i = 0; i < list.length; i++) this.names[base + i] = list[i];
          break;
        }
        case 2 /* Create */: {
          const slot = out.word();
          const view = this.names[out.word()];
          const props = this.props(out);
          const kept = this.kept;
          if (kept && view === ROOT_VIEW) {
            this.kept = null;
            kept.handle.slot = slot;
            kept.handle.receive = this.receive;
            this.handles[slot] = kept.handle;
            nodes[slot] = fabric.cloneNodeWithNewChildrenAndProps(kept.node, this.children(out), props);
            break;
          }
          const handle = new Handle(slot, this.receive);
          this.handles[slot] = handle;
          const node = fabric.createNode(nextTag(), view, this.rootTag, props, handle);
          const count = out.word();
          for (let i = 0; i < count; i++) fabric.appendChild(node, nodes[out.word()]);
          nodes[slot] = node;
          break;
        }
        case 3 /* Props */: {
          const slot = out.word();
          nodes[slot] = fabric.cloneNodeWithNewProps(nodes[slot], this.props(out, this.foreign.get(slot)));
          break;
        }
        case 4 /* Children */: {
          const slot = out.word();
          const children = this.children(out);
          if (head & REORDER) {
            const node = fabric.cloneNodeWithNewChildren(nodes[slot], []);
            for (const child of children) fabric.appendChild(node, child);
            nodes[slot] = node;
          } else {
            nodes[slot] = fabric.cloneNodeWithNewChildren(nodes[slot], children);
          }
          break;
        }
        case 5 /* Both */: {
          const slot = out.word();
          const props = this.props(out, this.foreign.get(slot));
          const children = this.children(out);
          if (head & REORDER) {
            const node = fabric.cloneNodeWithNewChildrenAndProps(nodes[slot], [], props);
            for (const child of children) fabric.appendChild(node, child);
            nodes[slot] = node;
          } else {
            nodes[slot] = fabric.cloneNodeWithNewChildrenAndProps(nodes[slot], children, props);
          }
          break;
        }
        case 6 /* Root */: {
          const set = fabric.createChildSet(this.rootTag);
          const slot = out.word();
          this.shown = { node: nodes[slot], handle: this.handles[slot] };
          fabric.appendChildToSet(set, this.shown.node);
          fabric.completeRoot(this.rootTag, set);
          this.stats.commits++;
          break;
        }
        case 7 /* Drop */: {
          const slot = out.word();
          nodes[slot] = void 0;
          if (this.handles[slot]) this.handles[slot].alive = false;
          this.handles[slot] = void 0;
          this.foreign.get(slot)?.close();
          this.foreign.delete(slot);
          break;
        }
        case 8 /* Listen */: {
          const name = out.word();
          const fields = out.str();
          this.listening.set(this.names[name], {
            name,
            fields: fields ? fields.split(" ").map((path) => path.split(".")) : []
          });
          break;
        }
        case 9 /* Command */: {
          const node = nodes[out.word()];
          const name = this.names[out.word()];
          const args = JSON.parse(out.str());
          if (node) fabric.dispatchCommand(node, name, args);
          break;
        }
        case 10 /* Timer */: {
          const token = out.word();
          const wait = out.num();
          this.timers.set(
            token,
            setTimeout(() => {
              this.timers.delete(token);
              if (this.stopped) return;
              this.input.word(4 /* Timer */);
              this.input.word(token);
              this.flush();
            }, wait)
          );
          break;
        }
        case 11 /* ClearTimer */: {
          const token = out.word();
          clearTimeout(this.timers.get(token));
          this.timers.delete(token);
          break;
        }
        case 12 /* Frame */:
          if (now() - this.lastFrame > 64) this.lastFrame = now();
          requestAnimationFrame(this.frame);
          break;
        case 13 /* Animate */: {
          const duration = out.num();
          const kind = out.word();
          const config = { duration };
          config.update = kind & BOUNCY ? { type: "spring", springDamping: 0.7 } : { type: "easeInEaseOut" };
          if (!(kind & SCREEN_COMES)) config.create = FADE;
          if (!(kind & SCREEN_GOES)) config.delete = FADE;
          fabric.configureNextLayoutAnimation?.(
            config,
            () => {
            },
            () => {
            }
          );
          break;
        }
        case 14 /* Call */: {
          const token = out.word();
          const module = out.str();
          const method = out.str();
          const args = out.str();
          if (token) this.calls.set(token, null);
          const stop = this.device.call(module, method, args, (ok, status, body) => {
            if (token) this.reply(token, ok, status, body);
            else if (!this.stopped && !ok && status !== 200) console.warn(`Blood Native: ${module}.${method} failed: ${body}`);
          });
          if (stop && this.calls.has(token)) this.calls.set(token, stop);
          break;
        }
        case 23 /* Subscribe */: {
          const token = out.word();
          this.calls.set(token, null);
          const stop = this.device.listen(out.str(), out.str(), out.str(), (ok, status, body) => this.reply(token, ok, status, body, ok));
          if (stop) this.calls.set(token, stop);
          break;
        }
        case 15 /* Cancel */: {
          const token = out.word();
          const stop = this.calls.get(token);
          this.calls.delete(token);
          stop?.();
          break;
        }
        case 16 /* Measure */: {
          const slot = out.word();
          const node = nodes[slot];
          if (!node) break;
          const [x, y, width, height] = fabric.getBoundingClientRect(node, true);
          this.input.word(6 /* Rect */);
          this.input.word(slot);
          this.input.num(x);
          this.input.num(y);
          this.input.num(width);
          this.input.num(height);
          break;
        }
        case 17 /* Back */:
          this.back?.remove();
          this.back = out.word() ? this.device.onBack(() => {
            this.input.word(9 /* Back */);
            this.flush();
          }) : null;
          break;
        case 19 /* Foreign */: {
          const slot = out.word();
          const tag = nextTag();
          const foreign = new Foreign(this.names[out.word()], tag, this.device);
          const handle = new Handle(slot, this.receive);
          this.foreign.set(slot, foreign);
          this.handles[slot] = handle;
          const node = fabric.createNode(tag, foreign.view, this.rootTag, this.props(out, foreign), handle);
          for (const child of this.children(out)) fabric.appendChild(node, child);
          nodes[slot] = node;
          if (foreign.missing) this.receive(slot, "topMissing", {});
          break;
        }
        case 20 /* ViewCall */: {
          const slot = out.word();
          const name = out.str();
          const args = out.str();
          void this.foreign.get(slot)?.call(name, args, (list) => fabric.dispatchCommand(nodes[slot], name, list));
          break;
        }
        default:
          throw new Error(`Blood Native: unknown operation ${op} at word ${out.at}.`);
      }
    }
  }
};
function now() {
  return performance.now();
}

// src/modules.ts
var text = (error) => String(error?.message ?? error);
var said = (value) => typeof value === "string" ? value : JSON.stringify(value ?? null);
var Modules = class {
  constructor(place) {
    this.place = place;
  }
  place;
  own = /* @__PURE__ */ new Map();
  add(name, methods) {
    this.own.set(name, methods);
  }
  call(module, method, json, answer) {
    try {
      const args = json ? JSON.parse(json) : [];
      const own = this.own.get(module);
      const fast = own ? void 0 : this.place.builtIn(module, method);
      if (fast) return fast(args, answer);
      const target = own ?? this.place.find(module);
      const run = target?.[method];
      if (typeof run !== "function") return this.missing(module, method, answer);
      Promise.resolve(run.apply(target, args)).then(
        (value) => answer(true, 200, said(value)),
        (error) => answer(false, 0, text(error))
      );
    } catch (error) {
      answer(false, 0, text(error));
    }
  }
  listen(module, event, json, answer) {
    try {
      const args = json ? JSON.parse(json) : [];
      const target = [this.own.get(module), this.place.find(module)].find((each) => typeof each?.addListener === "function");
      if (!target) return this.missing(module, "addListener", answer);
      const subscription = target.addListener(event, (data) => answer(true, 200, said(data)), ...args);
      if (typeof subscription?.remove !== "function") throw new Error(`${module}.addListener has to return an object with remove()`);
      return () => subscription.remove();
    } catch (error) {
      answer(false, 0, text(error));
    }
  }
  missing(module, method, answer) {
    answer(false, 404, `${module}.${method} is not in ${this.place.name}`);
  }
};

// web/css.ts
var PLAIN = /* @__PURE__ */ new Set([
  "width",
  "height",
  "minWidth",
  "minHeight",
  "maxWidth",
  "maxHeight",
  "top",
  "right",
  "bottom",
  "left",
  "zIndex",
  "opacity",
  "aspectRatio",
  "flexGrow",
  "flexShrink",
  "flexBasis",
  "fontSize",
  "letterSpacing",
  "lineHeight",
  "fontWeight",
  "fontStyle",
  "textDecorationLine",
  "textAlign",
  "flexDirection",
  "flexWrap",
  "alignItems",
  "alignSelf",
  "justifyContent",
  "position",
  "display",
  "overflow"
]);
var SIDES = {
  rowGap: ["rowGap", "gap"],
  columnGap: ["columnGap", "gap"],
  paddingTop: ["paddingTop", "paddingVertical", "padding"],
  paddingRight: ["paddingRight", "paddingHorizontal", "padding"],
  paddingBottom: ["paddingBottom", "paddingVertical", "padding"],
  paddingLeft: ["paddingLeft", "paddingHorizontal", "padding"],
  marginTop: ["marginTop", "marginVertical", "margin"],
  marginRight: ["marginRight", "marginHorizontal", "margin"],
  marginBottom: ["marginBottom", "marginVertical", "margin"],
  marginLeft: ["marginLeft", "marginHorizontal", "margin"],
  borderTopLeftRadius: ["borderTopLeftRadius", "borderRadius"],
  borderTopRightRadius: ["borderTopRightRadius", "borderRadius"],
  borderBottomRightRadius: ["borderBottomRightRadius", "borderRadius"],
  borderBottomLeftRadius: ["borderBottomLeftRadius", "borderRadius"],
  borderTopWidth: ["borderTopWidth", "borderWidth"],
  borderRightWidth: ["borderRightWidth", "borderWidth"],
  borderBottomWidth: ["borderBottomWidth", "borderWidth"],
  borderLeftWidth: ["borderLeftWidth", "borderWidth"]
};
var BARE = /* @__PURE__ */ new Set(["zIndex", "opacity", "aspectRatio", "flexGrow", "flexShrink", "fontWeight"]);
var FONTS = {
  "ui-rounded": 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif',
  "ui-monospace": 'ui-monospace, "SF Mono", Menlo, monospace',
  "ui-serif": 'ui-serif, "New York", Georgia, serif',
  SystemCondensed: '"SF Pro", system-ui, sans-serif'
};
function color(argb) {
  const bits = argb >>> 0;
  const alpha = (bits >>> 24) / 255;
  return `rgba(${bits >>> 16 & 255},${bits >>> 8 & 255},${bits & 255},${Math.round(alpha * 1e3) / 1e3})`;
}
var size = (value) => typeof value === "number" ? `${value}px` : value;
function css(props, text2) {
  const out = {};
  for (const [side, names] of Object.entries(SIDES)) {
    const name = names.find((name2) => props[name2] !== null && props[name2] !== void 0);
    if (name) out[side] = size(props[name]);
  }
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === void 0) continue;
    if (PLAIN.has(key)) {
      out[key] = BARE.has(key) || typeof value === "string" ? String(value) : `${value}px`;
      continue;
    }
    switch (key) {
      case "flex":
        out.flexGrow = String(value);
        out.flexShrink = "1";
        out.flexBasis = "0%";
        break;
      case "color":
      case "backgroundColor":
      case "borderColor":
        out[key] = color(value);
        break;
      case "fontFamily":
        out.fontFamily = FONTS[value] ?? value;
        if (value === "SystemCondensed") out.fontStretch = "75%";
        break;
      case "fontVariant":
        out.fontVariantNumeric = value.join(" ");
        break;
      case "transform":
        out.transform = value.map((step) => {
          const [name, amount] = Object.entries(step)[0];
          return `${name}(${typeof amount === "number" && name.startsWith("translate") ? `${amount}px` : amount})`;
        }).join(" ");
        break;
      case "boxShadow":
        out.boxShadow = value.map((s) => `${s.offsetX}px ${s.offsetY}px ${s.blurRadius}px ${s.spreadDistance}px ${color(s.color)}`).join(", ");
        break;
      case "experimental_backgroundImage":
        out.backgroundImage = value.map((g) => `linear-gradient(${g.direction.value}deg, ${g.colorStops.map((s) => color(s.color)).join(", ")})`).join(", ");
        break;
      case "numberOfLines":
        if (text2) {
          out.display = "-webkit-box";
          out.webkitLineClamp = String(value);
          out.webkitBoxOrient = "vertical";
          out.overflow = "hidden";
        }
        break;
    }
  }
  return out;
}

// web/dom.ts
var BOX = "box:";
var owner = /* @__PURE__ */ new WeakMap();
var BAR = 44;
var LARGE = 52;
var PRESS_KEYS = ["Enter", " "];
var SVG_NS = "http://www.w3.org/2000/svg";
var SVG_SHAPES = {
  RNSVGGroup: "g",
  RNSVGPath: "path",
  RNSVGCircle: "circle",
  RNSVGRect: "rect",
  RNSVGLine: "line"
};
var MEET_OR_SLICE = ["meet", "slice", "none"];
var FILL_RULES = ["evenodd", "nonzero"];
var LINE_CAPS = ["butt", "round", "square"];
var LINE_JOINS = ["miter", "round", "bevel"];
var SVG_ATTRS = {
  d: "d",
  cx: "cx",
  cy: "cy",
  r: "r",
  x: "x",
  y: "y",
  width: "width",
  height: "height",
  rx: "rx",
  ry: "ry",
  x1: "x1",
  y1: "y1",
  x2: "x2",
  y2: "y2",
  opacity: "opacity",
  fillOpacity: "fill-opacity",
  strokeOpacity: "stroke-opacity",
  strokeWidth: "stroke-width",
  strokeMiterlimit: "stroke-miterlimit"
};
var KEYBOARDS = {
  "email-address": "email",
  "number-pad": "numeric",
  "decimal-pad": "decimal",
  "phone-pad": "tel",
  url: "url",
  "web-search": "search"
};
var DomFabric = class {
  constructor(root2, shape2) {
    this.root = root2;
    this.shape = shape2;
    const touch = (type) => (event) => this.touch(type, event);
    root2.addEventListener("pointerdown", touch("topTouchStart"));
    addEventListener("pointermove", touch("topTouchMove"));
    addEventListener("pointerup", touch("topTouchEnd"));
    addEventListener("pointercancel", touch("topTouchCancel"));
    addEventListener("resize", () => this.measure());
    root2.addEventListener("keydown", (event) => this.key(event));
    addEventListener("keyup", (event) => {
      if (event.key === this.keyed?.key) this.touchKeyed("topTouchEnd");
    });
    root2.addEventListener("focusout", () => this.touchKeyed("topTouchCancel"));
  }
  root;
  shape;
  send = () => {
  };
  animation = null;
  held = /* @__PURE__ */ new Map();
  keyed = null;
  quiet = true;
  registerEventHandler(send) {
    this.send = send;
  }
  createNode(tag, view, _root, props, handle) {
    return {
      family: { tag, view, handle, element: null, inner: null, shown: null, style: {}, count: 0 },
      props: merge({}, props),
      children: []
    };
  }
  cloneNodeWithNewProps(node, props) {
    return { family: node.family, props: merge(node.props, props), children: node.children };
  }
  cloneNodeWithNewChildren(node, children) {
    return { family: node.family, props: node.props, children: [...children] };
  }
  cloneNodeWithNewChildrenAndProps(node, children, props) {
    return { family: node.family, props: merge(node.props, props), children: [...children] };
  }
  appendChild(parent, child) {
    parent.children.push(child);
  }
  createChildSet() {
    return [];
  }
  appendChildToSet(set, child) {
    set.push(child);
  }
  completeRoot(_root, set) {
    const animation = this.animation;
    this.animation = null;
    const before = animation ? this.places() : null;
    this.arrange(this.root, set.map((node) => this.show(node)));
    if (before) this.move(before, animation);
    if (this.quiet) {
      this.quiet = false;
      this.measure();
    }
  }
  configureNextLayoutAnimation(config, done) {
    this.animation = config;
    setTimeout(done, config.duration);
  }
  getBoundingClientRect(node) {
    const rect = node.family.element.getBoundingClientRect();
    const from = this.root.getBoundingClientRect();
    return [rect.x - from.x, rect.y - from.y, rect.width, rect.height];
  }
  dispatchCommand(node, name, args) {
    const element = node.family.element;
    if (!element) return;
    if (name === "focus") setTimeout(() => element.focus({ preventScroll: true }), 0);
    else if (name === "blur") element.blur();
    else if (name === "setTextAndSelection") {
      if (args[0] >= node.family.count && args[1] !== null) element.value = args[1];
    } else if (name === "setValue") element.checked = args[0];
    else if (name === "scrollTo") element.scrollTo({ left: args[0], top: args[1], behavior: args[2] ? "smooth" : "instant" });
  }
  show(node) {
    const { family } = node;
    if (family.shown === node) return family.element;
    const element = family.element ??= this.make(node);
    owner.set(element, node);
    const row = node.props.maintainVisibleContentPosition ? firstRow(element) : void 0;
    const from = row ? below(element, row) : 0;
    if (family.shown?.props !== node.props) this.paint(node, element);
    if (family.view === "RawText") element.textContent = node.props.text ?? "";
    else if (family.view === "RNSScreen") this.screen(node, element);
    else if (family.view === "RNSScreenStackHeaderConfig") this.header(node, element);
    else this.arrange(family.inner ?? element, node.children.map((child) => this.show(child)), family.view);
    if (family.view === "RNSTabsHostIOS") this.tabs(node, element);
    if (family.view === "RNSScreenStack") node.children.forEach((child, at) => child.family.element.inert = at < node.children.length - 1);
    const moved = row?.isConnected ? below(element, row) - from : 0;
    if (moved) element.scrollTop += moved;
    family.shown = node;
    return element;
  }
  arrange(parent, wanted, view = "") {
    const keep = new Set(wanted);
    for (const child of [...parent.children]) {
      if (keep.has(child) || child.dataset?.leaving) continue;
      if (view === "RNSScreenStack") this.slide(child, false);
      else child.remove();
    }
    let at = parent.firstElementChild;
    for (const child of wanted) {
      while (at && at.dataset?.leaving) at = at.nextElementSibling;
      if (child === at) {
        at = at.nextElementSibling;
        continue;
      }
      const fresh = !child.isConnected;
      parent.insertBefore(child, at);
      if (fresh && view === "RNSScreenStack" && !this.quiet && parent.children.length > 1) this.slide(child, true);
    }
  }
  slide(screen, enter) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (!enter) screen.remove();
      return;
    }
    const sheet = screen.dataset.sheet === "1";
    const away = sheet ? "translateY(100%)" : "translateX(100%)";
    const under = screen.previousElementSibling;
    const timing = { duration: sheet ? 420 : 380, easing: "cubic-bezier(0.32, 0.72, 0, 1)", fill: "backwards" };
    const frames = [{ transform: away }, { transform: "none" }];
    if (!enter) screen.dataset.leaving = "1";
    const run = screen.animate(enter ? frames : frames.reverse(), { ...timing, fill: enter ? "backwards" : "forwards" });
    if (!enter) run.finished.finally(() => screen.remove());
    if (under && !sheet) {
      const shift = [{ transform: "none" }, { transform: "translateX(-28%)" }];
      under.animate(enter ? shift : shift.reverse(), timing);
    }
  }
  make(node) {
    const { family, props } = node;
    const make = (name, kind) => {
      const element = document.createElement(name);
      element.className = `bn-${kind}`;
      return element;
    };
    if (family.view === "RNSVGSvgView" || family.view === "RNSVGSvgViewAndroid") {
      const element = document.createElementNS(SVG_NS, "svg");
      element.setAttribute("class", "bn-svg");
      element.setAttribute("fill", "none");
      return element;
    }
    if (family.view in SVG_SHAPES) return document.createElementNS(SVG_NS, SVG_SHAPES[family.view]);
    switch (family.view) {
      case "Paragraph":
        return make("div", "text");
      case "VirtualText":
        return make("span", "span");
      case "RawText":
        return make("span", "raw");
      case "Image": {
        const image = make("img", "image");
        image.alt = "";
        image.draggable = false;
        return image;
      }
      case "ActivityIndicatorView":
        return make("div", "spinner");
      case "ScrollView": {
        const element = make("div", props.horizontal ? "strip" : "scroll");
        element.addEventListener("scroll", () => this.scrolled(family, element), { passive: true });
        element.addEventListener("scrollend", () => this.snap(family.shown.props, element));
        return element;
      }
      case "TextInput": {
        const element = make(props.multiline ? "textarea" : "input", "input");
        element.value = props.text ?? "";
        if (props.autoFocus) setTimeout(() => element.focus(), 400);
        const say2 = (type, event) => this.send(family.handle, type, event);
        element.addEventListener("input", () => say2("topChange", { text: element.value, eventCount: ++family.count }));
        element.addEventListener("focus", () => say2("topFocus", { eventCount: family.count }));
        element.addEventListener("blur", () => say2("topBlur", { eventCount: family.count }));
        element.addEventListener("keydown", (event) => {
          if (event.key !== "Enter" || family.shown?.props.multiline) return;
          event.preventDefault();
          say2("topSubmitEditing", { text: element.value, eventCount: family.count });
          if (family.shown?.props.submitBehavior === "blurAndSubmit") element.blur();
        });
        return element;
      }
      case "Switch": {
        const element = make("input", "switch");
        element.type = "checkbox";
        element.addEventListener("change", () => this.send(family.handle, "topChange", { value: element.checked }));
        return element;
      }
      case "RNSTabsHostIOS": {
        const element = make("div", "tabs");
        family.inner = make("div", "pages");
        element.append(family.inner, make("nav", "bar"));
        return element;
      }
      case "RNSTabsScreenIOS":
        return make("div", "tab");
      default:
        if (family.view.startsWith(BOX)) {
          const box = make("div", "view");
          box.dataset.name = family.view.slice(BOX.length);
          return box;
        }
        return make("div", family.view === "RNSScreen" ? "screen" : family.view === "RNSScreenStack" ? "stack" : "view");
    }
  }
  paint(node, element) {
    const { family, props } = node;
    if (family.view in SVG_SHAPES) {
      paintShape(element, props);
      return;
    }
    const next = css(props, family.view === "Paragraph");
    if (family.view === "RNSVGSvgView" || family.view === "RNSVGSvgViewAndroid") {
      if (props.vbWidth !== void 0 && props.vbHeight !== void 0) {
        element.setAttribute("viewBox", `${props.minX ?? 0} ${props.minY ?? 0} ${props.vbWidth} ${props.vbHeight}`);
      }
      const fit = props.meetOrSlice ?? 0;
      element.setAttribute("preserveAspectRatio", fit === 2 ? "none" : `${props.align ?? "xMidYMid"} ${MEET_OR_SLICE[fit] ?? "meet"}`);
    } else if (family.view === "Image") {
      const fit = props.resizeMode ?? "cover";
      const uri = props.source?.[0]?.uri;
      if (uri !== family.shown?.props.source?.[0]?.uri) {
        say(element, "srcset", fit === "center" ? "" : sharper(props.source));
        say(element, "src", uri);
      }
      next.objectFit = fit === "center" ? "scale-down" : fit === "stretch" ? "fill" : fit;
    } else if (family.view === "TextInput") {
      const input = element;
      input.placeholder = props.placeholder ?? "";
      input.readOnly = props.editable === false;
      if (props.maxLength) input.maxLength = props.maxLength;
      else input.removeAttribute("maxlength");
      if (!props.multiline) input.type = props.secureTextEntry ? "password" : "text";
      input.inputMode = KEYBOARDS[props.keyboardType] ?? "text";
      input.enterKeyHint = props.returnKeyType === "default" ? "" : props.returnKeyType ?? "";
      input.autocapitalize = props.autoCapitalize ?? "";
      input.setAttribute("autocorrect", props.autoCorrect === false ? "off" : "on");
      input.spellcheck = props.autoCorrect !== false;
      if (props.placeholderTextColor !== void 0) next["--hint"] = color(props.placeholderTextColor);
      if (props.selectionColor !== void 0) next.caretColor = color(props.selectionColor);
    } else if (family.view === "Switch") {
      ;
      element.checked = !!props.value;
      if (props.onTintColor !== void 0) next["--on"] = color(props.onTintColor);
    } else if (family.view === "ActivityIndicatorView") {
      if (props.color !== void 0) next.color = color(props.color);
    } else if (family.view === "ScrollView") {
      delete next.overflow;
      element.classList.toggle("bn-bare", props.showsVerticalScrollIndicator === false || props.showsHorizontalScrollIndicator === false);
    }
    const role = props.accessibilityRole;
    say(element, "role", role === "header" ? "heading" : role);
    if (pressable(props)) element.tabIndex = 0;
    else element.removeAttribute("tabindex");
    say(element, "aria-label", props.accessibilityLabel);
    for (const key of Object.keys(family.style)) if (!(key in next)) put(element, key, "");
    for (const [key, value] of Object.entries(next)) if (family.style[key] !== value) put(element, key, value);
    family.style = next;
  }
  screen(node, element) {
    const config = node.children.find((child) => child.family.view === "RNSScreenStackHeaderConfig");
    const sheet = node.props.stackPresentation === "formSheet";
    const half = sheet && node.props.sheetAllowedDetents?.[0] < 1;
    element.dataset.sheet = sheet ? "1" : "";
    const bar = config && !config.props.hidden;
    const large = bar && config.props.largeTitle;
    if (sheet) {
      put(element, "top", half ? "50%" : `${this.shape.top + 8}px`);
      put(element, "borderRadius", "28px 28px 0 0");
      put(element, "overflow", "hidden");
    } else {
      put(element, "paddingTop", bar && !large ? `${this.shape.top + BAR}px` : "");
    }
    this.arrange(element, node.children.map((child) => this.show(child)));
    const scroll = large ? element.querySelector(".bn-scroll") : null;
    if (scroll) scroll.style.setProperty("--under", `${this.shape.top + BAR + LARGE}px`);
  }
  header(node, element) {
    const { props } = node;
    element.className = `bn-header${props.largeTitle ? " bn-large" : ""}`;
    element.style.cssText = `height:${this.shape.top + BAR}px;padding-top:${this.shape.top}px;display:${props.hidden ? "none" : "flex"}`;
    if (props.backgroundColor !== void 0) element.style.background = color(props.backgroundColor);
    const title = document.createElement("div");
    title.className = "bn-title";
    title.textContent = props.title ?? "";
    if (props.title) {
      title.setAttribute("role", "heading");
      title.setAttribute("aria-level", "1");
    }
    if (props.titleColor !== void 0) title.style.color = color(props.titleColor);
    const back = document.createElement("button");
    back.className = "bn-back";
    back.setAttribute("aria-label", "Back");
    if (props.color !== void 0) back.style.color = color(props.color);
    back.onclick = () => {
      const screen = owner.get(element.parentElement);
      if (screen) this.send(screen.family.handle, "topDismissed", { dismissCount: 1 });
    };
    const parts = node.children.map((child) => {
      const part = this.show(child);
      part.className = `bn-part bn-${child.props.type}`;
      return part;
    });
    const big = document.createElement("div");
    big.className = "bn-big";
    big.setAttribute("aria-hidden", "true");
    big.textContent = props.title ?? "";
    if (props.largeTitleColor !== void 0) big.style.color = color(props.largeTitleColor);
    element.replaceChildren(back, title, ...parts, big);
  }
  tabs(node, element) {
    const { navStateRequest, tabBarTintColor } = node.props;
    const bar = element.lastElementChild;
    const fill = node.children[0].props.standardAppearance?.tabBarBackgroundColor;
    put(bar, "--tint", tabBarTintColor === void 0 ? "" : color(tabBarTintColor));
    put(bar, "background", fill === void 0 ? "" : color(fill));
    while (bar.children.length > node.children.length) bar.lastElementChild.remove();
    node.children.forEach(({ family, props }, at) => {
      const open2 = props.screenKey === navStateRequest.selectedScreenKey;
      family.element.inert = !open2;
      const button = bar.children[at] ?? bar.appendChild(document.createElement("button"));
      button.replaceChildren(...tabParts(props));
      say(button, "aria-current", open2 ? "page" : void 0);
      button.onclick = () => this.send(node.family.handle, "topTabSelected", { selectedScreenKey: props.screenKey, provenance: ++node.family.count, actionOrigin: "user" });
    });
  }
  scrolled(family, element) {
    const screen = element.closest(".bn-screen");
    if (screen) screen.classList.toggle("bn-scrolled", element.scrollTop > 36);
    if (screen) screen.style.setProperty("--slide", `${-element.scrollTop}px`);
    const [held] = this.held.values();
    if (held) {
      this.held.clear();
      this.send(held.family.handle, "topTouchCancel", { pageX: 0, pageY: 0 });
    }
    this.send(family.handle, "topScroll", {
      contentOffset: { x: element.scrollLeft, y: element.scrollTop },
      layoutMeasurement: { width: element.clientWidth, height: element.clientHeight },
      contentSize: { width: element.scrollWidth, height: element.scrollHeight }
    });
  }
  snap(props, element) {
    const across = !!props.horizontal;
    const page = across ? element.clientWidth : element.clientHeight;
    const step = props.pagingEnabled ? page : props.snapToInterval;
    if (!step) return;
    const at = across ? element.scrollLeft : element.scrollTop;
    const end = (across ? element.scrollWidth : element.scrollHeight) - page;
    const rest = Math.min(Math.round(at / step) * step, end);
    if (at < end - 1 && Math.abs(rest - at) > 1) element.scrollTo({ [across ? "left" : "top"]: rest, behavior: "smooth" });
  }
  touch(type, event) {
    if (type === "topTouchStart") {
      let at = event.target;
      while (at && !owner.has(at)) at = at.parentElement;
      const touched = at && owner.get(at);
      if (touched) this.held.set(event.pointerId, touched);
    }
    const node = this.held.get(event.pointerId);
    if (!node) return;
    if (type === "topTouchEnd") this.held.delete(event.pointerId);
    if (type === "topTouchCancel") this.held.clear();
    const from = this.root.getBoundingClientRect();
    const zoom = from.width / this.root.offsetWidth || 1;
    const pageX = (event.clientX - from.x) / zoom;
    const pageY = (event.clientY - from.y) / zoom;
    this.touched(node, type, pageX, pageY, event.pointerId);
  }
  key(event) {
    const node = owner.get(event.target);
    if (!node || !pressable(node.props) || !PRESS_KEYS.includes(event.key)) return;
    event.preventDefault();
    if (event.repeat || this.keyed || this.held.size) return;
    this.keyed = { node, key: event.key };
    this.touchKeyed("topTouchStart");
  }
  touchKeyed(type) {
    if (!this.keyed) return;
    const { node } = this.keyed;
    if (type !== "topTouchStart") this.keyed = null;
    const [x, y, width, height] = this.getBoundingClientRect(node);
    this.touched(node, type, x + width / 2, y + height / 2);
  }
  touched(node, type, pageX, pageY, identifier = 0) {
    const touches = [...this.held.keys()].map((finger) => ({ identifier: finger }));
    this.send(node.family.handle, type, { pageX, pageY, identifier, touches, changedTouches: [{ pageX, pageY, identifier }] });
  }
  measure() {
    const node = owner.get(this.root.firstElementChild);
    if (!node) return;
    this.send(node.family.handle, "topInsetsChange", {
      insets: { top: this.shape.top, right: 0, bottom: this.shape.bottom, left: 0 },
      frame: { x: 0, y: 0, width: this.root.offsetWidth, height: this.root.offsetHeight }
    });
  }
  places() {
    const map = /* @__PURE__ */ new Map();
    for (const element of this.root.querySelectorAll(".bn-view, .bn-text, .bn-image, .bn-svg")) map.set(element, element.getBoundingClientRect());
    return map;
  }
  move(before, config) {
    const easing = config.update.type === "spring" ? "cubic-bezier(0.3, 1.5, 0.5, 1)" : "ease-in-out";
    const shifted = /* @__PURE__ */ new Map();
    for (const element of this.root.querySelectorAll(".bn-view, .bn-text, .bn-image, .bn-svg")) {
      const old = before.get(element);
      if (!old) {
        if (config.create && before.has(element.parentElement)) element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: config.duration });
        continue;
      }
      const now2 = element.getBoundingClientRect();
      const [px, py] = shifted.get(element.parentElement) ?? [0, 0];
      const x = old.x - now2.x;
      const y = old.y - now2.y;
      shifted.set(element, [x, y]);
      if (Math.abs(x - px) < 0.5 && Math.abs(y - py) < 0.5) continue;
      element.animate([{ translate: `${x - px}px ${y - py}px` }, { translate: "0px 0px" }], { duration: config.duration, easing });
    }
  }
};
var below = (scroll, row) => row.getBoundingClientRect().top - scroll.getBoundingClientRect().top;
var firstRow = (scroll) => [...scroll.lastElementChild?.children ?? []].find((row) => row.getBoundingClientRect().bottom > scroll.getBoundingClientRect().top);
var pressable = (props) => props.accessible === true && props.collapsable === false;
function sharper(sources = []) {
  return sources.length < 2 ? "" : sources.map(({ uri, scale }) => `${uri.replace(/\s/g, "%20")} ${scale}x`).join(", ");
}
function tabParts({ source, title, badgeValue }) {
  const part = (name, text2 = "") => {
    const element = document.createElement(name);
    element.textContent = text2;
    return element;
  };
  const parts = [part("span", title)];
  if (source) {
    const picture = part("i");
    picture.style.maskImage = `image-set(${source.map(({ uri, scale }) => `url("${uri}") ${scale}x`).join(", ")})`;
    parts.unshift(picture);
  }
  if (badgeValue) parts.push(part("b", badgeValue));
  return parts;
}
function merge(before, change) {
  const out = { ...before };
  for (const [key, value] of Object.entries(change)) {
    if (value === void 0) continue;
    if (value === null) delete out[key];
    else out[key] = value;
  }
  return out;
}
function say(element, name, value) {
  if (value) element.setAttribute(name, value);
  else element.removeAttribute(name);
}
function put(element, key, value) {
  if (key.startsWith("--")) element.style.setProperty(key, value);
  else element.style[key] = value;
}
function paintShape(element, props) {
  for (const [key, attr] of Object.entries(SVG_ATTRS)) {
    const value = props[key];
    if (value === void 0 || value === null) element.removeAttribute(attr);
    else element.setAttribute(attr, String(value));
  }
  setEnumAttr(element, "fill-rule", props.fillRule, FILL_RULES);
  setEnumAttr(element, "stroke-linecap", props.strokeLinecap, LINE_CAPS);
  setEnumAttr(element, "stroke-linejoin", props.strokeLinejoin, LINE_JOINS);
  setBrushAttr(element, "fill", props.fill);
  setBrushAttr(element, "stroke", props.stroke);
}
function setEnumAttr(element, attr, value, table) {
  if (value === void 0 || value === null) element.removeAttribute(attr);
  else element.setAttribute(attr, table[value] ?? table[0]);
}
function setBrushAttr(element, attr, brush) {
  if (!brush) element.removeAttribute(attr);
  else if (brush.type === 2) element.setAttribute(attr, "currentColor");
  else if (brush.type === 0 && brush.payload === 0) element.setAttribute(attr, "none");
  else if (brush.type === 0) element.setAttribute(attr, color(brush.payload));
}

// web/browser.ts
var SCALES = [2, 3, 4];
var question = 0;
var builtIn = {
  "http.fetch"([url, options], answer) {
    const abort = new AbortController();
    fetch(url, { ...options, signal: abort.signal }).then(async (response) => answer(response.ok, response.status, await response.text())).catch((error) => answer(false, 0, text(error)));
    return () => abort.abort();
  },
  "storage.set"([name, value]) {
    localStorage.setItem(`blood-native:${name}`, value);
  },
  "storage.get"([name], answer) {
    const value = localStorage.getItem(`blood-native:${name}`);
    setTimeout(() => answer(value !== null, value === null ? 404 : 200, value ?? ""), 0);
  },
  "console.log"([line]) {
    console.log(line);
  },
  "statusbar.style"([style]) {
    document.getElementById("phone").dataset.bar = style;
  },
  "haptics.play"() {
    navigator.vibrate?.(10);
  },
  "linking.openURL"([url], answer) {
    open(url, "_blank", "noopener");
    answer(true, 200, "");
  },
  "share.text"([message], answer) {
    const done = navigator.share ? navigator.share({ text: message }) : navigator.clipboard.writeText(message);
    done.then(
      () => answer(true, 200, ""),
      (error) => answer(false, error?.name === "AbortError" ? 200 : 0, text(error))
    );
  },
  "clipboard.copy"([value]) {
    void navigator.clipboard.writeText(value);
  },
  "alert.ask"([title, message, given], answer) {
    const choices = given.length > 0 ? given : [["OK", "cancel"]];
    const box = document.createElement("dialog");
    box.className = "bn-ask";
    const id = `bn-ask-${++question}`;
    const heading = document.createElement("b");
    heading.id = `${id}-title`;
    heading.textContent = title;
    box.setAttribute("aria-labelledby", heading.id);
    box.append(heading);
    if (message) {
      const body = document.createElement("p");
      body.id = `${id}-message`;
      body.textContent = message;
      box.setAttribute("aria-describedby", body.id);
      box.append(body);
    }
    const pick = (index) => {
      removeEventListener("keydown", key, true);
      box.remove();
      answer(true, index, choices[index][0]);
    };
    const leave = (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      const index = choices.findIndex(([, style]) => style === "cancel");
      if (index >= 0) pick(index);
    };
    const key = (event) => {
      if (event.key === "Escape") leave(event);
    };
    choices.forEach(([label, style], index) => {
      const button = document.createElement("button");
      button.textContent = label;
      button.className = `bn-${style}`;
      button.onclick = () => pick(index);
      box.append(button);
    });
    box.addEventListener("cancel", leave);
    addEventListener("keydown", key, true);
    document.getElementById("app").append(box);
    box.showModal();
  }
};
function follow(target, type, run) {
  target.addEventListener(type, run);
  return { remove: () => target.removeEventListener(type, run) };
}
var events = {
  app: {
    addListener: (_, run) => follow(document, "visibilitychange", () => run(document.hidden ? "background" : "active"))
  },
  linking: {
    addListener(_, run, first) {
      const read2 = () => {
        if (location.hash.startsWith("#/")) run(`web://${location.hash.slice(2)}`);
      };
      if (first) read2();
      return follow(window, "hashchange", read2);
    }
  }
};
var services = new Modules({
  name: "the browser preview",
  builtIn: (module, method) => builtIn[`${module}.${method}`],
  find: (module) => events[module]
});
var Browser = class {
  constructor(root2, top, bottom, pictures2) {
    this.root = root2;
    this.pictures = pictures2;
    this.insets = { top, right: 0, bottom, left: 0 };
  }
  root;
  pictures;
  android = false;
  insets;
  leave = [];
  dark = matchMedia("(prefers-color-scheme: dark)");
  calm = matchMedia("(prefers-reduced-motion: reduce)");
  measured(event) {
    this.insets = event.insets;
  }
  write(input) {
    const theme = document.documentElement.dataset.theme;
    input.word(2);
    input.num(this.root.offsetWidth);
    input.num(this.root.offsetHeight);
    input.num(devicePixelRatio);
    input.num(1);
    input.word(theme ? theme === "dark" ? 1 : 0 : this.dark.matches ? 1 : 0);
    input.num(this.insets.top);
    input.num(this.insets.right);
    input.num(this.insets.bottom);
    input.num(this.insets.left);
    input.num(0);
    input.word(this.calm.matches ? 1 : 0);
    input.word(0);
  }
  watch(changed) {
    const follow2 = (target, type) => {
      target.addEventListener(type, changed);
      this.leave.push(() => target.removeEventListener(type, changed));
    };
    follow2(this.dark, "change");
    follow2(this.calm, "change");
    follow2(window, "resize");
    follow2(window, "blood-native:theme");
  }
  unwatch() {
    for (const leave of this.leave) leave();
    this.leave = [];
  }
  asset(name) {
    const end = name.lastIndexOf(".");
    const sharper2 = SCALES.map((scale) => ({ scale, file: `${name.slice(0, end)}@${scale}x${name.slice(end)}` }));
    const found = sharper2.filter(({ file }) => this.pictures.includes(file));
    return [{ scale: 1, file: name }, ...found].map(({ scale, file }) => ({ uri: `assets/${file}`, scale }));
  }
  view(name) {
    return { view: BOX + name };
  }
  object() {
    return null;
  }
  onBack(run) {
    const key = (event) => {
      if (event.key === "Escape") run();
    };
    addEventListener("keydown", key);
    return { remove: () => removeEventListener("keydown", key) };
  }
  call(module, method, json, answer) {
    return services.call(module, method, json, answer);
  }
  listen(module, event, json, answer) {
    return services.listen(module, event, json, answer);
  }
};

// web/index.ts
var root = document.getElementById("app");
var read = (name) => Number(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;
var version = document.documentElement.dataset.version;
var pictures = JSON.parse(document.getElementById("pictures").textContent);
var shape = { top: read("--inset-top"), bottom: read("--inset-bottom") };
globalThis.nativeFabricUIManager = new DomFabric(root, shape);
var host = null;
var engine = null;
function fail(error) {
  console.error(error);
  problem("Your app stopped", error.message);
}
function problem(title, message) {
  const box = document.getElementById("problem");
  box.hidden = false;
  box.querySelector("b").textContent = title;
  box.querySelector("pre").textContent = message;
}
async function start() {
  const response = await fetch(`app.wasm?${version ?? Date.now()}`);
  if (!response.ok) return problem("Your Blood code does not compile", await response.text());
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), { env: {} });
  let state = null;
  try {
    state = engine?.save() ?? null;
  } catch {
  }
  host?.stop();
  document.getElementById("problem").hidden = true;
  engine = new CompiledEngine(instance.exports, "wasm");
  if (state !== null) engine.load(state);
  host = new Host(1, engine, new Browser(root, shape.top, shape.bottom, pictures), fail);
  host.start();
}
Object.assign(globalThis, {
  bloodNative: {
    get stats() {
      return host?.stats;
    },
    theme(name) {
      document.documentElement.dataset.theme = name;
      dispatchEvent(new Event("blood-native:theme"));
    }
  }
});
start().catch(fail);
if (document.documentElement.dataset.live !== void 0) {
  const events2 = new EventSource("events");
  events2.onmessage = () => void start().catch(fail);
}
export {
  services
};
