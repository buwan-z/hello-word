import React, { useState, useEffect } from 'react';
import type { Word } from '../types';

const MASTERY_LABELS = ['新词', '熟悉', '掌握中', '已掌握', '稳固'];
const MASTERY_COLORS = ['var(--text-secondary)', 'var(--accent)', 'var(--success)', 'var(--success)', '#4fc3f7'];

export default function Wordbook() {
  const [words, setWords] = useState<Word[]>([]);
  const [search, setSearch] = useState('');
  const [filterMastery, setFilterMastery] = useState<number | ''>('');
  const [filterTag, setFilterTag] = useState('');
  const [allTags, setAllTags] = useState<string[]>([]);
  const [editingWord, setEditingWord] = useState<Word | null>(null);
  const [editForm, setEditForm] = useState({ phonetic: '', meaning: '', example: '', tags: '', context: '' });
  const [pendingDelete, setPendingDelete] = useState<Word | null>(null);

  useEffect(() => { loadTags(); }, []);
  useEffect(() => { loadWords(); }, [search, filterMastery, filterTag]);

  async function loadTags() {
    try {
      const tags = await window.wordIsekai.getAllTags();
      setAllTags(tags);
    } catch {}
  }

  async function loadWords() {
    const filter: any = {};
    if (search) filter.search = search;
    if (filterMastery !== '') filter.mastery_level = filterMastery;
    if (filterTag) filter.tag = filterTag;
    const w = await window.wordIsekai.listWords(filter);
    setWords(w);
  }

  async function confirmDeleteWord() {
    if (!pendingDelete) return;
    await window.wordIsekai.deleteWord(pendingDelete.id);
    setPendingDelete(null);
    loadWords();
  }

  function startEdit(w: Word) {
    const defs = JSON.parse(w.definitions || '[]');
    const exs = JSON.parse(w.examples || '[]');
    const tags = JSON.parse(w.tags || '[]');
    setEditingWord(w);
    setEditForm({
      phonetic: w.phonetic || '',
      meaning: defs.map((d: any) => d.meaning).join('; '),
      example: exs.join('\n'),
      tags: tags.join(', '),
      context: w.source_context || '',
    });
  }

  async function saveEdit() {
    if (!editingWord) return;
    const meanings = editForm.meaning.split(';').map(m => m.trim()).filter(Boolean);
    const defs = meanings.map(m => ({ pos: '', meaning: m }));
    const exs = editForm.example.split('\n').map(e => e.trim()).filter(Boolean);
    const tags = editForm.tags.split(',').map(t => t.trim()).filter(Boolean);

    await window.wordIsekai.updateWord(editingWord.id, {
      phonetic: editForm.phonetic,
      definitions: defs,
      examples: exs,
      tags: tags,
      source_context: editForm.context,
    });

    setEditingWord(null);
    loadWords();
    loadTags();
  }

  function cancelEdit() {
    setEditingWord(null);
  }

  function speakWord(word: string) {
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.lang = 'en-US';
      utterance.rate = 0.8;
      speechSynthesis.speak(utterance);
    }
  }

  return (
    <div>
      <h1 className="page-title">📖 生词本</h1>
      
      <div className="search-box">
        <input className="input" placeholder="搜索单词..." value={search} onChange={e => setSearch(e.target.value)} />
        <select className="input" style={{ width: 130, flexShrink: 0 }} value={filterMastery} onChange={e => setFilterMastery(e.target.value === '' ? '' : Number(e.target.value))}>
          <option value="">全部状态</option>
          {MASTERY_LABELS.map((l, i) => <option key={i} value={i}>{l}</option>)}
        </select>
        <select className="input" style={{ width: 130, flexShrink: 0 }} value={filterTag} onChange={e => setFilterTag(e.target.value)}>
          <option value="">全部标签</option>
          {allTags.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>

      {words.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">📚</div>
          <div className="empty-state-text">{search || filterTag || filterMastery !== '' ? '没有匹配的单词' : '还没有添加任何单词'}</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>去查词页面添加你的第一个单词吧！</div>
        </div>
      ) : (
        <div className="word-list">
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>共 {words.length} 个单词</div>
          {words.map(w => {
            const defs = JSON.parse(w.definitions || '[]');
            const exs = JSON.parse(w.examples || '[]');
            const tags = JSON.parse(w.tags || '[]');
            const isEditing = editingWord?.id === w.id;
            const accuracy = w.review_count > 0 ? Math.round((w.correct_count / w.review_count) * 100) : 0;
            
            return (
              <div className="word-item" key={w.id} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                {isEditing ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span style={{ fontSize: 20, fontWeight: 700, fontFamily: 'JetBrains Mono, monospace' }}>{w.word}</span>
                      <input className="input" placeholder="音标" value={editForm.phonetic} onChange={e => setEditForm(p => ({ ...p, phonetic: e.target.value }))} style={{ width: 200 }} />
                    </div>
                    <input className="input" placeholder="中文释义（用分号分隔多个）" value={editForm.meaning} onChange={e => setEditForm(p => ({ ...p, meaning: e.target.value }))} />
                    <textarea className="input" placeholder="例句（每行一个）" rows={2} value={editForm.example} onChange={e => setEditForm(p => ({ ...p, example: e.target.value }))} style={{ resize: 'vertical' }} />
                    <input className="input" placeholder="标签（用逗号分隔）" value={editForm.tags} onChange={e => setEditForm(p => ({ ...p, tags: e.target.value }))} />
                    <textarea className="input" placeholder="原文上下文" rows={2} value={editForm.context} onChange={e => setEditForm(p => ({ ...p, context: e.target.value }))} style={{ resize: 'vertical' }} />
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn btn-primary btn-sm" onClick={saveEdit}>保存</button>
                      <button className="btn btn-secondary btn-sm" onClick={cancelEdit}>取消</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="word-text">{w.word}</span>
                          {w.phonetic && <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontFamily: 'JetBrains Mono, monospace' }}>{w.phonetic}</span>}
                          <button className="btn btn-sm btn-secondary" style={{ padding: '2px 6px', fontSize: 11 }} onClick={() => speakWord(w.word)} title="播放发音">🔊</button>
                        </div>
                        <div className="word-meaning">{defs.map((d: any) => d.meaning).join('; ') || '暂无释义'}</div>
                        {exs.length > 0 && (
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4, fontStyle: 'italic' }}>
                            📖 {exs[0]}
                          </div>
                        )}
                        {w.source_context && (
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4, opacity: 0.7 }}>
                            💬 {w.source_context}
                          </div>
                        )}
                        {tags.length > 0 && (
                          <div style={{ display: 'flex', gap: 4, marginTop: 6, flexWrap: 'wrap' }}>
                            {tags.map((t: string, i: number) => (
                              <span key={i} style={{ fontSize: 10, padding: '1px 6px', borderRadius: 8, background: 'rgba(226,183,20,0.15)', color: 'var(--accent)' }}>{t}</span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="word-meta" style={{ flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                        <span className={`mastery-badge mastery-${w.mastery_level}`}>{MASTERY_LABELS[w.mastery_level]}</span>
                        {w.review_count > 0 && (
                          <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{accuracy}% ({w.correct_count}/{w.review_count})</span>
                        )}
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button className="btn btn-sm btn-secondary" onClick={() => startEdit(w)}>编辑</button>
                          <button className="btn btn-sm btn-danger" onClick={() => setPendingDelete(w)}>删除</button>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {pendingDelete && (
        <div className="modal-backdrop" onMouseDown={() => setPendingDelete(null)}>
          <div className="modal-card fade-in" onMouseDown={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 16 }}>
              <div style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                display: 'grid',
                placeItems: 'center',
                background: 'rgba(255,107,107,0.14)',
                color: 'var(--danger)',
                fontSize: 20,
                flexShrink: 0,
              }}>
                !
              </div>
              <div style={{ flex: 1 }}>
                <h3 style={{ marginBottom: 6 }}>删除单词</h3>
                <div style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
                  确定要从生词本删除 <span style={{ color: 'var(--text-primary)', fontWeight: 700, fontFamily: 'JetBrains Mono, monospace' }}>{pendingDelete.word}</span> 吗？这个操作不会删除历史复习记录。
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn btn-secondary" onClick={() => setPendingDelete(null)}>取消</button>
              <button className="btn btn-danger" onClick={confirmDeleteWord}>删除</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
