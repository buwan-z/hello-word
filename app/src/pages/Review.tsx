import React, { useState, useEffect, useCallback } from 'react';
import type { Word } from '../types';

interface Props { onComplete?: () => void; }

interface QuizQuestion {
  word: Word;
  options: string[];
  correctIndex: number;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function getDefinition(w: Word): string {
  try { const d = JSON.parse(w.definitions || '[]'); return d[0]?.meaning || '暂无释义'; } catch { return '暂无释义'; }
}

const PET_CORRECT = ["太厉害了！", "答对啦！", "你越来越强了！", "这个词被你征服了！", "完美！"];
const PET_WRONG = ["没关系，下次一定行！", "别灰心~", "这个词有点狡猾呢...", "记忆需要时间，加油！"];
const PET_COMBO3 = ["连击！连击！", "COMBO！太帅了！", "三连击！"];
const PET_COMBO10 = ["不可阻挡！！！", "传说中的连击之王！", "超级连击！状态爆表！"];
const PET_LEVEL_UP = ["我升级啦！谢谢主人！", "变强了！因为主人的努力！", "新等级！更努力帮助主人！"];

function randomPick(arr: string[]): string {
  return arr[Math.floor(Math.random() * arr.length)];
}

function speakWord(word: string) {
  if ('speechSynthesis' in window) {
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = 'en-US';
    utterance.rate = 0.8;
    speechSynthesis.speak(utterance);
  }
}

export default function Review({ onComplete }: Props) {
  const [words, setWords] = useState<Word[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [quiz, setQuiz] = useState<QuizQuestion | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [result, setResult] = useState<any>(null);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [results, setResults] = useState<any[]>([]);
  const [phase, setPhase] = useState<'loading' | 'quiz' | 'done'>('loading');
  const [noWords, setNoWords] = useState(false);
  const [petLine, setPetLine] = useState('');
  const [showLevelUp, setShowLevelUp] = useState(false);
  const [questionStartTime, setQuestionStartTime] = useState(0);

  useEffect(() => { loadWords(); }, []);

  async function loadWords() {
    const due = await window.wordIsekai.getDueReviewWords(20);
    if (due.length === 0) { setNoWords(true); setPhase('done'); return; }
    setWords(due);
    setPhase('quiz');
    generateQuiz(due, 0);
  }

  const generateQuiz = useCallback((wordList: Word[], idx: number) => {
    if (idx >= wordList.length) { setPhase('done'); return; }
    const w = wordList[idx];
    const correct = getDefinition(w);
    const others = wordList.filter((_, i) => i !== idx);
    let distractors = shuffle(others).slice(0, 3).map(getDefinition);
    const fallbacks = ['稀有的', '复杂的', '短暂的', '模糊的', '巨大的', '微小的', '明亮的', '黑暗的', '温暖的', '寒冷的', '勇敢的', '聪明的', '缓慢的', '快速的', '安静的', '嘈杂的', '美丽的', '丑陋的', '丰富的', '贫乏的'];
    while (distractors.length < 3) {
      const f = fallbacks[Math.floor(Math.random() * fallbacks.length)];
      if (!distractors.includes(f) && f !== correct) distractors.push(f);
    }
    const allOptions = shuffle([correct, ...distractors.slice(0, 3)]);
    const correctIndex = allOptions.indexOf(correct);
    setQuiz({ word: w, options: allOptions, correctIndex });
    setSelected(null);
    setResult(null);
    setPetLine('');
    setShowLevelUp(false);
    setQuestionStartTime(Date.now());
  }, []);

  async function handleAnswer(optIdx: number) {
    if (selected !== null || !quiz) return;
    setSelected(optIdx);
    const isCorrect = optIdx === quiz.correctIndex;
    const responseTime = Date.now() - questionStartTime;
    const r = await window.wordIsekai.submitReviewAnswer({
      word_id: quiz.word.id,
      is_correct: isCorrect,
      selected_answer: quiz.options[optIdx],
      correct_answer: quiz.options[quiz.correctIndex],
      response_time_ms: responseTime,
    });
    setResult(r);

    if (isCorrect) {
      const newCombo = combo + 1;
      setCombo(newCombo);
      setMaxCombo(prev => Math.max(prev, newCombo));
      if (newCombo >= 10) setPetLine(randomPick(PET_COMBO10));
      else if (newCombo >= 3) setPetLine(randomPick(PET_COMBO3));
      else setPetLine(randomPick(PET_CORRECT));
      if (r?.pet_leveled) {
        setShowLevelUp(true);
        setPetLine(randomPick(PET_LEVEL_UP));
      }
    } else {
      setCombo(0);
      setPetLine(randomPick(PET_WRONG));
    }

    setResults(prev => [...prev, { word: quiz.word.word, is_correct: isCorrect, coins: r?.coins_earned || 0 }]);

    // TTS: 答完后朗读正确单词
    try { speakWord(quiz.word.word); } catch {}
  }

  function nextQuestion() {
    const nextIdx = currentIndex + 1;
    setCurrentIndex(nextIdx);
    generateQuiz(words, nextIdx);
  }

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (phase === 'quiz' && selected === null) {
        if (e.key >= '1' && e.key <= '4') handleAnswer(Number(e.key) - 1);
      } else if (phase === 'quiz' && selected !== null) {
        if (e.key === 'Enter') nextQuestion();
      }
      if (e.key === ' ' && phase === 'quiz' && quiz) {
        e.preventDefault();
        speakWord(quiz.word.word);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  if (noWords) {
    return (
      <div className="review-container">
        <div className="empty-state">
          <div className="empty-state-icon">🎉</div>
          <div className="empty-state-text">没有需要复习的单词</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>去查词页面添加新单词，或等待复习时间到达</div>
        </div>
      </div>
    );
  }

  if (phase === 'loading') {
    return <div className="review-container"><div className="empty-state"><div className="empty-state-icon">⏳</div><div className="empty-state-text">加载中...</div></div></div>;
  }

  if (phase === 'done') {
    const correctCount = results.filter(r => r.is_correct).length;
    const totalCoins = results.reduce((s, r) => s + r.coins, 0);
    const accuracy = results.length > 0 ? Math.round((correctCount / results.length) * 100) : 0;
    return (
      <div className="review-container">
        <div className="review-result fade-in">
          <div className="result-title">🏁 复习完成！</div>
          <div className="result-stats">
            <div className="stat-card"><div className="stat-label">复习词数</div><div className="stat-value">{results.length}</div></div>
            <div className="stat-card"><div className="stat-label">正确率</div><div className="stat-value green">{accuracy}%</div></div>
            <div className="stat-card"><div className="stat-label">获得金币</div><div className="stat-value gold">+{totalCoins}</div></div>
            <div className="stat-card"><div className="stat-label">最大连击</div><div className="stat-value">{maxCombo}</div></div>
          </div>
          <div className="pet-section" style={{ justifyContent: 'center', marginBottom: 20 }}>
            <span className="pet-avatar">🐾</span>
            <div className="pet-dialog">
              "{accuracy >= 80 ? randomPick(PET_CORRECT) : '今天也很努力了，明天继续加油！'}"
            </div>
          </div>
          <div>
            <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 12 }}>答题详情</div>
            {results.map((r, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)', fontSize: 14 }}>
                <span>{r.word}</span>
                <span style={{ color: r.is_correct ? 'var(--success)' : 'var(--danger)' }}>{r.is_correct ? '✅' : '❌'} {r.coins > 0 ? `+${r.coins}💰` : ''}</span>
              </div>
            ))}
          </div>
          {onComplete && <button className="btn btn-primary" style={{ marginTop: 20 }} onClick={onComplete}>返回首页</button>}
        </div>
      </div>
    );
  }

  if (!quiz) return null;

  return (
    <div className="review-container fade-in">
      <div className="review-progress">
        <span>第 {currentIndex + 1} / {words.length} 题</span>
        <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          按 1-4 选择 · Enter 下一题 · Space 发音
        </span>
        <span className={`combo-display ${combo >= 5 ? 'hot' : ''}`}>
          {combo > 0 ? `🔥 连击 x${combo}` : ''}
        </span>
      </div>

      <div className="review-word">{quiz.word.word}</div>
      {quiz.word.phonetic && <div className="review-phonetic">{quiz.word.phonetic}</div>}
      <button className="btn btn-sm btn-secondary" style={{ marginBottom: 24 }} onClick={() => speakWord(quiz.word.word)}>
        🔊 播放发音 (Space)
      </button>

      <div className="options-grid">
        {quiz.options.map((opt, idx) => {
          let cls = 'option-btn';
          if (selected !== null) {
            if (idx === quiz.correctIndex) cls += ' correct';
            else if (idx === selected) cls += ' wrong';
            cls += ' disabled';
          }
          return (
            <button key={idx} className={cls} onClick={() => handleAnswer(idx)}>
              <span className="option-label">{String.fromCharCode(65 + idx)}.</span> {opt}
            </button>
          );
        })}
      </div>

      {selected !== null && result && (
        <div className="fade-in" style={{ marginTop: 16 }}>
          <div style={{ fontSize: 16, marginBottom: 8, color: result.is_correct ? 'var(--success)' : 'var(--danger)' }}>
            {result.is_correct ? '✅ 正确！' : '❌ 错误'} {result.coins_earned > 0 ? `+${result.coins_earned} 💰` : ''}
          </div>
          {result.is_correct && combo >= 3 && <div style={{ color: 'var(--accent)', fontWeight: 700, fontSize: 18, marginBottom: 8 }}>🔥 COMBO x{combo}!</div>}
          {showLevelUp && (
            <div style={{ color: '#4fc3f7', fontWeight: 700, fontSize: 16, marginBottom: 8, animation: 'bounce 0.3s ease' }}>🎉 宠物升级了！</div>
          )}
          {petLine && (
            <div className="pet-section" style={{ justifyContent: 'center', marginBottom: 16, marginTop: 8 }}>
              <span className="pet-avatar" style={{ fontSize: 24 }}>🐾</span>
              <div className="pet-dialog">"{petLine}"</div>
            </div>
          )}
          <button className="btn btn-primary" onClick={nextQuestion}>
            {currentIndex + 1 < words.length ? '下一题 →' : '查看结果'}
          </button>
        </div>
      )}
    </div>
  );
}