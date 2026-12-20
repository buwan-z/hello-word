import { ipcMain } from "electron";
import { getDb, checkPetLevelUp } from "./db";
import { lookupWordOnline } from "./lookup";
import { getEcdictStatus, importEcdictCsv, searchEcdict } from "./ecdict";
import { v4 as uuidv4 } from "uuid";

export function registerIpcHandlers() {
  // ---- 词典查询 ----
  ipcMain.handle("searchDictionary", (_event, query: string) => {
    const db = getDb();
    if (!db) return [];
    // 优先匹配以 query 开头的词，再匹配包含的词
    const rows = db
      .prepare(
        `SELECT * FROM words WHERE word LIKE ? OR word LIKE ? ORDER BY CASE WHEN word LIKE ? THEN 0 ELSE 1 END, word ASC LIMIT 20`,
      )
      .all(`${query}%`, `%${query}%`, `${query}%`);
    const wordSet = new Set(
      (rows as any[]).map((r) => String(r.word).toLowerCase()),
    );
    const ecdictRows = searchEcdict(db, query, 20).filter(
      (r) => !wordSet.has(r.word.toLowerCase()),
    );
    return [...(rows as any[]), ...ecdictRows].slice(0, 20);
  });

  ipcMain.handle("getEcdictStatus", () => {
    const db = getDb();
    if (!db) return null;
    return getEcdictStatus(db);
  });

  ipcMain.handle("importEcdict", (_event, csvPath?: string) => {
    const db = getDb();
    if (!db) return null;
    return importEcdictCsv(db, csvPath);
  });

  // ---- 在线查词 ----
  ipcMain.handle("lookupWordOnline", async (_event, query: string) => {
    const db = getDb();
    if (!db) return null;
    return lookupWordOnline(db, query);
  });

  // ---- 添加单词 ----
  ipcMain.handle("addWord", (_event, input: any) => {
    const db = getDb();
    if (!db) return null;
    const now = new Date().toISOString();
    const id = uuidv4();
    const nextReview =
      input.add_to_review === false ? null : input.next_review_at || now;
    try {
      db.prepare(
        `
        INSERT INTO words (id, word, phonetic, definitions, examples, tags, source_type, source_context, added_at, updated_at, next_review_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      ).run(
        id,
        input.word.toLowerCase().trim(),
        input.phonetic || "",
        JSON.stringify(input.definitions || []),
        JSON.stringify(input.examples || []),
        JSON.stringify(input.tags || []),
        input.source_type || "manual",
        input.source_context || "",
        now,
        now,
        nextReview,
      );
      // 更新金币（仅手动/字典来源，导入不给金币）
      if (input.source_type !== "import") {
        db.prepare(
          `UPDATE game_state SET coins = coins + 2, updated_at = ? WHERE id = 'default'`,
        ).run(now);
      }
      // 更新今日统计
      const today = now.split("T")[0];
      db.prepare(
        `INSERT INTO daily_stats (date, words_added, updated_at) VALUES (?, 1, ?) ON CONFLICT(date) DO UPDATE SET words_added = words_added + 1, updated_at = ?`,
      ).run(today, now, now);
      // 宠物经验
      db.prepare(
        `UPDATE pets SET exp = exp + 1, updated_at = ? WHERE is_active = 1`,
      ).run(now);
      // 检查宠物升级
      checkPetLevelUp();
      return db.prepare("SELECT * FROM words WHERE id = ?").get(id);
    } catch (e: any) {
      if (e.message?.includes("UNIQUE")) {
        return db
          .prepare("SELECT * FROM words WHERE word = ?")
          .get(input.word.toLowerCase().trim());
      }
      throw e;
    }
  });

  // ---- 更新单词 ----
  ipcMain.handle("updateWord", (_event, id: string, input: any) => {
    const db = getDb();
    if (!db) return null;
    const now = new Date().toISOString();
    const sets: string[] = ["updated_at = ?"];
    const values: any[] = [now];
    if (input.phonetic !== undefined) {
      sets.push("phonetic = ?");
      values.push(input.phonetic);
    }
    if (input.definitions !== undefined) {
      sets.push("definitions = ?");
      values.push(
        typeof input.definitions === "string"
          ? input.definitions
          : JSON.stringify(input.definitions),
      );
    }
    if (input.examples !== undefined) {
      sets.push("examples = ?");
      values.push(
        typeof input.examples === "string"
          ? input.examples
          : JSON.stringify(input.examples),
      );
    }
    if (input.tags !== undefined) {
      sets.push("tags = ?");
      values.push(
        typeof input.tags === "string"
          ? input.tags
          : JSON.stringify(input.tags),
      );
    }
    if (input.source_context !== undefined) {
      sets.push("source_context = ?");
      values.push(input.source_context);
    }
    values.push(id);
    db.prepare(`UPDATE words SET ${sets.join(", ")} WHERE id = ?`).run(
      ...values,
    );
    return db.prepare("SELECT * FROM words WHERE id = ?").get(id);
  });

  // ---- 删除单词 ----
  ipcMain.handle("deleteWord", (_event, id: string) => {
    const db = getDb();
    if (!db) return;
    db.prepare(
      "UPDATE words SET is_archived = 1, updated_at = ? WHERE id = ?",
    ).run(new Date().toISOString(), id);
  });

  // ---- 获取单词列表 ----
  ipcMain.handle("listWords", (_event, filter: any) => {
    const db = getDb();
    if (!db) return [];
    let sql = "SELECT * FROM words WHERE is_archived = 0";
    const params: any[] = [];
    if (filter?.search) {
      sql += " AND word LIKE ?";
      params.push(`%${filter.search}%`);
    }
    if (filter?.mastery_level !== undefined && filter?.mastery_level !== "") {
      sql += " AND mastery_level = ?";
      params.push(filter.mastery_level);
    }
    if (filter?.tag) {
      sql += " AND tags LIKE ?";
      params.push(`%${filter.tag}%`);
    }
    if (filter?.source_type) {
      sql += " AND source_type = ?";
      params.push(filter.source_type);
    }
    sql += " ORDER BY added_at DESC";
    if (filter?.limit) {
      sql += " LIMIT ?";
      params.push(filter.limit);
    }
    return db.prepare(sql).all(...params);
  });

  // ---- 获取所有标签 ----
  ipcMain.handle("getAllTags", () => {
    const db = getDb();
    if (!db) return [];
    const rows = db
      .prepare("SELECT tags FROM words WHERE is_archived = 0")
      .all() as any[];
    const tagSet = new Set<string>();
    rows.forEach((r) => {
      try {
        const tags = JSON.parse(r.tags || "[]");
        tags.forEach((t: string) => tagSet.add(t));
      } catch {}
    });
    return Array.from(tagSet).sort();
  });

  // ---- 获取到期复习词 ----
  ipcMain.handle("getDueReviewWords", (_event, limit: number) => {
    const db = getDb();
    if (!db) return [];
    const now = new Date().toISOString();
    return db
      .prepare(
        `
      SELECT * FROM words 
      WHERE is_archived = 0 AND (next_review_at <= ? OR next_review_at IS NULL)
      ORDER BY 
        CASE WHEN review_count = 0 THEN 0 ELSE 1 END,
        next_review_at ASC
      LIMIT ?
    `,
      )
      .all(now, limit || 20);
  });

  // ---- 提交复习答案 ----
  ipcMain.handle("submitReviewAnswer", (_event, input: any) => {
    const db = getDb();
    if (!db) return null;
    const now = new Date().toISOString();
    const today = now.split("T")[0];
    const word = db
      .prepare("SELECT * FROM words WHERE id = ?")
      .get(input.word_id) as any;
    if (!word) return null;

    const isCorrect = input.is_correct ? 1 : 0;
    let coinsEarned = 0;
    let comboAfter = 0;

    // 获取当前连击
    const gameState = db
      .prepare("SELECT * FROM game_state WHERE id = ?")
      .get("default") as any;

    if (isCorrect) {
      // SM-2 算法更新
      let reps = word.repetitions + 1;
      let ef = Math.min(3.0, word.ease_factor + 0.05);
      let interval: number;
      if (word.repetitions === 0) interval = 1;
      else if (word.repetitions === 1) interval = 3;
      else if (word.repetitions === 2) interval = 7;
      else interval = Math.round(word.interval_days * ef);

      const nextReview = new Date(
        Date.now() + interval * 24 * 60 * 60 * 1000,
      ).toISOString();
      db.prepare(
        `UPDATE words SET repetitions = ?, ease_factor = ?, interval_days = ?, next_review_at = ?, last_review_at = ?, review_count = review_count + 1, correct_count = correct_count + 1, updated_at = ? WHERE id = ?`,
      ).run(reps, ef, interval, nextReview, now, now, input.word_id);

      // 连击
      comboAfter = gameState.current_combo + 1;
      coinsEarned = 3; // 基础答对奖励
      // 连击奖励
      if (comboAfter === 3) coinsEarned += 5;
      else if (comboAfter === 5) coinsEarned += 10;
      else if (comboAfter === 10) coinsEarned += 25;

      db.prepare(
        `UPDATE game_state SET current_combo = ?, max_combo = MAX(max_combo, ?), coins = coins + ?, updated_at = ? WHERE id = 'default'`,
      ).run(comboAfter, comboAfter, coinsEarned, now);
      // 宠物经验
      db.prepare(
        `UPDATE pets SET exp = exp + 2, updated_at = ? WHERE is_active = 1`,
      ).run(now);
    } else {
      // 答错
      const nextReview = new Date(
        Date.now() + 24 * 60 * 60 * 1000,
      ).toISOString();
      const newEf = Math.max(1.3, word.ease_factor - 0.2);
      db.prepare(
        `UPDATE words SET repetitions = 0, ease_factor = ?, interval_days = 1, next_review_at = ?, last_review_at = ?, review_count = review_count + 1, updated_at = ? WHERE id = ?`,
      ).run(newEf, nextReview, now, now, input.word_id);
      db.prepare(
        `UPDATE game_state SET current_combo = 0, updated_at = ? WHERE id = 'default'`,
      ).run(now);
    }

    // 记录复习日志
    const logId = uuidv4();
    db.prepare(
      `INSERT INTO review_logs (id, word_id, review_type, question_type, is_correct, selected_answer, correct_answer, response_time_ms, combo_after_answer, coins_earned, created_at) VALUES (?, ?, 'daily', 'en_to_cn', ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      logId,
      input.word_id,
      isCorrect,
      input.selected_answer,
      input.correct_answer,
      input.response_time_ms || 0,
      comboAfter,
      coinsEarned,
      now,
    );

    // 更新今日统计
    if (isCorrect) {
      db.prepare(
        `INSERT INTO daily_stats (date, words_reviewed, correct_count, coins_earned, max_combo, updated_at) VALUES (?, 1, 1, ?, ?, ?) ON CONFLICT(date) DO UPDATE SET words_reviewed = words_reviewed + 1, correct_count = correct_count + 1, coins_earned = coins_earned + ?, max_combo = MAX(max_combo, ?), updated_at = ?`,
      ).run(today, coinsEarned, comboAfter, now, coinsEarned, comboAfter, now);
    } else {
      db.prepare(
        `INSERT INTO daily_stats (date, words_reviewed, wrong_count, updated_at) VALUES (?, 1, 1, ?) ON CONFLICT(date) DO UPDATE SET words_reviewed = words_reviewed + 1, wrong_count = wrong_count + 1, updated_at = ?`,
      ).run(today, now, now);
    }

    // 更新连续学习天数
    if (gameState.last_study_date !== today) {
      const lastDate = gameState.last_study_date
        ? new Date(gameState.last_study_date)
        : null;
      const todayDate = new Date(today);
      let newStreak = 1;
      if (lastDate) {
        const diff = Math.floor(
          (todayDate.getTime() - lastDate.getTime()) / (24 * 60 * 60 * 1000),
        );
        if (diff === 1) {
          newStreak = gameState.current_streak_days + 1;
        }
        // diff > 1 means streak broken, start fresh at 1
      }
      db.prepare(
        `UPDATE game_state SET last_study_date = ?, current_streak_days = ?, max_streak_days = MAX(max_streak_days, ?), updated_at = ? WHERE id = 'default'`,
      ).run(today, newStreak, newStreak, now);
    }

    // 更新掌握等级
    const updatedWord = db
      .prepare("SELECT * FROM words WHERE id = ?")
      .get(input.word_id) as any;
    let mastery = 0;
    const accuracy =
      updatedWord.review_count > 0
        ? updatedWord.correct_count / updatedWord.review_count
        : 0;
    if (updatedWord.correct_count >= 5 && accuracy >= 0.8) {
      // 检查是否最近间隔 >= 30 天
      if (updatedWord.interval_days >= 30) mastery = 4;
      else mastery = 3;
    } else if (updatedWord.correct_count >= 3 && accuracy >= 0.7) mastery = 2;
    else if (updatedWord.correct_count >= 1) mastery = 1;
    db.prepare("UPDATE words SET mastery_level = ? WHERE id = ?").run(
      mastery,
      input.word_id,
    );

    // 检查宠物升级
    const petResult = checkPetLevelUp();

    return {
      is_correct: !!isCorrect,
      coins_earned: coinsEarned,
      combo: comboAfter,
      pet_leveled: petResult?.leveled || false,
    };
  });

  // ---- Dashboard ----
  ipcMain.handle("getDashboard", () => {
    const db = getDb();
    if (!db) return null;
    const now = new Date().toISOString();
    const today = now.split("T")[0];
    const gameState = db
      .prepare("SELECT * FROM game_state WHERE id = ?")
      .get("default");
    const pet = db.prepare("SELECT * FROM pets WHERE is_active = 1").get();
    const totalWords = db
      .prepare("SELECT COUNT(*) as count FROM words WHERE is_archived = 0")
      .get() as any;
    const masteredWords = db
      .prepare(
        "SELECT COUNT(*) as count FROM words WHERE is_archived = 0 AND mastery_level >= 3",
      )
      .get() as any;
    const dueWords = db
      .prepare(
        "SELECT COUNT(*) as count FROM words WHERE is_archived = 0 AND (next_review_at <= ? OR next_review_at IS NULL)",
      )
      .get(now) as any;
    const todayStats = db
      .prepare("SELECT * FROM daily_stats WHERE date = ?")
      .get(today) as any;

    return {
      game_state: gameState,
      pet,
      total_words: totalWords?.count || 0,
      mastered_words: masteredWords?.count || 0,
      due_words: dueWords?.count || 0,
      today_stats: todayStats || {
        date: today,
        words_added: 0,
        words_reviewed: 0,
        correct_count: 0,
        wrong_count: 0,
        coins_earned: 0,
        max_combo: 0,
        goal_completed: 0,
      },
    };
  });

  // ---- 获取宠物 ----
  ipcMain.handle("getPet", () => {
    const db = getDb();
    if (!db) return null;
    const pet = db
      .prepare("SELECT * FROM pets WHERE is_active = 1")
      .get() as any;
    if (!pet) return null;

    // 计算升级所需经验
    let expRequired: number;
    if (pet.level === 1) expRequired = 50;
    else if (pet.level === 2) expRequired = 100;
    else expRequired = pet.level * 60;

    return { ...pet, exp_required: expRequired };
  });

  ipcMain.handle("purchasePetItem", (_event, item: any) => {
    const db = getDb();
    if (!db) return { success: false, reason: "db_unavailable" };
    const now = new Date().toISOString();
    const price = Number(item?.price || 0);
    const mood = Number(item?.mood || 0);
    const intimacy = Number(item?.intimacy || 0);
    const exp = Number(item?.exp || 0);
    const gameState = db
      .prepare("SELECT coins FROM game_state WHERE id = ?")
      .get("default") as any;
    if (!gameState || gameState.coins < price) {
      return {
        success: false,
        reason: "not_enough_coins",
        coins: gameState?.coins || 0,
      };
    }
    db.prepare(
      "UPDATE game_state SET coins = coins - ?, updated_at = ? WHERE id = ?",
    ).run(price, now, "default");
    db.prepare(
      `
      UPDATE pets
      SET mood = MIN(100, mood + ?),
          intimacy = MIN(100, intimacy + ?),
          exp = exp + ?,
          updated_at = ?
      WHERE is_active = 1
    `,
    ).run(mood, intimacy, exp, now);
    checkPetLevelUp();
    return {
      success: true,
      game_state: db
        .prepare("SELECT * FROM game_state WHERE id = ?")
        .get("default"),
      pet: db.prepare("SELECT * FROM pets WHERE is_active = 1").get(),
    };
  });

  // ---- 获取设置 ----
  ipcMain.handle("getSettings", () => {
    const db = getDb();
    if (!db) return {};
    const rows = db.prepare("SELECT key, value FROM settings").all() as any[];
    const settings: Record<string, string> = {};
    rows.forEach((r) => (settings[r.key] = r.value));
    return settings;
  });

  // ---- 更新设置 ----
  ipcMain.handle("updateSettings", (_event, input: Record<string, string>) => {
    const db = getDb();
    if (!db) return {};
    const now = new Date().toISOString();
    const stmt = db.prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = ?`,
    );
    for (const [key, value] of Object.entries(input)) {
      stmt.run(key, value, now, value, now);
    }

    // 同步 daily_goal 到 game_state
    if (input.daily_goal !== undefined) {
      db.prepare(
        "UPDATE game_state SET daily_goal = ?, updated_at = ? WHERE id = ?",
      ).run(parseInt(input.daily_goal), now, "default");
    }

    return input;
  });

  // ---- 签到奖励 ----
  ipcMain.handle("claimDailyReward", () => {
    const db = getDb();
    if (!db) return { success: false };
    const now = new Date().toISOString();
    const today = now.split("T")[0];
    const gs = db
      .prepare("SELECT * FROM game_state WHERE id = ?")
      .get("default") as any;
    if (gs.daily_goal_reward_claimed_date === today)
      return { success: false, reason: "already_claimed" };

    const todayStats = db
      .prepare("SELECT * FROM daily_stats WHERE date = ?")
      .get(today) as any;
    if (!todayStats || todayStats.words_reviewed < gs.daily_goal)
      return { success: false, reason: "goal_not_met" };

    // 发放奖励
    const streakDays =
      gs.last_study_date === today
        ? gs.current_streak_days
        : gs.current_streak_days + 1;
    const streakReward = Math.min(100, 10 + (streakDays - 1) * 5);
    const totalReward = 20 + streakReward; // 目标奖励 + 连续学习奖励

    db.prepare(
      `UPDATE game_state SET coins = coins + ?, daily_goal_reward_claimed_date = ?, current_streak_days = ?, max_streak_days = MAX(max_streak_days, ?), last_study_date = ?, updated_at = ? WHERE id = 'default'`,
    ).run(totalReward, today, streakDays, streakDays, today, now);
    db.prepare(
      `UPDATE daily_stats SET goal_completed = 1, updated_at = ? WHERE date = ?`,
    ).run(now, today);
    db.prepare(
      `UPDATE pets SET mood = MIN(100, mood + 5), intimacy = MIN(100, intimacy + 2), exp = exp + 20, updated_at = ? WHERE is_active = 1`,
    ).run(now);

    // 检查宠物升级
    checkPetLevelUp();

    return {
      success: true,
      coins_earned: totalReward,
      streak_days: streakDays,
    };
  });

  // ---- 获取周统计 ----
  ipcMain.handle("getWeeklyStats", () => {
    const db = getDb();
    if (!db) return [];
    const today = new Date();
    const stats: any[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      const stat = db
        .prepare("SELECT * FROM daily_stats WHERE date = ?")
        .get(dateStr);
      stats.push({
        date: dateStr,
        day_label: ["日", "一", "二", "三", "四", "五", "六"][d.getDay()],
        words_added: (stat as any)?.words_added || 0,
        words_reviewed: (stat as any)?.words_reviewed || 0,
        correct_count: (stat as any)?.correct_count || 0,
        wrong_count: (stat as any)?.wrong_count || 0,
        coins_earned: (stat as any)?.coins_earned || 0,
        max_combo: (stat as any)?.max_combo || 0,
      });
    }
    return stats;
  });

  // ---- 获取最常错单词 ----
  ipcMain.handle("getMostWrongWords", (_event, limit: number) => {
    const db = getDb();
    if (!db) return [];
    return db
      .prepare(
        `
      SELECT w.id, w.word, w.phonetic, w.definitions, w.correct_count, w.review_count,
             (w.review_count - w.correct_count) as wrong_count
      FROM words w
      WHERE w.is_archived = 0 AND w.review_count > 0 AND w.review_count > w.correct_count
      ORDER BY wrong_count DESC
      LIMIT ?
    `,
      )
      .all(limit || 10);
  });

  // ---- 导出数据 ----
  ipcMain.handle("exportWords", (_event, format: string) => {
    const db = getDb();
    if (!db) return "";
    const words = db
      .prepare(
        "SELECT * FROM words WHERE is_archived = 0 ORDER BY added_at DESC",
      )
      .all() as any[];

    if (format === "json") {
      const exportData = words.map((w) => ({
        word: w.word,
        phonetic: w.phonetic,
        definitions: JSON.parse(w.definitions || "[]"),
        examples: JSON.parse(w.examples || "[]"),
        tags: JSON.parse(w.tags || "[]"),
        source_context: w.source_context,
        mastery_level: w.mastery_level,
        review_count: w.review_count,
        correct_count: w.correct_count,
        added_at: w.added_at,
      }));
      return JSON.stringify(exportData, null, 2);
    }

    if (format === "csv") {
      const header =
        "word,phonetic,meaning,examples,tags,mastery_level,review_count,correct_count,added_at";
      const rows = words.map((w) => {
        const defs = JSON.parse(w.definitions || "[]");
        const exs = JSON.parse(w.examples || "[]");
        const tags = JSON.parse(w.tags || "[]");
        const escape = (s: string) => `"${(s || "").replace(/"/g, '""')}"`;
        return [
          escape(w.word),
          escape(w.phonetic),
          escape(defs.map((d: any) => d.meaning).join("; ")),
          escape(exs.join("; ")),
          escape(tags.join("; ")),
          w.mastery_level,
          w.review_count,
          w.correct_count,
          escape(w.added_at),
        ].join(",");
      });
      return [header, ...rows].join("\n");
    }

    return "";
  });

  // ---- 导入数据 ----
  ipcMain.handle("importWords", (_event, data: string, format: string) => {
    const db = getDb();
    if (!db) return { success: false, imported: 0, skipped: 0 };
    const now = new Date().toISOString();
    let imported = 0;
    let skipped = 0;

    try {
      let words: any[] = [];
      if (format === "json") {
        words = JSON.parse(data);
      } else if (format === "csv") {
        const lines = data.split("\n").filter((l) => l.trim());
        if (lines.length < 2)
          return { success: false, imported: 0, skipped: 0 };
        // Skip header
        for (let i = 1; i < lines.length; i++) {
          const cols = lines[i]
            .split(",")
            .map((c) => c.replace(/^"|"$/g, "").replace(/""/g, '"'));
          if (cols.length >= 3) {
            words.push({
              word: cols[0],
              phonetic: cols[1] || "",
              definitions: [{ pos: "", meaning: cols[2] }],
              examples: cols[3] ? [cols[3]] : [],
              tags: cols[4]
                ? cols[4].split(";").map((t: string) => t.trim())
                : [],
            });
          }
        }
      }

      const stmt = db.prepare(`
        INSERT OR IGNORE INTO words (id, word, phonetic, definitions, examples, tags, source_type, added_at, updated_at, next_review_at)
        VALUES (?, ?, ?, ?, ?, ?, 'import', ?, ?, ?)
      `);

      const insertMany = db.transaction((wordList: any[]) => {
        for (const w of wordList) {
          if (!w.word) continue;
          const result = stmt.run(
            uuidv4(),
            w.word.toLowerCase().trim(),
            w.phonetic || "",
            JSON.stringify(w.definitions || []),
            JSON.stringify(w.examples || []),
            JSON.stringify(w.tags || []),
            now,
            now,
            now,
          );
          if (result.changes > 0) imported++;
          else skipped++;
        }
      });

      insertMany(words);
      return { success: true, imported, skipped };
    } catch (e) {
      console.error("Import failed:", e);
      return { success: false, imported: 0, skipped: 0, error: String(e) };
    }
  });

  // ---- 竞技场：获取排位信息 ----
  ipcMain.handle("getArenaRating", () => {
    const db = getDb();
    if (!db) return null;
    const gs = db
      .prepare(
        "SELECT arena_rating, arena_max_rating, arena_matches, arena_wins FROM game_state WHERE id = ?",
      )
      .get("default") as any;
    if (!gs) return { rating: 1000, max_rating: 1000, matches: 0, wins: 0 };
    return {
      rating: gs.arena_rating,
      max_rating: gs.arena_max_rating,
      matches: gs.arena_matches,
      wins: gs.arena_wins,
    };
  });

  // ---- 竞技场：更新排位分 ----
  ipcMain.handle(
    "updateArenaRating",
    (_event, newRating: number, won: boolean) => {
      const db = getDb();
      if (!db) return null;
      const now = new Date().toISOString();
      db.prepare(
        `
      UPDATE game_state SET
        arena_rating = ?,
        arena_max_rating = MAX(arena_max_rating, ?),
        arena_matches = arena_matches + 1,
        arena_wins = arena_wins + ?,
        updated_at = ?
      WHERE id = 'default'
    `,
      ).run(newRating, newRating, won ? 1 : 0, now);
      // 竞技场胜利奖励
      if (won) {
        const coinsEarned = 15;
        db.prepare(
          "UPDATE game_state SET coins = coins + ?, updated_at = ? WHERE id = 'default'",
        ).run(coinsEarned, now);
        db.prepare(
          "UPDATE pets SET exp = exp + 5, mood = MIN(100, mood + 3), updated_at = ? WHERE is_active = 1",
        ).run(now);
      }
      return { rating: newRating };
    },
  );

  // ---- 竞技场：LLM 机器人答题 ----
  ipcMain.handle(
    "arenaBotAnswer",
    async (
      _event,
      words: string[],
      optionsList: string[][],
      botDifficulty: string,
    ) => {
      const db = getDb();
      if (!db) return [];

      // 读取 LLM 设置
      const settingsRows = db
        .prepare("SELECT key, value FROM settings")
        .all() as { key: string; value: string }[];
      const settings: Record<string, string> = {};
      settingsRows.forEach((r) => (settings[r.key] = r.value));

      const apiKey = (settings.llm_api_key || "").trim();
      const model = (settings.llm_model || "").trim();
      const baseUrl = (settings.llm_base_url || "").trim().replace(/\/+$/, "");

      // 如果没有配置 LLM，使用模拟模式
      if (!apiKey || !model || !baseUrl) {
        return simulateBotAnswers(words, botDifficulty);
      }

      try {
        const endpoint = baseUrl.endsWith("/chat/completions")
          ? baseUrl
          : `${baseUrl}/chat/completions`;

        // Build clear questions with numbered options
        const questionsText = words
          .map((w, i) => {
            const opts = optionsList[i];
            return `Q${i + 1}: What is the correct Chinese meaning of "${w}"?\n  0: ${opts[0]}\n  1: ${opts[1]}\n  2: ${opts[2]}\n  3: ${opts[3]}`;
          })
          .join("\n\n");

        const prompt = `You are an English vocabulary expert. For each question below, pick the index (0-3) of the correct Chinese meaning.

${questionsText}

Reply with ONLY a JSON array of ${words.length} numbers. Example: [2, 0, 1, 3, 0, 1, 2, 0, 3, 1]`;

        console.log(
          `[Arena Bot] Calling LLM with ${words.length} questions, model: ${model}, difficulty: ${botDifficulty}`,
        );

        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            temperature: 0.1,
            max_tokens: 300,
            messages: [
              {
                role: "system",
                content:
                  "You are an English vocabulary expert. You must reply with ONLY a JSON array of numbers (0, 1, 2, or 3). No other text.",
              },
              { role: "user", content: prompt },
            ],
          }),
          signal: AbortSignal.timeout(20000),
        });

        if (!response.ok) {
          const errText = await response.text().catch(() => "");
          console.error(
            `[Arena Bot] LLM API error ${response.status}: ${errText.slice(0, 200)}`,
          );
          return simulateBotAnswers(words, botDifficulty);
        }

        const data = (await response.json()) as any;
        const content = String(
          data?.choices?.[0]?.message?.content || "",
        ).trim();
        console.log(`[Arena Bot] LLM raw response: ${content.slice(0, 300)}`);

        // Extract JSON array
        const match = content.match(/\[[\s\S]*?\]/);
        if (!match) {
          console.error(
            "[Arena Bot] Could not extract JSON array from response",
          );
          return simulateBotAnswers(words, botDifficulty);
        }
        const llmAnswers = JSON.parse(match[0]) as number[];
        console.log(`[Arena Bot] LLM answers: ${JSON.stringify(llmAnswers)}`);

        // LLM always tries to answer correctly. We post-process to simulate difficulty:
        // flip some correct answers to wrong based on difficulty level.
        const errorRates: Record<string, number> = {
          bronze: 0.55,
          silver: 0.4,
          gold: 0.25,
          platinum: 0.15,
          diamond: 0.08,
          master: 0.03,
        };
        const errorRate = errorRates[botDifficulty] || 0.3;

        const finalAnswers = llmAnswers.map((a) => {
          const valid = a >= 0 && a <= 3 ? a : 0;
          // Randomly flip to wrong answer based on difficulty
          if (Math.random() < errorRate) {
            // Pick a random wrong answer (not the correct one from LLM)
            let wrong = Math.floor(Math.random() * 3);
            if (wrong >= valid) wrong += 1;
            return wrong;
          }
          return valid;
        });

        console.log(
          `[Arena Bot] Final answers (after difficulty ${botDifficulty}): ${JSON.stringify(finalAnswers)}`,
        );
        return finalAnswers;
      } catch (e) {
        console.error("Arena bot LLM error, falling back to simulation:", e);
        return simulateBotAnswers(words, botDifficulty);
      }
    },
  );

  // 模拟机器人答题（无 LLM 时的后备方案）
  function simulateBotAnswers(words: string[], difficulty: string): number[] {
    const accuracyMap: Record<string, number> = {
      bronze: 0.4,
      silver: 0.55,
      gold: 0.7,
      platinum: 0.8,
      diamond: 0.9,
      master: 0.95,
    };
    const accuracy = accuracyMap[difficulty] || 0.5;
    return words.map(() =>
      Math.random() < accuracy ? -1 : Math.floor(Math.random() * 4),
    );
    // -1 means "correct" (we'll use correctIndex in frontend), random means wrong pick
  }

  // ---- 牧场：获取商店物品列表 ----
  ipcMain.handle("getPastureShopItems", () => {
    const db = getDb();
    if (!db) return [];
    return db
      .prepare("SELECT * FROM pasture_items ORDER BY category, sort_order")
      .all();
  });

  // ---- 牧场：购买物品 ----
  ipcMain.handle("purchasePastureItem", (_event, itemKey: string) => {
    const db = getDb();
    if (!db) return { success: false, reason: "db_unavailable" };
    const now = new Date().toISOString();

    const item = db
      .prepare("SELECT * FROM pasture_items WHERE item_key = ?")
      .get(itemKey) as any;
    if (!item) return { success: false, reason: "item_not_found" };

    const gameState = db
      .prepare("SELECT coins FROM game_state WHERE id = ?")
      .get("default") as any;
    if (!gameState || gameState.coins < item.price) {
      return {
        success: false,
        reason: "not_enough_coins",
        coins: gameState?.coins || 0,
      };
    }

    // 扣金币
    db.prepare(
      "UPDATE game_state SET coins = coins - ?, updated_at = ? WHERE id = 'default'",
    ).run(item.price, now);

    // 消耗品：直接使用
    if (item.category === "consumable") {
      db.prepare(
        "UPDATE pets SET mood = MIN(100, mood + ?), intimacy = MIN(100, intimacy + ?), exp = exp + ?, updated_at = ? WHERE is_active = 1",
      ).run(item.mood_bonus, item.intimacy_bonus, item.exp_bonus, now);
      checkPetLevelUp();
      return {
        success: true,
        action: "consumed",
        item: item,
        game_state: db
          .prepare("SELECT * FROM game_state WHERE id = ?")
          .get("default"),
        pet: db.prepare("SELECT * FROM pets WHERE is_active = 1").get(),
      };
    }

    // 装饰和动物：添加到背包
    // 如果是动物，给宠物经验加成
    if (item.category === "animal") {
      db.prepare(
        "UPDATE pets SET mood = MIN(100, mood + ?), intimacy = MIN(100, intimacy + ?), exp = exp + ?, updated_at = ? WHERE is_active = 1",
      ).run(item.mood_bonus, item.intimacy_bonus, item.exp_bonus, now);
      checkPetLevelUp();
    }

    const inventoryId = uuidv4();
    const count = db
      .prepare("SELECT COUNT(*) as c FROM pasture_inventory WHERE item_key = ?")
      .get(itemKey) as any;
    const gridX = count.c % 4;
    const gridY = Math.floor(count.c / 4);
    db.prepare(
      "INSERT INTO pasture_inventory (id, item_key, grid_x, grid_y, purchased_at) VALUES (?, ?, ?, ?, ?)",
    ).run(inventoryId, itemKey, gridX, gridY, now);

    return {
      success: true,
      action: "placed",
      item: item,
      game_state: db
        .prepare("SELECT * FROM game_state WHERE id = ?")
        .get("default"),
      pet: db.prepare("SELECT * FROM pets WHERE is_active = 1").get(),
      inventory: db
        .prepare(
          "SELECT pi.*, pi2.name, pi2.icon, pi2.category FROM pasture_inventory pi JOIN pasture_items pi2 ON pi.item_key = pi2.item_key ORDER BY pi.purchased_at",
        )
        .all(),
    };
  });

  // ---- 牧场：获取已拥有的装饰 ----
  ipcMain.handle("getPastureInventory", () => {
    const db = getDb();
    if (!db) return [];
    return db
      .prepare(
        `
      SELECT pi.*, p.name, p.icon, p.category, p.description
      FROM pasture_inventory pi
      JOIN pasture_items p ON pi.item_key = p.item_key
      ORDER BY pi.purchased_at
    `,
      )
      .all();
  });

  // ---- 获取复习总结（用于复习完成后） ----
  ipcMain.handle("getReviewSummary", (_event, sessionId: string) => {
    const db = getDb();
    if (!db) return null;
    // sessionId 可以是日期
    const logs = db
      .prepare(
        "SELECT * FROM review_logs WHERE created_at LIKE ? ORDER BY created_at ASC",
      )
      .all(`${sessionId}%`) as any[];
    if (logs.length === 0) return null;

    const correct = logs.filter((l) => l.is_correct).length;
    const totalCoins = logs.reduce(
      (s: number, l: any) => s + l.coins_earned,
      0,
    );
    const maxCombo = Math.max(...logs.map((l) => l.combo_after_answer));

    return {
      total: logs.length,
      correct,
      wrong: logs.length - correct,
      accuracy: Math.round((correct / logs.length) * 100),
      total_coins: totalCoins,
      max_combo: maxCombo,
    };
  });
}
