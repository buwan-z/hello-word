import { buwanBaseUrl, connectBuwanVoice } from './buwanVoice';
import { endpointCredentials, type EndpointConfig } from './voiceSettings';

export async function postVoiceApi(config: EndpointConfig, suffix: string, body: FormData | string | undefined, timeout: number, signal?: AbortSignal) {
  const remote = config.provider === 'buwan';
  const key = remote ? await connectBuwanVoice() : endpointCredentials(config);
  const baseUrl = remote ? buwanBaseUrl : config.baseUrl;
  const headers: Record<string, string> = config.provider === 'gemini' ? { 'x-goog-api-key': key } : { Authorization: `Bearer ${key}` };
  if (typeof body === 'string') headers['Content-Type'] = 'application/json';
  const label = config.purpose === 'voice' ? '通话' : '点评';
  const deadline = AbortSignal.timeout(timeout);
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${suffix}`, {
      method: 'POST', headers, body, redirect: 'error', signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error(remote ? '无法访问 buwan-3090 上的 LocalAI，请检查 SSH 隧道和服务状态。' : `连接${label} API 失败，请检查网络和 API 地址。`);
  }
  if (response.ok) return response;
  if (response.status === 401 || response.status === 403) throw new Error(`${label} API 拒绝访问，请检查 Key 和模型权限。`);
  if (response.status === 404) throw new Error(`${label} API 找不到接口或模型，请检查地址和模型名称。`);
  if (response.status === 429) throw new Error(`${label} API 达到额度或频率限制，请检查服务商账户。`);
  throw new Error(`${label} API 请求失败（HTTP ${response.status}）。`);
}

export function chatCompletionPath(config: EndpointConfig) {
  return config.baseUrl.endsWith('/chat/completions') ? '' : '/chat/completions';
}

export async function responseText(response: Response, format: 'chat' | 'gemini') {
  const data = await response.json() as {
    choices?: { message?: { content?: string } }[];
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  };
  if (format === 'gemini') {
    return data.candidates?.[0]?.content?.parts?.filter(part => !part.thought).map(part => part.text ?? '').join('').trim() ?? '';
  }
  return data.choices?.[0]?.message?.content?.trim() ?? '';
}
