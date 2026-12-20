import React, { useState, useEffect } from 'react';
import type { DashboardData, Page } from '../types';

interface Props { onNavigate: (page: Page) => void; }

// 宠物台词系统
const PET_DIALOGUES: Record<string, string[]> = {
  correct: [
    "这个词已经被你收服啦！",
    "太厉害了，又记住一个！",
    "你的词汇量在增长哦~",
    "没错！你越来越强了！",
    "完美！这个词逃不掉了~",
  ],
  wrong: [
    "没关系，下次遇见它我们再赢回来。",
    "这个词有点狡猾，我们下次一定拿下它！",
    "别灰心，记忆需要时间~",
    "每个人都会犯错，重要的是继续努力！",
  ],
  goalComplete: [
    "今天的能量满满，明天也一起继续吧。",
    "目标达成！主人今天超棒的！",
    "又是一天的努力，我为主人骄傲~",
    "太厉害了！今天的任务完美完成！",
  ],
  noStudy: [
    "主人，今天还没有背词哦~",
    "快来快来，今天的目标等着我们！",
    "我在这里等你好久了~",
    "今天也要加油背单词哦！",
  ],
  streakLong: [
    "主人好厉害，已经连续学习 {days} 天了！",
    "连续 {days} 天！主人的意志力太强了！",
    "坚持就是胜利！已连续 {days} 天！",
  ],
  longAbsent: [
    "好久不见，我好想你！",
    "你终于回来了！我差点以为你忘了我~",
    "欢迎回来！让我们重新开始冒险吧！",
  ],
  combo3: [
    "连击！连击！主人太帅了！",
    "COMBO！这种感觉太爽了！",
    "三连击！战斗力在飙升！",
  ],
  combo10: [
    "不可阻挡！！！主人今天状态爆表！",
    "传说中的连击之王！我的主人！",
    "超级连击！主人是最强的词灵师！",
  ],
  idle: [
    "主人好~今天也要一起努力哦！",
    "欢迎来到单词异世界！",
    "有我在，背单词不会孤单~",
  ],
  levelUp: [
    "我升级啦！谢谢主人的陪伴！",
    "变强了！是因为主人的努力呢！",
    "新的等级！我要更努力帮助主人！",
  ],
};

function getRandomDialogue(scene: string, vars?: Record<string, string>): string {
  const lines = PET_DIALOGUES[scene] || PET_DIALOGUES.idle;
  let line = lines[Math.floor(Math.random() * lines.length)];
  if (vars) {
    Object.entries(vars).forEach(([k, v]) => {
      line = line.replace(`{${k}}`, v);
    });
  }
  return line;
}

function getPetScene(data: DashboardData): string {
  const ts = data.today_stats;
  const gs = data.game_state;
  const today = new Date().toISOString().split('T')[0];
  
  if (gs.last_study_date) {
    const diff = Math.floor((new Date(today).getTime() - new Date(gs.last_study_date).getTime()) / (24 * 60 * 60 * 1000));
    if (diff >= 3) return 'longAbsent';
  }
  
  if (gs.current_streak_days >= 7) return 'streakLong';
  if (ts.words_reviewed >= gs.daily_goal && ts.goal_completed) return 'goalComplete';
  if (ts.words_reviewed === 0 && ts.words_added === 0) return 'noStudy';
  if (ts.words_reviewed > 0) return 'correct';
  return 'idle';
}

export default function Dashboard({ onNavigate }: Props) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [petDialogue, setPetDialogue] = useState('');

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    try {
      const d = await window.wordIsekai.getDashboard();
      setData(d);
      if (d) {
        const scene = getPetScene(d);
        const vars: Record<string, string> = { days: String(d.game_state.current_streak_days) };
        setPetDialogue(getRandomDialogue(scene, vars));
      }
    } catch {}
  }

  async function claimReward() {
    const result = await window.wordIsekai.claimDailyReward();
    if (result.success) {
      loadData();
    }
  }

  if (!data) return <div className="empty-state"><div className="empty-state-icon">⏳</div><div className="empty-state-text">加载中...</div></div>;

  const gs = data.game_state;
  const ts = data.today_stats;
  const correctRate = ts.words_reviewed > 0 ? Math.round((ts.correct_count / ts.words_reviewed) * 100) : 0;
  const goalProgress = Math.min(100, Math.round((ts.words_reviewed / gs.daily_goal) * 100));
  const goalMet = ts.words_reviewed >= gs.daily_goal;
  const alreadyClaimed = gs.daily_goal_reward_claimed_date === new Date().toISOString().split('T')[0];

  // 计算宠物升级进度
  let petExpRequired = 50;
  if (data.pet) {
    if (data.pet.level === 1) petExpRequired = 50;
    else if (data.pet.level === 2) petExpRequired = 100;
    else petExpRequired = data.pet.level * 60;
  }
  const petExpProgress = data.pet ? Math.min(100, Math.round((data.pet.exp / petExpRequired) * 100)) : 0;

  return (
    <div>
      <h1 className="page-title">🌅 早上好，词灵师！</h1>

      <div className="stat-cards">
        <div className="stat-card">
          <div className="stat-label">📚 今日目标</div>
          <div className="stat-value">{ts.words_reviewed} / {gs.daily_goal}</div>
          <div style={{background:'var(--border)',borderRadius:4,height:6,marginTop:8}}>
            <div style={{background:'var(--accent)',borderRadius:4,height:6,width:`${goalProgress}%`,transition:'width 0.3s'}} />
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">💰 金币</div>
          <div className="stat-value gold">{gs.coins}</div>
          {ts.coins_earned > 0 && <div style={{fontSize:12,color:'var(--success)',marginTop:4}}>+{ts.coins_earned} 今日</div>}
        </div>
        <div className="stat-card">
          <div className="stat-label">🔥 连续学习</div>
          <div className="stat-value">{gs.current_streak_days} 天</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">✅ 今日正确率</div>
          <div className="stat-value green">{correctRate}%</div>
        </div>
      </div>

      <div className="stat-cards" style={{gridTemplateColumns:'repeat(auto-fit, minmax(120px, 1fr))'}}>
        <div className="stat-card">
          <div className="stat-label">📖 生词总数</div>
          <div className="stat-value" style={{fontSize:20}}>{data.total_words}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">🎯 到期复习</div>
          <div className="stat-value" style={{fontSize:20,color: data.due_words > 0 ? 'var(--danger)' : 'var(--success)'}}>{data.due_words}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">🏆 已掌握</div>
          <div className="stat-value" style={{fontSize:20}}>{data.mastered_words}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">⭐ 最大连击</div>
          <div className="stat-value" style={{fontSize:20}}>{gs.max_combo}</div>
        </div>
      </div>

      {goalMet && !alreadyClaimed && (
        <div className="card" style={{borderColor:'var(--accent)',textAlign:'center'}}>
          <div style={{fontSize:20,marginBottom:8}}>🎉 恭喜完成今日目标！</div>
          <div style={{fontSize:13,color:'var(--text-secondary)',marginBottom:12}}>点击领取金币奖励和宠物经验</div>
          <button className="btn btn-primary" onClick={claimReward}>领取奖励 💰</button>
        </div>
      )}

      <h2 style={{fontSize:16,marginBottom:12,marginTop:20}}>⚡ 快捷入口</h2>
      <div className="quick-actions">
        <div className="quick-action" onClick={() => onNavigate('dictionary')}>
          <span className="quick-action-icon">🔍</span>
          <span className="quick-action-label">查词</span>
        </div>
        <div className="quick-action" onClick={() => onNavigate('wordbook')}>
          <span className="quick-action-icon">📖</span>
          <span className="quick-action-label">生词本</span>
        </div>
        <div className="quick-action" onClick={() => onNavigate('review')}>
          <span className="quick-action-icon">📝</span>
          <span className="quick-action-label">开始复习</span>
          {data.due_words > 0 && <span style={{fontSize:11,color:'var(--danger)'}}>{data.due_words} 词待复习</span>}
        </div>
        <div className="quick-action" onClick={() => onNavigate('stats')}>
          <span className="quick-action-icon">📊</span>
          <span className="quick-action-label">统计</span>
        </div>
      </div>

      {data.pet && (
        <div className="pet-section">
          <span className="pet-avatar">🐾</span>
          <div style={{flex:1}}>
            <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:4}}>
              <span style={{fontWeight:600}}>{data.pet.name}</span>
              <span style={{fontSize:12,padding:'2px 8px',borderRadius:8,background:'rgba(226,183,20,0.2)',color:'var(--accent)',fontWeight:600}}>Lv.{data.pet.level}</span>
            </div>
            <div style={{fontSize:12,color:'var(--text-secondary)',marginBottom:8}}>
              EXP: {data.pet.exp} / {petExpRequired} · 心情: {data.pet.mood}/100 · 亲密度: {data.pet.intimacy}/100
            </div>
            <div style={{display:'flex',gap:8,alignItems:'center',marginBottom:4}}>
              <span style={{fontSize:11,color:'var(--text-secondary)',width:30}}>经验</span>
              <div style={{flex:1,background:'var(--border)',borderRadius:4,height:6}}>
                <div style={{width:`${petExpProgress}%`,background:'var(--accent)',height:6,borderRadius:4,transition:'width 0.3s'}} />
              </div>
            </div>
            <div style={{display:'flex',gap:8,alignItems:'center',marginBottom:4}}>
              <span style={{fontSize:11,color:'var(--text-secondary)',width:30}}>心情</span>
              <div style={{flex:1,background:'var(--border)',borderRadius:4,height:6}}>
                <div style={{width:`${data.pet.mood}%`,background:data.pet.mood > 60 ? 'var(--success)' : 'var(--danger)',height:6,borderRadius:4,transition:'width 0.3s'}} />
              </div>
            </div>
            <div style={{display:'flex',gap:8,alignItems:'center'}}>
              <span style={{fontSize:11,color:'var(--text-secondary)',width:30}}>亲密度</span>
              <div style={{flex:1,background:'var(--border)',borderRadius:4,height:6}}>
                <div style={{width:`${data.pet.intimacy}%`,background:'#4fc3f7',height:6,borderRadius:4,transition:'width 0.3s'}} />
              </div>
            </div>
          </div>
          <div className="pet-dialog">
            "{petDialogue}"
          </div>
        </div>
      )}
    </div>
  );
}