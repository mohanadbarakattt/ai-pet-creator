# Long-running helper: reads one JSON command per line on stdin, writes one JSON result per line.
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class PetWin {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, UIntPtr e);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint f, UIntPtr e);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LASTINPUTINFO p);
  [StructLayout(LayoutKind.Sequential)] public struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
  public static uint IdleMs() { var i = new LASTINPUTINFO(); i.cbSize = (uint)Marshal.SizeOf(i); GetLastInputInfo(ref i); return (uint)Environment.TickCount - i.dwTime; }
}
"@
[PetWin]::SetProcessDPIAware() | Out-Null

$VK = @{
  ctrl=0x11; control=0x11; shift=0x10; alt=0x12; win=0x5B; windows=0x5B; enter=0x0D; return=0x0D; tab=0x09;
  esc=0x1B; escape=0x1B; space=0x20; backspace=0x08; delete=0x2E; del=0x2E; home=0x24; end=0x23;
  pageup=0x21; pagedown=0x22; up=0x26; down=0x28; left=0x25; right=0x27; insert=0x2D; printscreen=0x2C
}
for ($i = 1; $i -le 12; $i++) { $VK["f$i"] = 0x6F + $i }

function Get-Vk($name) {
  $n = $name.ToLower().Trim()
  if ($VK.ContainsKey($n)) { return [byte]$VK[$n] }
  if ($n.Length -eq 1) { return [byte][char]$n.ToUpper() }
  throw "unknown key: $name"
}

function Press-Combo($combo) {
  $parts = $combo -split '\+' | Where-Object { $_ -ne '' }
  $vks = @($parts | ForEach-Object { Get-Vk $_ })
  foreach ($k in $vks) { [PetWin]::keybd_event($k, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 15 }
  [array]::Reverse($vks)
  foreach ($k in $vks) { [PetWin]::keybd_event($k, 0, 2, [UIntPtr]::Zero); Start-Sleep -Milliseconds 15 }
}

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $out = @{ ok = $true }
  try {
    $c = $line | ConvertFrom-Json
    $out.id = $c.id
    switch ($c.op) {
      'click' {
        [PetWin]::SetCursorPos([int]$c.x, [int]$c.y) | Out-Null
        Start-Sleep -Milliseconds 40
        $down = 0x0002; $up = 0x0004
        if ($c.button -eq 'right') { $down = 0x0008; $up = 0x0010 }
        $times = 1; if ($c.double) { $times = 2 }
        for ($t = 0; $t -lt $times; $t++) {
          [PetWin]::mouse_event($down, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 30
          [PetWin]::mouse_event($up, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60
        }
      }
      'move' { [PetWin]::SetCursorPos([int]$c.x, [int]$c.y) | Out-Null }
      'keys' { foreach ($combo in ($c.keys -split '\s+')) { if ($combo) { Press-Combo $combo; Start-Sleep -Milliseconds 40 } } }
      'scroll' { [PetWin]::mouse_event(0x0800, 0, 0, [uint32]([int64]([int]$c.amount * 120) -band [int64]4294967295), [UIntPtr]::Zero) }
      'window' {
        $h = [PetWin]::GetForegroundWindow()
        $sb = New-Object System.Text.StringBuilder 512
        [PetWin]::GetWindowText($h, $sb, 512) | Out-Null
        $procId = 0; [PetWin]::GetWindowThreadProcessId($h, [ref]$procId) | Out-Null
        $pname = ''
        try { $pname = (Get-Process -Id $procId).ProcessName } catch {}
        $out.title = $sb.ToString(); $out.process = $pname; $out.idleMs = [PetWin]::IdleMs()
      }
      default { throw "unknown op $($c.op)" }
    }
  } catch { $out.ok = $false; $out.error = $_.Exception.Message }
  [Console]::Out.WriteLine(($out | ConvertTo-Json -Compress))
  [Console]::Out.Flush()
}
