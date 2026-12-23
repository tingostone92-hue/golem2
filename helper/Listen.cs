using System;
using System.Globalization;
using System.Linq;
using System.Speech.Recognition;

namespace Golem
{
    // Windows' own offline speech recognition. Sound never leaves the PC and is never saved.
    internal sealed class Listen : IDisposable
    {
        private SpeechRecognitionEngine engine; private readonly Action<string, string> report; private readonly object gate = new object();
        public Listen(Action<string, string> report) { this.report = report; }
        private static RecognizerInfo Pick() { return SpeechRecognitionEngine.InstalledRecognizers().OrderBy(r => r.Culture.Name == CultureInfo.CurrentCulture.Name ? 0 : 1).FirstOrDefault(r => r.Culture.TwoLetterISOLanguageName == "en"); }
        public static bool Available() { try { return Pick() != null; } catch (Exception) { return false; } }
        public void Start(string mode)
        {
            lock (gate)
            {
                Stop(); var info = Pick(); if (info == null) throw new Exception("Windows has no English speech recognition installed.");
                var e = new SpeechRecognitionEngine(info); bool wake = mode == "wake";
                try
                {
                    if (wake) { var c = new Choices("hey golem", "okay golem"); var b = new GrammarBuilder(c) { Culture = info.Culture }; e.LoadGrammar(new Grammar(b)); }
                    else { e.LoadGrammar(new DictationGrammar()); e.EndSilenceTimeout = TimeSpan.FromMilliseconds(700); e.SpeechHypothesized += (s, a) => report("partial", a.Result.Text); }
                    e.SpeechRecognized += (s, a) => { if (wake ? a.Result.Confidence > 0.75f : a.Result.Confidence > 0.12f) report(wake ? "wake" : "heard", a.Result.Text); };
                    e.AudioLevelUpdated += (s, a) => { if (!wake) report("level", a.AudioLevel.ToString(CultureInfo.InvariantCulture)); };
                    try { e.SetInputToDefaultAudioDevice(); } catch (Exception) { throw new Exception("Golem cannot reach a microphone. Check Windows Settings, Privacy, Microphone."); }
                    e.RecognizeAsync(RecognizeMode.Multiple); engine = e;
                }
                catch (Exception) { e.Dispose(); throw; }
            }
        }
        public void Stop() { lock (gate) { if (engine == null) return; var e = engine; engine = null; try { e.RecognizeAsyncCancel(); } catch (Exception) { /* already stopped */ } e.Dispose(); } }
        public void Dispose() { Stop(); }
    }
}
