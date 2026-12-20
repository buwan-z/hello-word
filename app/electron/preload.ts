import { contextBridge, ipcRenderer } from "electron";
import type { StreamVoiceEvent, StreamVoiceStart, VoiceCallOffer, VoiceSettingsInput, VoiceTurn } from "./voiceTypes";

contextBridge.exposeInMainWorld("wordIsekai", {
  // 词典与生词本
  searchDictionary: (query: string) =>
    ipcRenderer.invoke("searchDictionary", query),
  lookupWordOnline: (query: string) =>
    ipcRenderer.invoke("lookupWordOnline", query),
  getEcdictStatus: () => ipcRenderer.invoke("getEcdictStatus"),
  importEcdict: (csvPath?: string) =>
    ipcRenderer.invoke("importEcdict", csvPath),
  addWord: (input: any) => ipcRenderer.invoke("addWord", input),
  updateWord: (id: string, input: any) =>
    ipcRenderer.invoke("updateWord", id, input),
  deleteWord: (id: string) => ipcRenderer.invoke("deleteWord", id),
  listWords: (filter: any) => ipcRenderer.invoke("listWords", filter),
  getAllTags: () => ipcRenderer.invoke("getAllTags"),
  importWords: (data: string, format: string) =>
    ipcRenderer.invoke("importWords", data, format),
  exportWords: (format: string) => ipcRenderer.invoke("exportWords", format),

  // 复习
  getDueReviewWords: (limit: number) =>
    ipcRenderer.invoke("getDueReviewWords", limit),
  submitReviewAnswer: (input: any) =>
    ipcRenderer.invoke("submitReviewAnswer", input),
  getReviewSummary: (sessionId: string) =>
    ipcRenderer.invoke("getReviewSummary", sessionId),

  // Dashboard 与统计
  getDashboard: () => ipcRenderer.invoke("getDashboard"),
  getWeeklyStats: () => ipcRenderer.invoke("getWeeklyStats"),
  getMostWrongWords: (limit: number) =>
    ipcRenderer.invoke("getMostWrongWords", limit),

  // 宠物
  getPet: () => ipcRenderer.invoke("getPet"),
  purchasePetItem: (item: any) => ipcRenderer.invoke("purchasePetItem", item),

  // 设置
  getSettings: () => ipcRenderer.invoke("getSettings"),
  updateSettings: (input: any) => ipcRenderer.invoke("updateSettings", input),

  // 签到
  claimDailyReward: () => ipcRenderer.invoke("claimDailyReward"),

  // 牧场
  getPastureShopItems: () => ipcRenderer.invoke("getPastureShopItems"),
  purchasePastureItem: (itemKey: string) =>
    ipcRenderer.invoke("purchasePastureItem", itemKey),
  getPastureInventory: () => ipcRenderer.invoke("getPastureInventory"),
  getPastureBlessing: (context: unknown) =>
    ipcRenderer.invoke("getPastureBlessing", context),

  // 竞技场
  getArenaRating: () => ipcRenderer.invoke("getArenaRating"),
  updateArenaRating: (newRating: number, won: boolean) =>
    ipcRenderer.invoke("updateArenaRating", newRating, won),
  arenaBotAnswer: (
    words: string[],
    optionsList: string[][],
    botDifficulty: string,
  ) => ipcRenderer.invoke("arenaBotAnswer", words, optionsList, botDifficulty),

  getVoiceSettings: () => ipcRenderer.invoke('voice:getSettings'),
  saveVoiceSettings: (input: VoiceSettingsInput) => ipcRenderer.invoke('voice:saveSettings', input),
  startVoiceCall: (offer: VoiceCallOffer) => ipcRenderer.invoke('voice:start', offer),
  hangupVoiceCall: (callId: string) => ipcRenderer.invoke('voice:hangup', callId),
  reviewVoiceCall: (turns: VoiceTurn[], words: string[]) => ipcRenderer.invoke('voice:review', turns, words),
  startStreamVoice: (input: StreamVoiceStart) => ipcRenderer.invoke('voice:streamStart', input),
  sendStreamVoice: (id: string, pcm: string) => ipcRenderer.send('voice:streamAudio', id, pcm),
  interruptStreamVoice: (id: string) => ipcRenderer.send('voice:streamInterrupt', id),
  finishStreamVoice: (id: string, pcm?: string) => ipcRenderer.invoke('voice:streamFinish', id, pcm),
  closeStreamVoice: (id: string) => ipcRenderer.send('voice:streamClose', id),
  onStreamVoice: (callback: (event: StreamVoiceEvent) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, message: StreamVoiceEvent) => callback(message);
    ipcRenderer.on('voice:streamEvent', handler);
    return () => { ipcRenderer.removeListener('voice:streamEvent', handler); };
  },

  // 导航事件
  onNavigate: (callback: (page: string) => void) => {
    ipcRenderer.on("navigate-to", (_event, page) => callback(page));
  },
});
