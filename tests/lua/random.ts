// Scripts nobody wrote: the same number always gives the same one. They use the language only, so every way of running them has to print the same lines.
type Kind = "num" | "str" | "vec" | "tab" | "bool" | "fun";
export function randomScript(seed: number, size = 1) {
  let s = (seed * 2654435761) >>> 0 || 1; const next = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2 ** 32; }, below = (n: number) => Math.floor(next() * n), pick = <T,>(l: T[]) => l[below(l.length)], chance = (p: number) => next() < p;
  let names: { name: string; kind: Kind; fixed?: boolean }[] = [], count = 0, depth = 0, loops = 0, inside = 0; const out: string[] = [], line = (t: string) => out.push(`${"  ".repeat(inside)}${t}`), fresh = (p: string) => `${p}${++count}`;
  const funs: { name: string; takes: Kind[]; gives: Kind }[] = [], KINDS: Kind[] = ["num", "num", "num", "vec", "str", "tab", "bool"];
  const named = (k: Kind) => { const l = names.filter((n) => n.kind === k); return l.length ? pick(l).name : null; };
  const num = () => pick(["0", "1", "2", "3", "5", "7", "10", "0.5", "0.25", "1.5", "-1", "-3", "100", "1e3", "0.1", "-0.75", "255", "65536"]);
  function ex(k: Kind, d = 0): string {
    if (d < 2 && chance(0.025)) return `hide(${ex(pick(KINDS), d + 1)})`; const deep = d > 3, own = chance(deep ? 0.8 : 0.45) ? named(k) : null; if (own) return own; const f = !deep && chance(0.12) ? funs.filter((f) => f.gives === k) : []; if (f.length) { const g = pick(f); return `${g.name}(${g.takes.slice(0, chance(0.1) ? below(g.takes.length + 1) : g.takes.length).map((t) => ex(t, d + 1)).join(", ")})`; }
    switch (k) {
      case "num": if (deep) return num(); switch (below(16)) {
        case 0: case 1: case 2: return `(${ex("num", d + 1)} ${pick(["+", "-", "*"])} ${ex("num", d + 1)})`; case 3: return `(${ex("num", d + 1)} ${pick(["/", "%", "//"])} ${pick(["2", "3", "4", "7", "0.5", "-3", ex("num", d + 1)])})`; case 4: return `#${ex(pick(["str", "tab"] as Kind[]), d + 1)}`; case 5: return `(${ex("vec", d + 1)}).${pick(["x", "y", "z"])}`; case 6: return `math.${pick(["floor", "abs", "ceil", "sqrt"])}(${ex("num", d + 1)})`; case 7: return `math.${pick(["min", "max"])}(${ex("num", d + 1)}, ${ex("num", d + 1)})`;
        case 8: return `((${ex("tab", d + 1)})[${pick(["1", "2", "3", ex("num", d + 1)])}] or ${num()})`; case 9: return `((${ex("tab", d + 1)}).${pick(["a", "b", "n"])} or ${num()})`; case 10: return `(${ex("bool", d + 1)} and ${ex("num", d + 1)} or ${ex("num", d + 1)})`; case 11: return `-(${ex("num", d + 1)})`; case 12: return `(${ex("num", d + 1)} ^ 2)`; case 13: return `(${pick(["7", "12", "255", "1024"])} ${pick(["&", "|", "~", "<<", ">>"])} ${below(6)})`; default: return num(); }
      case "vec": switch (deep ? 0 : below(8)) { case 0: case 1: return `vec(${num()}, ${num()}, ${num()})`; case 2: return `vec(${ex("num", d + 1)}, ${ex("num", d + 1)}, ${ex("num", d + 1)})`; case 3: case 4: return `(${ex("vec", d + 1)} ${pick(["+", "-"])} ${ex("vec", d + 1)})`; case 5: return `(${ex("vec", d + 1)} ${pick(["*", "*", "/"])} ${ex("num", d + 1)})`; case 6: return `-(${ex("vec", d + 1)})`; default: return `((${ex("tab", d + 1)}).p or vec(1, 2, 3))`; }
      case "str": switch (deep ? 0 : below(7)) { case 0: case 1: return pick(['"a"', '"walk"', '""', '"n"', '"p"', '"42"', '"long text"']); case 2: case 3: return `(${ex("str", d + 1)} .. ${ex(pick(["str", "num", "bool"] as Kind[]), d + 1)})`; case 4: return `tostring(${ex(pick(["num", "str", "bool", "vec"] as Kind[]), d + 1)})`; case 5: return `(${ex("str", d + 1)}):${pick(["upper()", "sub(2)", "rep(2)", "sub(1, 2)"])}`; default: return `type(${ex(pick(KINDS), d + 1)})`; }
      case "bool": switch (deep ? 0 : below(8)) { case 0: return pick(["true", "false"]); case 1: case 2: return `(${ex("num", d + 1)} ${pick(["<", "<=", ">", ">=", "==", "~="])} ${ex("num", d + 1)})`; case 3: { const t = pick(KINDS); return `(${ex(t, d + 1)} ${pick(["==", "~="])} ${ex(t, d + 1)})`; } case 4: return `not ${ex(pick(["bool", "num"] as Kind[]), d + 1)}`; case 5: return `(${ex("bool", d + 1)} ${pick(["and", "or"])} ${ex("bool", d + 1)})`; case 6: return `((${ex("tab", d + 1)}).${pick(["a", "q", "p"])} == nil)`; default: return `(${ex("str", d + 1)} ${pick(["<", ">", "=="])} ${ex("str", d + 1)})`; }
      case "tab": switch (deep ? 0 : below(7)) { case 0: return "{}"; case 1: return `{ ${Array.from({ length: below(5) }, () => ex("num", d + 1)).join(", ")} }`; case 2: return `{ a = ${ex("num", d + 1)}, ${chance(0.5) ? `p = ${ex("vec", d + 1)}, ` : ""}n = ${ex("num", d + 1)} }`; case 3: return `{ ${ex("num", d + 1)}, a = ${ex("num", d + 1)}, [${pick(['"b"', "3", "0", ex("num", d + 1)])}] = ${ex("num", d + 1)} }`; case 4: return `Thing.new(${ex("num", d + 1)}, ${ex("vec", d + 1)})`; case 5: return `Special(${ex("num", d + 1)})`; default: return `(${ex("bool", d + 1)} and ${ex("tab", d + 1)} or { 4, 5 })`; }
      default: return "nil";
    }
  }
  const scope = (body: () => void) => { const keep = names, was = depth; names = [...names]; depth++; inside++; body(); inside--; depth = was; names = keep; }, block = (n = 1 + below(3)) => { for (let k = 0; k < n; k++) statement(); }, place = () => names.filter((n) => !n.fixed);
  function statement() {
    if (out.length > 160 * size || depth > 5) { line(`note(${ex("num", 2)})`); return; }
    switch (below(25)) {
      case 0: case 1: case 2: { const k = pick(KINDS), n = fresh(k[0]); line(`local ${n} = ${ex(k)}`); names.push({ name: n, kind: k }); return; }
      case 3: case 4: case 5: case 6: { const l = place(); if (!l.length) return statement(); const n = pick(l); line(`${n.name} = ${ex(n.kind)}`); return; }
      case 7: case 8: line(`if ${ex("bool")} then`); scope(() => block()); if (chance(0.3)) { line(`elseif ${ex(pick(["bool", "num"] as Kind[]))} then`); scope(() => block()); } if (chance(0.5)) { line("else"); scope(() => block()); } line("end"); return;
      case 9: case 10: case 11: { if (loops > 1) return statement(); loops++; const n = fresh("i"); line(`for ${n} = ${pick(["1", "1", "0", "3", "-2", "0.5"])}, ${pick(["4", "6", "9", ex("num", 3) + " % 9"])}${pick(["", "", "", ", 2", ", 0.5", ", 3"])} do`); scope(() => { names.push({ name: n, kind: "num", fixed: chance(0.7) }); block(2 + below(3)); if (chance(0.2)) line(`if ${ex("bool")} then break end`); }); line("end"); loops--; return; }
      case 12: { if (loops > 1) return statement(); loops++; const n = fresh("w"); line(`local ${n} = ${below(6)}`); line(pick([`while ${n} > 0 do`, `while ${n} > 0 and ${ex("bool")} do`])); scope(() => { line(`${n} = ${n} - 1`); block(); if (chance(0.2)) line(`if ${ex("bool")} then goto next${n} end`); else return; line(`note(${n})`); line(`::next${n}::`); }); line("end"); loops--; return; }
      case 13: { if (loops > 1) return statement(); loops++; const k = fresh("k"), v = fresh("v"); line(`for ${k}, ${v} in ${pick(["ipairs", "ipairs", "pairs"])}(${ex("tab")}) do`); scope(() => { names.push({ name: v, kind: "num" }); line(`note(${k}, ${v})`); block(); }); line("end"); loops--; return; }
      case 14: case 15: { const t = named("tab"); if (!t) return statement(); line(pick([`${t}.${pick(["a", "b", "n"])} = ${ex("num")}`, `${t}.p = ${ex("vec")}`, `${t}[${pick(["1", "2", `#${t} + 1`, "3", ex("num", 2)])}] = ${ex("num")}`, `${t}.p = ${t}.p or vec(0, 1, 0) ${t}.p.${pick(["x", "y", "z"])} = ${ex("num")}`, `${t}[${ex("str", 2)}] = ${ex("num")}`, `${t}.a = nil`, `${t}.n = (${t}.n or 0) + 1`])); return; }
      case 16: { const v = names.filter((n) => n.kind === "vec" && !n.fixed); if (!v.length) return statement(); line(`${pick(v).name}.${pick(["x", "y", "z"])} = ${ex("num")}`); return; }
      case 17: { const n = fresh("f"), k = pick(KINDS), a = fresh("a"), v = place().filter((x) => x.kind === "num"); line(`local function ${n}(${a})`); scope(() => { names.push({ name: a, kind: k }); const l = loops; loops = 2; if (v.length && chance(0.6)) line(`${pick(v).name} = ${ex("num")}`); block(); loops = l; line(`return ${ex("num")}`); }); line("end"); if (chance(0.7)) line(`note(${n}(${ex(k)}), ${n}(${ex(k)}))`); return; }
      case 18: { const t = named("tab"); if (!t) return statement(); line(`if getmetatable(${t}) == Thing then ${t}:${pick(["move", "grow"])}(${ex("num")}) note(${t}:sum(), ${t}.kind, ${t}.nothing) end`); return; }
      case 19: { const a = place().filter((x) => x.kind === "num"); if (a.length < 2) return statement(); const x = pick(a).name, y = pick(a).name; if (x !== y) line(`${x}, ${y} = ${y}, ${x}`); return; }
      case 20: line(`note(pcall(function() return ${ex(pick(KINDS))} end))`); return; case 21: if (depth < 3) { line("wait(1 / 60)"); return; } return statement();
      case 22: line(`note(select(${pick(["1", "2", '"#"'])}, several(${ex("num")}, ${ex("num")})))`); return;
      case 23: line(`note(pcall(function() return self:add(${ex("num")}) end))`); return;
      default: line(`note(${ex(pick(KINDS))}, ${ex(pick(KINDS))})`);
    }
  }
  const head = `local lines = 0
local function plain(x) return (type(x) == "table" or type(x) == "function") and type(x) or tostring(x) end
local function show(v) if type(v) == "table" then local t = {} for i, x in ipairs(v) do if i < 9 then t[#t + 1] = plain(x) end end return "{" .. table.concat(t, " ") .. " " .. #v .. " " .. plain(rawget(v, "a")) .. " " .. plain(rawget(v, "p")) .. " " .. plain(rawget(v, "n")) .. "}" elseif type(v) == "function" then return "function" end return tostring(v) end
function note(...) lines = lines + 1 if lines > 400 then return end local t = {} for i = 1, select("#", ...) do t[i] = show((select(i, ...))) end print(table.concat(t, " ")) end
function hide(x) return x end
function several(a, b) return a, b, a + b end
Thing = {} Thing.__index = Thing Thing.kind = "thing"
function Thing.new(a, p) return setmetatable({ a = a, p = p }, Thing) end
function Thing:move(d) self.p = self.p + vec(d, 0, 0) * 0.5 self.a = self.a + d return self end
function Thing:sum() return self.a + self.p.x end
function Thing:grow(n) for i = 1, 3 do self[i] = (self[i] or n) + i end end
local ways = {} ways.__index = function(t, k) if type(k) == "number" and k < 3 then return k * 2 end end ways.__add = function(a, b) return (type(a) == "table" and a.a or a) + (type(b) == "table" and b.a or b) end ways.__sub = function(a, b) return vec(1, 1, 1) end ways.__eq = function(a, b) return a.a == b.a end ways.__len = function(t) return 4 end ways.__call = function(t, x) return x end ways.__newindex = function(t, k, v) rawset(t, k, v) end
function Special(a) return setmetatable({ a = a }, ways) end
`;
  for (let k = 0; k < 3; k++) { const n = `g${k}`, kind = pick(KINDS); line(`${chance(0.5) ? "local " : ""}${n} = ${ex(kind)}`); names.push({ name: n, kind }); }
  names.push({ name: "self.heat", kind: "num" }, { name: "self.way", kind: "vec" }, { name: "self.bag", kind: "tab" });
  for (let k = 0; k < 2 + below(3); k++) { const takes = Array.from({ length: below(3) }, () => pick(KINDS)), gives = pick(["num", "num", "vec", "str", "tab"] as Kind[]), name = `made${k}`; line(`${chance(0.5) ? "local " : ""}function ${name}(${takes.map((_, i) => `q${k}${i}`).join(", ")})`); scope(() => { takes.forEach((t, i) => names.push({ name: `q${k}${i}`, kind: t })); loops = 1; block(2 + below(3)); loops = 0; if (chance(0.2)) line(`if ${ex("bool")} then return ${ex(gives)} end`); line(`return ${ex(gives)}`); }); line("end"); funs.push({ name, takes, gives }); }
  line("function onStart()"); inside++; line(`self.heat, self.way, self.bag = ${num()}, vec(1, 2, 3), {}`); line(`function self:add(n) self.heat = self.heat + n self.missing = self.missing or n return self.heat, self.missing end`); const parts = 5 + below(4); for (let k = 0; k < parts; k++) { line("note(pcall(function()"); scope(() => block(3 + below(5))); line("end))"); } line(`local co = coroutine.wrap(function(a) for i = 1, 3 do a = a + coroutine.yield(${ex("num")} , i) end return ${ex("num")} end)`); line("for i = 1, 4 do note(pcall(co, i)) end"); line(`note("over", lines)`); inside--; line("end");
  return head + out.join("\n") + "\n";
}
