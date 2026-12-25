import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';

const FLAG = 'oura_devharness';
const CONSOLE_LOG = 'oura_console.log';
const CMD = 'oura_debug_cmd.json';
const RESULT = 'oura_debug_result.json';

let aktiv = false;
let puffer: string[] = [];
let flushGeplant = false;

const zeit = (): string => new Date().toISOString();

async function dateiDa(name: string): Promise<boolean> {
  try {
    const r = await Filesystem.readdir({ path: '', directory: Directory.Data });
    return (r.files as Array<string | { name: string }>).some((f) => (typeof f === 'string' ? f : f.name) === name);
  } catch { return false; }
}

function anhaengen(zeile: string): void {
  puffer.push(zeile);
  if (puffer.length > 4000) puffer = puffer.slice(-3000);
  if (!flushGeplant) { flushGeplant = true; setTimeout(() => { void flush(); }, 250); }
}

async function flush(): Promise<void> {
  flushGeplant = false;
  if (!puffer.length) return;
  const text = puffer.join('\n') + '\n';
  puffer = [];
  try {
    await Filesystem.appendFile({ path: CONSOLE_LOG, directory: Directory.Data, encoding: Encoding.UTF8, data: text });
  } catch {  }
}

function stringify(a: unknown): string {
  if (typeof a === 'string') return a;
  try { return JSON.stringify(a); } catch { return String(a); }
}

function spiegleKonsole(): void {
  (['log', 'info', 'warn', 'error'] as const).forEach((stufe) => {
    const orig = console[stufe].bind(console);
    console[stufe] = (...args: unknown[]) => {
      try { anhaengen(`${zeit()} [${stufe}] ${args.map(stringify).join(' ')}`); } catch {  }
      orig(...args);
    };
  });
  window.addEventListener('error', (ev) => anhaengen(`${zeit()} [win.error] ${ev.message}`));
  window.addEventListener('unhandledrejection', (ev) =>
    anhaengen(`${zeit()} [rejection] ${stringify((ev as PromiseRejectionEvent).reason)}`));
}

type Befehl = (arg?: unknown) => Promise<unknown> | unknown;
let register: Record<string, Befehl> = { ping: () => 'pong' };

export function befehleRegistrieren(b: Record<string, Befehl>): void {
  register = { ...register, ...b };
}

async function befehlPruefen(): Promise<void> {
  if (!(await dateiDa(CMD))) return;
  let roh: string;
  try {
    const r = await Filesystem.readFile({ path: CMD, directory: Directory.Data, encoding: Encoding.UTF8 });
    roh = r.data as string;
  } catch { return; }
  await Filesystem.deleteFile({ path: CMD, directory: Directory.Data }).catch(() => {});
  let cmd: { cmd: string; arg?: unknown };
  try { cmd = JSON.parse(roh); } catch { anhaengen(`${zeit()} [cmd] ungültiges JSON: ${roh.slice(0, 80)}`); return; }
  const fn = register[cmd.cmd];
  anhaengen(`${zeit()} [cmd] START ${cmd.cmd}`);
  const t0 = Date.now();
  try {
    const out = fn ? await fn(cmd.arg) : `unbekannter Befehl: ${cmd.cmd}`;
    const ms = Date.now() - t0;
    anhaengen(`${zeit()} [cmd] FERTIG ${cmd.cmd} (${ms} ms)`);
    await Filesystem.writeFile({ path: RESULT, directory: Directory.Data, encoding: Encoding.UTF8,
      data: JSON.stringify({ cmd: cmd.cmd, ok: true, ms, out, at: zeit() }), recursive: true }).catch(() => {});
  } catch (e) {
    anhaengen(`${zeit()} [cmd] FEHLER ${cmd.cmd}: ${stringify(e)}`);
    await Filesystem.writeFile({ path: RESULT, directory: Directory.Data, encoding: Encoding.UTF8,
      data: JSON.stringify({ cmd: cmd.cmd, ok: false, fehler: stringify(e), at: zeit() }), recursive: true }).catch(() => {});
  }
}

export async function harnessStart(): Promise<void> {
  aktiv = await dateiDa(FLAG);
  if (!aktiv) return;
  spiegleKonsole();
  anhaengen(`${zeit()} [harness] aktiv — Flag ${FLAG} gefunden, Konsole gespiegelt, Befehls-Kanal offen`);
  setInterval(() => { void befehlPruefen(); }, 500);
}
