import { useEffect, useRef, useState } from 'react';
import type { VoiceScenario, VoiceTurn } from '../../electron/voiceTypes';

type CallStatus = 'idle' | 'connecting' | 'connected' | 'ending';

interface Call {
  peer: RTCPeerConnection;
  channel: RTCDataChannel;
  stream?: MediaStream;
  remote?: MediaStream;
  id?: string;
  initialInstructions?: string;
  timer?: number;
  words: string[];
  turns: Map<string, VoiceTurn>;
  userSpeaking: boolean;
  pending: Set<string>;
  ending: boolean;
}

interface VoiceEvent {
  type: string;
  item_id?: string;
  transcript?: string;
  item?: { id?: string };
  error?: { code?: string; message?: string };
}

function closeCall(call: Call, player: HTMLAudioElement | null) {
  window.clearTimeout(call.timer);
  call.stream?.getTracks().forEach((track) => track.stop());
  call.channel.close();
  call.peer.close();
  if (player && player.srcObject === call.remote) player.srcObject = null;
  if (call.id) void window.wordIsekai.hangupVoiceCall(call.id).catch(() => {});
}

export function voiceError(error: unknown) {
  if (error instanceof DOMException && error.name === 'NotAllowedError') return '麦克风权限未开启，请在 Windows 设置中允许桌面应用访问麦克风。';
  if (error instanceof DOMException && error.name === 'NotFoundError') return '没有找到麦克风，请连接输入设备后重试。';
  return error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': Error: /, '') : '语音功能暂时不可用，请重试。';
}

export function useVoiceCall() {
  const active = useRef<Call | null>(null);
  const player = useRef<HTMLAudioElement>(null);
  const mounted = useRef(true);
  const [status, setStatus] = useState<CallStatus>('idle');
  const [turns, setTurns] = useState<VoiceTurn[]>([]);
  const [words, setWords] = useState<string[]>([]);
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState<'user' | 'assistant' | null>(null);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const call = active.current;
      active.current = null;
      if (call) closeCall(call, player.current);
    };
  }, []);

  function release(call: Call) {
    if (active.current !== call) return;
    active.current = null;
    closeCall(call, player.current);
    setStatus('idle');
    setSpeaking(null);
    setPlaybackBlocked(false);
  }

  async function play() {
    try {
      await player.current?.play();
      setPlaybackBlocked(false);
    } catch {
      if (active.current) setPlaybackBlocked(true);
    }
  }

  function receive(call: Call, raw: string) {
    let event: VoiceEvent;
    try { event = JSON.parse(raw); } catch { return; }
    const id = event.item_id;
    if (event.type === 'session.updated' && call.initialInstructions && !call.ending) {
      call.initialInstructions = undefined;
      window.clearTimeout(call.timer);
      setStatus('connected');
      call.channel.send(JSON.stringify({ type: 'conversation.item.create', item: {
        type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Begin the conversation with one brief greeting in your role.' }],
      } }));
      call.channel.send(JSON.stringify({ type: 'response.create' }));
    }
    if (event.type === 'error' && !call.ending) {
      const message = event.error?.message;
      setError(message ? `通话服务提示：${message}` : '通话服务返回了错误。');
    }
    if (event.type === 'input_audio_buffer.speech_started') {
      call.userSpeaking = true;
      if (!call.ending) setSpeaking('user');
    }
    if (event.type === 'input_audio_buffer.speech_stopped') {
      call.userSpeaking = false;
      if (!call.ending) setSpeaking(null);
    }
    if (event.type === 'output_audio_buffer.started' && !call.ending) setSpeaking('assistant');
    if (['output_audio_buffer.stopped', 'output_audio_buffer.cleared'].includes(event.type) && !call.ending) {
      setSpeaking(call.userSpeaking ? 'user' : null);
    }
    if (event.type === 'input_audio_buffer.committed' && id) {
      call.pending.add(id);
      call.turns.set(id, { role: 'user', text: '' });
    }
    if (event.type === 'conversation.item.input_audio_transcription.failed' && id) call.pending.delete(id);
    if (event.type === 'conversation.item.input_audio_transcription.completed' && id) {
      call.pending.delete(id);
      call.turns.set(id, { role: 'user', text: event.transcript?.trim() ?? '' });
      setTurns([...call.turns.values()].filter((turn) => turn.text));
    }
    if (event.type === 'response.output_audio_transcript.done' && id && event.transcript?.trim()) {
      call.turns.set(id, { role: 'assistant', text: event.transcript.trim() });
      setTurns([...call.turns.values()].filter((turn) => turn.text));
    }
    if (event.type === 'conversation.item.truncated' && id && call.turns.get(id)?.role === 'assistant') {
      call.turns.delete(id);
      setTurns([...call.turns.values()].filter((turn) => turn.text));
    }
  }

  async function start(scenario: VoiceScenario) {
    if (active.current || !mounted.current) return;
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      setError('当前窗口不支持麦克风通话，请从单词异世界桌面应用打开。');
      return;
    }
    const peer = new RTCPeerConnection();
    const call: Call = {
      peer, channel: peer.createDataChannel('oai-events'), words: [], turns: new Map(),
      userSpeaking: false, pending: new Set(), ending: false,
    };
    active.current = call;
    setStatus('connecting');
    setTurns([]);
    setWords([]);
    setMuted(false);

    function fail(message: string) {
      if (active.current !== call || call.ending) return;
      setError(message);
      release(call);
    }

    call.timer = window.setTimeout(() => fail('连接超时，请检查麦克风权限、网络和语音 API 配置。'), 42000);
    call.channel.onopen = () => {
      if (active.current !== call || call.ending) return;
      if (call.initialInstructions) {
        call.channel.send(JSON.stringify({ type: 'session.update', session: { instructions: call.initialInstructions } }));
        return;
      }
      window.clearTimeout(call.timer);
      setStatus('connected');
      call.channel.send(JSON.stringify({ type: 'response.create' }));
    };
    call.channel.onclose = () => fail('通话已断开。');
    call.channel.onmessage = ({ data }) => {
      if (active.current === call && typeof data === 'string') receive(call, data);
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'failed' || peer.connectionState === 'closed') fail('语音连接中断，请检查网络后重试。');
    };
    peer.ontrack = ({ track }) => {
      if (active.current !== call || call.ending || !player.current) return;
      call.remote = new MediaStream([track]);
      player.current.srcObject = call.remote;
      void play();
    };

    try {
      if (scenario === 'review') {
        const due = await window.wordIsekai.getDueReviewWords(3);
        if (active.current !== call) return;
        call.words = due.map((entry) => entry.word);
        if (!call.words.length) throw new Error('目前没有待复习词，可以选择自由聊天或其他场景。');
        setWords(call.words);
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (active.current !== call) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      call.stream = stream;
      stream.getAudioTracks().forEach((track) => peer.addTrack(track, stream));
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      if (active.current !== call) return;
      const answer = await window.wordIsekai.startVoiceCall({ sdp: offer.sdp ?? '', scenario, words: call.words });
      call.id = answer.callId;
      call.initialInstructions = answer.instructions;
      if (active.current !== call) {
        if (call.id) void window.wordIsekai.hangupVoiceCall(call.id).catch(() => {});
        return;
      }
      await peer.setRemoteDescription({ type: 'answer', sdp: answer.sdp });
    } catch (cause) {
      fail(voiceError(cause));
    }
  }

  function toggleMute() {
    const track = active.current?.stream?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setMuted(!track.enabled);
  }

  async function end() {
    const call = active.current;
    if (!call || call.ending) return null;
    call.ending = true;
    setStatus('ending');
    call.stream?.getAudioTracks().forEach((track) => { track.enabled = false; });
    if (player.current) player.current.pause();
    if (call.channel.readyState === 'open' && (call.userSpeaking || call.pending.size)) {
      if (call.userSpeaking) call.channel.send(JSON.stringify({ type: 'input_audio_buffer.commit' }));
      await new Promise<void>((resolve) => window.setTimeout(resolve, 1600));
    }
    if (active.current !== call) return null;
    const history = [...call.turns.values()].filter((turn) => turn.text);
    release(call);
    return { turns: history, words: call.words };
  }

  return { player, status, turns, words, muted, speaking, playbackBlocked, error, start, toggleMute, end, play };
}
