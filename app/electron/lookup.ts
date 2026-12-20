import type Database from 'better-sqlite3';

export type LookupDefinition = {
  pos: string;
  meaning: string;
};

export type OnlineLookupResult = {
  word: string;
  phonetic: string;
  definitions: LookupDefinition[];
  examples: string[];
  tags: string[];
  source_type: string;
  source_context: string;
  provider: string;
  raw?: unknown;
};

type SettingsMap = Record<string, string>;

function setting(settings: SettingsMap, key: string, fallback = ''): string {
  const value = settings[key];
  return value === undefined || value === null ? fallback : value;
}

function requestTimeoutMs(settings: SettingsMap): number {
  const parsed = Number(setting(settings, 'lookup_timeout_ms', '12000'));
  if (!Number.isFinite(parsed)) return 12000;
  return Math.max(3000, Math.min(parsed, 30000));
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (e: any) {
    if (e?.name === 'AbortError') {
      throw new Error(`在线查询超时，请检查网络或调低模型响应时间（${Math.round(timeoutMs / 1000)} 秒）`);
    }
    throw e;
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeWord(word: string): string {
  return word.trim().toLowerCase();
}

function safeJsonParse<T>(text: string, fallback: T): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

function extractJsonObject(text: string): any {
  const trimmed = text.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return JSON.parse(trimmed);
  }
  const match = trimmed.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('LLM did not return JSON');
  return JSON.parse(match[0]);
}

function normalizeLookupResult(input: any, word: string, provider: string): OnlineLookupResult {
  const definitions = Array.isArray(input.definitions)
    ? input.definitions
        .map((d: any) => ({
          pos: String(d?.pos || '').trim(),
          meaning: String(d?.meaning || d || '').trim(),
        }))
        .filter((d: LookupDefinition) => d.meaning)
    : [];

  const examples = Array.isArray(input.examples)
    ? input.examples.map((e: any) => String(e || '').trim()).filter(Boolean).slice(0, 3)
    : [];

  const tags = Array.isArray(input.tags)
    ? input.tags.map((t: any) => String(t || '').trim()).filter(Boolean).slice(0, 8)
    : ['online'];

  return {
    word: normalizeWord(input.word || word),
    phonetic: String(input.phonetic || '').trim(),
    definitions,
    examples,
    tags,
    source_type: 'online',
    source_context: `${provider} online lookup`,
    provider,
    raw: input,
  };
}

async function lookupWithDeepL(word: string, settings: SettingsMap): Promise<OnlineLookupResult | null> {
  const apiKey = setting(settings, 'deepl_api_key').trim();
  if (!apiKey) return null;

  const endpoint = setting(settings, 'deepl_api_endpoint', 'https://api-free.deepl.com/v2/translate').trim();
  const targetLang = setting(settings, 'deepl_target_lang', 'ZH').trim() || 'ZH';
  const sourceLang = setting(settings, 'deepl_source_lang', 'EN').trim();
  const body = new URLSearchParams();
  body.set('text', word);
  body.set('target_lang', targetLang);
  if (sourceLang) body.set('source_lang', sourceLang);

  const response = await fetchWithTimeout(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `DeepL-Auth-Key ${apiKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  }, requestTimeoutMs(settings));

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`DeepL lookup failed: ${response.status} ${detail.slice(0, 160)}`);
  }

  const data = await response.json() as any;
  const translated = String(data?.translations?.[0]?.text || '').trim();
  if (!translated) return null;

  return {
    word: normalizeWord(word),
    phonetic: '',
    definitions: [{ pos: '', meaning: translated }],
    examples: [],
    tags: ['deepl'],
    source_type: 'online',
    source_context: 'DeepL translation',
    provider: 'deepl',
    raw: data,
  };
}

async function lookupWithOpenAICompatible(word: string, settings: SettingsMap): Promise<OnlineLookupResult | null> {
  const apiKey = setting(settings, 'llm_api_key').trim();
  const model = setting(settings, 'llm_model').trim();
  const baseUrl = setting(settings, 'llm_base_url').trim().replace(/\/+$/, '');
  if (!apiKey || !model || !baseUrl) return null;

  const endpoint = baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`;
  const response = await fetchWithTimeout(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: 700,
      messages: [
        {
          role: 'system',
          content: 'You are an English-Chinese dictionary API. Return strict JSON only.',
        },
        {
          role: 'user',
          content: `Create a concise dictionary entry for the English word "${word}". Return JSON with keys: word, phonetic, definitions array of {pos, meaning in Chinese}, examples array of short English example sentences, tags array. Do not include markdown.`,
        },
      ],
    }),
  }, requestTimeoutMs(settings));

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`LLM lookup failed: ${response.status} ${detail.slice(0, 160)}`);
  }

  const data = await response.json() as any;
  const content = String(data?.choices?.[0]?.message?.content || '').trim();
  if (!content) return null;
  return normalizeLookupResult(extractJsonObject(content), word, 'openai-compatible');
}

export async function lookupWordOnline(db: Database.Database, query: string): Promise<OnlineLookupResult | null> {
  const word = normalizeWord(query);
  if (!/^[a-z][a-z\s'-]*$/i.test(word)) {
    throw new Error('请输入英文单词或短语');
  }

  const settingsRows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const settings = settingsRows.reduce<SettingsMap>((acc, row) => {
    acc[row.key] = row.value;
    return acc;
  }, {});

  if (setting(settings, 'online_lookup_enabled', 'false') !== 'true') {
    return null;
  }

  const provider = setting(settings, 'lookup_provider', 'deepl').trim();
  const hasDeepL = !!setting(settings, 'deepl_api_key').trim();
  const hasOpenAI = !!setting(settings, 'llm_api_key').trim()
    && !!setting(settings, 'llm_model').trim()
    && !!setting(settings, 'llm_base_url').trim();

  if (provider === 'deepl' && !hasDeepL) {
    throw new Error('DeepL 模式需要配置 DeepL API Key，或切换到 OpenAI-compatible 模式。');
  }
  if (provider === 'openai' && !hasOpenAI) {
    throw new Error('OpenAI-compatible 模式需要配置 Base URL、API Token 和 Model。');
  }
  if (provider === 'auto' && !hasDeepL && !hasOpenAI) {
    throw new Error('在线查词已启用，但 DeepL 和 OpenAI-compatible 都没有完整配置。');
  }

  const cached = db.prepare('SELECT result_json FROM lookup_cache WHERE word = ? AND provider = ?').get(word, provider) as any;
  if (cached?.result_json) {
    return safeJsonParse<OnlineLookupResult | null>(cached.result_json, null);
  }

  let result: OnlineLookupResult | null = null;
  if (provider === 'openai') {
    result = await lookupWithOpenAICompatible(word, settings);
  } else if (provider === 'auto') {
    result = hasDeepL ? await lookupWithDeepL(word, settings) : null;
    const llmResult = hasOpenAI ? await lookupWithOpenAICompatible(word, settings).catch(() => null) : null;
    if (llmResult) {
      result = {
        ...llmResult,
        provider: result ? 'deepl+openai-compatible' : 'openai-compatible',
        definitions: llmResult.definitions.length ? llmResult.definitions : result?.definitions || [],
        raw: { deepl: result?.raw, llm: llmResult.raw },
      };
    }
  } else {
    result = await lookupWithDeepL(word, settings);
  }

  if (!result || result.definitions.length === 0) return null;

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO lookup_cache (word, provider, result_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(word, provider) DO UPDATE SET result_json = ?, updated_at = ?
  `).run(word, provider, JSON.stringify(result), now, now, JSON.stringify(result), now);

  return result;
}
