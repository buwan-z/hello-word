import React, { useRef, useState, useEffect } from 'react';
import type { OnlineLookupResult, Word } from '../types';

type ManualWord = {
  word: string;
  phonetic: string;
  meaning: string;
  example: string;
  context: string;
};

export default function Dictionary() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Word[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [newWord, setNewWord] = useState<ManualWord>({ word: '', phonetic: '', meaning: '', example: '', context: '' });
  const [onlineResult, setOnlineResult] = useState<OnlineLookupResult | null>(null);
  const [lookupStatus, setLookupStatus] = useState<'idle' | 'loading' | 'done' | 'error' | 'disabled'>('idle');
  const [lookupError, setLookupError] = useState('');
  const [message, setMessage] = useState('');
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [onlineEnabled, setOnlineEnabled] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [suggestions, setSuggestions] = useState<Word[]>([]);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const suppressSuggestionsRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadTtsSetting();
  }, []);

  async function loadTtsSetting() {
    try {
      const s = await window.wordIsekai.getSettings();
      setTtsEnabled(s.enable_tts !== 'false');
      setOnlineEnabled(s.online_lookup_enabled === 'true');
    } catch {}
  }

  function handleQueryChange(value: string) {
    suppressSuggestionsRef.current = false;
    setQuery(value);
    setLookupStatus('idle');
    setLookupError('');
    setOnlineResult(null);
    setShowAdd(false);
    setActiveSuggestion(-1);
    setSuggestionsOpen(value.trim().length >= 2);
  }

  function speakWord(word: string) {
    if (ttsEnabled && 'speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.lang = 'en-US';
      utterance.rate = 0.8;
      speechSynthesis.cancel();
      speechSynthesis.speak(utterance);
    }
  }

  async function search(input?: string) {
    const word = (input ?? query).trim();
    if (!word) return;
    if (input !== undefined) {
      suppressSuggestionsRef.current = true;
      setQuery(word);
    }

    setMessage('');
    setShowAdd(false);
    setOnlineResult(null);
    setLookupError('');
    setLookupStatus('idle');
    setSuggestions([]);
    setSuggestionsOpen(false);
    setActiveSuggestion(-1);

    const localResults = await window.wordIsekai.searchDictionary(word);
    setResults(localResults);

    if (localResults.length > 0) {
      speakWord(localResults[0].word);
      return;
    }

    const settings = await window.wordIsekai.getSettings();
    const isOnlineEnabled = settings.online_lookup_enabled === 'true';
    setOnlineEnabled(isOnlineEnabled);
    if (!isOnlineEnabled) {
      setLookupStatus('disabled');
      setNewWord(prev => ({ ...prev, word }));
      return;
    }

    setLookupStatus('loading');
    try {
      const online = await window.wordIsekai.lookupWordOnline(word);
      if (online) {
        setOnlineResult(online);
        setLookupStatus('done');
        speakWord(online.word);
      } else {
        setLookupStatus(isOnlineEnabled ? 'error' : 'disabled');
        if (isOnlineEnabled) setLookupError('在线查词没有返回可用结果。');
        setNewWord(prev => ({ ...prev, word }));
      }
    } catch (e: any) {
      setLookupStatus('error');
      setLookupError(e?.message || String(e));
      setNewWord(prev => ({ ...prev, word }));
    }
  }

  useEffect(() => {
    const text = query.trim();
    if (text.length < 2 || lookupStatus === 'loading' || suppressSuggestionsRef.current || !suggestionsOpen) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const local = await window.wordIsekai.searchDictionary(text);
        if (cancelled) return;
        const next = local.slice(0, 6);
        setSuggestions(next);
        setActiveSuggestion(next.length > 0 ? 0 : -1);
      } catch {
        if (!cancelled) setSuggestions([]);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, lookupStatus, suggestionsOpen]);

  function chooseSuggestion(word: string) {
    suppressSuggestionsRef.current = true;
    setSuggestions([]);
    setSuggestionsOpen(false);
    setActiveSuggestion(-1);
    search(word);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' && suggestions.length > 0) {
      e.preventDefault();
      setSuggestionsOpen(true);
      setActiveSuggestion(i => (i + 1) % suggestions.length);
      return;
    }
    if (e.key === 'ArrowUp' && suggestions.length > 0) {
      e.preventDefault();
      setSuggestionsOpen(true);
      setActiveSuggestion(i => (i <= 0 ? suggestions.length - 1 : i - 1));
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (suggestionsOpen && activeSuggestion >= 0 && suggestions[activeSuggestion]) {
        chooseSuggestion(suggestions[activeSuggestion].word);
      } else {
        search();
      }
      return;
    }
    if (e.key === 'Escape') {
      setSuggestions([]);
      setSuggestionsOpen(false);
      setActiveSuggestion(-1);
    }
  }

  async function addWord() {
    if (!newWord.word || isAdding) return;
    setIsAdding(true);
    try {
      const defs = newWord.meaning ? [{ pos: '', meaning: newWord.meaning }] : [];
      const exs = newWord.example ? [newWord.example] : [];
      const result = await window.wordIsekai.addWord({
        word: newWord.word,
        phonetic: newWord.phonetic,
        definitions: defs,
        examples: exs,
        source_context: newWord.context,
        source_type: 'manual',
      });
      if (result) {
        setMessage('已添加到生词本，并进入复习计划。+2 金币');
        setShowAdd(false);
        setNewWord({ word: '', phonetic: '', meaning: '', example: '', context: '' });
        await search();
        setTimeout(() => setMessage(''), 3000);
      }
    } finally {
      setIsAdding(false);
    }
  }

  async function addOnlineResult() {
    if (!onlineResult || isAdding) return;
    setIsAdding(true);
    try {
      const result = await window.wordIsekai.addWord({
        word: onlineResult.word,
        phonetic: onlineResult.phonetic,
        definitions: onlineResult.definitions,
        examples: onlineResult.examples,
        tags: onlineResult.tags,
        source_type: 'online',
        source_context: onlineResult.source_context,
      });
      if (result) {
        setMessage(`${onlineResult.word} 已加入生词本，并进入复习计划。+2 金币`);
        setOnlineResult(null);
        await search();
        setTimeout(() => setMessage(''), 3000);
      }
    } finally {
      setIsAdding(false);
    }
  }

  async function quickAdd(w: Word) {
    if (isAdding) return;
    setIsAdding(true);
    try {
      const defs = JSON.parse(w.definitions || '[]');
      const exs = JSON.parse(w.examples || '[]');
      const tags = JSON.parse(w.tags || '[]');
      await window.wordIsekai.addWord({
        word: w.word,
        phonetic: w.phonetic,
        definitions: defs,
        examples: exs,
        tags,
        source_type: 'dictionary',
      });
      setMessage(`${w.word} 已加入生词本，并进入复习计划。+2 金币`);
      setTimeout(() => setMessage(''), 3000);
    } finally {
      setIsAdding(false);
    }
  }

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault();
        if (onlineResult) addOnlineResult();
        else if (showAdd) addWord();
      }
      if (e.key === ' ' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        if (results.length > 0) speakWord(results[0].word);
        else if (onlineResult) speakWord(onlineResult.word);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  function renderDefinitions(definitions: Array<{ pos: string; meaning: string }>) {
    return definitions.map((d, i) => (
      <div key={i} style={{ marginTop: 4 }}>
        {d.pos && <span style={{ color: 'var(--accent)', marginRight: 6 }}>{d.pos}</span>}
        {d.meaning}
      </div>
    ));
  }

  function firstMeaning(word: Word): string {
    try {
      const defs = JSON.parse(word.definitions || '[]');
      return defs.map((d: any) => d.meaning || '').filter(Boolean).join('；');
    } catch {
      return '';
    }
  }

  return (
    <div>
      <h1 className="page-title">🔍 查词</h1>
      <div style={{ position: 'relative', marginBottom: 20 }}>
        <div className="search-box" style={{ marginBottom: 0 }}>
          <input
            ref={inputRef}
            className="input"
            placeholder="输入英文单词..."
            value={query}
            onChange={e => handleQueryChange(e.target.value)}
            onFocus={() => {
              if (!suppressSuggestionsRef.current && query.trim().length >= 2) setSuggestionsOpen(true);
            }}
            onKeyDown={handleSearchKeyDown}
            autoFocus
          />
          <button className="btn btn-primary" disabled={lookupStatus === 'loading'} onClick={() => search()}>
            {lookupStatus === 'loading' ? '查询中' : '查询'}
          </button>
          <button className="btn btn-secondary" onClick={() => { setShowAdd(true); setNewWord(prev => ({ ...prev, word: query.trim() })); }}>手动添加</button>
        </div>
        {suggestionsOpen && suggestions.length > 0 && lookupStatus !== 'loading' && (
          <div className="card fade-in" style={{ position: 'absolute', left: 0, right: 196, top: 48, zIndex: 5, padding: 8, marginBottom: 0 }}>
            {suggestions.map((s, i) => (
              <button
                key={s.id}
                onMouseDown={e => e.preventDefault()}
                onClick={() => chooseSuggestion(s.word)}
                onMouseEnter={() => setActiveSuggestion(i)}
                className={`suggestion-row ${i === activeSuggestion ? 'active' : ''}`}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '8px 10px',
                  border: 'none',
                  borderRadius: 8,
                  background: i === activeSuggestion ? 'rgba(226,183,20,0.1)' : 'transparent',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span style={{ width: 120, fontWeight: 700, fontFamily: 'JetBrains Mono, monospace' }}>{s.word}</span>
                {s.phonetic && <span style={{ color: 'var(--text-secondary)', width: 90, fontFamily: 'JetBrains Mono, monospace' }}>{s.phonetic}</span>}
                <span style={{ color: 'var(--text-secondary)', fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{firstMeaning(s)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {message && <div className="card" style={{ borderColor: 'var(--success)', textAlign: 'center', padding: 12 }}>{message}</div>}

      {results.length > 0 && (
        <div>
          <h2 style={{ fontSize: 16, marginBottom: 12 }}>本地词库结果</h2>
          {results.map(w => {
            const defs = JSON.parse(w.definitions || '[]');
            const exs = JSON.parse(w.examples || '[]');
            const tags = JSON.parse(w.tags || '[]');
            return (
              <div className="card" key={w.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 24, fontWeight: 700, fontFamily: 'JetBrains Mono, monospace' }}>{w.word}</span>
                      {w.phonetic && <span style={{ color: 'var(--text-secondary)', fontFamily: 'JetBrains Mono, monospace' }}>{w.phonetic}</span>}
                      <button className="btn btn-sm btn-secondary" style={{ padding: '2px 6px', fontSize: 11 }} onClick={() => speakWord(w.word)} title="播放发音">🔊</button>
                    </div>
                    {renderDefinitions(defs)}
                    {exs.map((e: string, i: number) => <div key={i} style={{ marginTop: 4, fontSize: 13, color: 'var(--text-secondary)', fontStyle: 'italic' }}>📖 {e}</div>)}
                    {tags.length > 0 && (
                      <div style={{ display: 'flex', gap: 4, marginTop: 6, flexWrap: 'wrap' }}>
                        {tags.map((t: string, i: number) => (
                          <span key={i} style={{ fontSize: 10, padding: '1px 6px', borderRadius: 8, background: 'rgba(226,183,20,0.15)', color: 'var(--accent)' }}>{t}</span>
                        ))}
                      </div>
                    )}
                  </div>
                  <button className="btn btn-sm btn-success" disabled={isAdding} onClick={() => quickAdd(w)}>+ 生词本</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {results.length === 0 && lookupStatus === 'loading' && (
        <div className="card" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
          本地未收录，正在在线查询 "{query.trim()}"...
        </div>
      )}

      {onlineResult && (
        <div className="card fade-in" style={{ borderColor: 'var(--accent)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>在线查询结果 · {onlineResult.provider}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 28, fontWeight: 700, fontFamily: 'JetBrains Mono, monospace' }}>{onlineResult.word}</span>
                {onlineResult.phonetic && <span style={{ color: 'var(--text-secondary)', fontFamily: 'JetBrains Mono, monospace' }}>{onlineResult.phonetic}</span>}
                <button className="btn btn-sm btn-secondary" style={{ padding: '2px 6px', fontSize: 11 }} onClick={() => speakWord(onlineResult.word)} title="播放发音">🔊</button>
              </div>
              <div style={{ marginTop: 10 }}>{renderDefinitions(onlineResult.definitions)}</div>
              {onlineResult.examples.map((e, i) => (
                <div key={i} style={{ marginTop: 8, fontSize: 13, color: 'var(--text-secondary)', fontStyle: 'italic' }}>📖 {e}</div>
              ))}
              {onlineResult.tags.length > 0 && (
                <div style={{ display: 'flex', gap: 4, marginTop: 10, flexWrap: 'wrap' }}>
                  {onlineResult.tags.map((t, i) => (
                    <span key={i} style={{ fontSize: 10, padding: '1px 6px', borderRadius: 8, background: 'rgba(226,183,20,0.15)', color: 'var(--accent)' }}>{t}</span>
                  ))}
                </div>
              )}
            </div>
            <button className="btn btn-primary" disabled={isAdding} onClick={addOnlineResult}>加入生词本</button>
          </div>
        </div>
      )}

      {results.length === 0 && query && lookupStatus === 'disabled' && !showAdd && (
        <div className="empty-state">
          <div className="empty-state-icon">📭</div>
          <div className="empty-state-text">本地未找到 "{query}"，在线查词未启用。</div>
          <button className="btn btn-secondary" onClick={() => setShowAdd(true)}>手动添加</button>
        </div>
      )}

      {results.length === 0 && query && lookupStatus === 'error' && !showAdd && (
        <div className="card" style={{ borderColor: 'var(--danger)' }}>
          <div style={{ marginBottom: 8 }}>在线查询失败</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>{lookupError}</div>
          <button className="btn btn-secondary" onClick={() => setShowAdd(true)}>手动添加</button>
        </div>
      )}

      {showAdd && (
        <div className="card fade-in" style={{ borderColor: 'var(--accent)' }}>
          <h3 style={{ marginBottom: 12 }}>➕ 手动添加单词</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <input className="input" placeholder="单词" value={newWord.word} onChange={e => setNewWord(p => ({ ...p, word: e.target.value }))} />
            <input className="input" placeholder="音标 (可选)" value={newWord.phonetic} onChange={e => setNewWord(p => ({ ...p, phonetic: e.target.value }))} />
            <input className="input" placeholder="中文释义" value={newWord.meaning} onChange={e => setNewWord(p => ({ ...p, meaning: e.target.value }))} />
            <input className="input" placeholder="例句 (可选)" value={newWord.example} onChange={e => setNewWord(p => ({ ...p, example: e.target.value }))} />
            <textarea className="input" placeholder="原文上下文 (可选)" rows={2} value={newWord.context} onChange={e => setNewWord(p => ({ ...p, context: e.target.value }))} style={{ resize: 'vertical' }} />
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button className="btn btn-primary" disabled={isAdding} onClick={addWord}>添加到生词本 (Ctrl+Enter)</button>
              <button className="btn btn-secondary" onClick={() => setShowAdd(false)}>取消</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
