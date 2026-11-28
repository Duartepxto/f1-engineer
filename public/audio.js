export const voice = () => {
  const voices = window.speechSynthesis?.getVoices().filter((item) => item.localService) ?? [];
  return voices.find((item) => /^en[-_]gb$/i.test(item.lang)) ??
    voices.find((item) => /^en(?:[-_]|$)/i.test(item.lang));
};

export class Radio {
  enabled = false;
  piper = false;
  current = null;
  queue = [];

  ready() {
    return this.piper || Boolean(voice());
  }

  unlock() {
    if (this.piper) {
      this.context ??= new AudioContext();
      this.context.resume().catch(() => {});
    }
  }

  clear() {
    this.queue = [];
    this.current = null;
    this.request?.abort();
    const active = this.playing;
    this.playing = null;
    if (active) active.stop();
    this.transmission?.disconnect();
    this.transmission = null;
    window.speechSynthesis?.cancel();
  }

  say(text, priority = 1, ttl = 9000) {
    if (!this.enabled || !this.ready()) return;
    if (this.current && priority > this.current.priority) this.clear();
    this.queue.push({ text, priority, expires: performance.now() + ttl });
    this.queue.sort((a, b) => b.priority - a.priority);
    this.next();
  }

  next() {
    if (!this.enabled || this.current) return;
    const item = this.queue.shift();
    if (!item) return;
    if (performance.now() > item.expires) return this.next();
    this.current = item;
    const done = () => {
      if (this.current === item) {
        this.transmission?.disconnect();
        this.transmission = null;
        this.current = null;
        this.utterance = null;
        this.playing = null;
        this.next();
      }
    };
    if (this.piper && this.context) {
      this.playPiper(item, done).catch(() => {
        if (this.current === item) this.playWindows(item, done);
      });
    } else {
      this.playWindows(item, done);
    }
  }

  async playPiper(item, done) {
    const abort = new AbortController();
    const timeLeft = Math.max(1, Math.ceil(item.expires - performance.now()));
    this.request = abort;
    try {
      const response = await fetch('/api/speak', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: item.text }),
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(timeLeft)]),
      });
      if (!response.ok) throw new Error('Voz local indisponível.');
      const audio = await this.context.decodeAudioData(await response.arrayBuffer());
      if (this.current !== item || performance.now() > item.expires) return done();
      const context = this.context;
      const source = context.createBufferSource();
      source.buffer = audio;
      const transmission = context.createGain();
      transmission.gain.value = 0.78;
      this.transmission = transmission;
      transmission.connect(context.destination);
      const highpass = context.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 330;
      const lowpass = context.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 2850;
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -25;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.004;
      source.connect(highpass).connect(lowpass).connect(compressor).connect(transmission);
      const start = context.currentTime + 0.02;
      this.keyClick(transmission, start, 0.095, 1220);
      const end = start + 0.14 + audio.duration;
      const tail = this.keyClick(transmission, end, 0.075, 750);
      tail.onended = done;
      this.playing = source;
      source.start(start + 0.14);
    } finally {
      if (this.request === abort) this.request = null;
    }
  }

  keyClick(output, at, duration, frequency) {
    const context = this.context;
    const sound = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const samples = sound.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      const t = i / context.sampleRate;
      const envelope = Math.min(1, t / 0.003) * Math.exp(-t * 58);
      const carrier = Math.sin(2 * Math.PI * frequency * t) * (t < 0.034 ? 0.18 : 0);
      samples[i] = (carrier + (Math.random() * 2 - 1) * 0.31) * envelope;
    }
    const noise = context.createBufferSource();
    noise.buffer = sound;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1800;
    band.Q.value = 0.7;
    noise.connect(band).connect(output);
    noise.start(at);
    return noise;
  }

  playWindows(item, done) {
    const localVoice = voice();
    if (!localVoice || performance.now() > item.expires) return done();
    const utterance = new SpeechSynthesisUtterance(item.text);
    utterance.voice = localVoice;
    utterance.lang = localVoice.lang;
    utterance.rate = 1.04;
    this.utterance = utterance;
    utterance.onend = done;
    utterance.onerror = done;
    window.speechSynthesis.speak(utterance);
  }
}

function wav(chunks, rate) {
  const count = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const samples = new Float32Array(count);
  let offset = 0;
  for (const chunk of chunks) {
    samples.set(chunk, offset);
    offset += chunk.length;
  }
  const ratio = rate / 16000;
  const length = Math.min(15 * 16000, Math.floor(count / ratio));
  const output = new ArrayBuffer(44 + length * 2);
  const view = new DataView(output);
  function label(o, value) {
    Array.from(value).forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  }
  label(0, 'RIFF');
  view.setUint32(4, output.byteLength - 8, true);
  label(8, 'WAVE');
  label(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  label(36, 'data');
  view.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) {
    const a = Math.floor(i * ratio);
    const b = Math.max(a + 1, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = a; j < b; j++) sum += samples[j] ?? 0;
    const value = Math.max(-1, Math.min(1, sum / (b - a)));
    view.setInt16(44 + 2 * i, value < 0 ? value * 32768 : value * 32767, true);
  }
  return output;
}

export async function recorder() {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
  });
  const context = new AudioContext();
  try {
    await context.audioWorklet.addModule('/pcm.js');
    const source = context.createMediaStreamSource(stream);
    const worklet = new AudioWorkletNode(context, 'radio-pcm');
    const silent = context.createGain();
    silent.gain.value = 0;
    const chunks = [];
    worklet.port.onmessage = (event) => chunks.push(event.data);
    source.connect(worklet);
    worklet.connect(silent).connect(context.destination);
    await context.resume();
    return async () => {
      stream.getTracks().forEach((track) => track.stop());
      source.disconnect();
      worklet.disconnect();
      worklet.port.close();
      await context.close();
      return wav(chunks, context.sampleRate);
    };
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    await context.close();
    throw error;
  }
}
