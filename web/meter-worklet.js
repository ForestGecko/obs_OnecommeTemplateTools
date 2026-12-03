// 入力音声は出力へコピーしない。RMS値だけを操作画面へ送る。
class RMSMeter extends AudioWorkletProcessor {
  constructor() { super(); this.sum = 0; this.count = 0; }
  process(inputs, outputs) {
    const channel = inputs[0]?.[0];
    if (channel) {
      for (const sample of channel) this.sum += sample * sample;
      this.count += channel.length;
      if (this.count >= 2048) {
        this.port.postMessage(Math.sqrt(this.sum / this.count));
        this.sum = 0; this.count = 0;
      }
    }
    // ブラウザが用意するゼロ初期化済み出力を維持。
    return true;
  }
}
registerProcessor('rms-meter', RMSMeter);
