import { useEffect, useRef, useState } from 'react';
import { BookOpen, Briefcase, Coffee, MessagesSquare, Mic, MicOff, Phone, PhoneOff, Plane, Settings2, Volume2 } from 'lucide-react';
import { isLocalVoiceProvider, providerLabels, type VoiceScenario, type VoiceSettings, type VoiceTurn } from '../../electron/voiceTypes';
import { useVoiceCall, voiceError } from './useVoiceCall';
import VoiceApiSettings from './VoiceApiSettings';
import { useStreamVoiceCall } from './useStreamVoiceCall';
import './voice-conversation.css';

const scenarios = [
  { id: 'free', title: '自由聊天', detail: '想到什么就说什么', icon: MessagesSquare },
  { id: 'cafe', title: '咖啡店点单', detail: '点饮品，询问选项', icon: Coffee },
  { id: 'travel', title: '旅行入住', detail: '在酒店办理入住', icon: Plane },
  { id: 'interview', title: '英文面试', detail: '做自我介绍，回答追问', icon: Briefcase },
  { id: 'review', title: '用生词聊天', detail: '把待复习词用进对话', icon: BookOpen },
] as const;

type ReviewInput = { turns: VoiceTurn[]; words: string[] };

export default function VoiceConversation() {
  const rtcCall = useVoiceCall();
  const [scenario, setScenario] = useState<VoiceScenario>('free');
  const [settings, setSettings] = useState<VoiceSettings | null>(null);
  const voiceProvider = settings?.voice.provider;
  const streamed = voiceProvider === 'gemini' || voiceProvider === 'deepseek' || voiceProvider === 'minicpm' ? voiceProvider : undefined;
  const streamCall = useStreamVoiceCall(streamed);
  const call = streamed ? streamCall : rtcCall;
  const [configurationOpen, setConfigurationOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [review, setReview] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const transcript = useRef<HTMLDivElement>(null);
  const selected = scenarios.find((entry) => entry.id === scenario) ?? scenarios[0];
  const busy = call.status !== 'idle';
  const configured = Boolean(voiceProvider && (isLocalVoiceProvider(voiceProvider) || settings?.voice.profiles[voiceProvider]?.hasKey));

  useEffect(() => {
    if (!window.wordIsekai?.getVoiceSettings) {
      setMessage('请在单词异世界桌面应用中打开语音对话。');
      return;
    }
    void window.wordIsekai.getVoiceSettings().then(setSettings).catch((cause) => setMessage(voiceError(cause)));
  }, []);

  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [call.turns]);

  async function requestReview(input: ReviewInput) {
    setReview('');
    setReviewError('');
    if (!input.turns.some(({ role }) => role === 'user')) {
      setReviewError('这次通话没有识别到你的发言。');
      return;
    }
    setReviewing(true);
    try {
      setReview(await window.wordIsekai.reviewVoiceCall(input.turns, input.words));
    } catch (cause) {
      setReviewError(voiceError(cause));
    } finally {
      setReviewing(false);
    }
  }

  function start() {
    if (!configured) {
      setConfigurationOpen(true);
      return;
    }
    setConfigurationOpen(false);
    setReview('');
    setReviewError('');
    void call.start(scenario);
  }

  async function hangUp() {
    const input = await call.end();
    if (input && (input.turns.length || call.status === 'connected')) await requestReview(input);
  }

  const statusText = {
    idle: '尚未通话', connecting: '正在连接…', ending: '正在结束…',
    connected: call.muted ? '麦克风已静音' : call.speaking === 'user' ? '你正在说话'
      : call.speaking === 'assistant' ? 'AI 正在说话' : '通话中',
  }[call.status];
  const canReview = !busy && !reviewing && !review && call.turns.some(({ role }) => role === 'user');

  return (
    <div className="voice-page">
      <header className="voice-heading">
        <h1 className="page-title">AI 对话</h1>
        <button type="button" className="btn btn-secondary" disabled={busy || reviewing || !settings}
          onClick={() => setConfigurationOpen(!configurationOpen)}>
          <Settings2 size={16} /> 语音 API 配置
        </button>
      </header>
      <p className="voice-intro">{settings ? <>通话 · {providerLabels[settings.voice.provider]}　点评 · {providerLabels[settings.review.provider]}</> : '像打电话一样练英语，挂断后再看点评。'}</p>
      {message && <p className="voice-error" role="alert">{message}</p>}
      {configurationOpen && settings && <VoiceApiSettings settings={settings}
        onSave={(saved) => { setSettings(saved); setConfigurationOpen(false); }} onCancel={() => setConfigurationOpen(false)} />}

      <div className="voice-scenarios" aria-label="对话场景">
        {scenarios.map(({ id, title, detail, icon: Icon }) => (
          <button className="voice-scenario" type="button" key={id} aria-pressed={scenario === id}
            disabled={busy || reviewing} onClick={() => setScenario(id)}>
            <Icon size={20} /> <strong>{title}</strong><span>{detail}</span>
          </button>
        ))}
      </div>

      <section className="card voice-call" aria-label="实时语音通话">
        <div className="voice-call-header">
          <div><h2>{selected.title}</h2><p className="voice-status" role="status">{statusText}</p></div>
          <div className="voice-actions">
            {call.playbackBlocked && <button type="button" className="btn btn-secondary" onClick={() => void call.play()}><Volume2 size={16} /> 开启声音</button>}
            {call.status === 'connected' && <button type="button" className="btn btn-secondary" aria-pressed={call.muted} onClick={call.toggleMute}>
              {call.muted ? <MicOff size={16} /> : <Mic size={16} />} {call.muted ? '取消静音' : '静音'}
            </button>}
            {busy ? <button type="button" className="btn btn-danger" disabled={call.status === 'ending'} onClick={() => void hangUp()}>
              <PhoneOff size={16} /> {call.status === 'connecting' ? '取消连接' : '挂断'}
            </button> : <button type="button" className="btn btn-primary" disabled={!settings || reviewing} onClick={start}>
              <Phone size={16} /> {configured ? '开始通话' : voiceProvider ? '补充 ' + providerLabels[voiceProvider] + ' API Key' : '配置语音 API'}
            </button>}
          </div>
        </div>
        <audio ref={call.player} autoPlay />
        {call.error && <p className="voice-error" role="alert">{call.error}</p>}
        {call.words.length > 0 && <p className="voice-status">这次练习：{call.words.join(' · ')}</p>}
        <div ref={transcript} className="voice-transcript" aria-label="通话字幕">
          {call.turns.length ? call.turns.map((turn, index) => (
            <p key={index} className="voice-turn" data-role={turn.role}><span>{turn.role === 'user' ? '你' : 'AI'}</span>{turn.text}</p>
          )) : <p className="voice-status">通话字幕会显示在这里。</p>}
        </div>
      </section>

      {(reviewing || review || reviewError || canReview) && <section className="card voice-review">
        <h2>通话点评</h2>
        {reviewing && <p className="voice-status" role="status">正在根据对话字幕生成点评…</p>}
        {review && <p className="voice-review-text">{review}</p>}
        {reviewError && <p className="voice-error" role="alert">{reviewError}</p>}
        {canReview && <button type="button" className="btn btn-secondary" onClick={() => void requestReview({ turns: call.turns, words: call.words })}>
          {reviewError ? '重试点评' : '生成点评'}
        </button>}
      </section>}
    </div>
  );
}
