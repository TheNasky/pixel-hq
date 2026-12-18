// Voice typing for the reply boxes: Windows' own dictation (Win+H). It types into whatever box has the
// focus, in any language Windows has, with no download and no tokens. A small PowerShell helper stays
// ready in the background so the mic button answers at once instead of compiling on every press.
const { spawn } = require('child_process');

const SCRIPT = `
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class PixelHqKeys {
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  public static void WinH() { keybd_event(0x5B, 0, 0, UIntPtr.Zero); keybd_event(0x48, 0, 0, UIntPtr.Zero); keybd_event(0x48, 0, 2, UIntPtr.Zero); keybd_event(0x5B, 0, 2, UIntPtr.Zero); }
}
'@
while ($true) { $l = [Console]::In.ReadLine(); if ($l -eq $null) { break }; if ($l -eq 'h') { [PixelHqKeys]::WinH() } }
`;

let ps = null;
function helper() {
  if (process.platform !== 'win32') return null;
  if (ps && !ps.killed && ps.exitCode === null) return ps;
  const enc = Buffer.from(SCRIPT, 'utf16le').toString('base64');
  ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc], { windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'] });
  ps.on('error', () => { ps = null; });
  ps.on('exit', () => { ps = null; });
  return ps;
}

// Opens Windows voice typing over the focused box. Returns false where there is none (not Windows).
function dictate() {
  const p = helper();
  if (!p) return false;
  try { p.stdin.write('h\n'); return true; } catch { ps = null; return false; }
}

// Started with the server, so the first press is quick too.
function warm() { helper(); }
function stop() { if (ps) try { ps.kill(); } catch {} ps = null; }

module.exports = { dictate, warm, stop };
