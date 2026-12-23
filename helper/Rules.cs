using System;
using System.Collections.Generic;

namespace Golem
{
    // Limits that hold no matter what the rest of Golem asks for.
    internal static class Rules
    {
        // Command lines, system tools, password managers and sign-in prompts are never controlled.
        private static readonly HashSet<string> Blocked = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
            "cmd", "powershell", "powershell_ise", "pwsh", "WindowsTerminal", "wt", "OpenConsole", "conhost", "bash", "wsl", "mintty", "alacritty", "putty",
            "regedit", "mmc", "taskmgr", "msconfig", "perfmon", "resmon", "services", "gpedit", "secpol", "cscript", "wscript", "mshta", "rundll32", "msiexec",
            "SecHealthUI", "SecurityHealthSystray", "SecurityHealthHost", "consent", "CredentialUIBroker", "LogonUI", "LockApp", "CredentialEnrollmentManager",
            "1Password", "Bitwarden", "KeePass", "KeePassXC", "LastPass", "Dashlane", "Keeper", "keeperpasswordmanager", "NordPass", "ProtonPass", "Enpass", "RoboForm",
            "GolemControl", "golem-desktop", "Golem" };
        public static HashSet<string> Extra = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        public static int GolemPid;

        public static bool IsGolem(IntPtr h) { int pid = Native.Pid(h); return pid != 0 && pid == GolemPid; }
        public static string WhyBlocked(IntPtr h)
        {
            if (h == IntPtr.Zero) return "There is no window there.";
            if (IsGolem(h)) return "Golem does not control its own window.";
            string app = Native.App(h);
            if (app.Length == 0) return "Windows does not let Golem see that window.";
            return IsBlocked(app) ? "Golem does not control " + app + "." : null;
        }
        public static bool IsBlocked(string app) { return Blocked.Contains(app) || Extra.Contains(app); }
    }
}
