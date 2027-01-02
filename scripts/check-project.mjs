import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const IGNORE_DIRS = new Set([
  'node_modules',
  'dist',
  'dist-electron',
  'release',
  'dist-mod',
  '.git',
]);

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(ent.name)) continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const files = walk('.');
let errors = 0;

// 1. JSON validation
let jsonCount = 0;
for (const f of files.filter((x) => x.endsWith('.json') && !x.endsWith('package-lock.json'))) {
  try {
    JSON.parse(fs.readFileSync(f, 'utf8'));
    jsonCount++;
  } catch (e) {
    console.error(`JSON_ERR: ${f} -> ${e.message}`);
    errors++;
  }
}
console.log(`JSON: ${jsonCount} OK`);

// 2. Lua block balance & LuaJIT local count check
const LUA_TOKEN_RE =
  /--\[(=*)\[[\s\S]*?\]\1\]|--[^\n]*|\[(=*)\[[\s\S]*?\]\2\]|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(function|if|for|while|repeat|do|then|end|until)\b/g;

for (const f of files.filter((x) => x.endsWith('.lua'))) {
  const raw = fs.readFileSync(f, 'utf8');
  const stack = [];
  for (const m of raw.matchAll(LUA_TOKEN_RE)) {
    const tok = m[3];
    if (!tok) continue;
    if (tok === 'function' || tok === 'if' || tok === 'repeat' || tok === 'for' || tok === 'while') {
      stack.push(tok);
    } else if (tok === 'do') {
      if (stack.length && (stack[stack.length - 1] === 'for' || stack[stack.length - 1] === 'while')) {
        stack[stack.length - 1] = `${stack[stack.length - 1]}_do`;
      } else {
        stack.push('do');
      }
    } else if (tok === 'then') {
      if (stack.length && stack[stack.length - 1] === 'if') {
        stack[stack.length - 1] = 'if_then';
      }
    } else if (tok === 'end') {
      if (!stack.length) {
        console.error(`LUA_ERR: extra 'end' in ${f}`);
        errors++;
      } else {
        stack.pop();
      }
    } else if (tok === 'until') {
      if (!stack.length || stack[stack.length - 1] !== 'repeat') {
        console.error(`LUA_ERR: mismatched 'until' in ${f}`);
        errors++;
      } else {
        stack.pop();
      }
    }
  }
  const topLocals = (raw.match(/^local\s+/gm) || []).length;
  if (stack.length !== 0) {
    console.error(`LUA_ERR: unclosed blocks in ${f}: ${stack.join(', ')}`);
    errors++;
  }
  if (topLocals >= 165) {
    console.error(`LUA_ERR: ${f} has ${topLocals} top-level locals (dangerously close to LuaJIT 200 limit)`);
    errors++;
  }
  // Guard against Lua 5.1/LuaJIT multi-return truncation: `local a, b = cond and pcall(...) or false, nil`
  // silently discards pcall's 2nd return value and binds `b = nil` unconditionally.
  const strippedLines = raw
    .replace(/--\[(=*)\[[\s\S]*?\]\1\]|--[^\n]*/g, (m) => m.replace(/[^\n]/g, ' '))
    .split(/\r?\n/);
  for (let i = 0; i < strippedLines.length; i++) {
    let combined = strippedLines[i];
    let j = i;
    while (
      j + 1 < strippedLines.length &&
      (/\b(?:and|or)\s*$/.test(combined) || /^\s*(?:and|or)\b/.test(strippedLines[j + 1]))
    ) {
      j++;
      combined += ' ' + strippedLines[j];
    }
    if (/\blocal\s+\w+\s*,\s*\w+(?:\s*,\s*\w+)*\s*=[^\n]*\band\s+x?pcall\b/.test(combined)) {
      console.error(
        `LUA_ERR: Lua 5.1 multi-return truncation via 'and pcall' in ${f}:${i + 1} (use an if-block instead)`
      );
      errors++;
    }
    i = j;
  }
}
console.log('LUA: block balance, local limits & multi-return guards checked');

// 3. Vue / JS syntax & CEF hygiene check (mod/)
const modJsVue = files.filter((x) => x.startsWith(`mod${path.sep}`) && (x.endsWith('.vue') || x.endsWith('.js')));
for (const f of modJsVue) {
  const src = fs.readFileSync(f, 'utf8');
  let scriptBody = src;
  if (f.endsWith('.vue')) {
    const m = src.match(/<script[^>]*>([\s\S]*?)<\/script>/);
    scriptBody = m ? m[1] : '';
  }
  if (scriptBody) {
    const cleaned = scriptBody
      .replace(/^\s*import\s+[\s\S]*?from\s+["'][^"']+["']\s*;?\s*$/gm, '')
      .replace(/^\s*import\s+["'][^"']+["']\s*;?\s*$/gm, '')
      .replace(/^\s*export\s+\{[^}]*\}\s*;?\s*$/gm, '')
      .replace(/^\s*export\s+default\s+/gm, 'const __default = ')
      .replace(/^\s*export\s+(?=(const|let|var|function|async\s+function|class)\b)/gm, '');
    try {
      new vm.Script(cleaned, { filename: f });
    } catch (e) {
      console.error(`JS_ERR: ${f} -> ${e.message}`);
      errors++;
    }
  }
  // Allow `backdrop-filter: none` overrides in nohesiTheme.js, forbid any active blur
  const activeBlur = [...src.matchAll(/backdrop-filter\s*:\s*([^;\n}]+)/gi)].filter(
    (m) => !/^none\b/i.test(m[1].trim()),
  ).length;
  const nativeSelect = (src.match(/<select\b/gi) || []).length;
  const boxShadow = (src.match(/box-shadow\s*:/gi) || []).length;
  if (activeBlur || nativeSelect || boxShadow) {
    console.error(`CEF_ERR: ${f} | activeBlur=${activeBlur} select=${nativeSelect} boxShadow=${boxShadow}`);
    errors++;
  }
}
console.log(`VUE/JS: ${modJsVue.length} files checked`);

// 4. Bridge <-> Lua contract check
const bridgeSrc = fs.readFileSync('mod/client/ui/ui-vue/mods/NoHesiOS/shared/nohesiBridge.js', 'utf8');
const luaFiles = {
  nohesi_os: 'mod/client/lua/ge/extensions/nohesi/os.lua',
  nohesi_main: 'mod/client/lua/ge/extensions/nohesi/main.lua',
  nohesi_mirror: 'mod/client/lua/ge/extensions/nohesi/mirror.lua',
  nohesi_barriers: 'mod/client/lua/ge/extensions/nohesi/barriers.lua',
  nohesi_perf: 'mod/client/lua/ge/extensions/nohesi/perf.lua',
  nohesi_traffic: 'mod/client/lua/ge/extensions/nohesi/traffic.lua',
  nohesi_gamepad_nav: 'mod/client/lua/ge/extensions/nohesi/gamepad/nav.lua',
};
const luaExports = {};
for (const [ext, p] of Object.entries(luaFiles)) {
  const src = fs.readFileSync(p, 'utf8');
  const set = new Set();
  for (const m of src.matchAll(/\bfunction\s+M\.([A-Za-z0-9_]+)\s*\(/g)) set.add(m[1]);
  for (const m of src.matchAll(/\bM\.([A-Za-z0-9_]+)\s*=\s*function/g)) set.add(m[1]);
  luaExports[ext] = set;
}
const callMap = {
  callNoHesiOs: 'nohesi_os',
  callNoHesiMain: 'nohesi_main',
  callNoHesiMirror: 'nohesi_mirror',
  callNoHesiBarriers: 'nohesi_barriers',
  callNoHesiPerf: 'nohesi_perf',
  callNoHesiTraffic: 'nohesi_traffic',
  callNoHesiGamepadNav: 'nohesi_gamepad_nav',
};
for (const [fn, ext] of Object.entries(callMap)) {
  const re = new RegExp(`\\b${fn}\\s*\\(\\s*["']([A-Za-z0-9_]+)["']`, 'g');
  for (const m of bridgeSrc.matchAll(re)) {
    if (!luaExports[ext].has(m[1])) {
      console.error(`BRIDGE_ERR: missing ${ext}.${m[1]} (called via ${fn})`);
      errors++;
    }
  }
}
console.log('BRIDGE: Lua <-> JS contract checked');

// 5. Version sync check
const rootPkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const launcherPkg = JSON.parse(fs.readFileSync('launcher/package.json', 'utf8'));
if (rootPkg.version !== launcherPkg.version) {
  console.error(`VERSION_ERR: root package.json (${rootPkg.version}) != launcher/package.json (${launcherPkg.version})`);
  errors++;
} else {
  console.log(`VERSION: synced at ${rootPkg.version}`);
}

if (errors > 0) {
  console.error(`\nFAILED with ${errors} error(s).`);
  process.exit(1);
}
console.log('\nALL PROJECT CHECKS PASSED.');
