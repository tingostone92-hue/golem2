using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

namespace Golem
{
    internal sealed class Screen { public string Id; public Rectangle Area; public bool Primary; }
    internal static class Screens
    {
        public static List<Screen> All()
        {
            var list = new List<Screen>();
            Native.EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, (m, dc, r, d) =>
            {
                var i = new Native.MONITORINFOEX(); i.cbSize = Marshal.SizeOf(typeof(Native.MONITORINFOEX));
                if (Native.GetMonitorInfo(m, ref i)) list.Add(new Screen { Id = i.szDevice.Replace("\\\\.\\", ""), Primary = (i.dwFlags & 1) != 0, Area = Rectangle.FromLTRB(i.rcMonitor.Left, i.rcMonitor.Top, i.rcMonitor.Right, i.rcMonitor.Bottom) });
                return true;
            }, IntPtr.Zero);
            return list;
        }
        public static Screen Find(string id)
        {
            var all = All(); if (all.Count == 0) throw new Exception("No display found.");
            return all.Find(s => s.Id == id) ?? all.Find(s => s.Primary) ?? all[0];
        }
        // The picture is only returned to Golem, never written to disk. Windows Golem may not look at are painted over.
        public static string Capture(Screen s, int maxWidth, out double scale)
        {
            using (var full = new Bitmap(s.Area.Width, s.Area.Height, PixelFormat.Format24bppRgb))
            {
                using (var g = Graphics.FromImage(full))
                {
                    g.CopyFromScreen(s.Area.Location, Point.Empty, s.Area.Size);
                    using (var font = new Font("Segoe UI", 14))
                    {
                        var above = new Region(new Rectangle(0, 0, 0, 0)); above.MakeEmpty();
                        foreach (IntPtr h in Native.Windows()) // front to back
                        {
                            Native.RECT r; if (Rules.IsGolem(h) || Native.IsIconic(h) || !Native.GetWindowRect(h, out r)) continue;
                            var box = Rectangle.FromLTRB(r.Left, r.Top, r.Right, r.Bottom); box.Offset(-s.Area.X, -s.Area.Y);
                            if (Rules.IsBlocked(Native.App(h)))
                                using (var part = new Region(box)) { part.Exclude(above); g.FillRegion(Brushes.Black, part); g.SetClip(part, CombineMode.Replace); g.DrawString("Hidden from Golem", font, Brushes.Gray, box.X + 20, box.Y + 20); g.ResetClip(); }
                            above.Union(box);
                        }
                        above.Dispose();
                    }
                }
                scale = Math.Min(1.0, (double)maxWidth / s.Area.Width);
                using (var small = new Bitmap((int)Math.Round(s.Area.Width * scale), (int)Math.Round(s.Area.Height * scale), PixelFormat.Format24bppRgb))
                {
                    using (var g = Graphics.FromImage(small)) { g.InterpolationMode = InterpolationMode.HighQualityBilinear; g.DrawImage(full, 0, 0, small.Width, small.Height); }
                    var codec = Array.Find(ImageCodecInfo.GetImageEncoders(), c => c.MimeType == "image/jpeg");
                    using (var ms = new MemoryStream()) using (var p = new EncoderParameters(1)) { p.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 72L); small.Save(ms, codec, p); return Convert.ToBase64String(ms.ToArray()); }
                }
            }
        }
    }
}
