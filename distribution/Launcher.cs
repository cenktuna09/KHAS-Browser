// SPDX-License-Identifier: MPL-2.0
using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Security.Cryptography;
using System.Windows.Forms;
using System.Reflection;
[assembly: AssemblyTitle("KHAS Browser")]
[assembly: AssemblyProduct("KHAS Browser")]
[assembly: AssemblyVersion("0.1.1.0")]

static class Launcher {
    const string Title = "KHAS Browser";
    const string Package = "flyhigh-v0.21.0-windows-x86_64";
    const string Url = "https://github.com/getflyhigh/flyhigh-engine/releases/download/v0.21.0/" + Package + ".zip";
    const string Expected = "F3BF5BF43E4C916ECB03A653FB51A0572DD80AA1194A35B45B731DA2C383BAFF";
    static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string App = Path.Combine(Root, "Browser");
    static readonly string Target = Path.Combine(App, "khas");
    static readonly string Home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "KHAS Browser", "Preview");
    static readonly string[] Files = {
        "lib/flyhigh.dll", "lib/dxcompiler.dll", "lib/dxil.dll", "LICENSE", "NOTICE",
        "LICENSE-dxcompiler.txt", "LICENSE-dxil.txt", "models/graph.json", "models/flyhighfg.json",
        "models/flyhighfg.bin", "models/models.json", "models/WEIGHTS_LICENSE.md"
    };

    internal static void Install(byte[] bytes) {
        using (var sha = SHA256.Create()) {
            if (BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-", "") != Expected)
                throw new InvalidDataException("Unexpected FlyHigh SHA-256. Nothing was installed.");
        }
        string temp = Path.Combine(App, "staging-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temp);
        try {
            Directory.CreateDirectory(Path.Combine(temp, "models"));
            using (var zip = new ZipArchive(new MemoryStream(bytes), ZipArchiveMode.Read)) {
                foreach (string file in Files) {
                    var entry = zip.GetEntry(Package + "/" + file);
                    if (entry == null) throw new InvalidDataException("Missing " + file);
                    string dest = Path.Combine(temp, file.StartsWith("lib/") ? file.Substring(4) : file);
                    using (var input = entry.Open())
                    using (var output = File.Open(dest, FileMode.CreateNew)) input.CopyTo(output);
                }
            }
            Directory.Move(temp, Target);
        } finally {
            if (Directory.Exists(temp)) Directory.Delete(temp, true);
        }
    }

    static void Setup() {
        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        using (var client = new WebClient())
        using (var dialog = new Form()) {
            client.Headers[HttpRequestHeader.UserAgent] = "KHAS-Browser-Preview/0.1.1";
            dialog.Text = "Downloading FlyHigh 0.21.0 (28 MiB)";
            dialog.Width = 440;
            dialog.Height = 90;
            dialog.StartPosition = FormStartPosition.CenterScreen;
            dialog.MaximizeBox = false;
            var progress = new ProgressBar { Dock = DockStyle.Fill };
            dialog.Controls.Add(progress);
            Exception error = null;
            dialog.Shown += delegate { client.DownloadDataAsync(new Uri(Url)); };
            dialog.FormClosing += delegate { if (client.IsBusy) client.CancelAsync(); };
            client.DownloadDataCompleted += delegate(object sender, DownloadDataCompletedEventArgs e) {
                if (dialog.IsDisposed || e.Cancelled) return;
                try {
                    if (e.Error != null) throw e.Error;
                    Install(e.Result);
                } catch (Exception ex) { error = ex; }
                dialog.Close();
            };
            client.DownloadProgressChanged += delegate(object sender, DownloadProgressChangedEventArgs e) {
                if (!dialog.IsDisposed) progress.Value = Math.Max(0, Math.Min(e.ProgressPercentage, 100));
            };
            dialog.ShowDialog();
            if (error != null) throw error;
        }
    }

    [STAThread]
    public static int Main(string[] args) {
        try {
            Application.EnableVisualStyles();
            string exe = Path.Combine(App, "brave.exe");
            if (!File.Exists(exe)) throw new IOException("Extract the entire ZIP before launching KHAS Browser.");
            foreach (string dll in new[]{"vcruntime140.dll","vcruntime140_1.dll"}) {
                if (!File.Exists(Path.Combine(Environment.SystemDirectory, dll))) {
                    if (MessageBox.Show("Microsoft Visual C++ x64 Runtime is required. Open the official Microsoft download page?", Title, MessageBoxButtons.YesNo) == DialogResult.Yes)
                        Process.Start("https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist");
                    return 2;
                }
            }
            Directory.CreateDirectory(Home);
            string skip = Path.Combine(Home, "browser-only");
            if (!Directory.Exists(Target) && (!File.Exists(skip) || Array.IndexOf(args,"--engine") >= 0)
                && Array.IndexOf(args,"--browser-only") < 0) {
                var answer = MessageBox.Show(
                    "Enable optional GPU frame generation?\n\nYes downloads FlyHigh 0.21.0 from GitHub (28 MiB). The pretrained weights are for noncommercial use under CC BY-NC 4.0. See Licenses\\WEIGHTS_LICENSE.md. Commercial use requires separate permission.\n\nNo opens the browser without downloading. Use Enable Engine.cmd later.",
                    Title, MessageBoxButtons.YesNo, MessageBoxIcon.Information, MessageBoxDefaultButton.Button2);
                if (answer == DialogResult.Yes) {
                    try { Setup(); }
                    catch (Exception e) { MessageBox.Show("Browser-only mode. " + e.Message, Title); }
                } else File.WriteAllText(skip,"");
            }
            string profile = Path.Combine(Home, "User Data");
            string page = new Uri(Path.Combine(Root, "Welcome.html")).AbsoluteUri;
            var start = new ProcessStartInfo(exe, "--user-data-dir=\"" + profile + "\" --no-first-run --no-default-browser-check \"" + page + "\"");
            start.WorkingDirectory = App;
            start.UseShellExecute = false;
            Process.Start(start);
            return 0;
        } catch (Exception e) { MessageBox.Show(e.Message, Title); return 1; }
    }
}
