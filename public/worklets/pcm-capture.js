/*
 * Audio worklet of the voice recorder (src/services/voice-recorder.ts): hands the raw microphone samples to the
 * page in blocks of about 45 ms. A file of its own because the Content-Security-Policy only allows scripts
 * from this app's own address (no blob: or inline code).
 */
class PcmCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(2048);
    this.filled = 0;
    this.active = true;
    this.port.onmessage = (event) => {
      if (event.data === 'stop') {
        this.flush();
        this.active = false;
      }
    };
  }

  flush() {
    if (!this.filled) return;
    const out = this.block.slice(0, this.filled);
    this.filled = 0;
    this.port.postMessage(out, [out.buffer]);
  }

  process(inputs) {
    if (!this.active) return false;
    const channel = inputs[0] && inputs[0][0];
    if (channel) {
      for (let i = 0; i < channel.length; i++) {
        this.block[this.filled++] = channel[i];
        if (this.filled === this.block.length) this.flush();
      }
    }
    return true;
  }
}

registerProcessor('pcm-capture', PcmCapture);
