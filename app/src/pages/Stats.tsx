import React, { useState, useEffect } from 'react';
import type { WeeklyStat } from '../types';

export default function Stats() {
  const [data, setData] = useState<any>(null);
  const [weeklyStats, setWeeklyStats] = useState<WeeklyStat[]>([]);
  const [wrongWords, setWrongWords] = useState<any[]>([]);

  useEffect(() => { load(); }, []);

  async function load() {
    try {
      const d = await window.wordIsekai.getDashboard();
      setData(d);
      const ws = await window.wordIsekai.getWeeklyStats();
      setWeeklyStats(ws);
      const mw = await window.wordIsekai.getMostWrongWords(10);
      setWrongWords(mw);
    } catch {}
  }

  if (!data) return <div className="empty-state"><div className="empty-state-icon">⏳</div><div className="empty-state-text">加载中...</div></div>;

  const gs = data.game_state;
  const ts = data.today_stats;
  const accuracy = ts.words_reviewed > 0 ? Math.round((ts.correct_count / ts.words_reviewed) * 100) : 0;

  // 计算7天最大值用于图表缩放
  const maxReviewed = Math.max(1, ...weeklyStats.map(s => s.words_reviewed));

  return (
    <div>
      <h1 className="page-title">📊 学习统计</h1>

      <h2 style={{ fontSize: 16, marginBottom: 12 }}>今日统计</h2>
      <div className="stat-cards">
        <div className="stat-card"><div className="stat-label">新学单词</div><div className="stat-value">{ts.words_added}</div></div>
        <div className="stat-card"><div className="stat-label">复习单词</div><div className="stat-value">{ts.words_reviewed}</div></div>
        <div className="stat-card"><div className="stat-label">正确率</div><div className="stat-value green">{accuracy}%</div></div>
        <div className="stat-card"><div className="stat-label">获得金币</div><div className="stat-value gold">+{ts.coins_earned}</div></div>
      </div>

      <h2 style={{ fontSize: 16, marginBottom: 12, marginTop: 24 }}>总览</h2>
      <div className="stat-cards">
        <div className="stat-card"><div className="stat-label">生词总数</div><div className="stat-value">{data.total_words}</div></div>
        <div className="stat-card"><div className="stat-label">已掌握</div><div className="stat-value green">{data.mastered_words}</div></div>
        <div className="stat-card"><div className="stat-label">总金币</div><div className="stat-value gold">{gs.coins}</div></div>
        <div className="stat-card"><div className="stat-label">最大连击</div><div className="stat-value">{gs.max_combo}</div></div>
        <div className="stat-card"><div className="stat-label">连续学习</div><div className="stat-value">{gs.current_streak_days} 天</div></div>
        <div className="stat-card"><div className="stat-label">最高连续</div><div className="stat-value">{gs.max_streak_days} 天</div></div>
      </div>

      {/* 7天学习趋势 */}
      <h2 style={{ fontSize: 16, marginBottom: 12, marginTop: 24 }}>📈 最近 7 天学习趋势</h2>
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 160, padding: '0 8px' }}>
          {weeklyStats.map((s, i) => {
            const height = maxReviewed > 0 ? Math.round((s.words_reviewed / maxReviewed) * 120) : 0;
            const barHeight = Math.max(4, height);
            const isToday = i === weeklyStats.length - 1;
            return (
              <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{s.words_reviewed > 0 ? s.words_reviewed : ''}</div>
                <div style={{
                  width: '100%', maxWidth: 40, height: barHeight,
                  background: isToday ? 'var(--accent)' : 'var(--border)',
                  borderRadius: '4px 4px 0 0',
                  transition: 'height 0.3s',
                  minHeight: 4,
                }} />
                <div style={{ fontSize: 11, color: isToday ? 'var(--accent)' : 'var(--text-secondary)', fontWeight: isToday ? 700 : 400 }}>
                  {s.day_label}
                </div>
                <div style={{ fontSize: 9, color: 'var(--text-secondary)' }}>{s.date.slice(5)}</div>
              </div>
            );
          })}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, fontSize: 12, color: 'var(--text-secondary)', borderTop: '1px solid var(--border)', paddingTop: 8 }}>
          <span>📊 7天总复习: {weeklyStats.reduce((s, w) => s + w.words_reviewed, 0)} 词</span>
          <span>💰 7天总金币: +{weeklyStats.reduce((s, w) => s + w.coins_earned, 0)}</span>
        </div>
      </div>

      {/* 最常错单词 */}
      {wrongWords.length > 0 && (
        <>
          <h2 style={{ fontSize: 16, marginBottom: 12, marginTop: 24 }}>❌ 最常错单词 Top 10</h2>
          <div className="card" style={{ padding: 0 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', fontSize: 12, color: 'var(--text-secondary)' }}>
                  <th style={{ textAlign: 'left', padding: '8px 12px' }}>单词</th>
                  <th style={{ textAlign: 'center', padding: '8px 12px' }}>错误次数</th>
                  <th style={{ textAlign: 'center', padding: '8px 12px' }}>正确率</th>
                  <th style={{ textAlign: 'center', padding: '8px 12px' }}>复习次数</th>
                </tr>
              </thead>
              <tbody>
                {wrongWords.map((w: any, i: number) => {
                  const defs = JSON.parse(w.definitions || '[]');
                  const acc = w.review_count > 0 ? Math.round((w.correct_count / w.review_count) * 100) : 0;
                  return (
                    <tr key={i} style={{ borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                      <td style={{ padding: '8px 12px' }}>
                        <span style={{ fontWeight: 600, fontFamily: 'JetBrains Mono, monospace' }}>{w.word}</span>
                        {w.phonetic && <span style={{ marginLeft: 8, color: 'var(--text-secondary)', fontSize: 11 }}>{w.phonetic}</span>}
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>{defs[0]?.meaning || ''}</div>
                      </td>
                      <td style={{ textAlign: 'center', padding: '8px 12px', color: 'var(--danger)', fontWeight: 600 }}>{w.wrong_count}</td>
                      <td style={{ textAlign: 'center', padding: '8px 12px' }}>
                        <span style={{ color: acc >= 80 ? 'var(--success)' : acc >= 50 ? 'var(--accent)' : 'var(--danger)' }}>{acc}%</span>
                      </td>
                      <td style={{ textAlign: 'center', padding: '8px 12px', color: 'var(--text-secondary)' }}>{w.review_count}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

    </div>
  );
}
