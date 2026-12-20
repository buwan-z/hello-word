import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
import { app } from "electron";
import { v4 as uuidv4 } from "uuid";
import { autoImportEcdictIfNeeded, ensureEcdictDefaults } from "./ecdict";

let db: Database.Database | null = null;

export function getDb(): Database.Database | null {
  return db;
}

export function initDatabase(): void {
  const dbPath = path.join(app.getPath("userData"), "word-isekai.db");
  db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  // 创建表
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lookup_cache (
      word TEXT NOT NULL,
      provider TEXT NOT NULL,
      result_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (word, provider)
    );

    CREATE TABLE IF NOT EXISTS dictionary_entries (
      word TEXT PRIMARY KEY,
      phonetic TEXT,
      definition TEXT,
      translation TEXT,
      pos TEXT,
      collins INTEGER NOT NULL DEFAULT 0,
      oxford INTEGER NOT NULL DEFAULT 0,
      tag TEXT,
      bnc INTEGER NOT NULL DEFAULT 0,
      frq INTEGER NOT NULL DEFAULT 0,
      exchange TEXT,
      detail TEXT,
      audio TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_dictionary_entries_word ON dictionary_entries(word);

    CREATE TABLE IF NOT EXISTS words (
      id TEXT PRIMARY KEY,
      word TEXT NOT NULL UNIQUE,
      phonetic TEXT,
      definitions TEXT NOT NULL DEFAULT '[]',
      examples TEXT NOT NULL DEFAULT '[]',
      tags TEXT NOT NULL DEFAULT '[]',
      source_type TEXT NOT NULL DEFAULT 'manual',
      source_context TEXT,
      source_document TEXT,
      added_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      repetitions INTEGER NOT NULL DEFAULT 0,
      ease_factor REAL NOT NULL DEFAULT 2.5,
      interval_days INTEGER NOT NULL DEFAULT 1,
      next_review_at TEXT,
      last_review_at TEXT,
      review_count INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      mastery_level INTEGER NOT NULL DEFAULT 0,
      is_archived INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS review_logs (
      id TEXT PRIMARY KEY,
      word_id TEXT NOT NULL,
      review_type TEXT NOT NULL,
      question_type TEXT NOT NULL,
      is_correct INTEGER NOT NULL,
      selected_answer TEXT,
      correct_answer TEXT,
      response_time_ms INTEGER,
      combo_after_answer INTEGER NOT NULL DEFAULT 0,
      coins_earned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (word_id) REFERENCES words(id)
    );

    CREATE TABLE IF NOT EXISTS game_state (
      id TEXT PRIMARY KEY CHECK (id = 'default'),
      coins INTEGER NOT NULL DEFAULT 0,
      current_combo INTEGER NOT NULL DEFAULT 0,
      max_combo INTEGER NOT NULL DEFAULT 0,
      current_streak_days INTEGER NOT NULL DEFAULT 0,
      max_streak_days INTEGER NOT NULL DEFAULT 0,
      last_study_date TEXT,
      daily_goal INTEGER NOT NULL DEFAULT 20,
      daily_goal_reward_claimed_date TEXT,
      arena_rating INTEGER NOT NULL DEFAULT 1000,
      arena_max_rating INTEGER NOT NULL DEFAULT 1000,
      arena_matches INTEGER NOT NULL DEFAULT 0,
      arena_wins INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_stats (
      date TEXT PRIMARY KEY,
      words_added INTEGER NOT NULL DEFAULT 0,
      words_reviewed INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      wrong_count INTEGER NOT NULL DEFAULT 0,
      coins_earned INTEGER NOT NULL DEFAULT 0,
      max_combo INTEGER NOT NULL DEFAULT 0,
      goal_completed INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      pet_type TEXT NOT NULL DEFAULT 'sprite',
      level INTEGER NOT NULL DEFAULT 1,
      exp INTEGER NOT NULL DEFAULT 0,
      mood INTEGER NOT NULL DEFAULT 80,
      intimacy INTEGER NOT NULL DEFAULT 50,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pasture_items (
      id TEXT PRIMARY KEY,
      item_key TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      icon TEXT NOT NULL,
      price INTEGER NOT NULL DEFAULT 0,
      mood_bonus INTEGER NOT NULL DEFAULT 0,
      intimacy_bonus INTEGER NOT NULL DEFAULT 0,
      exp_bonus INTEGER NOT NULL DEFAULT 0,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS pasture_inventory (
      id TEXT PRIMARY KEY,
      item_key TEXT NOT NULL,
      grid_x INTEGER NOT NULL DEFAULT 0,
      grid_y INTEGER NOT NULL DEFAULT 0,
      purchased_at TEXT NOT NULL,
      FOREIGN KEY (item_key) REFERENCES pasture_items(item_key)
    );
  `);

  // 数据库迁移：为旧数据库添加竞技场字段
  migrateArenaColumns(db);

  // 初始化默认 game_state
  const existing = db
    .prepare("SELECT id FROM game_state WHERE id = ?")
    .get("default");
  if (!existing) {
    const dailyGoalSetting = db
      .prepare("SELECT value FROM settings WHERE key = ?")
      .get("daily_goal") as any;
    const dailyGoal = dailyGoalSetting ? parseInt(dailyGoalSetting.value) : 20;
    db.prepare(
      `INSERT INTO game_state (id, daily_goal, updated_at) VALUES ('default', ?, ?)`,
    ).run(dailyGoal, new Date().toISOString());
  }

  // 初始化默认宠物
  const existingPet = db
    .prepare("SELECT id FROM pets WHERE is_active = 1")
    .get();
  if (!existingPet) {
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO pets (id, name, pet_type, created_at, updated_at) VALUES (?, '小词灵', 'sprite', ?, ?)`,
    ).run(uuidv4(), now, now);
  }

  // 初始化默认设置
  const defaultSettings: Record<string, string> = {
    schema_version: "1",
    daily_goal: "20",
    enable_global_shortcut: "true",
    enable_clipboard_monitor: "false",
    enable_tts: "true",
    theme: "dark",
    online_lookup_enabled: "false",
    lookup_provider: "deepl",
    deepl_api_endpoint: "https://api-free.deepl.com/v2/translate",
    deepl_source_lang: "EN",
    deepl_target_lang: "ZH",
    llm_base_url: "",
    llm_model: "",
    lookup_timeout_ms: "12000",
    ecdict_enabled: "true",
    ecdict_auto_import: "true",
  };
  const upsertSetting = db.prepare(
    `INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)`,
  );
  const now = new Date().toISOString();
  for (const [key, value] of Object.entries(defaultSettings)) {
    upsertSetting.run(key, value, now);
  }
  ensureEcdictDefaults(db);

  // 加载预置词库
  loadSeedWords();

  // 加载牧场商店物品
  seedPastureItems();

  // 自动导入 ECDICT 离线词典（仅首次且检测到 CSV 时）
  autoImportEcdictIfNeeded(db);

  // 检查连续学习状态
  checkStreakOnStartup();

  // 同步 daily_goal 设置
  syncDailyGoal();

  console.log("Database initialized at:", dbPath);
}

function loadSeedWords() {
  if (!db) return;
  const wordCount = db
    .prepare("SELECT COUNT(*) as count FROM words")
    .get() as any;
  if (wordCount.count > 0) return; // 已有数据，不重复加载

  try {
    // 尝试多个路径
    const possiblePaths = [
      path.join(__dirname, "../word-data/seed-words.json"),
      path.join(app.getAppPath(), "word-data/seed-words.json"),
      path.join(process.cwd(), "word-data/seed-words.json"),
    ];

    let seedData: any[] = [];
    for (const p of possiblePaths) {
      if (fs.existsSync(p)) {
        seedData = JSON.parse(fs.readFileSync(p, "utf-8"));
        break;
      }
    }

    if (seedData.length === 0) return;

    const now = new Date().toISOString();
    const stmt = db.prepare(`
      INSERT OR IGNORE INTO words (id, word, phonetic, definitions, examples, tags, source_type, added_at, updated_at, next_review_at)
      VALUES (?, ?, ?, ?, ?, ?, 'dictionary', ?, ?, ?)
    `);

    const insertMany = db.transaction((words: any[]) => {
      for (const w of words) {
        stmt.run(
          uuidv4(),
          w.word.toLowerCase(),
          w.phonetic || "",
          JSON.stringify(w.definitions || []),
          JSON.stringify(w.examples || []),
          JSON.stringify(w.tags || []),
          now,
          now,
          now, // next_review_at = now means immediately available for review
        );
      }
    });

    insertMany(seedData);
    console.log(`Loaded ${seedData.length} seed words into database`);
  } catch (e) {
    console.error("Failed to load seed words:", e);
  }
}

function checkStreakOnStartup() {
  if (!db) return;
  const gs = db
    .prepare("SELECT * FROM game_state WHERE id = ?")
    .get("default") as any;
  if (!gs) return;

  const today = new Date().toISOString().split("T")[0];
  const lastStudy = gs.last_study_date;

  if (lastStudy && lastStudy !== today) {
    const lastDate = new Date(lastStudy);
    const todayDate = new Date(today);
    const diffDays = Math.floor(
      (todayDate.getTime() - lastDate.getTime()) / (24 * 60 * 60 * 1000),
    );

    if (diffDays >= 2) {
      // 连续中断，清零连续天数
      db.prepare(
        "UPDATE game_state SET current_streak_days = 0, updated_at = ? WHERE id = ?",
      ).run(new Date().toISOString(), "default");
    }

    if (diffDays >= 1) {
      // 未学习的天数，降低宠物心情
      const moodLoss = Math.min(diffDays * 5, 30); // 最多降30
      db.prepare(
        "UPDATE pets SET mood = MAX(0, mood - ?), updated_at = ? WHERE is_active = 1",
      ).run(moodLoss, new Date().toISOString());
    }
  }
}

function syncDailyGoal() {
  if (!db) return;
  const setting = db
    .prepare("SELECT value FROM settings WHERE key = ?")
    .get("daily_goal") as any;
  if (setting) {
    db.prepare(
      "UPDATE game_state SET daily_goal = ?, updated_at = ? WHERE id = ?",
    ).run(parseInt(setting.value), new Date().toISOString(), "default");
  }
}

// 数据库迁移：为旧数据库添加竞技场字段
function migrateArenaColumns(db: Database.Database) {
  try {
    const columns = db.prepare("PRAGMA table_info(game_state)").all() as any[];
    const colNames = columns.map((c: any) => c.name);
    if (!colNames.includes("arena_rating")) {
      db.exec(
        "ALTER TABLE game_state ADD COLUMN arena_rating INTEGER NOT NULL DEFAULT 1000",
      );
    }
    if (!colNames.includes("arena_max_rating")) {
      db.exec(
        "ALTER TABLE game_state ADD COLUMN arena_max_rating INTEGER NOT NULL DEFAULT 1000",
      );
    }
    if (!colNames.includes("arena_matches")) {
      db.exec(
        "ALTER TABLE game_state ADD COLUMN arena_matches INTEGER NOT NULL DEFAULT 0",
      );
    }
    if (!colNames.includes("arena_wins")) {
      db.exec(
        "ALTER TABLE game_state ADD COLUMN arena_wins INTEGER NOT NULL DEFAULT 0",
      );
    }
  } catch (e) {
    console.error("Arena migration failed:", e);
  }
}

// 牧场商店种子数据
function seedPastureItems() {
  if (!db) return;
  const count = db
    .prepare("SELECT COUNT(*) as c FROM pasture_items")
    .get() as any;
  if (count.c > 0) return;

  const items = [
    // 消耗品（使用类）
    {
      key: "berry",
      name: "浆果饲料",
      category: "consumable",
      icon: "🫐",
      price: 10,
      mood: 8,
      intimacy: 1,
      exp: 1,
      desc: "美味的浆果，心情+8",
    },
    {
      key: "cake",
      name: "奶油蛋糕",
      category: "consumable",
      icon: "🍰",
      price: 20,
      mood: 12,
      intimacy: 2,
      exp: 2,
      desc: "特制小蛋糕，心情+12",
    },
    {
      key: "tea",
      name: "花茶",
      category: "consumable",
      icon: "🍵",
      price: 15,
      mood: 6,
      intimacy: 3,
      exp: 1,
      desc: "温暖花茶，亲密度+3",
    },
    {
      key: "ball",
      name: "弹力球",
      category: "consumable",
      icon: "🎾",
      price: 25,
      mood: 4,
      intimacy: 6,
      exp: 2,
      desc: "一起玩耍吧！亲密度+6",
    },
    {
      key: "book",
      name: "故事书",
      category: "consumable",
      icon: "📖",
      price: 40,
      mood: 2,
      intimacy: 8,
      exp: 6,
      desc: "读故事给宠物听，经验+6",
    },
    {
      key: "star_candy",
      name: "星星糖",
      category: "consumable",
      icon: "⭐",
      price: 50,
      mood: 15,
      intimacy: 5,
      exp: 10,
      desc: "稀有糖果，全面提升",
    },
    // 装饰（地面）
    {
      key: "flower_red",
      name: "红色小花",
      category: "decoration",
      icon: "🌺",
      price: 30,
      mood: 0,
      intimacy: 0,
      exp: 0,
      desc: "牧场地面装饰 - 红色小花",
    },
    {
      key: "flower_yellow",
      name: "向日葵",
      category: "decoration",
      icon: "🌻",
      price: 30,
      mood: 0,
      intimacy: 0,
      exp: 0,
      desc: "牧场地面装饰 - 向日葵",
    },
    {
      key: "mushroom",
      name: "小蘑菇",
      category: "decoration",
      icon: "🍄",
      price: 35,
      mood: 0,
      intimacy: 0,
      exp: 0,
      desc: "牧场地面装饰 - 蘑菇",
    },
    {
      key: "tree",
      name: "小树苗",
      category: "decoration",
      icon: "🌳",
      price: 60,
      mood: 0,
      intimacy: 0,
      exp: 0,
      desc: "牧场装饰 - 小树",
    },
    {
      key: "pond",
      name: "小池塘",
      category: "decoration",
      icon: "💧",
      price: 80,
      mood: 0,
      intimacy: 0,
      exp: 0,
      desc: "牧场装饰 - 清澈池塘",
    },
    {
      key: "fence",
      name: "木栅栏",
      category: "decoration",
      icon: "🪵",
      price: 20,
      mood: 0,
      intimacy: 0,
      exp: 0,
      desc: "牧场装饰 - 木栅栏",
    },
    {
      key: "lantern",
      name: "灯笼",
      category: "decoration",
      icon: "🏮",
      price: 45,
      mood: 0,
      intimacy: 0,
      exp: 0,
      desc: "牧场装饰 - 红灯笼",
    },
    {
      key: "bench",
      name: "小长椅",
      category: "decoration",
      icon: "🪑",
      price: 50,
      mood: 0,
      intimacy: 0,
      exp: 0,
      desc: "牧场装饰 - 休息长椅",
    },
    // 动物伙伴
    {
      key: "cat",
      name: "小猫咪",
      category: "animal",
      icon: "🐱",
      price: 100,
      mood: 3,
      intimacy: 3,
      exp: 5,
      desc: "新伙伴！牧场新增小猫咪",
    },
    {
      key: "dog",
      name: "小柴犬",
      category: "animal",
      icon: "🐕",
      price: 100,
      mood: 3,
      intimacy: 3,
      exp: 5,
      desc: "新伙伴！牧场新增小柴犬",
    },
    {
      key: "rabbit",
      name: "小兔子",
      category: "animal",
      icon: "🐰",
      price: 120,
      mood: 4,
      intimacy: 4,
      exp: 6,
      desc: "新伙伴！牧场新增小兔子",
    },
    {
      key: "bird",
      name: "小鹦鹉",
      category: "animal",
      icon: "🦜",
      price: 150,
      mood: 5,
      intimacy: 5,
      exp: 8,
      desc: "新伙伴！牧场新增小鹦鹉",
    },
    {
      key: "dragon_baby",
      name: "小龙崽",
      category: "animal",
      icon: "🐲",
      price: 300,
      mood: 8,
      intimacy: 8,
      exp: 15,
      desc: "稀有伙伴！牧场新增小龙崽",
    },
  ];

  const stmt = db.prepare(
    `INSERT OR IGNORE INTO pasture_items (id, item_key, name, category, icon, price, mood_bonus, intimacy_bonus, exp_bonus, description, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  items.forEach((item, idx) => {
    stmt.run(
      uuidv4(),
      item.key,
      item.name,
      item.category,
      item.icon,
      item.price,
      item.mood,
      item.intimacy,
      item.exp,
      item.desc,
      idx,
    );
  });
  console.log(`Seeded ${items.length} pasture shop items`);
}

// 宠物升级检查和执行
export function checkPetLevelUp(): any {
  if (!db) return null;
  const pet = db.prepare("SELECT * FROM pets WHERE is_active = 1").get() as any;
  if (!pet) return null;

  let level = pet.level;
  let exp = pet.exp;
  let leveled = false;

  while (true) {
    let required: number;
    if (level === 1) required = 50;
    else if (level === 2) required = 100;
    else required = level * 60;

    if (exp >= required) {
      exp -= required;
      level += 1;
      leveled = true;
    } else {
      break;
    }
  }

  if (leveled) {
    const now = new Date().toISOString();
    db.prepare(
      "UPDATE pets SET level = ?, exp = ?, updated_at = ? WHERE id = ?",
    ).run(level, exp, now, pet.id);
    return { ...pet, level, exp, leveled: true };
  }

  return { ...pet, leveled: false };
}
