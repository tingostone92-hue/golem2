using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Automation;

namespace Golem
{
    // Golem's hands and eyes on Windows. Started by Golem, talks only over its own input and output, one JSON line per
    // message, and knows a fixed list of commands. There is no command that runs a program with arguments or a script.
    internal static class Program
    {
        private static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 64 * 1024 * 1024 };
        private static readonly object OutLock = new object(); private static StreamWriter output;
        private static readonly Tree tree = new Tree(); private static Watch watch; private static Listen listen; private static Dictionary<string, string> apps;

        private static void Write(object o) { string s; lock (Json) s = Json.Serialize(o); lock (OutLock) { output.WriteLine(s); output.Flush(); } }
        private static Dictionary<string, object> D(params object[] kv) { var d = new Dictionary<string, object>(); for (int i = 0; i < kv.Length; i += 2) d[(string)kv[i]] = kv[i + 1]; return d; }
        private static int Int(Dictionary<string, object> a, string k, int def, int min, int max) { object v; if (!a.TryGetValue(k, out v) || v == null) return def; int n = Convert.ToInt32(v); if (n < min || n > max) throw new Exception(k + " is out of range."); return n; }
        private static string Str(Dictionary<string, object> a, string k, int max) { object v; if (!a.TryGetValue(k, out v) || v == null) return ""; string s = v as string; if (s == null || s.Length > max) throw new Exception(k + " is not valid."); return s; }

        private static int Main()
        {
            output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)); var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
            watch = new Watch((kind, golem) => { if (!golem) Hands.Halt = true; Write(D("event", "input", "kind", kind, "golem", golem)); }); watch.Start();
            listen = new Listen((kind, text) => Write(D("event", "speech", "kind", kind, "text", text)));
            var work = new BlockingCollection<Dictionary<string, object>>();
            var hands = new Thread(() => { foreach (var m in work.GetConsumingEnumerable()) Handle(m); }) { IsBackground = true }; hands.SetApartmentState(ApartmentState.MTA); hands.Start();
            for (string line; (line = input.ReadLine()) != null;)
            {
                Dictionary<string, object> m; try { lock (Json) m = Json.Deserialize<Dictionary<string, object>>(line); } catch (Exception) { continue; }
                if (m == null) continue; object c; m.TryGetValue("cmd", out c);
                if ((c as string) == "halt") { Hands.Halt = true; Write(D("id", m.ContainsKey("id") ? m["id"] : 0, "ok", true)); } // does not wait for the action that is running
                else work.Add(m);
            }
            Hands.Halt = true; Hands.Release(); listen.Dispose(); return 0; // Golem closed, so the helper goes too
        }
        private static void Handle(Dictionary<string, object> m)
        {
            object id; m.TryGetValue("id", out id);
            try { object a; m.TryGetValue("args", out a); var r = Run(Str(m, "cmd", 40), a as Dictionary<string, object> ?? new Dictionary<string, object>()); Write(D("id", id, "ok", true, "value", r)); }
            catch (Exception e) { Write(D("id", id, "ok", false, "error", e.Message)); }
        }
        private static Dictionary<string, object> Win(IntPtr h)
        {
            Native.RECT r; Native.GetWindowRect(h, out r); string app = Native.App(h); bool hidden = Rules.IsBlocked(app);
            return D("id", h.ToInt64().ToString(), "app", app, "title", hidden ? "(hidden)" : Native.Title(h), "x", r.Left, "y", r.Top, "w", r.Right - r.Left, "h", r.Bottom - r.Top, "focused", h == Native.GetForegroundWindow(), "minimized", Native.IsIconic(h), "blocked", Rules.WhyBlocked(h) != null, "golem", Rules.IsGolem(h));
        }
        private static object Run(string cmd, Dictionary<string, object> a)
        {
            switch (cmd)
            {
                case "hello": Rules.GolemPid = Int(a, "pid", 0, 0, int.MaxValue); return D("version", "3.0.0", "speech", Listen.Available());
                case "block": { object v; a.TryGetValue("apps", out v); Rules.Extra = new HashSet<string>(((v as System.Collections.IEnumerable) ?? new object[0]).Cast<object>().Select(x => Convert.ToString(x)).Take(200), StringComparer.OrdinalIgnoreCase); return true; }
                case "screens": return Screens.All().Select(s => (object)D("id", s.Id, "x", s.Area.X, "y", s.Area.Y, "w", s.Area.Width, "h", s.Area.Height, "primary", s.Primary)).ToList();
                case "windows": return Native.Windows().Take(60).Select(h => (object)Win(h)).ToList();
                case "watch": { object v; a.TryGetValue("on", out v); watch.On = v is bool && (bool)v; if (watch.On) Hands.Halt = false; return true; }
                case "ready": Hands.Halt = false; return true;
                case "look": return Look(a);
                case "at": return Tree.At(Int(a, "x", 0, -100000, 100000), Int(a, "y", 0, -100000, 100000));
                case "click": Hands.Click(Int(a, "x", 0, -100000, 100000), Int(a, "y", 0, -100000, 100000), Str(a, "button", 10), Int(a, "times", 1, 1, 3), Int(a, "ms", 200, 0, 3000)); return true;
                case "press": return PressRef(a);
                case "drag": Hands.Drag(Int(a, "x", 0, -100000, 100000), Int(a, "y", 0, -100000, 100000), Int(a, "tx", 0, -100000, 100000), Int(a, "ty", 0, -100000, 100000), Int(a, "ms", 300, 0, 3000)); return true;
                case "scroll": Hands.Scroll(Int(a, "x", 0, -100000, 100000), Int(a, "y", 0, -100000, 100000), Int(a, "amount", 3, -30, 30)); return true;
                case "type": Hands.Type(Str(a, "text", 8000), Int(a, "ms", 6, 0, 100)); return true;
                case "keys": Hands.Press(Str(a, "keys", 40)); return true;
                case "focus": return Focus(Str(a, "window", 30));
                case "apps": return Apps().Keys.OrderBy(x => x, StringComparer.OrdinalIgnoreCase).Cast<object>().ToList();
                case "open_app": { string path, name = Str(a, "name", 200); if (!Apps().TryGetValue(name, out path)) throw new Exception("There is no app called " + name + " in the Start menu."); Process.Start(new ProcessStartInfo(path) { UseShellExecute = true }); return true; }
                case "open_url": { Uri u; if (!Uri.TryCreate(Str(a, "url", 2000), UriKind.Absolute, out u) || u.Scheme != "https" || u.UserInfo.Length > 0) throw new Exception("Only https pages can be opened."); Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true }); return true; }
                case "listen": listen.Start(Str(a, "mode", 10)); return true;
                case "listen_stop": listen.Stop(); return true;
                default: throw new Exception("Unknown command.");
            }
        }
        private static object Look(Dictionary<string, object> a)
        {
            var s = Screens.Find(Str(a, "screen", 60)); IntPtr front = Native.GetForegroundWindow(); double scale = 1; object img; a.TryGetValue("image", out img);
            string pic = img is bool && !(bool)img ? "" : Screens.Capture(s, Int(a, "maxWidth", 1280, 400, 2560), out scale);
            bool blocked = Rules.WhyBlocked(front) != null; Native.POINT p; Native.GetCursorPos(out p);
            return D("image", pic, "scale", scale, "screen", D("id", s.Id, "x", s.Area.X, "y", s.Area.Y, "w", s.Area.Width, "h", s.Area.Height), "front", front == IntPtr.Zero ? null : Win(front), "elements", blocked ? new List<object>() : tree.Read(front, Int(a, "limit", 160, 10, 400), 2500), "cursor", D("x", p.X, "y", p.Y));
        }
        private static object PressRef(Dictionary<string, object> a)
        {
            var e = tree.Get(Str(a, "ref", 40)); string why = Rules.WhyBlocked(Native.GetForegroundWindow()); if (why != null) throw new Exception(why);
            if (Hands.Halt) throw new Exception("Stopped."); var c = e.Current; if (!c.IsEnabled) throw new Exception("That control is greyed out.");
            object m; a.TryGetValue("mouse", out m); int ms = Int(a, "ms", 200, 0, 3000), times = Int(a, "times", 1, 1, 3); string button = Str(a, "button", 10); var r = c.BoundingRectangle;
            bool text = c.ControlType == ControlType.Edit || c.ControlType == ControlType.Document;
            if (!r.IsEmpty && r.Width > 0)
            {
                int x = (int)(r.X + Math.Min(r.Width / 2, 400)), y = (int)(r.Y + r.Height / 2);
                System.Windows.Point p; if (!text && e.TryGetClickablePoint(out p)) { x = (int)p.X; y = (int)p.Y; }
                try { Hands.Click(x, y, button, times, ms); return D("how", "mouse"); } catch (Exception) { if (Hands.Halt || times > 1 || button == "right") throw; }
            }
            if (text) { e.SetFocus(); return D("how", "focus"); }
            if (!Tree.Press(e)) throw new Exception("That control cannot be pressed."); return D("how", "control");
        }
        private static object Focus(string id)
        {
            long n; if (!long.TryParse(id, out n)) throw new Exception("Unknown window."); var h = new IntPtr(n); if (!Native.Windows().Contains(h)) throw new Exception("That window is gone.");
            string why = Rules.WhyBlocked(h); if (why != null) throw new Exception(why); if (Native.IsIconic(h)) Native.ShowWindow(h, 9);
            if (!Native.SetForegroundWindow(h)) { try { AutomationElement.FromHandle(h).SetFocus(); } catch (Exception) { /* checked below */ } }
            for (int i = 0; i < 20 && Native.GetForegroundWindow() != h; i++) Thread.Sleep(50); if (Native.GetForegroundWindow() != h) throw new Exception("Windows did not bring that window to the front."); return true;
        }
        // Start menu shortcuts only. System tools and command lines are left out.
        private static Dictionary<string, string> Apps()
        {
            if (apps != null) return apps; var found = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            string[] no = { "powershell", "command prompt", "terminal", "registry", "uninstall", "remove ", "wsl", "ubuntu", "git bash", "git cmd", "developer", "administrative", "windows tools", "computer management", "task manager", "services", "local security", "group policy", "event viewer", "disk", "system configuration", "bitwarden", "1password", "keepass", "lastpass", "dashlane", "nordpass", "proton pass", "golem", "run" };
            foreach (var root in new[] { Environment.SpecialFolder.CommonStartMenu, Environment.SpecialFolder.StartMenu })
                try { foreach (var f in Directory.EnumerateFiles(Environment.GetFolderPath(root), "*.lnk", SearchOption.AllDirectories)) { string n = Path.GetFileNameWithoutExtension(f), low = f.ToLowerInvariant(); if (!no.Any(x => x == "run" ? n.ToLowerInvariant() == "run" : low.Contains(x)) && !found.ContainsKey(n)) found[n] = f; } } catch (Exception) { /* some folders are not readable */ }
            foreach (var x in new[] { "notepad", "calc", "mspaint" }) { string p = Path.Combine(Environment.SystemDirectory, x + ".exe"), n = x == "calc" ? "Calculator" : x == "mspaint" ? "Paint" : "Notepad"; if (!found.ContainsKey(n) && File.Exists(p)) found[n] = p; }
            return apps = found;
        }
    }
}
