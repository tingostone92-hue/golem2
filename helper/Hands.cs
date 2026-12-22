using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;

namespace Golem
{
    // Mouse and keyboard. Every call checks the window it would reach first.
    internal static class Hands
    {
        private const uint INJECT = 0x474F4C33; // marks Golem's own input
        public static volatile bool Halt;
        private static readonly Dictionary<string, ushort> Keys = new Dictionary<string, ushort>(StringComparer.OrdinalIgnoreCase) {
            { "enter", 0x0D }, { "tab", 0x09 }, { "esc", 0x1B }, { "escape", 0x1B }, { "space", 0x20 }, { "backspace", 0x08 }, { "delete", 0x2E }, { "insert", 0x2D }, { "home", 0x24 }, { "end", 0x23 }, { "pageup", 0x21 }, { "pagedown", 0x22 },
            { "left", 0x25 }, { "up", 0x26 }, { "right", 0x27 }, { "down", 0x28 }, { "f1", 0x70 }, { "f2", 0x71 }, { "f3", 0x72 }, { "f4", 0x73 }, { "f5", 0x74 }, { "f6", 0x75 }, { "f7", 0x76 }, { "f8", 0x77 }, { "f9", 0x78 }, { "f10", 0x79 }, { "f11", 0x7A }, { "f12", 0x7B },
            { "plus", 0xBB }, { "minus", 0xBD }, { "comma", 0xBC }, { "period", 0xBE }, { "slash", 0xBF } };
        private static readonly Dictionary<string, ushort> Mods = new Dictionary<string, ushort>(StringComparer.OrdinalIgnoreCase) { { "ctrl", 0x11 }, { "shift", 0x10 }, { "alt", 0x12 } };

        private static void Check() { if (Halt) throw new Exception("Stopped."); }
        private static void Allowed(IntPtr h) { string why = Rules.WhyBlocked(h); if (why != null) throw new Exception(why); }
        private static void AllowedAt(int x, int y)
        {
            if (!Screens.All().Any(s => s.Area.Contains(x, y))) throw new Exception("That point is outside the screen.");
            Allowed(Native.Root(Native.WindowFromPoint(new Native.POINT { X = x, Y = y })));
        }
        private static void Send(params Native.INPUT[] list) { if (Native.SendInput((uint)list.Length, list, Marshal.SizeOf(typeof(Native.INPUT))) != list.Length) throw new Exception("Windows did not accept the input. The app may be running as administrator."); }
        private static Native.INPUT Mouse(uint flags, uint data = 0) { return new Native.INPUT { type = 0, u = new Native.UNION { mi = new Native.MOUSEINPUT { dwFlags = flags, mouseData = data, extra = (IntPtr)INJECT } } }; }
        private static Native.INPUT Key(ushort vk, ushort scan, uint flags) { return new Native.INPUT { type = 1, u = new Native.UNION { ki = new Native.KEYBDINPUT { wVk = vk, wScan = scan, dwFlags = flags, extra = (IntPtr)INJECT } } }; }

        public static void MoveTo(int x, int y, int ms)
        {
            Native.POINT from; Native.GetCursorPos(out from); int steps = Math.Max(1, ms / 12);
            for (int i = 1; i <= steps; i++) { Check(); double t = (double)i / steps, k = t * t * (3 - 2 * t); Native.SetCursorPos((int)(from.X + (x - from.X) * k), (int)(from.Y + (y - from.Y) * k)); if (i < steps) Thread.Sleep(12); }
        }
        public static void Click(int x, int y, string button, int times, int ms)
        {
            AllowedAt(x, y); MoveTo(x, y, ms); Check(); AllowedAt(x, y); // the screen may have changed while moving
            uint down = button == "right" ? 0x08u : 0x02u, up = button == "right" ? 0x10u : 0x04u;
            for (int i = 0; i < times; i++) { Send(Mouse(down), Mouse(up)); if (i + 1 < times) Thread.Sleep(70); }
        }
        public static void Drag(int x, int y, int tx, int ty, int ms)
        {
            AllowedAt(x, y); AllowedAt(tx, ty); MoveTo(x, y, ms); Send(Mouse(0x02));
            try { Thread.Sleep(80); MoveTo(tx, ty, Math.Max(ms, 250)); Thread.Sleep(80); } finally { Send(Mouse(0x04)); }
        }
        public static void Scroll(int x, int y, int amount) { AllowedAt(x, y); Native.SetCursorPos(x, y); for (int i = 0; i < Math.Abs(amount); i++) { Check(); Send(Mouse(0x0800, unchecked((uint)(amount > 0 ? -120 : 120)))); Thread.Sleep(25); } }

        public static void Type(string text, int msPerKey)
        {
            Allowed(Native.GetForegroundWindow());
            if (Tree.FocusIsPassword()) throw new Exception("password_field");
            int n = 0;
            foreach (char c in text)
            {
                Check(); if (n++ % 20 == 0) { Allowed(Native.GetForegroundWindow()); if (Tree.FocusIsPassword()) throw new Exception("password_field"); }
                if (c == '\r') continue;
                if (c == '\n') Send(Key(0x0D, 0, 0), Key(0x0D, 0, 2)); else if (c == '\t') Send(Key(0x09, 0, 0), Key(0x09, 0, 2)); else Send(Key(0, c, 4), Key(0, c, 6));
                Thread.Sleep(msPerKey);
            }
        }
        public static void Press(string combo)
        {
            Allowed(Native.GetForegroundWindow());
            var parts = combo.Split('+').Select(p => p.Trim()).Where(p => p.Length > 0).ToList(); if (parts.Count == 0 || parts.Count > 4) throw new Exception("Unknown keys.");
            var mods = new List<ushort>(); ushort m, vk; string last = parts[parts.Count - 1];
            foreach (string p in parts.Take(parts.Count - 1)) { if (!Mods.TryGetValue(p, out m)) throw new Exception("Golem cannot press " + p + "."); mods.Add(m); } // no Windows key on purpose
            if (!Keys.TryGetValue(last, out vk)) { if (last.Length != 1 || !char.IsLetterOrDigit(last[0]) || last[0] > 'z') throw new Exception("Golem cannot press " + last + "."); vk = char.ToUpperInvariant(last[0]); }
            var list = mods.Select(k => Key(k, 0, 0)).ToList(); list.Add(Key(vk, 0, Ext(vk))); list.Add(Key(vk, 0, 2 | Ext(vk))); list.AddRange(mods.AsEnumerable().Reverse().Select(k => Key(k, 0, 2)));
            Check(); Send(list.ToArray());
        }
        private static uint Ext(ushort vk) { return vk >= 0x21 && vk <= 0x2E ? 1u : 0u; }
        public static void Release() { foreach (ushort k in Mods.Values) Native.SendInput(1, new[] { Key(k, 0, 2) }, Marshal.SizeOf(typeof(Native.INPUT))); }
    }
}
