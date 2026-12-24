// Decides which tool calls the pets may make on their own and which need a click from the user.
// Rule of thumb: looking, reading and searching are free; anything that changes, sends,
// deletes, installs, buys or types into other apps asks first.

const FREE_TOOLS = new Set([
  'Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch', 'TodoWrite', 'ToolSearch',
  'ListMcpResourcesTool', 'ReadMcpResourceTool',
]);

// Our own in-process tools that only look or play.
const FREE_PET_TOOLS = new Set([
  'screenshot', 'emote', 'remember', 'open_target', 'grok_hq_search', 'active_window', 'scroll',
]);

const ALWAYS_ASK_PET_TOOLS = new Set(['click', 'type_text', 'press_keys']);

// Connector tool names (Gmail, Calendar, Vercel, Drive...) that only read.
const READ_VERB = /(^|__)(get|list|search|read|fetch|query|count|aggregate|describe|download_file_content|view)[_a-z]*$/i;
// ...unless the name also says it changes something (e.g. get_or_create_drive).
const WRITE_WORD = /create|update|delete|remove|set_|add_|write|send|buy|pay|refund|transfer|cancel|trash|share|upload|purchase|invite/i;
// Connector tools we never let the pets call, even with a click: sending and paying are the user's job.
const NEVER_MCP = /(__send_|__forward$|__reply$|__buy_|__purchase|__refund|__transfer|__pay_|__delete_|__trash_|__cancel_membership)/i;

// A shell command is free only if every piece of it is a known read-only command.
const SAFE_CMD = [
  /^git(\s+-C\s+("[^"]*"|'[^']*'|\S+))?(\s+--no-pager)?\s+(status|log|diff|show|rev-parse|describe|shortlog|blame|ls-files|ls-remote|config\s+--get)\b/i,
  // branch/remote only in their listing forms (git branch -m / remote remove change things)
  /^git(\s+-C\s+("[^"]*"|'[^']*'|\S+))?(\s+--no-pager)?\s+branch(\s+(-a|-r|-v|-vv|--all|--list|--show-current|--merged|--no-merged))*\s*$/i,
  /^git(\s+-C\s+("[^"]*"|'[^']*'|\S+))?\s+remote(\s+-v)?\s*$/i,
  /^git(\s+-C\s+("[^"]*"|'[^']*'|\S+))?\s+remote\s+(show|get-url)\b/i,
  /^(ls|dir|pwd|cd|echo|cat|type|head|tail|wc|whoami|hostname|date|where|which|tree|find|grep|rg|sort|uniq)\b/i,
  /^(node|npm|python|py|git|gh|vercel|claude|code)\s+(-v|--version)\s*$/i,
  /^npm\s+(ls|list|view|outdated|run\s*$)\b/i,
  /^gh\s+(pr|issue|run|repo|release)\s+(list|view|status|checks)\b/i,
  /^gh\s+(status|auth\s+status)\b/i,
  /^vercel\s+(ls|list|inspect|logs|whoami|project\s+ls|domains\s+ls|env\s+ls)\b/i,
  /^python3?\s+"?[^"]*grok-hq[\\/]hq\.py"?\s+(search|show|list|stats)\b/i,
  /^(Get-[A-Za-z]+|Test-Path|Resolve-Path|Select-Object|Select-String|Measure-Object|Sort-Object|Where-Object|Format-[A-Za-z]+|Out-String|ConvertTo-Json|ConvertFrom-Json)\b/i,
  /^(tasklist|systeminfo|ipconfig|netstat|nslookup|ping)\b/i,
  /^curl\s+(-s\s+|-I\s+|-sI\s+|--head\s+|-L\s+)*https?:\/\/\S+\s*$/i,
];
// Even inside a "safe" command these mean danger.
const DANGER = /(-delete\b|-exec\b|\brm\b|\bdel\b|\berase\b|Remove-Item|rmdir|\brd\b|format\s|--force|-f\s|push|reset\s+--hard|clean\s+-|Stop-Process|taskkill|shutdown|Restart-Computer|Set-|New-Item|Out-File|>\s*\S|>>|Invoke-WebRequest|iwr\b|Invoke-Expression|iex\b|Start-Process|-X\s*(POST|PUT|DELETE|PATCH)|--data|-d\s|\breg\s|install|uninstall|npx\b|curl[^|]*\|\s*(sh|bash|iex))/i;

function splitCommand(cmd) {
  return String(cmd || '')
    .split(/&&|\|\||;|\n|\|/)
    .map(s => s.trim())
    .filter(Boolean);
}

// Writes to files or runs hidden sub-commands inside an otherwise "read-only" command.
const SNEAKY = /(\$\(|`|&\s*[({"'$]|@\(|--output|\s-o\s?\S|-fprint|-fls|\s-ok\b|\btee\b|Copy-Item|Move-Item|Rename-Item|Add-Content|Clear-Content)/i;

function isSafeShell(cmd) {
  const text = String(cmd || '').trim();
  if (!text) return false;
  if (DANGER.test(text) || SNEAKY.test(text)) return false;
  return splitCommand(text).every(part => SAFE_CMD.some(re => re.test(part)));
}

function petToolName(toolName) {
  const m = /^mcp__pets__(.+)$/.exec(toolName);
  return m ? m[1] : null;
}

/**
 * @returns {{decision:'allow'|'ask'|'deny', reason:string, risk:'low'|'medium'|'high'}}
 * `mcpSource` is the SDK's provenance for MCP tools ('sdk' = our own in-process server).
 */
function classify(toolName, input = {}, mcpSource) {
  const pet = petToolName(toolName);
  if (pet && (mcpSource === undefined || mcpSource === 'sdk')) {
    if (FREE_PET_TOOLS.has(pet)) return { decision: 'allow', reason: 'looking / playing', risk: 'low' };
    if (ALWAYS_ASK_PET_TOOLS.has(pet)) return { decision: 'ask', reason: 'controls your mouse or keyboard', risk: 'medium' };
  }
  if (FREE_TOOLS.has(toolName)) return { decision: 'allow', reason: 'read-only', risk: 'low' };

  if (toolName === 'Bash' || toolName === 'PowerShell') {
    if (isSafeShell(input.command)) return { decision: 'allow', reason: 'read-only command', risk: 'low' };
    return { decision: 'ask', reason: 'runs a command that can change things', risk: DANGER.test(String(input.command)) ? 'high' : 'medium' };
  }
  if (['Write', 'Edit', 'NotebookEdit', 'MultiEdit'].includes(toolName)) {
    return { decision: 'ask', reason: 'edits a file', risk: 'medium' };
  }
  if (toolName.startsWith('mcp__')) {
    if (NEVER_MCP.test(toolName)) return { decision: 'deny', reason: 'sending, deleting or paying is something you do yourself', risk: 'high' };
    if (READ_VERB.test(toolName) && !WRITE_WORD.test(toolName.split('__').pop())) return { decision: 'allow', reason: 'reads from a connected app', risk: 'low' };
    if (/create_draft|update_draft/i.test(toolName)) return { decision: 'ask', reason: 'creates an email draft (not sent)', risk: 'low' };
    return { decision: 'ask', reason: 'changes something in a connected app', risk: 'medium' };
  }
  return { decision: 'ask', reason: 'unknown action', risk: 'medium' };
}

/** One-line human summary of what a tool call wants to do, for the permission bubble. */
function describe(toolName, input = {}) {
  const pet = petToolName(toolName);
  const clip = (s, n = 160) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + '…' : s; };
  if (pet === 'click') return `click at (${input.x}, ${input.y})${input.button === 'right' ? ' with right button' : ''}${input.double ? ' twice' : ''}`;
  if (pet === 'type_text') return `type: "${clip(input.text, 120)}"`;
  if (pet === 'press_keys') return `press keys: ${clip(input.keys)}`;
  if (toolName === 'Bash' || toolName === 'PowerShell') return `run: ${clip(input.command)}`;
  if (toolName === 'Write') return `write file ${clip(input.file_path)}`;
  if (toolName === 'Edit' || toolName === 'MultiEdit') return `edit file ${clip(input.file_path)}`;
  if (toolName.startsWith('mcp__')) {
    const short = toolName.replace(/^mcp__/, '').replace(/__/g, ' › ');
    return `${clip(short, 80)} ${clip(JSON.stringify(input), 120)}`;
  }
  return `${toolName} ${clip(JSON.stringify(input), 140)}`;
}

module.exports = { classify, describe, isSafeShell };
