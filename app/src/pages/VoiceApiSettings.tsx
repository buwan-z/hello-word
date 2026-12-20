import { useState } from 'react';
import { isLocalVoiceProvider, providerLabels, voiceDefaults, voiceProviders, type VoiceProfileInput, type VoiceProvider, type VoicePurpose, type VoiceSection, type VoiceSettings, type VoiceSettingsInput } from '../../electron/voiceTypes';
import { voiceError } from './useVoiceCall';

function makeDraft(purpose: VoicePurpose, section: VoiceSection, provider: VoiceProvider): VoiceProfileInput {
  const saved = section.profiles[provider] ?? voiceDefaults[purpose][provider];
  return { provider, baseUrl: saved.baseUrl, model: saved.model, apiKey: '' };
}

function ServiceFields({ purpose, section, draft, onChange }: {
  purpose: VoicePurpose;
  section: VoiceSection;
  draft: VoiceProfileInput;
  onChange: (draft: VoiceProfileInput) => void;
}) {
  const saved = section.profiles[draft.provider];
  const hasKey = saved?.hasKey && saved.baseUrl === draft.baseUrl.trim().replace(/\/+$/, '');
  const title = purpose === 'voice' ? '实时语音' : '挂断点评';
  const hint = draft.provider === 'minicpm' ? '通过 SSH 连接 3090 上的 MiniCPM-o 双工语音服务。'
    : draft.provider === 'buwan' ? '通过 SSH 使用 3090 上的 LocalAI。'
    : purpose === 'review' ? '把学员的文字字幕发送给所选服务生成点评。'
    : draft.provider === 'deepseek' ? '说话停顿后自动转写和回复，语音由 DeepSeek 合成。'
    : draft.provider === 'gemini' ? '使用 Gemini Live 的双向音频接口。请选择支持 BidiGenerateContent 的 Live 模型。'
    : '服务商需要提供 OpenAI Realtime WebRTC 接口。';

  return <fieldset className="voice-api-section">
    <legend>{title}</legend>
    <label className="voice-provider">
      {title}服务商
      <select className="input" value={draft.provider} onChange={event => onChange(makeDraft(purpose, section, event.target.value as VoiceProvider))}>
        {voiceProviders.filter(provider => purpose === 'voice' || provider !== 'minicpm').map(provider => <option key={provider} value={provider}>{providerLabels[provider]}</option>)}
      </select>
    </label>
    <p>{hint}</p>
    {!isLocalVoiceProvider(draft.provider) && <div className="voice-settings-fields">
      <label>API 地址
        <input className="input" required value={draft.baseUrl} onChange={event => onChange({ ...draft, baseUrl: event.target.value })} />
      </label>
      <label>模型
        <input className="input" required value={draft.model} onChange={event => onChange({ ...draft, model: event.target.value })} />
      </label>
      <label>{title} API Key
        <input className="input" type="password" autoComplete="off" value={draft.apiKey}
          placeholder={hasKey ? '已保存，可留空' : '粘贴完整 API Key'} required={purpose === 'voice' && !hasKey} onChange={event => onChange({ ...draft, apiKey: event.target.value })} />
      </label>
    </div>}
  </fieldset>;
}

export default function VoiceApiSettings({ settings, onSave, onCancel }: {
  settings: VoiceSettings;
  onSave: (settings: VoiceSettings) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<VoiceSettingsInput>(() => ({
    voice: makeDraft('voice', settings.voice, settings.voice.provider),
    review: makeDraft('review', settings.review, settings.review.provider),
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setSaving(true);
    setError('');
    try { onSave(await window.wordIsekai.saveVoiceSettings(draft)); }
    catch (cause) { setError(voiceError(cause)); }
    finally { setSaving(false); }
  }

  return <form className="card voice-settings" onSubmit={event => { event.preventDefault(); if (!saving) void save(); }}>
    <h2>语音 API 配置</h2>
    {(['voice', 'review'] as const).map(purpose => <ServiceFields key={purpose} purpose={purpose} section={settings[purpose]}
      draft={draft[purpose]} onChange={entry => setDraft(previous => ({ ...previous, [purpose]: entry }))} />)}
    {error && <p className="voice-error" role="alert">{error}</p>}
    <div className="voice-actions">
      <button className="btn btn-primary" disabled={saving}>{saving ? '保存中…' : '保存配置'}</button>
      <button type="button" className="btn btn-secondary" disabled={saving} onClick={onCancel}>取消</button>
    </div>
  </form>;
}
