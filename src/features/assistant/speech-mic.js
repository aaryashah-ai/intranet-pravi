// Runs in the browser's audio thread: turns the microphone's own rate into the 16 kHz the speech model needs, in pieces of 40 ms.
// From web/index.html of TinyASR (Apache 2.0), see THIRD_PARTY_LICENSES.md.
class Mic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.at = 0;
    this.lastRaw = 0;
    this.lastSmooth = 0;
    this.out = [];
  }

  process(inputs) {
    const input = inputs[0][0];
    if (!input) return true;
    const { ratio } = this;
    const count = input.length;
    const smooth = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const before = i > 0 ? input[i - 1] : this.lastRaw;
      const after = i + 1 < count ? input[i + 1] : input[i];
      smooth[i] = ratio >= 2 ? (before + input[i] + after) / 3 : input[i];
    }
    let at = this.at;
    while (at < count - 1) {
      const whole = Math.floor(at);
      const from = whole < 0 ? this.lastSmooth : smooth[whole];
      this.out.push(from + (smooth[whole + 1] - from) * (at - whole));
      at += ratio;
    }
    this.at = at - count;
    this.lastRaw = input[count - 1];
    this.lastSmooth = smooth[count - 1];
    if (this.out.length >= 640) {
      const samples = Float32Array.from(this.out);
      this.out = [];
      this.port.postMessage(samples, [samples.buffer]);
    }
    return true;
  }
}

registerProcessor("mic", Mic);
