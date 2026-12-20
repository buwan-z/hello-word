import WebSocket from 'ws';
import { connectBuwanVoice } from './buwanVoice';
import { audioWav } from './deepseekVoice';
import { postVoiceApi } from './voiceApi';
import type { StreamVoiceDriver, StreamVoiceMessage } from './voiceTypes';

interface DuplexEvent {
  type: 'session.created' | 'session.closed' | 'response.output.delta' | 'response.done';
  kind?: 'text' | 'audio' | 'listen';
  audio?: string;
  text?: string;
  reason?: string;
}

function floatAudio(pcm: Buffer) {
  const samples = Buffer.alloc(pcm.length * 2);
  for (let i = 0; i < pcm.length; i += 2) samples.writeFloatLE(pcm.readInt16LE(i) / 32768, i * 2);
  return samples.toString('base64');
}

function intAudio(audio: string) {
  const data = Buffer.from(audio, 'base64');
  const samples = Buffer.alloc(Math.floor(data.length / 4) * 2);
  for (let i = 0; i < samples.length; i += 2) {
    const value = data.readFloatLE(i * 2);
    samples.writeInt16LE(Number.isFinite(value) ? Math.round(Math.max(-1, Math.min(1, value)) * 32767) : 0, i);
  }
  return samples.toString('base64');
}

export function minicpmVoice(instructions: string, emit: (message: StreamVoiceMessage) => void): StreamVoiceDriver {
  let socket: WebSocket | undefined;
  let closed = false;
  let ready = false;
  let pending = Buffer.alloc(0);
  let hearing = false;
  let hotFrames = 0;
  let silentFrames = 0;
  let preRoll: Buffer[] = [];
  let utterance: Buffer[] = [];
  let transcriptions = Promise.resolve();
  const transcriptionAbort = new AbortController();

  function submitUtterance() {
    const frames = utterance.slice(0, utterance.length - Math.max(0, silentFrames - 2));
    utterance = [];
    hearing = false;
    silentFrames = 0;
    hotFrames = 0;
    if (frames.length < 4) return;
    const wav = audioWav(Buffer.concat(frames).toString('base64'));
    transcriptions = transcriptions.then(async () => {
      if (closed) return;
      const form = new FormData();
      form.set('model', 'word-isekai-asr-small');
      form.set('language', 'en');
      form.set('file', wav, 'voice.wav');
      try {
        const response = await postVoiceApi({ purpose: 'voice', provider: 'buwan', model: 'word-isekai-asr-small', baseUrl: '', encryptedKey: '' },
          '/audio/transcriptions', form, 12000, transcriptionAbort.signal);
        const { text } = await response.json() as { text?: string };
        if (!closed && text?.trim()) emit({ type: 'transcript', role: 'user', text: text.trim(), final: true, delta: false });
      } catch {
        if (!closed) emit({ type: 'error', message: 'MiniCPM-o 的本地字幕服务暂时无法转写这句话。' });
      }
    });
  }

  return {
    async start() {
      await connectBuwanVoice();
      if (closed) throw new Error('通话已结束。');
      const ws = new WebSocket('ws://127.0.0.1:22442/backend', {
        handshakeTimeout: 8000, maxPayload: 4 * 1024 * 1024,
      });
      socket = ws;
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => fail('MiniCPM-o 初始化超时。'), 55000);
        function fail(message: string) {
          clearTimeout(timer);
          if (closed) { reject(new Error('通话已结束。')); return; }
          if (ready) emit({ type: 'error', message, fatal: true });
          else reject(new Error(message));
        }
        ws.on('open', () => ws.send(JSON.stringify({
          type: 'session.init', payload: {
            mode: 'full_duplex',
            use_tts: true,
            system_prompt: '<|audio_end|>' + instructions + '<|im_end|>\n',
            config: { force_listen_count: 0, listen_prob_scale: 0.55 },
          },
        })));
        ws.on('error', () => fail('MiniCPM-o 连不上，请检查学校 VPN 和服务器。'));
        ws.on('close', () => fail('MiniCPM-o 已断开，服务器可能正在重载模型或已有通话。'));
        ws.on('message', raw => {
          if (closed) return;
          let event: DuplexEvent;
          try { event = JSON.parse(raw.toString()); } catch { return; }
          if (event.type === 'session.closed') {
            fail('MiniCPM-o 未能完成语音请求，请重试。');
            return;
          }
          if (event.type === 'session.created' && !ready) {
            clearTimeout(timer);
            ready = true;
            resolve();
          }
          if (event.type === 'response.output.delta' && event.kind === 'text' && event.text && !hearing) {
            emit({ type: 'transcript', role: 'assistant', text: event.text, delta: true, final: false });
          }
          if (event.kind === 'audio' && event.audio && !hearing) emit({ type: 'audio', pcm: intAudio(event.audio), sampleRate: 24000 });
          if (event.type === 'response.done') emit({ type: 'complete' });
        });
      });
    },
    audio(encoded) {
      if (!ready || closed || socket?.readyState !== WebSocket.OPEN) return;
      const frame = Buffer.from(encoded, 'base64');
      if (frame.length < 2 || frame.length % 2) return;
      let energy = 0;
      for (let i = 0; i < frame.length; i += 2) energy += (frame.readInt16LE(i) / 32768) ** 2;
      const audible = Math.sqrt(energy / (frame.length / 2)) >= 0.018;
      if (hearing) {
        utterance.push(frame);
        silentFrames = audible ? 0 : silentFrames + 1;
        if (silentFrames >= 9 || utterance.length >= 310) submitUtterance();
      } else {
        preRoll.push(frame);
        if (preRoll.length > 4) preRoll.shift();
        hotFrames = audible ? hotFrames + 1 : 0;
        if (hotFrames >= 2) {
          hearing = true;
          utterance = preRoll.splice(0);
          emit({ type: 'interrupted' });
        }
      }
      pending = Buffer.concat([pending, frame]);
      while (pending.length >= 32000) {
        const chunk = pending.subarray(0, 32000);
        pending = pending.subarray(32000);
        if (socket.bufferedAmount < 256 * 1024) {
          socket.send(JSON.stringify({ type: 'input.append', input: { audio: floatAudio(chunk), force_listen: hearing } }));
        }
      }
    },
    interrupt() {},
    async finish() {
      submitUtterance();
      await transcriptions;
    },
    close() {
      closed = true;
      transcriptionAbort.abort();
      if (socket?.readyState === WebSocket.OPEN) {
        socket.close();
      } else if (socket?.readyState === WebSocket.CONNECTING) socket.terminate();
    },
  };
}
