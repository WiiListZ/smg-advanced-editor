// Colours for Lua and C++ in the code editor: one HTML line for each line of the text.
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const LUA = [
  ['c', /--\[(=*)\[[\s\S]*?(?:\]\1\]|$)|--[^\n]*/y], ['s', /\[(=*)\[[\s\S]*?(?:\]\1\]|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?/y], ['n', /\b(?:0[xX][\da-fA-F]+|\d+\.?\d*(?:[eE][+-]?\d+)?)/y],
  ['k', /\b(?:and|break|do|else|elseif|end|for|function|goto|if|in|local|not|or|repeat|return|then|until|while)\b/y], ['v', /\b(?:true|false|nil)\b/y], ['e', /\bon[A-Z]\w*\b/y],
  ['l', /\b(?:self|player|game|camera|music|sound|remote|math|args|object)\b|\bmod(?=\s*\{)|\b(?:switches|objects|world|cutscene|screen|string|table|coroutine|utf8|os|shared|kept|MR|kamek|cpp)(?=\s*[.:]\s*\w)/y], ['f', /\b[A-Za-z_]\w*(?=\s*\()/y], ['', /[A-Za-z_]\w*|\s+|[^\w\s]/y],
];
const CPP = [
  ['c', /\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*/y], ['s', /"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?/y], ['p', /#[ \t]*\w+(?:[ \t]*<[^>\n]*>)?/y], ['n', /\b(?:0[xX][\da-fA-F]+[uUlL]*|\d+\.?\d*(?:[eE][+-]?\d+)?[fFuUlL]*)/y],
  ['k', /\b(?:asm|bool|break|case|char|class|const|continue|default|delete|do|else|enum|extern|float|for|goto|if|inline|int|long|namespace|new|operator|private|protected|public|register|return|short|signed|sizeof|static|struct|switch|template|this|typedef|typename|union|unsigned|using|virtual|void|volatile|while)\b/y],
  ['v', /\b(?:true|false|NULL|nullptr)\b/y], ['l', /\b(?:[usf](?:8|16|32|64)|T?Vec3?f?|TVec3f|TPos3f|[A-Z]\w*(?=::)|km\w+)\b/y], ['f', /\b[A-Za-z_]\w*(?=\s*\()/y], ['', /[A-Za-z_]\w*|\s+|[^\w\s]/y],
];
const PLAIN = [['s', /"(?:\\.|[^"\\\n])*"?/y], ['n', /-?\b\d+\.?\d*\b/y], ['v', /\b(?:true|false|null)\b/y], ['', /[A-Za-z_]\w*|\s+|[^\w\s]/y]];
export function highlight(text, lang) {
  const rules = lang === 'lua' ? LUA : lang === 'cpp' ? CPP : PLAIN, lines = ['']; let i = 0;
  const put = (kind, s) => s.split('\n').forEach((part, n) => { if (n) lines.push(''); if (part) lines[lines.length - 1] += kind ? `<i class="${kind}">${esc(part)}</i>` : esc(part); });
  while (i < text.length) {
    let hit = null, kind = ''; for (const [k, re] of rules) { re.lastIndex = i; const m = re.exec(text); if (m && m[0]) { hit = m[0]; kind = k; break; } }
    if (hit === null) { hit = text[i]; kind = ''; } put(kind, hit); i += hit.length;
  }
  return lines;
}
export const langOf = (path) => (/\.lua$/i.test(path) ? 'lua' : /\.(cpp|cxx|cc|c|h|hpp|s)$/i.test(path) ? 'cpp' : 'text');
