using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Windows.Automation;

namespace Golem
{
    // Reads the controls of a window through Windows UI Automation, the same way a screen reader does.
    internal sealed class Tree
    {
        private readonly Dictionary<string, AutomationElement> refs = new Dictionary<string, AutomationElement>();
        private int generation;
        private static readonly HashSet<string> Useful = new HashSet<string> { "Button", "Edit", "Hyperlink", "CheckBox", "RadioButton", "ComboBox", "ListItem", "MenuItem", "TabItem", "TreeItem", "Document", "Text", "DataItem", "SplitButton", "Slider", "Spinner", "Image", "Header", "HeaderItem" };

        private static CacheRequest Cache()
        {
            var c = new CacheRequest { AutomationElementMode = AutomationElementMode.Full, TreeScope = TreeScope.Element };
            foreach (var p in new[] { AutomationElement.NameProperty, AutomationElement.ControlTypeProperty, AutomationElement.BoundingRectangleProperty, AutomationElement.IsEnabledProperty, AutomationElement.IsOffscreenProperty, AutomationElement.IsPasswordProperty, AutomationElement.HasKeyboardFocusProperty, AutomationElement.AutomationIdProperty }) c.Add(p);
            return c;
        }
        private static string Role(ControlType t) { return t == null ? "" : t.ProgrammaticName.Replace("ControlType.", ""); }
        private static string Clip(string s, int n) { s = (s ?? "").Replace("\r", " ").Replace("\n", " ").Trim(); return s.Length > n ? s.Substring(0, n - 1) + "…" : s; }

        private static string Value(AutomationElement e, bool password)
        {
            if (password) return "(password hidden)";
            object p;
            try
            {
                if (e.TryGetCurrentPattern(ValuePattern.Pattern, out p)) return Clip(((ValuePattern)p).Current.Value, 300);
                if (e.TryGetCurrentPattern(TextPattern.Pattern, out p)) return Clip(((TextPattern)p).DocumentRange.GetText(600), 300);
                if (e.TryGetCurrentPattern(TogglePattern.Pattern, out p)) return ((TogglePattern)p).Current.ToggleState == ToggleState.On ? "on" : "off";
                if (e.TryGetCurrentPattern(SelectionItemPattern.Pattern, out p)) return ((SelectionItemPattern)p).Current.IsSelected ? "selected" : "";
            }
            catch (Exception) { /* the control went away or does not answer */ }
            return "";
        }

        public List<object> Read(IntPtr window, int limit, int budgetMs)
        {
            refs.Clear(); generation++;
            var found = new List<object>(); var clock = Stopwatch.StartNew(); var cache = Cache(); var walker = TreeWalker.ControlViewWalker; var queue = new Queue<AutomationElement>(); int texts = 0;
            try { using (cache.Activate()) queue.Enqueue(AutomationElement.FromHandle(window)); } catch (Exception) { return found; }
            while (queue.Count > 0 && found.Count < limit && clock.ElapsedMilliseconds < budgetMs)
            {
                AutomationElement e = queue.Dequeue();
                try
                {
                    var c = e.Cached; string role = Role(c.ControlType); var r = c.BoundingRectangle;
                    if (!c.IsOffscreen && !r.IsEmpty && r.Width >= 3 && r.Height >= 3 && Useful.Contains(role))
                    {
                        string name = Clip(c.Name, 140); bool plain = role == "Text" || role == "Image";
                        if (!(plain && (name.Length == 0 || texts > limit / 3)))
                        {
                            if (plain) texts++;
                            string id = "e" + generation + "_" + found.Count; refs[id] = e;
                            found.Add(new Dictionary<string, object> { { "ref", id }, { "role", role }, { "name", name }, { "value", plain ? "" : Value(e, c.IsPassword) }, { "x", (int)r.X }, { "y", (int)r.Y }, { "w", (int)r.Width }, { "h", (int)r.Height }, { "enabled", c.IsEnabled }, { "focused", c.HasKeyboardFocus }, { "password", c.IsPassword } });
                        }
                    }
                    for (var k = walker.GetFirstChild(e, cache); k != null && clock.ElapsedMilliseconds < budgetMs; k = walker.GetNextSibling(k, cache)) queue.Enqueue(k);
                }
                catch (ElementNotAvailableException) { /* closed while reading */ }
                catch (Exception) { /* some apps answer badly; skip that part */ }
            }
            return found;
        }
        public AutomationElement Get(string id) { AutomationElement e; if (id == null || !refs.TryGetValue(id, out e)) throw new Exception("That control is from an older view of the screen. Look again first."); return e; }

        // Presses a control without moving the mouse, when it supports that.
        public static bool Press(AutomationElement e)
        {
            object p;
            if (e.TryGetCurrentPattern(InvokePattern.Pattern, out p)) { ((InvokePattern)p).Invoke(); return true; }
            if (e.TryGetCurrentPattern(TogglePattern.Pattern, out p)) { ((TogglePattern)p).Toggle(); return true; }
            if (e.TryGetCurrentPattern(SelectionItemPattern.Pattern, out p)) { ((SelectionItemPattern)p).Select(); return true; }
            if (e.TryGetCurrentPattern(ExpandCollapsePattern.Pattern, out p)) { var x = (ExpandCollapsePattern)p; if (x.Current.ExpandCollapseState == ExpandCollapseState.Expanded) x.Collapse(); else x.Expand(); return true; }
            return false;
        }
        public static Dictionary<string, object> At(int x, int y)
        {
            try { var c = AutomationElement.FromPoint(new System.Windows.Point(x, y)).Current; return new Dictionary<string, object> { { "role", Role(c.ControlType) }, { "name", Clip(c.Name, 140) }, { "password", c.IsPassword } }; }
            catch (Exception) { return new Dictionary<string, object> { { "role", "" }, { "name", "" }, { "password", false } }; }
        }
        public static bool FocusIsPassword()
        {
            try { var e = AutomationElement.FocusedElement; return e != null && e.Current.IsPassword; } catch (Exception) { return false; }
        }
    }
}
