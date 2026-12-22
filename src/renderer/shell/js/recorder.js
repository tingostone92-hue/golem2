// Runs in the audio thread: passes on 16 kHz mono samples and how loud they are.
class Recorder extends AudioWorkletProcessor {
  constructor() { super(); this.at = 0; this.buf = []; }
  process([input]) {
    const x = input[0]; if (!x) return true; const step = sampleRate / 16000; let sum = 0;
    for (const v of x) sum += v * v;
    while (this.at < x.length) { const i = Math.floor(this.at), f = this.at - i; this.buf.push(x[i] * (1 - f) + (x[i + 1] ?? x[i]) * f); this.at += step; }
    this.at -= x.length; if (this.buf.length >= 800) { const out = Float32Array.from(this.buf.splice(0)); this.port.postMessage({ out, level: Math.sqrt(sum / x.length) }, [out.buffer]); } return true;
  }
}
registerProcessor('golem-recorder', Recorder);
