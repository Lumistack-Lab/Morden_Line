// Windows x64 host, .NET Framework 4.7.2+ / Evergreen WebView2. No browser
// profile sharing, global hooks, host-object bridge or Chromium flag overrides.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal class Frontline : Form {
    readonly string root = AppDomain.CurrentDomain.BaseDirectory;
    readonly WebView2 view = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.Black };
    readonly TaskCompletionSource<int> ready = new TaskCompletionSource<int>();
    Process server;
    bool closing, finished, fullscreen;
    Rectangle bounds;
    FormWindowState previous;
    string origin;

    public Frontline() {
        Text = "现代战线  ·  Modern Frontline";
        BackColor = Color.Black;
        AutoScaleMode = AutoScaleMode.Dpi;
        MinimumSize = new Size(800, 500);
        ClientSize = new Size(1280, 720);
        StartPosition = FormStartPosition.CenterScreen;
        WindowState = FormWindowState.Maximized;
        Controls.Add(view);
    }
    void FullScreen(bool value) {
        if (value == fullscreen) return;
        fullscreen = value;
        if (value) {
            previous = WindowState;
            bounds = previous == FormWindowState.Normal ? Bounds : RestoreBounds;
            var monitor = Screen.FromControl(this);
            WindowState = FormWindowState.Normal;
            FormBorderStyle = FormBorderStyle.None;
            Bounds = monitor.Bounds;
        } else {
            FormBorderStyle = FormBorderStyle.Sizable;
            Bounds = bounds;
            WindowState = previous;
        }
    }
    async Task<int> StartService() {
        var start = new ProcessStartInfo(Path.Combine(root, @"runtime\node\node.exe"), "server.mjs") {
            WorkingDirectory = root, CreateNoWindow = true, UseShellExecute = false,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true
        };
        start.EnvironmentVariables["MF_DESKTOP"] = "1";
        start.EnvironmentVariables["MF_OPEN_BROWSER"] = "0";
        var child = new Process { StartInfo = start, EnableRaisingEvents = true };
        string why = "";
        child.OutputDataReceived += (s, e) => {
            int port;
            if (e.Data != null && e.Data.StartsWith("MF_READY ", StringComparison.Ordinal) &&
                int.TryParse(e.Data.Substring(9), out port) && port > 0 && port <= 65535) ready.TrySetResult(port);
        };
        child.ErrorDataReceived += (s, e) => { if (e.Data != null) why = e.Data; };
        child.Exited += (s, e) => {
            if (ready.TrySetException(new IOException("本地服务未就绪。" + why))) return;
            if (!closing && IsHandleCreated) {
                try { BeginInvoke(new Action(() => {
                    if (closing) return;
                    MessageBox.Show(this, "本地服务已停止，请重新启动游戏。", Text);
                    finished = true; Close();
                })); } catch (InvalidOperationException) { }
            }
        };
        child.Start(); server = child;
        child.BeginOutputReadLine(); child.BeginErrorReadLine();
        if (await Task.WhenAny(ready.Task, Task.Delay(15000)) != ready.Task) throw new TimeoutException("启动本地服务超时");
        return await ready.Task;
    }
    protected override async void OnShown(EventArgs e) {
        base.OnShown(e);
        try {
            int port = await StartService();
            if (closing) return;
            origin = "http://127.0.0.1:" + port;
            string save = Environment.GetEnvironmentVariable("MF_SAVE_DIR");
            string profile = string.IsNullOrEmpty(save) ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Modern-Frontline", "WebView2") : Path.Combine(save, "WebView2");
            var env = await CoreWebView2Environment.CreateAsync(null, profile);
            if (closing) return;
            await view.EnsureCoreWebView2Async(env);
            if (closing) return;
            var core = view.CoreWebView2;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreHostObjectsAllowed = false;
            core.NewWindowRequested += (s, a) => a.Handled = true;
            core.NavigationStarting += (s, a) => { if (!a.Uri.StartsWith(origin + "/", StringComparison.Ordinal)) a.Cancel = true; };
            core.ContainsFullScreenElementChanged += (s, a) => FullScreen(core.ContainsFullScreenElement);
            core.WindowCloseRequested += (s, a) => Close();
            core.WebMessageReceived += (s, a) => {
                if (!a.Source.StartsWith(origin + "/", StringComparison.Ordinal) || !closing) return;
                if (a.WebMessageAsJson == "\"saved\"") finished = true;
                if (a.WebMessageAsJson == "\"unsaved\"") saved.TrySetResult(false);
                if (finished) saved.TrySetResult(true);
            };
            core.Navigate(origin + "/"); view.Focus();
        } catch (Exception error) {
            if (closing) return;
            MessageBox.Show(this, "游戏窗口启动失败：" + error.Message + "\n请检查 WebView2 运行时，或双击 launch.cmd 使用浏览器版。", Text);
            finished = true; Close();
        }
    }
    TaskCompletionSource<bool> saved;
    protected override async void OnFormClosing(FormClosingEventArgs e) {
        base.OnFormClosing(e);
        if (finished || view.CoreWebView2 == null || e.CloseReason != CloseReason.UserClosing) { closing = true; return; }
        e.Cancel = true;
        if (closing) return;
        closing = true;
        saved = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        bool ok = false;
        try {
            view.CoreWebView2.PostWebMessageAsString("close");
            var done = await Task.WhenAny(saved.Task, Task.Delay(6000));
            ok = done == saved.Task && saved.Task.Result;
        } catch (Exception) { }
        if (IsDisposed) return;
        if (!ok && MessageBox.Show(this, "未确认最后一次存档已写入。仍要退出吗？", Text,
            MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) != DialogResult.Yes) {
            closing = false; return;
        }
        finished = true; BeginInvoke(new Action(Close));
    }
    protected override void OnFormClosed(FormClosedEventArgs e) {
        closing = true;
        view.Dispose();
        if (server != null) {
            try {
                server.StandardInput.Close(); // only our child owns this anonymous pipe
                if (!server.WaitForExit(1800)) server.Kill();
            } catch (InvalidOperationException) { } catch (IOException) { }
            server.Dispose();
        }
        base.OnFormClosed(e);
    }
    [STAThread] public static void Main() {
        Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Frontline());
    }
}
