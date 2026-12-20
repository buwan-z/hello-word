import { useEffect, useRef, useState } from 'react';
import type { StreamProvider, StreamVoiceEvent, VoiceScenario, VoiceTurn } from '../../electron/voiceTypes';
import { capturePcm, encodePcm, PcmPlayback, type PcmFrame } from './streamAudio';
import { voiceError } from './useVoiceCall';

type CallStatus = 'idle' | 'connecting' | 'connected' | 'ending';
interface StreamCall {
  id: string;
  provider: StreamProvider;
  capture?: NonNullable<Awaited<ReturnType<typeof capturePcm>>>;
  playback?: PcmPlayback;
  ready: boolean;
  muted: boolean;
  ending: boolean;
  words: string[];
  turns: VoiceTurn[];
  drafts: Partial<Record<VoiceTurn['role'], number>>;
  preroll: Int16Array[];
  utterance: Int16Array[];
  loudFrames: number;
  quietFrames: number;
}

function stop(call: StreamCall) {
  call.capture?.stop();
  call.playback?.close();
  window.wordIsekai.closeStreamVoice(call.id);
}

function takeUtterance(call: StreamCall) {
  const frames = call.utterance.slice(0, call.utterance.length - Math.max(0, call.quietFrames - 2));
  call.utterance = [];
  call.preroll = [];
  call.loudFrames = 0;
  call.quietFrames = 0;
  return frames.length >= 3 ? encodePcm(frames) : undefined;
}

export function useStreamVoiceCall(provider?: StreamProvider) {
  const active = useRef<StreamCall | null>(null);
  const player = useRef<HTMLAudioElement>(null);
  const [status, setStatus] = useState<CallStatus>('idle');
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState<VoiceTurn['role'] | null>(null);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const [turns, setTurns] = useState<VoiceTurn[]>([]);
  const [words, setWords] = useState<string[]>([]);
  const [error, setError] = useState('');

  function release(call: StreamCall) {
    if (active.current !== call) return;
    active.current = null;
    stop(call);
    setStatus('idle');
    setSpeaking(null);
    setPlaybackBlocked(false);
  }

  function receive(event: StreamVoiceEvent) {
    const call = active.current;
    if (!call || event.id !== call.id) return;
    switch (event.type) {
      case 'audio':
        if (!call.ending) {
          call.playback?.enqueue(event.pcm, event.sampleRate, () => {
            if (active.current === call) setSpeaking(call.utterance.length ? 'user' : null);
          });
          setSpeaking('assistant');
        }
        break;
      case 'transcript': {
        const index = call.drafts[event.role];
        if (event.text) {
          if (index === undefined || !event.delta) {
            call.drafts[event.role] = call.turns.push({ role: event.role, text: event.text }) - 1;
          } else {
            call.turns[index] = { ...call.turns[index], text: call.turns[index].text + event.text };
          }
          setTurns([...call.turns]);
        }
        if (event.final) delete call.drafts[event.role];
        break;
      }
      case 'interrupted':
        call.playback?.clear();
        delete call.drafts.assistant;
        setSpeaking('user');
        break;
      case 'complete':
        call.drafts = {};
        if (!call.playback?.pending) setSpeaking(null);
        break;
      case 'error':
        setError(event.message);
        if (event.fatal && !call.ending) release(call);
        break;
      case 'closed':
        if (!call.ending) { setError('通话已断开。'); release(call); }
        break;
    }
  }

  useEffect(() => {
    const unsubscribe = window.wordIsekai?.onStreamVoice?.(receive);
    return () => {
      unsubscribe?.();
      const call = active.current;
      active.current = null;
      if (call) stop(call);
    };
  }, []);

  function frame(call: StreamCall, { pcm, rms }: PcmFrame) {
    if (active.current !== call || !call.ready || call.ending) return;
    if (call.provider === 'minicpm') {
      window.wordIsekai.sendStreamVoice(call.id, encodePcm([call.muted ? new Int16Array(pcm.length) : pcm]));
      return;
    }
    if (call.muted) return;
    if (call.provider === 'gemini') {
      window.wordIsekai.sendStreamVoice(call.id, encodePcm([pcm]));
      return;
    }

    const loud = rms >= 0.018;
    if (call.utterance.length) {
      call.utterance.push(pcm);
      call.quietFrames = loud ? 0 : call.quietFrames + 1;
      if (call.quietFrames >= 9 || call.utterance.length >= 310) {
        const payload = takeUtterance(call);
        if (payload) window.wordIsekai.sendStreamVoice(call.id, payload);
        setSpeaking(null);
      }
      return;
    }
    call.preroll.push(pcm);
    if (call.preroll.length > 4) call.preroll.shift();
    call.loudFrames = loud ? call.loudFrames + 1 : 0;
    if (call.loudFrames >= 2) {
      call.utterance = call.preroll.splice(0);
      call.playback?.clear();
      window.wordIsekai.interruptStreamVoice(call.id);
      setSpeaking('user');
    }
  }

  async function start(scenario: VoiceScenario) {
    if (!provider || active.current) return;
    const call: StreamCall = {
      id: crypto.randomUUID(), provider, ready: false, muted: false, ending: false,
      words: [], turns: [], drafts: {}, preroll: [], utterance: [], loudFrames: 0, quietFrames: 0,
    };
    active.current = call;
    setError('');
    setTurns([]);
    setWords([]);
    setMuted(false);
    setStatus('connecting');
    try {
      call.playback = new PcmPlayback();
      void call.playback.resume().catch(() => { if (active.current === call) setPlaybackBlocked(true); });
      if (scenario === 'review') {
        call.words = (await window.wordIsekai.getDueReviewWords(3)).map(word => word.word);
        if (active.current !== call) return;
        if (!call.words.length) throw new Error('目前没有待复习词，可以选择其他场景。');
        setWords(call.words);
      }
      const capture = await capturePcm((data) => frame(call, data), () => active.current !== call);
      if (active.current !== call) { capture?.stop(); return; }
      call.capture = capture;
      await window.wordIsekai.startStreamVoice({ id: call.id, scenario, words: call.words });
      if (active.current !== call) return;
      call.ready = true;
      setStatus('connected');
    } catch (cause) {
      if (active.current === call) { setError(voiceError(cause)); release(call); }
    }
  }

  function toggleMute() {
    const call = active.current;
    if (!call || !call.ready) return;
    call.muted = !call.muted;
    call.capture?.mute(call.muted);
    if (call.muted && call.provider === 'deepseek') {
      const pcm = takeUtterance(call);
      if (pcm) window.wordIsekai.sendStreamVoice(call.id, pcm);
    }
    setMuted(call.muted);
  }

  async function end() {
    const call = active.current;
    if (!call || call.ending) return null;
    call.ending = true;
    setStatus('ending');
    call.capture?.mute(true);
    call.playback?.clear();
    if (call.ready) {
      const pcm = call.provider === 'deepseek' ? takeUtterance(call) : undefined;
      let timer: number | undefined;
      try {
        await Promise.race([
          window.wordIsekai.finishStreamVoice(call.id, pcm),
          new Promise<void>(resolve => { timer = window.setTimeout(resolve, 5000); }),
        ]);
      } catch { /* Keep the transcript already received if the session disconnected. */ }
      finally { window.clearTimeout(timer); }
    }
    if (active.current !== call) return null;
    const result = { turns: call.turns, words: call.words };
    release(call);
    return result;
  }

  async function play() {
    try { await active.current?.playback?.resume(); setPlaybackBlocked(false); }
    catch { setPlaybackBlocked(true); }
  }

  return { player, status, muted, speaking, playbackBlocked, turns, words, error, start, toggleMute, end, play };
}
