import { app, safeStorage } from 'electron';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { isLocalVoiceProvider, providerLabels, voiceDefaults, voiceProviders, type VoiceProfileInput, type VoiceProvider, type VoicePurpose, type VoiceSettings, type VoiceSettingsInput } from './voiceTypes';

interface StoredProfile { baseUrl: string; model: string; encryptedKey: string }
interface StoredSection { provider: VoiceProvider; profiles: Partial<Record<VoiceProvider, StoredProfile>> }
type StoredConfig = Record<VoicePurpose, StoredSection> & { version: 2 };
export interface EndpointConfig extends StoredProfile { provider: VoiceProvider; purpose: VoicePurpose }
type LegacyConfig = { provider?: 'buwan' | 'openai'; baseUrl?: string; realtimeModel?: string; reviewModel?: string; encryptedKey?: string };

const purposes = ['voice', 'review'] as const;
function settingsPath() { return path.join(app.getPath('userData'), 'voice-settings.json'); }
function profileDefaults(purpose: VoicePurpose, provider: VoiceProvider): StoredProfile {
  return { ...voiceDefaults[purpose][provider], encryptedKey: '' };
}

function readConfig(): StoredConfig {
  const filename = settingsPath();
  const raw = existsSync(filename) ? JSON.parse(readFileSync(filename, 'utf8')) as StoredConfig | LegacyConfig : {};
  if ('version' in raw && raw.version === 2) return raw;
  const legacy = raw as LegacyConfig;
  const provider = legacy.provider === 'openai' || (!legacy.provider && legacy.encryptedKey) ? 'openai' : 'buwan';
  const result: StoredConfig = { version: 2, voice: { provider, profiles: {} }, review: { provider, profiles: {} } };
  for (const purpose of purposes) {
    const defaults = profileDefaults(purpose, 'openai');
    result[purpose].profiles.openai = {
      baseUrl: legacy.baseUrl || defaults.baseUrl,
      model: (purpose === 'voice' ? legacy.realtimeModel : legacy.reviewModel) || defaults.model,
      encryptedKey: legacy.encryptedKey ?? '',
    };
  }
  return result;
}

function publicConfig(config: StoredConfig): VoiceSettings {
  const result = {} as VoiceSettings;
  for (const purpose of purposes) {
    const profiles = {} as VoiceSettings[VoicePurpose]['profiles'];
    for (const provider of voiceProviders) {
      const { baseUrl, model, encryptedKey } = config[purpose].profiles[provider] ?? profileDefaults(purpose, provider);
      profiles[provider] = { baseUrl, model, hasKey: Boolean(encryptedKey) };
    }
    result[purpose] = { provider: config[purpose].provider, profiles };
  }
  return result;
}

export function getVoiceSettings() { return publicConfig(readConfig()); }
export function getEndpoint(purpose: VoicePurpose): EndpointConfig {
  const section = readConfig()[purpose];
  return { provider: section.provider, purpose, ...(section.profiles[section.provider] ?? profileDefaults(purpose, section.provider)) };
}

function updateSection(previous: StoredSection, draft: VoiceProfileInput, purpose: VoicePurpose): StoredSection {
  if (!draft || !voiceProviders.includes(draft.provider)) throw new Error('请选择有效的服务商。');
  const provider = draft.provider;
  if (purpose === 'review' && provider === 'minicpm') throw new Error('MiniCPM-o 用于实时语音，请另选点评服务。');
  if (isLocalVoiceProvider(provider)) return { ...previous, provider };

  let address: URL;
  try { address = new URL(draft.baseUrl.trim()); }
  catch { throw new Error('请输入有效的 API 地址。'); }
  const secureWs = purpose === 'voice' && provider === 'gemini' && address.protocol === 'wss:';
  if ((!secureWs && address.protocol !== 'https:') || address.username || address.password || address.search || address.hash) {
    throw new Error('API 地址需使用 HTTPS，Gemini 通话也支持 WSS。请去掉账号、查询参数和锚点。');
  }
  const baseUrl = address.href.replace(/\/+$/, '');
  const model = draft.model.trim();
  const apiKey = draft.apiKey.trim();
  if (!model || model.length > 200 || /\s/.test(apiKey) || apiKey.length > 4096) throw new Error('请检查模型名称和 API Key。');
  if (provider === 'gemini' && !/^(?:models\/)?[\w.-]+$/.test(model)) throw new Error('请输入 Gemini 模型 ID。');

  const stored = previous.profiles[provider];
  let encryptedKey = stored?.baseUrl === baseUrl ? stored.encryptedKey : '';
  if (apiKey) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('系统暂时无法安全保存 API Key。');
    encryptedKey = safeStorage.encryptString(apiKey).toString('base64');
  }
  if (purpose === 'voice' && !encryptedKey) throw new Error('请先填写实时语音的 ' + providerLabels[provider] + ' API Key。');
  return { provider, profiles: { ...previous.profiles, [provider]: { baseUrl, model, encryptedKey } } };
}

export function saveVoiceSettings(input: VoiceSettingsInput) {
  const previous = readConfig();
  const config: StoredConfig = {
    version: 2,
    voice: updateSection(previous.voice, input.voice, 'voice'),
    review: updateSection(previous.review, input.review, 'review'),
  };
  const filename = settingsPath();
  writeFileSync(`${filename}.tmp`, JSON.stringify(config), 'utf8');
  renameSync(`${filename}.tmp`, filename);
  return publicConfig(config);
}

export function endpointCredentials(config: EndpointConfig) {
  if (!config.encryptedKey) throw new Error(`请先保存${config.purpose === 'voice' ? '实时通话' : '挂断点评'}的 API Key。`);
  try { return safeStorage.decryptString(Buffer.from(config.encryptedKey, 'base64')); }
  catch { throw new Error('无法读取保存的 API Key，请重新填写。'); }
}
