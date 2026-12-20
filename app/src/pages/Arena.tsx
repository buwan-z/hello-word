import React, { useEffect, useState, useRef } from "react";
import type { Word, ArenaRating } from "../types";

type Question = {
  word: Word;
  options: string[];
  correctIndex: number;
};

type RankTier = {
  name: string;
  key: string;
  icon: string;
  color: string;
  min: number;
  max: number;
  botDifficulty: string;
};

const RANKS: RankTier[] = [
  {
    name: "青铜",
    key: "bronze",
    icon: "🥉",
    color: "#cd7f32",
    min: 0,
    max: 1199,
    botDifficulty: "bronze",
  },
  {
    name: "白银",
    key: "silver",
    icon: "🥈",
    color: "#c0c0c0",
    min: 1200,
    max: 1499,
    botDifficulty: "silver",
  },
  {
    name: "黄金",
    key: "gold",
    icon: "🥇",
    color: "#ffd700",
    min: 1500,
    max: 1799,
    botDifficulty: "gold",
  },
  {
    name: "铂金",
    key: "platinum",
    icon: "💎",
    color: "#00d4aa",
    min: 1800,
    max: 2099,
    botDifficulty: "platinum",
  },
  {
    name: "钻石",
    key: "diamond",
    icon: "💠",
    color: "#b9f2ff",
    min: 2100,
    max: 2499,
    botDifficulty: "diamond",
  },
  {
    name: "王者",
    key: "master",
    icon: "👑",
    color: "#ff6b6b",
    min: 2500,
    max: 9999,
    botDifficulty: "master",
  },
];

function getRank(rating: number): RankTier {
  for (let i = RANKS.length - 1; i >= 0; i--) {
    if (rating >= RANKS[i].min) return RANKS[i];
  }
  return RANKS[0];
}

function getProgress(rating: number): number {
  const rank = getRank(rating);
  const range = rank.max - rank.min + 1;
  return Math.min(100, ((rating - rank.min) / range) * 100);
}

function getNextRank(rank: RankTier): RankTier | null {
  const idx = RANKS.indexOf(rank);
  return idx < RANKS.length - 1 ? RANKS[idx + 1] : null;
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function meaning(word: Word): string {
  try {
    const defs = JSON.parse(word.definitions || "[]");
    return defs[0]?.meaning || "暂无释义";
  } catch {
    return "暂无释义";
  }
}

const BOT_NAMES = [
  "词霸小王子",
  "背词达人",
  "英语小能手",
  "词汇大魔王",
  "单词猎手",
  "记忆大师",
  "词海无涯",
  "字母战士",
];

export default function Arena() {
  const [phase, setPhase] = useState<"idle" | "loading" | "playing" | "done">(
    "idle",
  );
  const [questions, setQuestions] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [correct, setCorrect] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  // Rating from DB
  const [ratingInfo, setRatingInfo] = useState<ArenaRating>({
    rating: 1000,
    max_rating: 1000,
    matches: 0,
    wins: 0,
  });

  // Bot state - stable across renders
  const [botName] = useState(
    () => BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)],
  );
  const [botDisplayRating] = useState(() =>
    Math.max(800, 1000 + Math.floor(Math.random() * 200 - 100)),
  );
  const [botCorrect, setBotCorrect] = useState(0);
  const [botAnswered, setBotAnswered] = useState(0);
  const [botAnswers, setBotAnswers] = useState<number[]>([]);
  const botTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Result
  const [resultDelta, setResultDelta] = useState(0);
  const [resultWon, setResultWon] = useState(false);

  useEffect(() => {
    loadRating();
  }, []);

  useEffect(() => {
    if (phase !== "playing") return;
    const timer = window.setInterval(
      () => setElapsed(Date.now() - startedAt),
      100,
    );
    return () => window.clearInterval(timer);
  }, [phase, startedAt]);

  async function loadRating() {
    const r = await window.wordIsekai.getArenaRating();
    if (r) setRatingInfo(r);
  }

  const currentRank = getRank(ratingInfo.rating);
  const nextRank = getNextRank(currentRank);
  const progress = getProgress(ratingInfo.rating);

  async function start() {
    setPhase("loading");
    const words = await window.wordIsekai.listWords({ limit: 80 });
    const usable = words.filter((w) => meaning(w) !== "暂无释义");
    if (usable.length < 4) {
      setPhase("idle");
      return;
    }
    const picked = shuffle(usable).slice(0, Math.min(10, usable.length));
    const qs = picked.map((word) => {
      const distractors = shuffle(usable.filter((w) => w.id !== word.id))
        .slice(0, 3)
        .map(meaning);
      const options = shuffle([meaning(word), ...distractors]);
      return { word, options, correctIndex: options.indexOf(meaning(word)) };
    });
    setQuestions(qs);
    setIndex(0);
    setSelected(null);
    setCorrect(0);
    setBotCorrect(0);
    setBotAnswered(0);
    setBotAnswers([]);
    setElapsed(0);
    setStartedAt(Date.now());
    setResultDelta(0);
    setResultWon(false);
    setPhase("playing");

    // Call LLM to get bot answers in background
    const wordsList = qs.map((q) => q.word.word);
    const optionsList = qs.map((q) => q.options);
    const botAnswersPromise = window.wordIsekai.arenaBotAnswer(
      wordsList,
      optionsList,
      currentRank.botDifficulty,
    );

    botAnswersPromise.then((answers) => {
      setBotAnswers(answers);
    });
  }

  // Bot auto-answers with delays
  useEffect(() => {
    if (phase !== "playing") return;
    if (botAnswers.length === 0) return;

    const currentIdx = botAnswered;
    if (currentIdx >= botAnswers.length || currentIdx >= questions.length)
      return;

    // Bot answers with random delay 1-4 seconds
    const delay = 1000 + Math.random() * 3000;
    botTimerRef.current = setTimeout(() => {
      const botAnswer = botAnswers[currentIdx];
      const correctIdx = questions[currentIdx].correctIndex;
      // -1 means bot is correct (from simulation), otherwise compare index
      const botIsCorrect = botAnswer === -1 || botAnswer === correctIdx;
      setBotAnswered((prev) => prev + 1);
      if (botIsCorrect) setBotCorrect((prev) => prev + 1);
    }, delay);

    return () => {
      if (botTimerRef.current) clearTimeout(botTimerRef.current);
    };
  }, [phase, botAnswered, botAnswers, questions]);

  function answer(i: number) {
    if (selected !== null) return;
    setSelected(i);
    const ok = i === questions[index].correctIndex;
    if (ok) setCorrect((c) => c + 1);
    window.setTimeout(() => {
      if (index + 1 >= questions.length) {
        finishMatch(correct + (ok ? 1 : 0));
      } else {
        setIndex((i) => i + 1);
        setSelected(null);
      }
    }, 450);
  }

  async function finishMatch(finalCorrect: number) {
    const seconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    // Wait a moment for bot to finish
    await new Promise((r) => setTimeout(r, 500));
    const finalBotCorrect = botCorrect;

    // Rating calculation
    const won = finalCorrect > finalBotCorrect;
    const tie = finalCorrect === finalBotCorrect;
    let delta = 0;
    if (won) delta = Math.max(10, 30 - Math.floor(seconds / 10));
    else if (tie) delta = 0;
    else delta = -Math.max(10, 25 - Math.floor(ratingInfo.rating / 200));

    const newRating = Math.max(800, ratingInfo.rating + delta);
    await window.wordIsekai.updateArenaRating(newRating, won);

    setResultDelta(delta);
    setResultWon(won);
    setElapsed(Date.now() - startedAt);
    setPhase("done");
    loadRating();
  }

  const q = questions[index];
  const seconds = Math.round(elapsed / 1000);

  return (
    <div>
      <h1 className="page-title">⚔️ 单词竞技场</h1>

      {/* 段位信息卡片 */}
      <div className="card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 16,
          }}
        >
          <div style={{ flex: 1 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 8,
              }}
            >
              <span style={{ fontSize: 32 }}>{currentRank.icon}</span>
              <div>
                <div
                  style={{
                    fontSize: 20,
                    fontWeight: 700,
                    color: currentRank.color,
                  }}
                >
                  {currentRank.name}
                </div>
                <div style={{ color: "var(--text-secondary)", fontSize: 13 }}>
                  排位分 {ratingInfo.rating} · 历史最高 {ratingInfo.max_rating}
                </div>
              </div>
            </div>
            {/* 段位进度条 */}
            <div
              style={{
                background: "var(--bg-secondary)",
                borderRadius: 8,
                height: 8,
                overflow: "hidden",
                marginBottom: 4,
              }}
            >
              <div
                style={{
                  width: `${progress}%`,
                  height: "100%",
                  background: `linear-gradient(90deg, ${currentRank.color}, ${currentRank.color}88)`,
                  borderRadius: 8,
                  transition: "width 0.5s ease",
                }}
              />
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 11,
                color: "var(--text-secondary)",
              }}
            >
              <span>{currentRank.min} 分</span>
              {nextRank ? (
                <span>
                  距离 {nextRank.name} 还需{" "}
                  <span style={{ color: "var(--accent)", fontWeight: 600 }}>
                    {nextRank.min - ratingInfo.rating}
                  </span>{" "}
                  分
                </span>
              ) : (
                <span style={{ color: currentRank.color }}>已达最高段位!</span>
              )}
            </div>
          </div>

          <div style={{ textAlign: "right" }}>
            <div
              style={{
                fontSize: 13,
                color: "var(--text-secondary)",
                marginBottom: 4,
              }}
            >
              {ratingInfo.matches} 场 · 胜率{" "}
              {ratingInfo.matches > 0
                ? Math.round((ratingInfo.wins / ratingInfo.matches) * 100)
                : 0}
              %
            </div>
            <button
              className="btn btn-primary"
              onClick={start}
              disabled={phase === "playing"}
            >
              {phase === "playing" ? "对战中..." : "⚔️ 开始匹配"}
            </button>
          </div>
        </div>

        {/* 段位一览 */}
        <div
          style={{
            marginTop: 16,
            display: "grid",
            gridTemplateColumns: "repeat(6, 1fr)",
            gap: 8,
          }}
        >
          {RANKS.map((r) => {
            const isCurrent = r.key === currentRank.key;
            return (
              <div
                key={r.key}
                style={{
                  textAlign: "center",
                  padding: "8px 4px",
                  borderRadius: 8,
                  border: isCurrent
                    ? `2px solid ${r.color}`
                    : "1px solid var(--border)",
                  background: isCurrent ? `${r.color}15` : "transparent",
                  opacity: ratingInfo.rating >= r.min ? 1 : 0.4,
                }}
              >
                <div style={{ fontSize: 20 }}>{r.icon}</div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: isCurrent ? 700 : 400,
                    color: isCurrent ? r.color : "var(--text-secondary)",
                  }}
                >
                  {r.name}
                </div>
                <div style={{ fontSize: 10, color: "var(--text-secondary)" }}>
                  {r.min}+
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 空状态 */}
      {phase === "idle" && (
        <div className="empty-state">
          <div className="empty-state-icon">🏁</div>
          <div className="empty-state-text">准备开始 10 题排位赛</div>
          <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
            与 AI 机器人实时对战，按胜负结果调整排位分。至少需要 4
            个生词才能生成题目。
          </div>
        </div>
      )}

      {/* 加载中 */}
      {phase === "loading" && (
        <div className="empty-state">
          <div className="empty-state-icon">⏳</div>
          <div className="empty-state-text">正在匹配对手...</div>
        </div>
      )}

      {/* 对战中 */}
      {phase === "playing" && q && (
        <div className="review-container fade-in">
          {/* 对战进度栏 */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 16,
              padding: "12px 16px",
              background: "var(--bg-secondary)",
              borderRadius: 12,
              border: "1px solid var(--border)",
            }}
          >
            {/* 玩家 */}
            <div style={{ flex: 1 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  marginBottom: 4,
                }}
              >
                <span style={{ fontSize: 16 }}>🧑</span>
                <span style={{ fontWeight: 600, fontSize: 13 }}>你</span>
                <span
                  style={{
                    fontSize: 12,
                    color: currentRank.color,
                    marginLeft: 4,
                  }}
                >
                  {currentRank.icon} {currentRank.name}
                </span>
              </div>
              <div
                style={{
                  background: "var(--border)",
                  borderRadius: 4,
                  height: 6,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${((index + (selected !== null ? 1 : 0)) / questions.length) * 100}%`,
                    height: "100%",
                    background: "var(--accent)",
                    borderRadius: 4,
                    transition: "width 0.3s ease",
                  }}
                />
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-secondary)",
                  marginTop: 2,
                }}
              >
                {correct}/{index + (selected !== null ? 1 : 0)} 正确 · {seconds}
                s
              </div>
            </div>

            {/* VS */}
            <div
              style={{
                padding: "0 20px",
                fontSize: 18,
                fontWeight: 900,
                color: "var(--danger)",
              }}
            >
              VS
            </div>

            {/* 机器人 */}
            <div style={{ flex: 1, textAlign: "right" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "flex-end",
                  gap: 6,
                  marginBottom: 4,
                }}
              >
                <span
                  style={{
                    fontSize: 12,
                    color: getRank(botDisplayRating).color,
                  }}
                >
                  {getRank(botDisplayRating).icon}{" "}
                  {getRank(botDisplayRating).name}
                </span>
                <span style={{ fontWeight: 600, fontSize: 13 }}>{botName}</span>
                <span style={{ fontSize: 16 }}>🤖</span>
              </div>
              <div
                style={{
                  background: "var(--border)",
                  borderRadius: 4,
                  height: 6,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${(botAnswered / questions.length) * 100}%`,
                    height: "100%",
                    background: "var(--danger)",
                    borderRadius: 4,
                    transition: "width 0.3s ease",
                  }}
                />
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-secondary)",
                  marginTop: 2,
                }}
              >
                {botCorrect}/{botAnswered} 正确
              </div>
            </div>
          </div>

          {/* 题目 */}
          <div className="review-progress">
            <span>
              第 {index + 1} / {questions.length} 题
            </span>
            <span className="combo-display">{seconds}s</span>
          </div>
          <div className="review-word">{q.word.word}</div>
          {q.word.phonetic && (
            <div className="review-phonetic">{q.word.phonetic}</div>
          )}
          <div className="options-grid">
            {q.options.map((option, i) => {
              let cls = "option-btn";
              if (selected !== null) {
                if (i === q.correctIndex) cls += " correct";
                else if (i === selected) cls += " wrong";
                cls += " disabled";
              }
              return (
                <button key={i} className={cls} onClick={() => answer(i)}>
                  <span className="option-label">
                    {String.fromCharCode(65 + i)}.
                  </span>
                  {option}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 结果 */}
      {phase === "done" && (
        <div className="review-result fade-in">
          <div className="result-title">
            {resultWon ? "🎉 胜利!" : "😔 惜败"}
          </div>
          <div className="result-stats">
            <div className="stat-card">
              <div className="stat-label">你的正确</div>
              <div className="stat-value green">
                {correct}/{questions.length}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">{botName}</div>
              <div className="stat-value red">
                {botCorrect}/{questions.length}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">用时</div>
              <div className="stat-value">{seconds}s</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">排位分变化</div>
              <div
                className="stat-value"
                style={{
                  color:
                    resultDelta > 0
                      ? "var(--success)"
                      : resultDelta < 0
                        ? "var(--danger)"
                        : "var(--text-secondary)",
                }}
              >
                {resultDelta > 0 ? "+" : ""}
                {resultDelta}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">当前段位</div>
              <div className="stat-value" style={{ color: currentRank.color }}>
                {currentRank.icon} {currentRank.name}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">排位分</div>
              <div className="stat-value">{ratingInfo.rating}</div>
            </div>
          </div>
          <button className="btn btn-primary" onClick={start}>
            ⚔️ 再来一局
          </button>
        </div>
      )}
    </div>
  );
}
