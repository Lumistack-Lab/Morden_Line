# Only transient OSD windows owned by OSDUtility; no service, key or registry changes.
param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class GameOverlay {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder t, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h,int cmd);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent,IntPtr after,string cls,string title);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
  delegate void WinEvent(IntPtr hook,uint evt,IntPtr h,int obj,int child,uint thread,uint stamp);
  [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint lo,uint hi,IntPtr module,WinEvent cb,uint pid,uint thread,uint flags);
  [DllImport("user32.dll")] static extern bool UnhookWinEvent(IntPtr hook);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,StringBuilder text,int n);
  [DllImport("user32.dll")] static extern bool PeekMessage(out MSG msg,IntPtr hwnd,uint lo,uint hi,uint remove);
  [DllImport("user32.dll")] static extern IntPtr DispatchMessage(ref MSG msg);
  [StructLayout(LayoutKind.Sequential)] struct MSG {public IntPtr hwnd;public uint id;public UIntPtr wp;public IntPtr lp;public uint time;public int x,y;public uint priv;}
  static WinEvent callback=OnShow;
  static uint target;
  static bool Foreground(){
    var text=new StringBuilder(512);GetWindowText(GetForegroundWindow(),text,text.Capacity);
    return text.ToString().Contains("MODERN FRONTLINE");
  }
  static void Hide(IntPtr h){
    uint pid;GetWindowThreadProcessId(h,out pid);
    if(pid!=target || !IsWindowVisible(h))return;
    var name=new StringBuilder(128);GetWindowText(h,name,128);
    string title=name.ToString();name.Clear();GetClassName(h,name,128);
    if((title=="OSD" || title=="MiOSD" || name.ToString()=="MIOSD") && Foreground())ShowWindowAsync(h,0);
  }
  static void OnShow(IntPtr hook,uint evt,IntPtr h,int obj,int child,uint thread,uint stamp){
    if(obj==0 && child==0 && h!=IntPtr.Zero)Hide(h);
  }
  public static void Run(uint id,System.Threading.Tasks.Task closed){
    target=id;
    IntPtr hook=SetWinEventHook(0x8002,0x8002,IntPtr.Zero,callback,id,0,0);
    Console.WriteLine(hook!=IntPtr.Zero?"listening":"polling");Console.Out.Flush();
    try{
      int tick=0;
      while(!closed.IsCompleted){
        MSG msg;while(PeekMessage(out msg,IntPtr.Zero,0,0,1))DispatchMessage(ref msg);
        if(hook==IntPtr.Zero || tick++%30==0){
          foreach(string title in new string[]{"OSD","MiOSD"}){
            IntPtr h=FindWindowEx(IntPtr.Zero,IntPtr.Zero,null,title);if(h!=IntPtr.Zero)Hide(h);
          }
        }
        System.Threading.Thread.Sleep(8);
      }
    }finally{if(hook!=IntPtr.Zero)UnhookWinEvent(hook);}
  }
}
'@
if ($CheckOnly) { Write-Output 'Overlay helper compiled'; exit 0 }
$pipe = [Console]::OpenStandardInput()
$closed = $pipe.ReadAsync((New-Object byte[] 1),0,1)
$target = Get-Process -Name OSDUtility -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq (Get-Process -Id $PID).SessionId } | Select-Object -First 1
if ($target) { [GameOverlay]::Run($target.Id,$closed) }
