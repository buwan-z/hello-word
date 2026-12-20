import { chatCompletionPath, postVoiceApi, responseText } from './voiceApi';
import type { EndpointConfig } from './voiceSettings';
import type { StreamVoiceDriver, StreamVoiceMessage, VoiceTurn } from './voiceTypes';

export function audioWav(pcmBase64: string) {
  const pcm = Buffer.from(pcmBase64, 'base64');
  const wav = Buffer.alloc(44 + pcm.length);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24);
  wav.writeUInt32LE(32000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(pcm.length, 40);
  pcm.copy(wav, 44);
  return new Blob([Uint8Array.from(wav)], { type: 'audio/wav' });
}

export function deepseekVoice(config: EndpointConfig, instructions: string, emit: (message: StreamVoiceMessage) => void): StreamVoiceDriver {
  const toolsPath = config.baseUrl.endsWith('/v1') ? '/tools' : '/v1/tools';
  const history: VoiceTurn[] = [];
  const transcribing = new Set<AbortController>();
  let transcriptionQueue = Promise.resolve();
  let reply: AbortController | undefined;
  let revision = 0;
  let ending = false;
  let closed = false;

  function interrupt() {
    revision += 1;
    reply?.abort();
    reply = undefined;
  }

  function report(error: unknown) {
    if (!closed) emit({ type: 'error', message: error instanceof Error ? error.message : 'DeepSeek 语音请求失败。' });
  }

  async function respond(extra: VoiceTurn[] = []) {
    const current = new AbortController();
    reply = current;
    try {
      const response = await postVoiceApi(config, chatCompletionPath(config), JSON.stringify({
        model: config.model, thinking: { type: 'disabled' }, max_tokens: 220,
        messages: [{ role: 'system', content: instructions }, ...history.slice(-30), ...extra],
      }), 25000, current.signal);
      const text = await responseText(response, 'chat');
      if (current.signal.aborted || closed) return;
      if (!text) throw new Error('DeepSeek 没有返回对话回复。');

      const speech = await postVoiceApi(config, `${toolsPath}/tts`, JSON.stringify({ text, voice_id: 'stella', format: 'pcm' }), 30000, current.signal);
      const reader = speech.body?.getReader();
      if (!reader) throw new Error('DeepSeek 没有返回语音。');
      if (current.signal.aborted || closed) { await reader.cancel(); return; }
      emit({ type: 'transcript', role: 'assistant', text, delta: false, final: true });
      let trailing = Buffer.alloc(0);
      try {
        while (!current.signal.aborted && !closed) {
          const { value, done } = await reader.read();
          if (done || current.signal.aborted || closed) break;
          if (!value?.length) continue;
          const bytes = Buffer.concat([trailing, Buffer.from(value)]);
          const end = bytes.length - bytes.length % 2;
          if (end) emit({ type: 'audio', pcm: bytes.subarray(0, end).toString('base64'), sampleRate: 24000 });
          trailing = bytes.subarray(end);
        }
      } finally { await reader.cancel().catch(() => {}); }
      if (!closed && !current.signal.aborted) {
        history.push({ role: 'assistant', text });
        emit({ type: 'complete' });
      }
    } catch (error) {
      if (!current.signal.aborted) report(error);
    } finally {
      if (reply === current) reply = undefined;
    }
  }

  function queueTranscription(pcm: string) {
    const acceptedRevision = revision;
    transcriptionQueue = transcriptionQueue.then(async () => {
      if (closed) return;
      const controller = new AbortController();
      transcribing.add(controller);
      try {
        const form = new FormData();
        form.set('file', audioWav(pcm), 'voice.wav');
        const response = await postVoiceApi(config, `${toolsPath}/asr`, form, 18000, controller.signal);
        const data = await response.json() as { text?: string };
        const text = data.text?.trim();
        if (!text || closed) return;
        history.push({ role: 'user', text });
        emit({ type: 'transcript', role: 'user', text, delta: false, final: true });
        if (!ending && acceptedRevision === revision) void respond();
      } catch (error) {
        if (!controller.signal.aborted) report(error);
      } finally { transcribing.delete(controller); }
    });
    return transcriptionQueue;
  }

  return {
    async start() { void respond([{ role: 'user', text: 'Start the scene now with one brief spoken greeting.' }]); },
    audio(pcm) { if (!ending) void queueTranscription(pcm); },
    interrupt,
    async finish(pcm) {
      ending = true;
      interrupt();
      if (pcm) void queueTranscription(pcm);
      await transcriptionQueue;
    },
    close() {
      closed = true;
      interrupt();
      transcribing.forEach(controller => controller.abort());
    },
  };
}
