using Microsoft.Win32;

namespace CozyDo.Host.Desktop;

internal static class AutoStartupService
{
    private const string RunKeyPath = @"Software\Microsoft\Windows\CurrentVersion\Run";
    private const string StartupApprovedRunKeyPath = @"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run";
    private const string ValueName = "CozyDo";

    public static string GetExecutablePath()
    {
        return Environment.ProcessPath ?? Path.Combine(AppContext.BaseDirectory, "CozyDo.exe");
    }

    public static bool IsEnabled()
    {
        try
        {
            using RegistryKey? runKey = Registry.CurrentUser.OpenSubKey(RunKeyPath, writable: false);
            string? value = runKey?.GetValue(ValueName) as string;
            if (string.IsNullOrWhiteSpace(value))
            {
                return false;
            }

            // Respect Windows 11 Task Manager / Settings -> Startup toggle stored in StartupApproved\Run
            using RegistryKey? approvedKey = Registry.CurrentUser.OpenSubKey(StartupApprovedRunKeyPath, writable: false);
            if (approvedKey?.GetValue(ValueName) is byte[] flags && flags.Length > 0)
            {
                // Even values (0x02, 0x00, 0x06) indicate enabled; odd values (0x03, 0x01, 0x07) indicate disabled by user
                if ((flags[0] & 0x01) != 0)
                {
                    return false;
                }
            }

            return true;
        }
        catch
        {
            return false;
        }
    }

    public static bool SetEnabled(bool enabled)
    {
        try
        {
            if (enabled)
            {
                string exePath = GetExecutablePath();
                using RegistryKey runKey = Registry.CurrentUser.CreateSubKey(RunKeyPath, writable: true);
                runKey.SetValue(ValueName, $"\"{exePath}\" --startup", RegistryValueKind.String);

                // Clear any prior "disabled in Task Manager" override so startup works immediately
                using RegistryKey? approvedKey = Registry.CurrentUser.OpenSubKey(StartupApprovedRunKeyPath, writable: true);
                if (approvedKey is not null)
                {
                    byte[] enabledBytes = [0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
                    approvedKey.SetValue(ValueName, enabledBytes, RegistryValueKind.Binary);
                }
            }
            else
            {
                using RegistryKey? runKey = Registry.CurrentUser.OpenSubKey(RunKeyPath, writable: true);
                runKey?.DeleteValue(ValueName, throwOnMissingValue: false);

                using RegistryKey? approvedKey = Registry.CurrentUser.OpenSubKey(StartupApprovedRunKeyPath, writable: true);
                approvedKey?.DeleteValue(ValueName, throwOnMissingValue: false);
            }

            return true;
        }
        catch
        {
            return false;
        }
    }
}
