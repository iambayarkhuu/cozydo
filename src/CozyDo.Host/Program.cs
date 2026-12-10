using CozyDo.Host.Desktop;

namespace CozyDo.Host;

internal static class Program
{
    [STAThread]
    private static void Main(string[] args)
    {
        bool smokeTest = args.Any(a => string.Equals(a, "--smoke-test", StringComparison.OrdinalIgnoreCase));

        using var singleInstanceMutex = new Mutex(
            initiallyOwned: true,
            name: @"Local\CozyDo.DesktopHost.v1",
            createdNew: out bool createdNew);

        if (!createdNew && !smokeTest)
        {
            MessageBox.Show(
                "CozyDo is already running on your desktop!\n\nPress Win+D to view your 3D Meadow, or check the CozyDo icon in your Windows System Tray (Win+Alt+D toggles Peek mode).",
                "CozyDo",
                MessageBoxButtons.OK,
                MessageBoxIcon.Information);
            return;
        }

        string? devServerUrl = null;
        for (int i = 0; i < args.Length; i++)
        {
            if (string.Equals(args[i], "--dev", StringComparison.OrdinalIgnoreCase))
            {
                devServerUrl = (i + 1 < args.Length && args[i + 1].StartsWith("http", StringComparison.OrdinalIgnoreCase))
                    ? args[i + 1]
                    : "http://localhost:5173";
            }
        }

        ApplicationConfiguration.Initialize();
        using var coordinator = new DesktopCoordinator(devServerUrl, smokeTest);
        Application.Run(coordinator);
    }
}
