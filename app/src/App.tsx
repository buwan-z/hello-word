import React, { useState, useEffect } from 'react';
import type { Page } from './types';
import Dashboard from './pages/Dashboard';
import Dictionary from './pages/Dictionary';
import Wordbook from './pages/Wordbook';
import Review from './pages/Review';
import Stats from './pages/Stats';
import Pasture from './pages/Pasture';
import Arena from './pages/Arena';
import Settings from './pages/Settings';
import VoiceConversation from './pages/VoiceConversation';

const navItems: { key: Page; icon: string; label: string; shortcut: string }[] = [
  { key: 'dashboard', icon: '🏠', label: '首页', shortcut: 'Ctrl+1' },
  { key: 'dictionary', icon: '🔍', label: '查词', shortcut: 'Ctrl+2' },
  { key: 'wordbook', icon: '📖', label: '生词本', shortcut: 'Ctrl+3' },
  { key: 'review', icon: '📝', label: '复习', shortcut: 'Ctrl+4' },
  { key: 'stats', icon: '📊', label: '统计', shortcut: 'Ctrl+5' },
  { key: 'pasture', icon: '🐾', label: '牧场', shortcut: 'Ctrl+6' },
  { key: 'arena', icon: '⚔️', label: '竞技场', shortcut: 'Ctrl+7' },
  { key: 'voice', icon: '🎙️', label: 'AI 对话', shortcut: '' },
  { key: 'settings', icon: '⚙️', label: '设置', shortcut: '' },
];

export default function App() {
  const [page, setPage] = useState<Page>('dashboard');
  const [petInfo, setPetInfo] = useState<any>(null);

  useEffect(() => {
    loadPet();
    // 监听全局快捷键导航
    if (window.wordIsekai?.onNavigate) {
      window.wordIsekai.onNavigate((p: string) => {
        if (navItems.some(n => n.key === p)) setPage(p as Page);
      });
    }
  }, []);

  // 应用内键盘快捷键
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Ctrl+1~7 切换页面
      if (e.ctrlKey && !e.shiftKey && !e.altKey) {
        const pageMap: Record<string, Page> = {
          '1': 'dashboard', '2': 'dictionary', '3': 'wordbook',
          '4': 'review', '5': 'stats', '6': 'pasture', '7': 'arena',
        };
        if (pageMap[e.key]) {
          e.preventDefault();
          setPage(pageMap[e.key]);
        }
      }
      // Esc 关闭弹窗（如果有）
      if (e.key === 'Escape') {
        // 通用 Esc 处理，各页面可自行处理
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  async function loadPet() {
    try {
      const pet = await window.wordIsekai?.getPet();
      setPetInfo(pet);
    } catch {}
  }

  const renderPage = () => {
    switch (page) {
      case 'dashboard': return <Dashboard onNavigate={setPage} />;
      case 'dictionary': return <Dictionary />;
      case 'wordbook': return <Wordbook />;
      case 'review': return <Review onComplete={() => { loadPet(); setPage('dashboard'); }} />;
      case 'stats': return <Stats />;
      case 'pasture': return <Pasture />;
      case 'arena': return <Arena />;
      case 'voice': return <VoiceConversation />;
      case 'settings': return <Settings />;
      default: return <Dashboard onNavigate={setPage} />;
    }
  };

  // 计算宠物升级所需经验
  let petExpRequired = 50;
  if (petInfo) {
    if (petInfo.level === 1) petExpRequired = 50;
    else if (petInfo.level === 2) petExpRequired = 100;
    else petExpRequired = petInfo.level * 60;
  }

  return (
    <div className="app-layout">
      <nav className="sidebar">
        <div className="sidebar-title">✨ 单词异世界</div>
        {navItems.map(item => (
          <div
            key={item.key}
            className={`sidebar-item ${page === item.key ? 'active' : ''}`}
            onClick={() => setPage(item.key)}
            title={item.shortcut ? `${item.label} (${item.shortcut})` : item.label}
          >
            <span>{item.icon}</span>
            <span style={{ flex: 1 }}>{item.label}</span>
            {item.shortcut && <span style={{ fontSize: 10, color: 'var(--text-secondary)', opacity: 0.6 }}>{item.shortcut.replace('Ctrl+', '⌃')}</span>}
          </div>
        ))}
        <div className="sidebar-bottom">
          <div className="pet-bar">
            <span className="pet-icon">🐾</span>
            <div className="pet-info">
              <div className="pet-name">{petInfo?.name || '小词灵'} Lv.{petInfo?.level || 1}</div>
              <div className="pet-level">
                ❤️{petInfo?.mood || 80} · EXP {petInfo?.exp || 0}/{petExpRequired}
              </div>
            </div>
          </div>
        </div>
      </nav>
      <main className="main-content fade-in" key={page}>
        {renderPage()}
      </main>
    </div>
  );
}
