// gpu-free.mjs — IS ANOTHER PROGRAM USING THE GPU? On a machine other work shares, a frame rate timed while another
// program held the GPU says what was left over, not what the GPU does (2026-12-29: another headless Chrome on this
// laptop took 15 to 70 % of the GPU, and 512 brains read 49 and 75 frames a second on the same page, minutes apart).
// Windows keeps a counter of every program's share of the GPU; this reads it, leaves out the Chrome a measurement
// started itself, and lets the measurement wait until the rest is under BUSY per cent.
//   otherGpu(pid)        → the share (3D engine, per cent, over two seconds) of programs other than Chrome `pid` and
//                           its children; null where there is no such counter (not Windows, or it cannot be read)
//   waiter(pid, minutes) → { quiet(), over() }: quiet() waits until otherGpu is under BUSY and resolves to
//                           { other, waited }; all the waits of one run together stop at `minutes`, after which quiet()
//                           returns at once and over() is true (the measurement then says what the counter read)
import { execFileSync } from 'node:child_process';

export const BUSY = 5;
export function otherGpu(pid) {
  if (process.platform !== 'win32' || !Number.isInteger(pid)) return null;
  const ps = `$mine = @(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.ProcessId -eq ${pid} -or $_.ParentProcessId -eq ${pid} } | ForEach-Object { $_.ProcessId }); $t = 0; foreach ($x in (Get-Counter '\\GPU Engine(*engtype_3D)\\Utilization Percentage' -SampleInterval 2 -MaxSamples 1 -ErrorAction Stop).CounterSamples) { if ($x.InstanceName -match 'pid_(\\d+)' -and $mine -notcontains [int]$Matches[1]) { $t += $x.CookedValue } }; [math]::Round($t, 1)`;
  // the counter sometimes fails for one reading (a program ending while it is read): three tries before "cannot be read"
  for (let go = 0; go < 3; go++) {
    try { const v = parseFloat(execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', timeout: 90000, stdio: ['ignore', 'pipe', 'ignore'] }).trim().replace(',', '.')); if (Number.isFinite(v)) return v; } catch { /* again */ }
  }
  return null;
}
export function waiter(pid, minutes = 30) {
  let waitedMs = 0;
  const over = () => waitedMs > minutes * 60000;
  const quiet = async () => {
    const t0 = Date.now();
    for (let said = false; ;) {
      const v = otherGpu(pid), spent = waitedMs + Date.now() - t0;
      if (v === null || v < BUSY || spent > minutes * 60000) { waitedMs = spent; return { other: v, waited: Math.round((Date.now() - t0) / 1000) }; }
      if (!said) { console.log(`  another program is using ${v} % of the GPU: waiting for it`); said = true; }
      await new Promise((r) => setTimeout(r, 15000));
    }
  };
  return { quiet, over };
}
