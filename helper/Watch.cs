using System;
using System.Runtime.InteropServices;
using System.Threading;

namespace Golem
{
    // Notices when a person moves the mouse or presses a key, so Golem can let go at once. Which key it was is never
    // read, kept or passed on. Only runs while a computer session is active.
    internal sealed class Watch
    {
        private readonly Action<string, bool> report; private Native.HookProc mouse, keys; private IntPtr h1, h2; private Native.POINT last; private int moved; private DateTime said = DateTime.MinValue, moveStart = DateTime.MinValue;
        public volatile bool On;
        public Watch(Action<string, bool> report) { this.report = report; }
        public void Start()
        {
            var t = new Thread(() =>
            {
                IntPtr mod = Native.GetModuleHandle(null); mouse = OnMouse; keys = OnKey; h1 = Native.SetWindowsHookEx(14, mouse, mod, 0); h2 = Native.SetWindowsHookEx(13, keys, mod, 0);
                Native.MSG m; while (Native.GetMessage(out m, IntPtr.Zero, 0, 0) > 0) { }
            }) { IsBackground = true };
            t.SetApartmentState(ApartmentState.STA); t.Start();
        }
        private void Say(string kind)
        {
            if ((DateTime.UtcNow - said).TotalMilliseconds < 400) return; said = DateTime.UtcNow;
            ThreadPool.QueueUserWorkItem(_ => { Native.POINT p; Native.GetCursorPos(out p); bool golem = kind == "key" ? Rules.IsGolem(Native.GetForegroundWindow()) : Rules.IsGolem(Native.Root(Native.WindowFromPoint(p))); report(kind, golem); });
        }
        private IntPtr OnMouse(int code, IntPtr w, IntPtr l)
        {
            if (code >= 0 && On)
            {
                var d = (Native.MSLLHOOK)Marshal.PtrToStructure(l, typeof(Native.MSLLHOOK));
                if ((d.flags & 1) == 0)
                {
                    if ((int)w != 0x200) Say("mouse");
                    else
                    {
                        if ((DateTime.UtcNow - moveStart).TotalMilliseconds > 600) { moveStart = DateTime.UtcNow; moved = 0; last = d.pt; }
                        moved += Math.Abs(d.pt.X - last.X) + Math.Abs(d.pt.Y - last.Y); last = d.pt; if (moved > 40) { moved = 0; Say("mouse"); } // ignores a bumped desk
                    }
                }
            }
            return Native.CallNextHookEx(h1, code, w, l);
        }
        private IntPtr OnKey(int code, IntPtr w, IntPtr l)
        {
            if (code >= 0 && On) { var d = (Native.KBDLLHOOK)Marshal.PtrToStructure(l, typeof(Native.KBDLLHOOK)); if ((d.flags & 0x10) == 0) Say("key"); }
            return Native.CallNextHookEx(h2, code, w, l);
        }
    }
}
