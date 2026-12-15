# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) woodenCaliper
# windows-save-e2e.mjs が使う。確かめのために立てた exe の窓(本体と OS の画面)を、画面の外へ移し続ける。
# ユーザー指示(2026-12-13)「exe のテストで毎回窓が前に出てくるのは煩わしい。後ろでできるならそうしてほしい」。
# 隠す(SW_HIDE・起動時の windowsHide)のではなく外へ移すのは、Tauri が起動のあとで窓を出し直すので隠しても見えてしまうことと、
# windows-dialog.ps1 が見えている画面(IsWindowVisible)を探すため。動かすときは前に出さない(SWP_NOACTIVATE)。
param([int]$TimeoutMs = 300000)
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class Off {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
  public static void Move(uint processId) {
    // 76・77 は仮想画面(全モニター)の左端と上端。その左上へ、窓の大きさの分だけ外に置く。
    int left = GetSystemMetrics(76), top = GetSystemMetrics(77);
    EnumWindows((h, l) => {
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (pid != processId || !IsWindowVisible(h)) return true;
      RECT r; GetWindowRect(h, out r);
      int w = r.Right - r.Left, ht = r.Bottom - r.Top;
      if (w <= 0 || ht <= 0 || r.Right <= left) return true;
      // 0x0001 SWP_NOSIZE | 0x0004 SWP_NOZORDER | 0x0010 SWP_NOACTIVATE
      SetWindowPos(h, IntPtr.Zero, left - w - 200, top, 0, 0, 0x0015);
      return true;
    }, IntPtr.Zero);
  }
}
"@
# 型を作るのに約1秒かかるので、作り終えてから「ready」を返し、exe の番号を標準入力で受け取る(exe を立ててから作ると、その間は窓が見える)。
Write-Output "ready"
$ProcessId = [int][Console]::In.ReadLine()
$end = (Get-Date).AddMilliseconds($TimeoutMs)
while ((Get-Date) -lt $end) {
  if (-not (Get-Process -Id $ProcessId -ErrorAction SilentlyContinue)) { break }
  [Off]::Move([uint32]$ProcessId)
  Start-Sleep -Milliseconds 20
}
