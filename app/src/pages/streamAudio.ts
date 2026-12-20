const captureProcessor = `
class WordIsekaiPcm extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Int16Array(1280);
    this.position = 0;
    this.energy = 0;
  }
  process(inputs) {
    const values = inputs[0]?.[0];
    if (!values) return true;
    for (const value of values) {
      this.energy += value * value;
      this.frame[this.position++] = Math.round(Math.max(-1, Math.min(1, value)) * 32767);
      if (this.position === this.frame.length) {
        this.port.postMessage({ pcm: this.frame, rms: Math.sqrt(this.energy / this.frame.length) }, [this.frame.buffer]);
        this.frame = new Int16Array(1280);
        this.position = 0;
        this.energy = 0;
      }
    }
    return true;
  }
}
registerProcessor('word-isekai-pcm', WordIsekaiPcm);`;

export interface PcmFrame { pcm: Int16Array; rms: number }

export async function capturePcm(onFrame: (frame: PcmFrame) => void, cancelled: () => boolean) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('当前窗口无法使用麦克风。');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
  const stopTracks = () => stream.getTracks().forEach(track => track.stop());
  if (cancelled()) { stopTracks(); return undefined; }
  let context: AudioContext | undefined;
  try {
    context = new AudioContext({ sampleRate: 16000 });
    const url = URL.createObjectURL(new Blob([captureProcessor], { type: 'application/javascript' }));
    try { await context.audioWorklet.addModule(url); }
    finally { URL.revokeObjectURL(url); }
    const source = context.createMediaStreamSource(stream);
    const processor = new AudioWorkletNode(context, 'word-isekai-pcm');
    const silent = context.createGain();
    silent.gain.value = 0;
    processor.port.onmessage = ({ data }: MessageEvent<PcmFrame>) => onFrame(data);
    source.connect(processor).connect(silent).connect(context.destination);
    await context.resume();
    const audio = context;
    return {
      mute(value: boolean) { stream.getAudioTracks().forEach(track => { track.enabled = !value; }); },
      stop() {
        processor.port.onmessage = null;
        source.disconnect();
        processor.disconnect();
        stopTracks();
        void audio.close().catch(() => {});
      },
    };
  } catch (error) {
    stopTracks();
    void context?.close().catch(() => {});
    throw error;
  }
}

export function encodePcm(frames: Int16Array[]) {
  const bytes = new Uint8Array(frames.reduce((total, frame) => total + frame.byteLength, 0));
  let offset = 0;
  for (const frame of frames) {
    bytes.set(new Uint8Array(frame.buffer, frame.byteOffset, frame.byteLength), offset);
    offset += frame.byteLength;
  }
  const chunks: string[] = [];
  for (let index = 0; index < bytes.length; index += 8192) chunks.push(String.fromCharCode(...bytes.subarray(index, index + 8192)));
  return btoa(chunks.join(''));
}

export class PcmPlayback {
  private context = new AudioContext();
  private nodes = new Set<AudioBufferSourceNode>();
  private nextTime = 0;

  resume() { return this.context.resume(); }
  get pending() { return this.nodes.size > 0; }

  enqueue(pcm: string, sampleRate: number, ended: () => void) {
    const raw = atob(pcm);
    if (raw.length < 2 || raw.length % 2) return;
    const buffer = this.context.createBuffer(1, raw.length / 2, sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = ((raw.charCodeAt(i * 2) | raw.charCodeAt(i * 2 + 1) << 8) << 16 >> 16) / 32768;
    const node = this.context.createBufferSource();
    node.buffer = buffer;
    node.connect(this.context.destination);
    this.nodes.add(node);
    node.onended = () => {
      this.nodes.delete(node);
      node.disconnect();
      if (!this.nodes.size) ended();
    };
    const start = Math.max(this.nextTime, this.context.currentTime + (this.nodes.size === 1 ? 0.04 : 0));
    node.start(start);
    this.nextTime = start + buffer.duration;
  }

  clear() {
    for (const node of this.nodes) { node.onended = null; node.stop(); node.disconnect(); }
    this.nodes.clear();
    this.nextTime = 0;
  }

  close() {
    this.clear();
    void this.context.close().catch(() => {});
  }
}
