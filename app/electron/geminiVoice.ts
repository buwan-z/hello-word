import WebSocket from 'ws';
import { session } from 'electron';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { endpointCredentials, type EndpointConfig } from './voiceSettings';
import type { StreamVoiceDriver, StreamVoiceMessage } from './voiceTypes';

interface GeminiTranscript { text?: string; finished?: boolean }
interface GeminiMessage {
  setupComplete?: object;
  error?: { code?: number; message?: string; status?: string };
  serverContent?: {
    inputTranscription?: GeminiTranscript;
    outputTranscription?: GeminiTranscript;
    interrupted?: boolean;
    turnComplete?: boolean;
    modelTurn?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] };
  };
}

function liveAddress(baseUrl: string, key: string) {
  const url = new URL(baseUrl);
  url.protocol = 'wss:';
  if (!url.pathname.endsWith('.BidiGenerateContent')) {
    const match = url.pathname.match(/\/(v\d+(?:beta|alpha)?)\/?$/);
    const prefix = match?.index === undefined ? url.pathname.replace(/\/$/, '') : url.pathname.slice(0, match.index);
    url.pathname = `${prefix}/ws/google.ai.generativelanguage.${match?.[1] ?? 'v1beta'}.GenerativeService.BidiGenerateContent`;
  }
  url.searchParams.set('key', key);
  return url;
}

function proxyFromRules(rules: string) {
  for (const rule of rules.split(';').map(value => value.trim())) {
    if (/^DIRECT$/i.test(rule)) return null;
    const match = rule.match(/^(PROXY|HTTPS) (\S+)$/i);
    if (match) return (match[1].toUpperCase() === 'HTTPS' ? 'https://' : 'http://') + match[2];
  }
  return undefined;
}

function proxyFromEnvironment() {
  for (const name of ['HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy', 'HTTP_PROXY', 'http_proxy']) {
    const value = process.env[name]?.trim();
    if (!value) continue;
    try {
      const address = new URL(value);
      if ((address.protocol === 'http:' || address.protocol === 'https:') && address.host) return address.origin;
    } catch { /* Ignore malformed environment variables. */ }
  }
  return undefined;
}

function errorDetail(error: NodeJS.ErrnoException) {
  return error.code || error.message || '未知网络错误';
}

export function geminiVoice(config: EndpointConfig, instructions: string, emit: (message: StreamVoiceMessage) => void): StreamVoiceDriver {
  let socket: WebSocket | undefined;
  let ready = false;
  let stopped = false;
  let shuttingDown: (() => void) | undefined;

  function send(payload: object) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
  }

  return {
    async start() {
      const url = liveAddress(config.baseUrl, endpointCredentials(config));
      let proxyRules = '';
      try {
        proxyRules = await session.defaultSession.resolveProxy('https://' + url.host + url.pathname);
      } catch { /* Fall back to the process proxy settings below. */ }
      if (stopped) throw new Error('通话已结束。');
      const systemProxy = proxyFromRules(proxyRules);
      const proxyAddress = systemProxy === undefined && !proxyRules.trim() ? proxyFromEnvironment() : systemProxy;
      const agent = proxyAddress ? new HttpsProxyAgent(proxyAddress) : undefined;
      const ws = new WebSocket(url, { agent, handshakeTimeout: 15000, maxPayload: 2 * 1024 * 1024 });
      socket = ws;
      return new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => fail('Gemini Live 初始化超时，请检查网络和模型。'), 18000);
        function fail(message: string) {
          clearTimeout(timer);
          if (stopped) { reject(new Error('通话已结束。')); return; }
          stopped = true;
          ws.terminate();
          if (ready) emit({ type: 'error', message, fatal: true });
          else reject(new Error(message));
          shuttingDown?.();
        }
        ws.on('unexpected-response', (_request, response) => {
          response.resume();
          fail(`Gemini Live 无法建立连接（HTTP ${response.statusCode}），请检查 Key、地区、模型权限和网络代理。`);
        });
        ws.on('error', (error: NodeJS.ErrnoException) => fail(`Gemini Live 连接失败（${errorDetail(error)}），请检查网络、代理和 API 配置。`));
        ws.on('close', (code) => {
          clearTimeout(timer);
          shuttingDown?.();
          if (!stopped && ready) emit({ type: 'closed' });
          if (!ready) reject(new Error('Gemini Live 在初始化时断开（' + code + '），请检查模型和 Key。'));
        });
        ws.on('open', () => send({ setup: {
          model: `models/${config.model.replace(/^models\//, '')}`,
          systemInstruction: { parts: [{ text: instructions }] },
          generationConfig: { responseModalities: ['AUDIO'] },
          inputAudioTranscription: {}, outputAudioTranscription: {},
        } }));
        ws.on('message', (raw) => {
          if (stopped) return;
          let event: GeminiMessage;
          try { event = JSON.parse(raw.toString()); } catch { return; }
          if (event.error) {
            const detail = event.error.message?.slice(0, 300);
            fail(`Gemini Live 拒绝了请求${event.error.code ? `（${event.error.code}）` : ''}${detail ? `：${detail}` : ''}，请检查模型和配置。`);
            return;
          }
          if (event.setupComplete && !ready) {
            clearTimeout(timer);
            ready = true;
            resolve();
            send({ realtimeInput: { text: 'Start the scene now with one brief spoken greeting.' } });
          }
          const content = event.serverContent;
          if (!content) return;
          if (content.interrupted) emit({ type: 'interrupted' });
          for (const [role, transcript] of [['user', content.inputTranscription], ['assistant', content.outputTranscription]] as const) {
            if (transcript?.text || transcript?.finished) {
              emit({ type: 'transcript', role, text: transcript.text ?? '', delta: true, final: Boolean(transcript.finished) });
            }
          }
          for (const part of content.modelTurn?.parts ?? []) {
            const inline = part.inlineData;
            if (inline?.data && inline.mimeType?.startsWith('audio/pcm')) {
              const sampleRate = Number(inline.mimeType.match(/\brate=(\d+)/)?.[1] ?? 24000);
              if (sampleRate >= 8000 && sampleRate <= 48000) emit({ type: 'audio', pcm: inline.data, sampleRate });
            }
          }
          if (content.turnComplete) emit({ type: 'complete' });
        });
      });
    },
    audio(pcm) {
      if (ready && socket && socket.bufferedAmount < 256 * 1024) send({ realtimeInput: { audio: { data: pcm, mimeType: 'audio/pcm;rate=16000' } } });
    },
    interrupt() {},
    async finish() {
      send({ realtimeInput: { audioStreamEnd: true } });
      if (socket?.readyState !== WebSocket.OPEN) return;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 1200);
        shuttingDown = () => { clearTimeout(timer); resolve(); };
      });
    },
    close() {
      stopped = true;
      shuttingDown?.();
      if (socket?.readyState === WebSocket.CONNECTING) socket.terminate();
      else socket?.close();
    },
  };
}
