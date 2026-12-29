// gpu-free.mjs — IS ANOTHER PROGRAM USING THE MACHINE? On a machine other work shares, a frame rate timed while another
// program held the GPU or the processor says what was left over, not what the machine does. On 2026-12-29, on this laptop:
// another headless Chrome took 15 to 70 % of the GPU and 512 brains read 49 and 75 frames a second on the same page,
// minutes apart; and with the GPU clear but a local language model taking 56 % of the processor, 1 and 8 brains (which the
// processor holds back, not the GPU) read 76 and 64 where a free machine reads 105 and 97.
// Windows keeps a counter of every program's share of the GPU and of the processor time each has used. This reads both,
// leaves out the measurement itself (its own Chrome, this node, the reader), and lets the measurement wait until the rest
// is under BUSY per cent of the GPU and CPU_BUSY per cent of the processor.
//   others(pid)          → { gpu, cpu }: what programs other than Chrome `pid` and its children took over two seconds, as
//                           per cent of the GPU's 3D engine and of all the processors; null where it cannot be read (not
//                           Windows, or the counter fails three times running)
//   otherGpu(pid)        → others(pid).gpu, or null
//   waiter(pid, minutes) → { quiet(), over() }: quiet() waits until both are under their limits and resolves to
//                           { gpu, cpu, waited }; all the waits of one run together stop at `minutes`, after which quiet()
//                           returns at once and over() is true (the measurement then says what was read)
//   watch(pid)           → { ready, stop() }: both read every two seconds or so from `ready` until stop(), which resolves
//                           to { mean, max, cpu, samples }: the GPU share on average and at most, the processor share on
//                           average (null where it cannot be read)
//   readings(before, during, after, extra) → one record of a timing: { before, during, after, cpuBefore, cpuDuring, cpuAfter, … }
//   busy(o)              → true when a timing with the readings o had another program on the machine: BUSY per cent of
//                           the GPU or more before or after it or on average during it, SPIKE per cent or more in any two
//                           seconds of it, or CPU_BUSY per cent of the processor or more before, during or after it
//   read(o)              → true when everything was read, before, throughout and after
import { execFileSync, spawn } from 'node:child_process';

export const BUSY = 5, SPIKE = 20, CPU_BUSY = 20;
// one reading, in PowerShell: the Chrome that is ours, every program's processor time, the GPU counter over two seconds,
// every program's processor time again
const MINE = (pid) => `$mine = @(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.ProcessId -eq ${pid} -or $_.ParentProcessId -eq ${pid} } | ForEach-Object { [int]$_.ProcessId }) + @(${process.pid}, $PID)`;
const ONE = `$a = @{}; foreach ($q in Get-Process) { if ($null -ne $q.CPU) { $a[$q.Id] = $q.CPU } }; $w = [Diagnostics.Stopwatch]::StartNew(); $t = 0; foreach ($x in (Get-Counter '\\GPU Engine(*engtype_3D)\\Utilization Percentage' -SampleInterval 2 -MaxSamples 1 -ErrorAction Stop).CounterSamples) { if ($x.InstanceName -match 'pid_(\\d+)' -and $mine -notcontains [int]$Matches[1]) { $t += $x.CookedValue } }; $c = 0; foreach ($q in Get-Process) { if ($null -ne $q.CPU -and $a.ContainsKey($q.Id) -and $mine -notcontains $q.Id) { $c += [math]::Max(0, $q.CPU - $a[$q.Id]) } }; Write-Output ('{0} {1}' -f [math]::Round($t, 1).ToString([Globalization.CultureInfo]::InvariantCulture), [math]::Round(100 * $c / ($w.Elapsed.TotalSeconds * [Environment]::ProcessorCount), 1).ToString([Globalization.CultureInfo]::InvariantCulture))`;
const pair = (line) => { const m = /^(-?[\d.]+) (-?[\d.]+)$/.exec(String(line).trim()); return m ? { gpu: +m[1], cpu: +m[2] } : null; };

export function others(pid) {
  if (process.platform !== 'win32' || !Number.isInteger(pid)) return null;
  // the counter sometimes fails for one reading (a program ending while it is read): three tries before "cannot be read"
  for (let go = 0; go < 3; go++) {
    try { const v = pair(execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `${MINE(pid)}; ${ONE}`], { encoding: 'utf8', timeout: 90000, stdio: ['ignore', 'pipe', 'ignore'] })); if (v) return v; } catch { /* again */ }
  }
  return null;
}
export const otherGpu = (pid) => { const v = others(pid); return v ? v.gpu : null; };
export const readings = (before, during, after, extra = {}) => ({ before: before ? before.gpu : null, during: during ? { mean: during.mean, max: during.max, samples: during.samples } : null, after: after ? after.gpu : null, cpuBefore: before ? before.cpu : null, cpuDuring: during ? during.cpu : null, cpuAfter: after ? after.cpu : null, ...extra });
export const busy = (o) => (o.before !== null && o.before >= BUSY) || (o.after !== null && o.after >= BUSY) || (!!o.during && (o.during.mean >= BUSY || o.during.max >= SPIKE))
  || [o.cpuBefore, o.cpuDuring, o.cpuAfter].some((c) => c !== null && c !== undefined && c >= CPU_BUSY);
export const read = (o) => o.before !== null && o.after !== null && !!o.during && [o.cpuBefore, o.cpuDuring, o.cpuAfter].every((c) => c !== null && c !== undefined);

export function waiter(pid, minutes = 30) {
  let waitedMs = 0;
  const over = () => waitedMs > minutes * 60000;
  const quiet = async () => {
    const t0 = Date.now();
    for (let said = false; ;) {
      const v = others(pid), spent = waitedMs + Date.now() - t0;
      if (v === null || (v.gpu < BUSY && v.cpu < CPU_BUSY) || spent > minutes * 60000) { waitedMs = spent; return { gpu: v ? v.gpu : null, cpu: v ? v.cpu : null, waited: Math.round((Date.now() - t0) / 1000) }; }
      if (!said) { console.log(`  other programs are using ${v.gpu} % of the GPU and ${v.cpu} % of the processor: waiting for them`); said = true; }
      await new Promise((r) => setTimeout(r, 15000));
    }
  };
  return { quiet, over };
}

export function watch(pid) {
  if (process.platform !== 'win32' || !Number.isInteger(pid)) return { ready: Promise.resolve(false), stop: async () => null };
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `${MINE(pid)}; Write-Output 'ready'; while ($true) { try { ${ONE} } catch { Write-Output 'x' } }`], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  const seen = []; let buf = '', said; const ready = new Promise((r) => { said = r; });
  child.stdout.on('data', (d) => { buf += d; for (let i; (i = buf.indexOf('\n')) >= 0;) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line === 'ready') said(true); else { const v = pair(line); if (v) seen.push(v); } } });
  child.on('exit', () => said(false)); child.on('error', () => said(false));
  const mean = (k) => +(seen.reduce((s, x) => s + x[k], 0) / seen.length).toFixed(1);
  return { ready, stop: async () => { try { child.kill(); } catch { /* gone */ } return seen.length ? { mean: mean('gpu'), max: Math.max(...seen.map((x) => x.gpu)), cpu: mean('cpu'), samples: seen.length } : null; } };
}
