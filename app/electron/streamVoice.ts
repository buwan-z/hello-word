import { ipcMain, type WebContents } from 'electron';
import { deepseekVoice } from './deepseekVoice';
import { geminiVoice } from './geminiVoice';
import { minicpmVoice } from './minicpmVoice';
import { conversationInstructions } from './voicePrompt';
import { endpointCredentials, getEndpoint } from './voiceSettings';
import type { StreamVoiceStart, StreamVoiceDriver, StreamVoiceMessage } from './voiceTypes';

interface ActiveStream { id: string; driver: StreamVoiceDriver; onDestroyed: () => void }

function validPcm(pcm: unknown, limit: number): pcm is string {
  return typeof pcm === 'string' && pcm.length >= 4 && pcm.length <= limit && pcm.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(pcm);
}

export function registerStreamVoice() {
  const calls = new Map<number, ActiveStream>();

  function stop(sender: WebContents, id?: string) {
    const current = calls.get(sender.id);
    if (!current || (id !== undefined && current.id !== id)) return;
    calls.delete(sender.id);
    sender.removeListener('destroyed', current.onDestroyed);
    current.driver.close();
  }

  ipcMain.handle('voice:streamStart', async ({ sender }, input: StreamVoiceStart) => {
    if (typeof input?.id !== 'string' || !/^[a-f0-9-]{36}$/i.test(input.id)) throw new Error('通话编号无效。');
    const instructions = conversationInstructions(input);
    const config = getEndpoint('voice');
    if (config.provider !== 'deepseek' && config.provider !== 'gemini' && config.provider !== 'minicpm') throw new Error('请选择支持音频流的通话服务。');
    if (config.provider !== 'minicpm') endpointCredentials(config);
    stop(sender);
    const emit = (message: StreamVoiceMessage) => {
      if (calls.get(sender.id)?.id !== input.id || sender.isDestroyed()) return;
      sender.send('voice:streamEvent', { ...message, id: input.id });
      if (message.type === 'closed' || (message.type === 'error' && message.fatal)) stop(sender, input.id);
    };
    const driver = config.provider === 'minicpm' ? minicpmVoice(instructions, emit)
      : (config.provider === 'deepseek' ? deepseekVoice : geminiVoice)(config, instructions, emit);
    const onDestroyed = () => stop(sender, input.id);
    calls.set(sender.id, { id: input.id, driver, onDestroyed });
    sender.once('destroyed', onDestroyed);
    try { await driver.start(); }
    catch (error) { stop(sender, input.id); throw error; }
  });
  ipcMain.on('voice:streamAudio', ({ sender }, id: string, pcm: string) => {
    const current = calls.get(sender.id);
    if (current && current.id === id && validPcm(pcm, 1500000)) current.driver.audio(pcm);
  });
  ipcMain.on('voice:streamInterrupt', ({ sender }, id: string) => {
    const current = calls.get(sender.id);
    if (current && current.id === id) current.driver.interrupt();
  });
  ipcMain.handle('voice:streamFinish', async ({ sender }, id: string, pcm?: string) => {
    const current = calls.get(sender.id);
    if (current && current.id === id) await current.driver.finish(validPcm(pcm, 1500000) ? pcm : undefined);
  });
  ipcMain.on('voice:streamClose', ({ sender }, id: string) => { if (typeof id === 'string') stop(sender, id); });
}
