using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;

// Runs on the Windows .NET Framework before Node or Python is installed.
internal static class Setup {
    static int Main(string[] args) {
        bool quiet = args.Length == 1 && args[0] == "/quiet";
        if (args.Length != 0 && !quiet) {
            Console.Error.WriteLine("Usage: BusinessSuiteSetup.exe [/quiet]");
            return 2;
        }
        string stage = Path.Combine(Path.GetTempPath(), "Business-" + Guid.NewGuid().ToString("N"));
        int result = 1;
        try {
            Console.WriteLine("Business Suite | Windows setup for this account");
            Directory.CreateDirectory(stage);
            using (Stream data = Assembly.GetExecutingAssembly().GetManifestResourceStream("suite.zip"))
            using (SHA256 sha = SHA256.Create()) {
                if (BitConverter.ToString(sha.ComputeHash(data)).Replace("-", "") != "@SHA256@")
                    throw new InvalidDataException("Setup files are damaged. Download a new installer.");
                data.Position = 0;
                using (var zip = new ZipArchive(data, ZipArchiveMode.Read)) zip.ExtractToDirectory(stage);
            }
            var info = new ProcessStartInfo {
                FileName = Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe"),
                WorkingDirectory = stage, UseShellExecute = false,
                Arguments = "-NoLogo -NoProfile -ExecutionPolicy RemoteSigned -File \"" +
                            Path.Combine(stage, "Install-Suite.ps1") + "\""
            };
            using (Process p = Process.Start(info)) { p.WaitForExit(); result = p.ExitCode; }
        } catch (Exception ex) { Console.Error.WriteLine(ex.Message); }
        finally {
            try { if (Directory.Exists(stage)) Directory.Delete(stage, true); }
            catch (Exception ex) { Console.Error.WriteLine("Temporary file cleanup: " + ex.Message); }
        }
        if (result != 0) Console.Error.WriteLine("Setup incomplete. Correct the error above and run setup again.");
        if (!quiet && !Console.IsInputRedirected) {
            Console.WriteLine("Press Enter to close.");
            Console.ReadLine();
        }
        return result;
    }
}
