/* 星辉牧场 integration layer for 单词异世界.
 * Classic script, no bundler required. It renders a new pasture/shop view into a
 * body-level overlay only while the original "牧场" sidebar page is active.
 * All game state still comes from window.wordIsekai (the existing preload IPC).
 */
(() => {
  "use strict";

  if (window.__starlightPasture) return;

  const SCRIPT_BASE = new URL(".", document.currentScript.src).href;
  const asset = (path) => new URL(`assets/${path}`, SCRIPT_BASE).href;
  const icon = (name) => asset(`ui/icon_${name}.png`);
  const esc = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const clampPercent = (value, max) => Math.max(0, Math.min(100, Math.round((Number(value) / Math.max(1, Number(max))) * 100)));

  const ITEM_ART = {
    cat: "animals/cat_idle_01.png",
    dog: "animals/dog_idle_01.png",
    rabbit: "animals/rabbit_idle_01.png",
    bird: "animals/bird_idle_01.png",
    dragon_baby: "animals/dragon_idle_01.png",
    berry: "consumables/starberry_bowl.png",
    cake: "consumables/cake.png",
    tea: "consumables/flower_tea.png",
    ball: "consumables/bouncy_ball.png",
    book: "consumables/storybook.png",
    star_candy: "consumables/star_candy.png",
    flower_red: "decorations/flower_red.png",
    flower_yellow: "decorations/flower_yellow.png",
    mushroom: "decorations/mushroom.png",
    tree: "decorations/tree.png",
    pond: "decorations/pond.png",
    fence: "environment/fence_tile.png",
    lantern: "decorations/lantern.png",
    bench: "decorations/bench.png",
  };

  const CATEGORY = {
    consumable: { label: "消耗品", icon: "consumable" },
    decoration: { label: "装饰", icon: "decoration" },
    animal: { label: "动物", icon: "animal" },
  };

  // Coordinates are in the original 448×160 pixel-art scene space.
  // Refined proportions v1.2: another ~23% smaller than v1.1. Mascot ≈13.1% of
  // scene width, companions ≈39 base px wide, decor scaled with the same factor.
  // Sizes are anchored around existing centers / ground lines so the field opens up.
  const ANIMAL_LAYOUT = {
    cat: { x: 116, y: 113, w: 39 },
    dog: { x: 322, y: 113, w: 39 },
    rabbit: { x: 48, y: 117, w: 39 },
    bird: { x: 84, y: 69, w: 39 },
    dragon_baby: { x: 388, y: 117, w: 39 },
  };

  const DECOR_LAYOUT = {
    tree: { x: 22, y: 104, w: 39, cls: "sp-tree", z: 1 },
    pond: { x: 295, y: 124, w: 59, cls: "sp-pond", z: 3 },
    flower_red: { x: 61, y: 122, w: 20, cls: "sp-flower", z: 4 },
    flower_yellow: { x: 184, y: 120, w: 20, cls: "sp-flower", z: 4 },
    mushroom: { x: 242, y: 130, w: 20, cls: "sp-mushroom", z: 4 },
    // Sits on the fence rail between the hero and the cat so it stays visible even
    // when every animal companion fills the foreground.
    lantern: { x: 170, y: 79, w: 20, cls: "sp-lantern", z: 4 },
    bench: { x: 30, y: 120, w: 29, cls: "sp-bench", z: 4 },
  };

  const MASCOT = {
    idle: [1, 2, 3, 4].map((i) => asset(`mascot/xiaociling_idle_0${i}.png`)),
    blink: [1, 2].map((i) => asset(`mascot/xiaociling_blink_0${i}.png`)),
    eat: [1, 2, 3, 4].map((i) => asset(`mascot/xiaociling_eat_0${i}.png`)),
    level: [1, 2, 3, 4].map((i) => asset(`mascot/xiaociling_levelup_0${i}.png`)),
  };
  const COIN_SPIN = [1, 2, 3, 4].map((i) => asset(`vfx/vfx_coin_spin_0${i}.png`));
  const CAT_IDLE = [1, 2].map((i) => asset(`animals/cat_idle_0${i}.png`));

  // Local blessings are used immediately while the LLM warms its phrase pool, and
  // also act as a graceful offline/no-quota fallback. Recent lines are avoided.
  const LOCAL_BLESSINGS = [
    ({ name }) => `晨光落在${name}的蝴蝶结上，今天的新单词也会乖乖住进心里。`,
    ({ name }) => `星星把昨晚学过的词又擦亮了一遍，${name}相信你一定记得住。`,
    ({ name }) => `薄荷草摇呀摇，${name}把一小袋清醒的星光偷偷塞进你的口袋。`,
    () => `别急着一次照亮整片夜空，先记住眼前这一个词，就已经很了不起了。`,
    () => `墨团在脚边打了个滚，把“再来五个词”的勇气蹭到你手心里啦。`,
    ({ name }) => `今天的风里有烤面包和星屑的味道，${name}想陪你一起慢慢学。`,
    ({ name }) => `遇到难词就把它当作还没亮起的小星星，${name}陪你再多看一眼。`,
    ({ name }) => `晨露在草叶上写下小小的句号，${name}替你把刚学会的词收好了。`,
    ({ name }) => `学累的话就望一眼云，${name}会帮你守着刚刚记住的那些词。`,
    () => `每个认真读出的音节，都会在星辉牧场的草地上长出一朵小花。`,
    ({ name }) => `小蘑菇撑起月光色的伞，${name}提醒你：容易混的词，慢一点读就好。`,
    ({ name }) => `金色太阳升起来啦，${name}把今天的第一个祝福挂在了栅栏上。`,
    () => `你不是在死记硬背，你是在给每个单词找一个会发光的小家。`,
    () => `或许今天只前进了一小步，但星星从来不会嫌哪一束光太小。`,
    () => `闭上眼回想一下，模糊的字母说不定已经变成萤火虫来带路了。`,
    ({ name }) => `${name}在草地上滚了一圈，沾了一身好运，分你一半去对付长难词。`,
    ({ name }) => `别怕忘记，星星只是暂时躲进云里；再看一眼，${name}陪你把它点亮。`,
    ({ name }) => `等风翻过这页单词本，${name}就陪你一起去看下一片更远的星空。`,
    ({ name }) => `今天的你已经在发光了，${name}只是负责把这份光说得再大声一点。`,
    ({ name }) => `每答对一个词，草地就多一粒星尘；${name}说，你的牧场快变成银河啦。`,
    ({ name }) => `把肩膀放松一点，深呼吸，再和${name}一起轻轻念出这个词吧。`,
    () => `如果记忆是一条小路，复习就是你在路边替自己点亮的小路灯。`,
    () => `小池塘藏着一整片天空，就像你的脑袋里藏着越来越多会飞的单词。`,
    ({ name }) => `${name}围着你转了三圈：今天的你，也值得一颗很大很亮的星星。`,
    ({ name }) => `${name}把“我记不住”改成了“我还没多见到它几次”，这样想是不是轻松多了？`,
    ({ name }) => `晨光正好，薄荷叶也正好，${name}觉得你翻开单词本的样子最棒。`,
    ({ name }) => `有个词今天已经和你相遇两次啦，它偷偷告诉${name}：它开始记住你了。`,
    ({ name }) => `愿今天的生词都变软，复习都变轻，${name}的小铃铛只为你一个人响。`,
  ];

  const state = {
    loaded: false,
    loading: false,
    error: null,
    pet: null,
    coins: 0,
    todayCoins: 0,
    shop: [],
    inventory: [],
    view: "pasture",
    category: "consumable",
    toast: null,
    busy: null,
  };

  const ui = { overlay: null, mascot: null, cat: null };
  const anim = { tick: 0, mode: "idle", start: 0, timer: null };
  let wasActive = false;
  let busyLock = false;
  let toastTimer = null;
  let fxTimer = null;
  const blessing = {
    pool: [],
    loading: false,
    lastText: "",
    lastSource: null,
    lastError: null,
    lastModel: null,
    lastFetchedAt: 0,
    nextAttemptAt: 0,
    recent: [],
    requestCount: 0,
  };
  const reducedMotion = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function ensureOverlay() {
    if (ui.overlay && ui.overlay.isConnected) return ui.overlay;
    ui.overlay = document.createElement("section");
    ui.overlay.className = "sp-overlay";
    ui.overlay.setAttribute("aria-label", "星辉牧场");
    document.body.appendChild(ui.overlay);
    return ui.overlay;
  }

  function isPastureActive() {
    const active = document.querySelector(".sidebar-item.active");
    const title = document.querySelector(".main-content .page-title");
    return !!(active && active.textContent.includes("牧场") && title && title.textContent.includes("桌面牧场"));
  }

  function setMascotSource(src) {
    if (!ui.mascot) return;
    if (ui.mascot.dataset.current === src) return;
    ui.mascot.src = src;
    ui.mascot.dataset.current = src;
  }

  function setCatSource(src) {
    if (!ui.cat) return;
    if (ui.cat.dataset.current === src) return;
    ui.cat.src = src;
    ui.cat.dataset.current = src;
  }

  function startLoop() {
    if (anim.timer) clearInterval(anim.timer);
    anim.timer = null;
    anim.tick = 0;
    if (anim.mode === "eat" || anim.mode === "level") anim.mode = "idle";
    if (reducedMotion()) return;
    anim.timer = setInterval(animationTick, 150);
    animationTick();
  }

  function stopLoop() {
    if (anim.timer) clearInterval(anim.timer);
    anim.timer = null;
  }

  function animationTick() {
    if (!wasActive || !ui.mascot || !ui.mascot.isConnected) return;
    let src = null;
    if (anim.mode === "eat") {
      const seq = [0, 0, 1, 1, 2, 2, 3, 3, 3, 3];
      const index = Math.floor((performance.now() - anim.start) / 150);
      if (index >= seq.length) {
        anim.mode = "idle";
        anim.tick = 0;
      } else {
        src = MASCOT.eat[seq[index]];
      }
    } else if (anim.mode === "level") {
      const seq = [0, 1, 2, 2, 2, 3, 3];
      const index = Math.floor((performance.now() - anim.start) / 130);
      if (index >= seq.length) {
        anim.mode = "idle";
        anim.tick = 0;
      } else {
        src = MASCOT.level[seq[index]];
      }
    }
    if (anim.mode === "idle") {
      const t = anim.tick % 28;
      if (t >= 24) {
        src = MASCOT.blink[[0, 1, 1, 0][t - 24]];
      } else {
        const pattern = [0, 1, 2, 3, 2, 1];
        src = MASCOT.idle[pattern[Math.floor(t / 2) % pattern.length]];
      }
    }
    if (src) setMascotSource(src);
    if (ui.cat) setCatSource(CAT_IDLE[Math.floor(anim.tick / 4) % 2]);
    anim.tick += 1;
  }

  function playMascot(mode) {
    anim.mode = mode;
    anim.start = performance.now();
    if (!anim.timer && wasActive && !reducedMotion()) anim.timer = setInterval(animationTick, 150);
    animationTick();
  }

  function showToast(text, type = "ok", iconPath = "ui/icon_coin.png") {
    if (toastTimer) clearTimeout(toastTimer);
    state.toast = { text, type, icon: iconPath };
    if (wasActive) render();
    toastTimer = setTimeout(() => {
      state.toast = null;
      if (wasActive) render();
    }, 2800);
  }

  async function loadData(silent = false) {
    if (state.loading) return;
    state.loading = true;
    state.error = null;
    if (!silent || !state.loaded) render();
    try {
      if (!window.wordIsekai) throw new Error("IPC bridge unavailable");
      const [pet, dashboard, shop, inventory] = await Promise.all([
        window.wordIsekai.getPet(),
        window.wordIsekai.getDashboard(),
        window.wordIsekai.getPastureShopItems(),
        window.wordIsekai.getPastureInventory(),
      ]);
      state.pet = pet || null;
      state.coins = Number(dashboard?.game_state?.coins || 0);
      state.todayCoins = Number(dashboard?.today_stats?.coins_earned || 0);
      state.shop = Array.isArray(shop) ? shop : [];
      state.inventory = Array.isArray(inventory) ? inventory : [];
      state.loaded = true;
      state.error = null;
    } catch (error) {
      console.error("[星辉牧场] load failed", error);
      state.error = error?.message || "加载牧场数据失败";
    } finally {
      state.loading = false;
      if (wasActive) {
        render();
        if (state.loaded) warmBlessings();
      }
    }
  }

  function blessingKey(text) {
    return String(text || "").replace(/[\s，。！？、；：“”"'‘’…,.!?;:()（）—\-]/g, "").toLowerCase();
  }

  function cleanBlessing(text) {
    let value = String(text || "")
      .replace(/^[\s>*#•·\-–—]+/, "")
      .replace(/^\d+\s*[.、)）:：]\s*/, "")
      .replace(/^[“”"'‘’「」『』]+|[“”"'‘’「」『』]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!value) return "";
    if (value.length > 72) value = `${value.slice(0, 69).trim()}…`;
    return value;
  }

  function blessingContext() {
    const pet = state.pet || {};
    return {
      name: String(pet.name || "小词灵").slice(0, 20),
      level: Number(pet.level || 1),
      mood: Number(pet.mood || 0),
      intimacy: Number(pet.intimacy || 0),
      recent: [...blessing.recent.slice(-8), ...blessing.pool.slice(0, 4)].slice(-12),
    };
  }

  async function warmBlessings(force = false) {
    const api = window.wordIsekai;
    if (!api || typeof api.getPastureBlessing !== "function" || blessing.loading) return false;
    if (!force && (blessing.pool.length > 1 || Date.now() < blessing.nextAttemptAt)) return false;
    blessing.loading = true;
    try {
      const result = await api.getPastureBlessing(blessingContext());
      if (result && result.success && Array.isArray(result.blessings)) {
        const known = new Set([...blessing.recent, ...blessing.pool].map(blessingKey));
        const fresh = [];
        for (const raw of result.blessings) {
          const value = cleanBlessing(raw);
          const key = blessingKey(value);
          if (value.length >= 8 && !known.has(key)) {
            fresh.push(value);
            known.add(key);
          }
        }
        // Shuffle new lines so consecutive clicks do not follow a predictable order.
        for (let i = fresh.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          [fresh[i], fresh[j]] = [fresh[j], fresh[i]];
        }
        blessing.pool.push(...fresh.slice(0, 6));
        blessing.lastError = fresh.length ? null : "all_duplicates";
        blessing.lastModel = result.model || null;
        blessing.lastFetchedAt = Date.now();
        blessing.nextAttemptAt = fresh.length ? 0 : Date.now() + 30000;
        return fresh.length > 0;
      }
      blessing.lastError = result?.reason || "unavailable";
      blessing.nextAttemptAt = Date.now() + 60000;
      return false;
    } catch (error) {
      blessing.lastError = "ipc_error";
      console.warn("[星辉牧场] LLM blessing unavailable; using local phrases.");
      blessing.nextAttemptAt = Date.now() + 60000;
      return false;
    } finally {
      blessing.loading = false;
    }
  }

  function nextBlessing() {
    let text = "";
    let source = "local";
    if (blessing.pool.length) {
      const index = Math.floor(Math.random() * blessing.pool.length);
      text = blessing.pool.splice(index, 1)[0];
      source = "llm";
    } else {
      const ctx = blessingContext();
      const candidates = LOCAL_BLESSINGS.map((build) => build(ctx));
      const recentKeys = new Set(blessing.recent.slice(-8).map(blessingKey));
      let available = candidates.filter((line) => !recentKeys.has(blessingKey(line)) && line !== blessing.lastText);
      if (!available.length) available = candidates.filter((line) => line !== blessing.lastText);
      if (!available.length) available = candidates;
      text = available[Math.floor(Math.random() * available.length)];
    }
    blessing.lastText = text;
    blessing.lastSource = source;
    blessing.recent.push(text);
    if (blessing.recent.length > 12) blessing.recent.splice(0, blessing.recent.length - 12);
    if (source === "llm") blessing.requestCount += 1;
    if (blessing.pool.length <= 1) void warmBlessings();
    return { text, source };
  }

  function renderHeader() {
    return `
      <header class="sp-header">
        <div class="sp-heading">
          <img class="sp-title-icon" src="${icon("home")}" alt="">
          <div>
            <div class="sp-title-line"><h1 class="sp-h1">桌面牧场</h1></div>
            <p class="sp-subtitle">星辉牧场 · 跟随小词灵，把今天的单词变成会发光的星星</p>
          </div>
        </div>
        <div class="sp-head-actions">
          <span class="sp-weather"><span class="sp-mini-sun"></span>晨曦 · 微风</span>
          <div class="sp-coin-pill" title="当前可用金币">
            <img src="${icon("coin")}" alt="金币">
            <span class="sp-coin-num" data-coins>${Number(state.coins)}</span>
            <span class="sp-coin-unit">金币</span>
          </div>
        </div>
      </header>
    `;
  }

  function renderTabs() {
    const pastureActive = state.view === "pasture";
    return `
      <nav class="sp-tabs" role="tablist" aria-label="牧场与商店">
        <button type="button" role="tab" aria-selected="${pastureActive}" class="sp-tab ${pastureActive ? "is-active" : ""}" data-action="view-pasture">
          <img src="${icon("pasture")}" alt="">牧场
        </button>
        <button type="button" role="tab" aria-selected="${!pastureActive}" class="sp-tab ${!pastureActive ? "is-active" : ""}" data-action="view-shop">
          <img src="${icon("shop")}" alt="">商店
        </button>
        <span class="sp-tab-hint">${pastureActive ? "点击小词灵，看看星辉祝福" : "用学习赚来的金币，把牧场装扮成喜欢的样子"}</span>
      </nav>
    `;
  }

  function renderToast() {
    if (!state.toast) return "";
    return `
      <div class="sp-toast ${state.toast.type === "error" ? "is-error" : ""}" role="status" aria-live="polite">
        <img src="${asset(state.toast.icon)}" alt="">${esc(state.toast.text)}
      </div>
    `;
  }

  function renderStateCard() {
    if (state.error) {
      return `
        <div class="sp-state-card" role="alert">
          <img src="${icon("exp")}" alt="">
          <strong>星辉牧场暂时没有连上</strong>
          <p>${esc(state.error)}</p>
          <button type="button" class="sp-retry" data-action="retry">再试一次</button>
        </div>
      `;
    }
    return `
      <div class="sp-state-card" aria-live="polite">
        <img src="${asset("mascot/xiaociling_idle_01.png")}" alt="">
        <strong>正在铺开晨光草地…</strong>
        <p>小词灵正在把星星挂到栅栏上</p>
      </div>
    `;
  }

  function renderAmbient() {
    const particles = [
      { file: "vfx_sparkle_gold_01.png", left: "9.5%", top: "13%", width: "2.2%", static: true, delay: "0s" },
      { file: "vfx_sparkle_teal.png", left: "28%", top: "9%", width: "1.8%", static: true, delay: "-0.8s" },
      { file: "vfx_sparkle_gold_02.png", left: "46%", top: "18%", width: "2.1%", static: true, delay: "-1.6s" },
      { file: "vfx_sparkle_gold_01.png", left: "77%", top: "13%", width: "1.7%", static: true, delay: "-0.4s" },
      { file: "vfx_firefly_gold.png", left: "15%", top: "64%", width: "2.3%", dur: "4.6s", delay: "-0.5s", dx: "10px", dx2: "24px", dy: "-21px" },
      { file: "vfx_firefly_gold.png", left: "40%", top: "74%", width: "1.8%", dur: "5.4s", delay: "-2.1s", dx: "9px", dx2: "16px", dy: "-16px" },
      { file: "vfx_firefly_gold.png", left: "73%", top: "67%", width: "2.1%", dur: "4.1s", delay: "-1.2s", dx: "8px", dx2: "15px", dy: "-20px" },
      { file: "vfx_firefly_gold.png", left: "89%", top: "54%", width: "1.7%", dur: "5.8s", delay: "-3.2s", dx: "-5px", dx2: "-14px", dy: "-17px" },
      { file: "vfx_leaf_mint.png", left: "84%", top: "22%", width: "2%", dur: "6.2s", delay: "-1.6s", dx: "-12px", dx2: "-30px", dy: "16px", rot: "55deg" },
    ];
    return particles
      .map((p) => {
        const style = [
          `left:${p.left}`,
          `top:${p.top}`,
          `width:${p.width}`,
          `--delay:${p.delay || "0s"}`,
          p.dur ? `--dur:${p.dur}` : "",
          p.dx ? `--dx:${p.dx}` : "",
          p.dx2 ? `--dx2:${p.dx2}` : "",
          p.dy ? `--dy:${p.dy}` : "",
        ].filter(Boolean).join(";");
        return `<img class="sp-ambient ${p.static ? "is-static" : ""}" src="${asset(`vfx/${p.file}`)}" alt="" aria-hidden="true" style="${style}">`;
      })
      .join("");
  }

  function renderOwnedSceneObjects() {
    const owned = state.inventory;
    const counts = {};
    const out = [];
    const seenDeco = new Set();
    let lantern = null;
    let ownsExtraFence = false;

    for (const item of owned) {
      const key = item.item_key;
      const category = item.category;
      const art = ITEM_ART[key];
      if (!art) continue;

      if (category === "animal") {
        const layout = ANIMAL_LAYOUT[key];
        if (!layout) continue;
        const copy = counts[key] || 0;
        counts[key] = copy + 1;
        const ox = Math.min(copy, 3) * 5;
        const oy = Math.min(copy, 3) * -2;
        const cls = key === "cat" ? "sp-animal-cat" : key === "dog" ? "sp-animal-dog" : key === "rabbit" ? "sp-animal-rabbit" : key === "bird" ? "sp-animal-bird" : "sp-animal-dragon";
        const style = `left:${((layout.x + ox) / 448) * 100}%;top:${((layout.y + oy) / 160) * 100}%;width:${(layout.w / 448) * 100}%`;
        out.push(`<img class="sp-animal ${cls}" data-animal="${esc(key)}" ${key === "cat" ? 'data-cat data-current="' + asset(art) + '"' : ""} src="${asset(art)}" alt="${esc(item.name)}" draggable="false" style="${style}">`);
      } else if (category === "decoration") {
        if (key === "fence") {
          ownsExtraFence = true;
          continue;
        }
        if (seenDeco.has(key)) continue;
        seenDeco.add(key);
        const layout = DECOR_LAYOUT[key];
        if (!layout) continue;
        if (key === "lantern") lantern = layout;
        const style = `left:${(layout.x / 448) * 100}%;top:${(layout.y / 160) * 100}%;width:${(layout.w / 448) * 100}%`;
        out.push(`<img class="sp-prop-image ${layout.cls}" src="${asset(art)}" alt="${esc(item.name)}" draggable="false" style="${style}">`);
      }
    }

    if (lantern) {
      const gx = ((lantern.x + lantern.w / 2) / 448) * 100;
      const gy = ((lantern.y + lantern.w * 0.75) / 160) * 100;
      out.unshift(`<span class="sp-lantern-glow" aria-hidden="true" style="left:${gx}%;top:${gy}%"></span>`);
    }
    if (ownsExtraFence) {
      out.push(`<div class="sp-extra-fence" aria-hidden="true" style="left:35%;top:82%"><img src="${asset("environment/fence_tile.png")}" alt=""><img src="${asset("environment/fence_tile.png")}" alt=""><img src="${asset("environment/fence_tile.png")}" alt=""></div>`);
    }
    return out.join("");
  }

  function renderPasture() {
    const pet = state.pet || {};
    const name = pet.name || "小词灵";
    const level = Number(pet.level || 1);
    const exp = Number(pet.exp || 0);
    const expRequired = Math.max(1, Number(pet.exp_required || 100));
    const mood = Number(pet.mood || 0);
    const intimacy = Number(pet.intimacy || 0);
    const expPct = clampPercent(exp, expRequired);
    const moodNote = mood >= 80 ? "状态很好" : mood >= 50 ? "心情不错" : "需要陪伴";
    const intimacyNote = intimacy >= 80 ? "形影不离" : intimacy >= 50 ? "正在升温" : "慢慢熟悉";
    const inventoryHtml = state.inventory.length
      ? state.inventory
          .map((item) => {
            const src = ITEM_ART[item.item_key];
            return `<span class="sp-inventory-item">${src ? `<img src="${asset(src)}" alt="">` : ""}${esc(item.name)}</span>`;
          })
          .join("")
      : `<span class="sp-empty-inventory">牧场还很安静，去商店挑选第一件装饰吧。</span>`;

    return `
      <div class="sp-pasture">
        <div class="sp-scene-frame">
          <div class="sp-scene" data-scene>
            <img class="sp-bg" src="${asset("environment/pasture_background.png")}" alt="星辉牧场的晨光草地" draggable="false">
            ${renderOwnedSceneObjects()}
            <div class="sp-fence" aria-hidden="true"></div>
            <button type="button" class="sp-mascot-button" data-action="mascot" data-mascot-button aria-label="和小词灵互动" style="left:51.4857%;top:39.045%">
              <img data-mascot data-current="${MASCOT.idle[0]}" src="${MASCOT.idle[0]}" alt="${esc(name)} · 星绒精灵" draggable="false">
            </button>
            ${renderAmbient()}
            <div class="sp-scene-chip"><img src="${asset("vfx/vfx_sparkle_gold_01.png")}" alt="">星辉牧场 · 晨曦</div>
            <div class="sp-scene-hint"><img src="${icon("exp")}" alt="">点击小词灵，送出星辉祝福</div>
          </div>
        </div>

        <div class="sp-stat-grid">
          <article class="sp-stat sp-stat-coin">
            <div class="sp-stat-head"><span class="sp-stat-icon"><img src="${icon("coin")}" alt=""></span>金币</div>
            <div class="sp-stat-value">${Number(state.coins)}</div>
            <span class="sp-stat-note">${state.todayCoins > 0 ? `今日 +${state.todayCoins}` : "学习可赚取"}</span>
          </article>
          <article class="sp-stat sp-stat-level">
            <div class="sp-stat-head"><span class="sp-stat-icon"><img src="${icon("level")}" alt=""></span>等级</div>
            <div class="sp-stat-value">${level}</div>
            <span class="sp-stat-note">经验 ${exp}/${expRequired}</span>
          </article>
          <article class="sp-stat sp-stat-mood">
            <div class="sp-stat-head"><span class="sp-stat-icon"><img src="${icon("mood")}" alt=""></span>心情</div>
            <div class="sp-stat-value">${mood}</div>
            <span class="sp-stat-note">${moodNote}</span>
          </article>
          <article class="sp-stat sp-stat-intimacy">
            <div class="sp-stat-head"><span class="sp-stat-icon"><img src="${icon("intimacy")}" alt=""></span>亲密度</div>
            <div class="sp-stat-value">${intimacy}</div>
            <span class="sp-stat-note">${intimacyNote}</span>
          </article>
        </div>

        <section class="sp-growth" aria-label="${esc(name)}成长状态">
          <div class="sp-growth-id">
            <div class="sp-growth-avatar"><img src="${icon("exp")}" alt=""></div>
            <div>
              <h2 class="sp-growth-name">${esc(name)} · Lv.${level}</h2>
              <div class="sp-growth-type">星绒精灵</div>
            </div>
          </div>
          <div class="sp-bars">
            <div class="sp-bar-row is-exp"><span>成长经验</span><div class="sp-bar-track"><span class="sp-bar-fill" style="width:${expPct}%"></span></div><b>${exp} / ${expRequired}</b></div>
            <div class="sp-bar-row is-mood"><span>心情</span><div class="sp-bar-track"><span class="sp-bar-fill" style="width:${mood}%"></span></div><b>${mood} / 100</b></div>
            <div class="sp-bar-row is-intimacy"><span>亲密度</span><div class="sp-bar-track"><span class="sp-bar-fill" style="width:${intimacy}%"></span></div><b>${intimacy} / 100</b></div>
          </div>
        </section>

        <section class="sp-inventory" aria-label="牧场物品">
          <h3 class="sp-section-title"><img src="${icon("inventory")}" alt="">牧场物品<span class="sp-count-badge">${state.inventory.length}</span></h3>
          <div class="sp-inventory-list">${inventoryHtml}</div>
        </section>
      </div>
    `;
  }

  function renderShop() {
    const items = state.shop.filter((item) => item.category === state.category);
    const categories = Object.keys(CATEGORY);
    const cards = items.length
      ? items
          .map((item) => {
            const affordable = state.coins >= Number(item.price);
            const busy = state.busy === item.item_key;
            const art = ITEM_ART[item.item_key];
            const wide = ["tree", "pond", "bench", "fence"].includes(item.item_key);
            const effects = [];
            if (Number(item.mood_bonus) > 0) effects.push(`<span class="sp-effect-pill is-mood">心情 <b>+${Number(item.mood_bonus)}</b></span>`);
            if (Number(item.intimacy_bonus) > 0) effects.push(`<span class="sp-effect-pill is-intimacy">亲密度 <b>+${Number(item.intimacy_bonus)}</b></span>`);
            if (Number(item.exp_bonus) > 0) effects.push(`<span class="sp-effect-pill is-exp">经验 <b>+${Number(item.exp_bonus)}</b></span>`);
            if (!effects.length) effects.push(`<span class="sp-effect-pill">牧场装饰</span>`);
            return `
              <button type="button"
                class="sp-shop-card ${affordable ? "" : "is-locked"} ${busy ? "is-busy" : ""}"
                data-action="buy" data-key="${esc(item.item_key)}"
                aria-label="购买${esc(item.name)}，${Number(item.price)}金币${affordable ? "" : "，金币不足"}"
                ${busy ? "disabled" : ""} title="${esc(item.description)}">
                <div class="sp-shop-head">
                  <span class="sp-shop-art ${wide ? "is-wide" : ""}"><img src="${art ? asset(art) : icon(CATEGORY[item.category]?.icon || "exp")}" alt=""></span>
                  <div>
                    <h3 class="sp-shop-name">${esc(item.name)}</h3>
                    <p class="sp-shop-desc">${esc(item.description)}</p>
                  </div>
                </div>
                <div class="sp-shop-foot">
                  <div class="sp-effects">${effects.join("")}</div>
                  <div class="sp-price"><img src="${icon("coin")}" alt="">${Number(item.price)}</div>
                </div>
              </button>
            `;
          })
          .join("")
      : `<div class="sp-empty-shop">这一栏暂时没有可购买的东西。</div>`;
    return `
      <div class="sp-shop" role="tabpanel" aria-label="牧场商店">
        <div class="sp-shop-top">
          <div class="sp-categories" role="tablist" aria-label="商品分类">
            ${categories
              .map(
                (key) => `
                <button type="button" role="tab" aria-selected="${state.category === key}" class="sp-category ${state.category === key ? "is-active" : ""}" data-action="category" data-category="${key}">
                  <img src="${icon(CATEGORY[key].icon)}" alt="">${CATEGORY[key].label}
                </button>`,
              )
              .join("")}
          </div>
          <span class="sp-shop-tip">消耗品立即生效；装饰与伙伴会永久留在牧场</span>
        </div>
        <div class="sp-shop-grid">${cards}</div>
      </div>
    `;
  }

  function render() {
    if (!ui.overlay || !wasActive) return;
    const content = !state.loaded ? renderStateCard() : state.view === "shop" ? renderShop() : renderPasture();
    ui.overlay.innerHTML = `
      <div class="sp-shell">
        ${renderHeader()}
        ${state.loaded ? renderTabs() : ""}
        ${renderToast()}
        ${content}
      </div>
      <div class="sp-fx" data-fx aria-hidden="true"></div>
    `;
    ui.mascot = ui.overlay.querySelector("[data-mascot]");
    ui.cat = ui.overlay.querySelector("[data-cat]");
    ui.overlay.querySelectorAll("[data-action]").forEach((element) => {
      element.addEventListener("click", onAction);
    });
    syncSidebarPet();
  }

  // The original sidebar stays mounted while our overlay is active. Keep its pet summary
  // in step with purchases made in the new view without touching React's internal state.
  function syncSidebarPet() {
    const pet = state.pet;
    if (!pet) return;
    const nameElement = document.querySelector(".sidebar-bottom .pet-name");
    const levelElement = document.querySelector(".sidebar-bottom .pet-level");
    const nameText = `${pet.name || "小词灵"} Lv.${pet.level || 1}`;
    const detailText = `❤️${pet.mood ?? 0} · EXP ${pet.exp ?? 0}/${pet.exp_required || 100}`;
    if (nameElement && nameElement.textContent !== nameText) nameElement.textContent = nameText;
    if (levelElement && levelElement.textContent !== detailText) levelElement.textContent = detailText;
  }

  function onAction(event) {
    const target = event.currentTarget;
    const action = target.dataset.action;
    if (action === "view-pasture") {
      if (state.view !== "pasture") {
        state.view = "pasture";
        if (ui.overlay) ui.overlay.scrollTop = 0;
        render();
      }
    } else if (action === "view-shop") {
      if (state.view !== "shop") {
        state.view = "shop";
        if (ui.overlay) ui.overlay.scrollTop = 0;
        render();
      }
    } else if (action === "category") {
      state.category = target.dataset.category || "consumable";
      render();
    } else if (action === "retry") {
      loadData(false);
    } else if (action === "buy") {
      buyItem(target.dataset.key);
    } else if (action === "mascot") {
      celebrate();
    }
  }

  function spawnFxElement(src, { x, y, width, dx = 0, dy = -65, rot = 0, dur = 0.9, delay = 0, className = "" }) {
    const layer = ui.overlay?.querySelector("[data-fx]");
    if (!layer) return;
    const img = document.createElement("img");
    img.src = src;
    img.alt = "";
    img.className = `sp-fx-item ${className}`.trim();
    img.style.left = `${x}px`;
    img.style.top = `${y}px`;
    img.style.width = `${width}px`;
    img.style.setProperty("--dx", `${dx}px`);
    img.style.setProperty("--dy", `${dy}px`);
    img.style.setProperty("--rot", `${rot}deg`);
    img.style.setProperty("--dur", `${dur}s`);
    img.style.setProperty("--delay", `${delay}s`);
    layer.appendChild(img);
    const remove = () => img.remove();
    img.addEventListener("animationend", remove, { once: true });
    setTimeout(remove, (dur + delay + 0.25) * 1000);
  }

  function fxOrigin() {
    const overlayRect = ui.overlay.getBoundingClientRect();
    const scene = ui.overlay.querySelector("[data-scene]");
    if (scene) {
      const rect = scene.getBoundingClientRect();
      return {
        x: rect.left - overlayRect.left + rect.width * 0.58,
        y: rect.top - overlayRect.top + rect.height * 0.5,
        sceneWidth: rect.width,
      };
    }
    return { x: overlayRect.width * 0.5, y: Math.min(310, overlayRect.height * 0.36), sceneWidth: overlayRect.width * 0.75 };
  }

  function showFxRibbon(text, iconRel, source = "local", duration = 3000) {
    const layer = ui.overlay?.querySelector("[data-fx]");
    if (!layer) return;
    // A new line replaces the previous ribbon instead of stacking words on top of each other.
    layer.querySelectorAll(".sp-fx-ribbon").forEach((oldRibbon) => oldRibbon.remove());
    const ribbon = document.createElement("div");
    ribbon.className = "sp-fx-ribbon";
    ribbon.dataset.source = source;
    ribbon.setAttribute("role", "status");
    ribbon.setAttribute("aria-live", "polite");
    ribbon.style.animationDuration = `${duration}ms`;
    ribbon.innerHTML = `<img src="${asset(iconRel)}" alt=""><span>${esc(text)}</span>${source === "llm" ? '<small class="sp-fx-ai">AI 星语</small>' : ""}`;
    layer.appendChild(ribbon);
    const remove = () => ribbon.remove();
    ribbon.addEventListener("animationend", remove, { once: true });
    setTimeout(remove, duration + 450);
  }

  function spawnBurst(kind, iconRel = "ui/icon_exp.png") {
    const origin = fxOrigin();
    const { x: cx, y: cy, sceneWidth: s } = origin;
    const base = Math.max(26, Math.min(46, s * 0.036));
    if (kind === "eat") {
      [
        ["vfx/vfx_heart_pink.png", -0.33, -0.86, 0.92, 0, 20],
        ["vfx/vfx_heart_pink.png", 0.26, -1.0, 0.64, 0.09, -24],
        ["vfx/vfx_sparkle_gold_01.png", -0.54, -0.34, 0.66, 0.05, 38],
        ["vfx/vfx_sparkle_teal.png", 0.48, -0.46, 1.12, 0.1, -28],
        ["vfx/vfx_sparkle_gold_02.png", 0.1, -1.24, 0.26, -18, 16],
      ].forEach(([file, dxFactor, dyFactor, widthFactor, delay, rot]) =>
        spawnFxElement(asset(file), { x: cx + s * 0.015, y: cy - s * 0.02, width: base * widthFactor, dx: dxFactor * s * 0.34, dy: dyFactor * base * 2.4, rot, dur: 1.0, delay }),
      );
      return;
    }

    const palette = ["vfx/vfx_confetti_star_gold.png", "vfx/vfx_confetti_star_pink.png", "vfx/vfx_confetti_star_teal.png"];
    const spread = kind === "level" ? 1 : 0.82;
    [-72, -44, -16, 14, 42, 69].forEach((angleDeg, index) => {
      const angle = (angleDeg * Math.PI) / 180;
      const distance = (base * 3.5 + (index % 2) * 12) * spread;
      spawnFxElement(asset(palette[index % palette.length]), {
        x: cx + Math.sin(angle) * s * 0.06,
        y: cy - base * 0.4,
        width: base * (index % 2 === 0 ? 0.72 : 0.57),
        dx: Math.sin(angle) * distance,
        dy: -Math.abs(Math.cos(angle)) * distance - 26,
        rot: -50 + index * 24,
        dur: 1.1,
        delay: index * 0.035,
      });
    });
    [["vfx/vfx_sparkle_gold_02.png", -0.9, -0.72, 0.04], ["vfx/vfx_sparkle_teal.png", 0.86, -0.8, 0.1], ["vfx/vfx_sparkle_gold_01.png", 0.3, -1.35, 0.16]].forEach(([file, dxFactor, dyFactor, delay], i) =>
      spawnFxElement(asset(file), { x: cx, y: cy - base, width: base * (i === 1 ? 0.66 : 0.8), dx: dxFactor * base * 1.2, dy: dyFactor * base * 1.5, rot: 28, dur: 1.08, delay }),
    );
    if (kind === "level" || kind === "placed") {
      spawnFxElement(asset("vfx/vfx_ripple_teal.png"), { x: cx, y: cy + s * 0.06, width: base * 2.25, dx: 0, dy: -8, rot: 0, dur: 0.95 });
    }
  }

  function animateCoinSpin(originX, originY) {
    const layer = ui.overlay?.querySelector("[data-fx]");
    if (!layer) return;
    const coin = document.createElement("img");
    coin.alt = "";
    coin.className = "sp-fx-item is-coin";
    coin.style.left = `${originX}px`;
    coin.style.top = `${originY}px`;
    coin.style.width = "34px";
    coin.style.setProperty("--dx", "4px");
    coin.style.setProperty("--dy", "-44px");
    coin.style.setProperty("--dur", "0.56s");
    coin.src = COIN_SPIN[0];
    layer.appendChild(coin);
    let step = 0;
    if (fxTimer) clearInterval(fxTimer);
    fxTimer = setInterval(() => {
      step += 1;
      if (step >= 12) {
        clearInterval(fxTimer);
        fxTimer = null;
        coin.remove();
        return;
      }
      coin.src = COIN_SPIN[Math.floor(step / 2) % COIN_SPIN.length];
    }, 62);
    const pill = ui.overlay.querySelector(".sp-coin-pill");
    if (pill) {
      pill.classList.add("is-bouncing");
      setTimeout(() => pill.classList.remove("is-bouncing"), 560);
    }
  }

  function celebrate() {
    if (anim.mode !== "idle") return;
    playMascot("level");
    const button = ui.overlay?.querySelector("[data-mascot-button]");
    if (button) {
      button.classList.add("is-celebrating");
      setTimeout(() => button.classList.remove("is-celebrating"), 820);
    }
    spawnBurst("level");
    const line = nextBlessing();
    // Reading time scales gently with sentence length; long AI blessings stay longer.
    const readingMs = Math.max(7000, Math.min(10000, 4600 + line.text.length * 75));
    showFxRibbon(line.text, "ui/icon_exp.png", line.source, readingMs);
  }

  async function buyItem(key) {
    if (busyLock || !key) return;
    busyLock = true;
    state.busy = key;
    render();
    let result = null;
    try {
      result = await window.wordIsekai.purchasePastureItem(key);
    } catch (error) {
      console.error("[星辉牧场] purchase failed", error);
    }
    busyLock = false;
    state.busy = null;
    if (!result || !result.success) {
      const message = result?.reason === "not_enough_coins" ? "金币不足，先去复习赚金币吧。" : "这次没有购买成功，稍后再试试。";
      showToast(message, "error", "ui/icon_coin.png");
      return;
    }
    const oldLevel = Number(state.pet?.level || 1);
    if (result.game_state) state.coins = Number(result.game_state.coins ?? state.coins);
    if (Array.isArray(result.inventory)) state.inventory = result.inventory;
    const item = result.item || state.shop.find((row) => row.item_key === key) || { item_key: key, name: "物品" };
    const iconRel = ITEM_ART[key] || "ui/icon_exp.png";
    let newPet = result.pet || null;
    try {
      const fresh = await window.wordIsekai.getPet();
      if (fresh) newPet = fresh;
    } catch (_) {
      /* keep response pet */
    }
    if (newPet) state.pet = newPet;
    const leveledUp = Number(newPet?.level || oldLevel) > oldLevel;
    // Show the result where it happens: the mascot eats / celebrates, or the new companion
    // and decoration appear in the scene. The user can reopen the shop with one click.
    state.view = "pasture";
    if (ui.overlay) ui.overlay.scrollTop = 0;

    if (result.action === "consumed") {
      showToast(`${item.name} 已使用，宠物状态提升了！`, "ok", iconRel);
      if (leveledUp) {
        playMascot("level");
        spawnBurst("level");
        showFxRibbon(`升级啦！小词灵 Lv.${newPet.level}`, iconRel);
      } else {
        playMascot("eat");
        spawnBurst("eat");
        showFxRibbon(`${item.name} · 小词灵吃得很开心`, iconRel);
      }
    } else {
      showToast(`${item.name} 已购买，放置到牧场了！`, "ok", iconRel);
      playMascot("level");
      spawnBurst("placed");
      showFxRibbon(`${item.name} 已加入星辉牧场`, iconRel);
      const rect = ui.overlay.getBoundingClientRect();
      const coinPill = ui.overlay.querySelector(".sp-coin-pill")?.getBoundingClientRect();
      animateCoinSpin(coinPill ? coinPill.left - rect.left + 18 : rect.width - 130, coinPill ? coinPill.top - rect.top + 22 : 70);
    }
  }

  function sync() {
    const active = isPastureActive();
    if (active === wasActive) {
      if (active && !state.loaded && !state.loading) loadData(false);
      return;
    }
    wasActive = active;
    document.body.classList.toggle("sp-pasture-mode", active);
    if (active) {
      ensureOverlay();
      ui.overlay.scrollTop = 0;
      state.view = "pasture";
      state.category = "consumable";
      state.toast = null;
      busyLock = false;
      state.busy = null;
      anim.mode = "idle";
      render();
      startLoop();
      loadData(true);
    } else {
      stopLoop();
    }
  }

  let scheduled = false;
  function scheduleSync() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      sync();
    });
  }

  const observer = new MutationObserver((mutations) => {
    if (ui.overlay && mutations.every((mutation) => mutation.target instanceof Node && ui.overlay.contains(mutation.target))) return;
    scheduleSync();
  });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  window.addEventListener("load", scheduleSync, { once: true });

  window.__starlightPasture = {
    version: "1.2.0",
    state,
    anim,
    blessing,
    sync,
    celebrate,
    playMascot,
    spawnBurst,
    warmBlessings,
    nextBlessing,
    asset,
  };

  // The deferred script normally runs after #root exists; schedule an initial check.
  scheduleSync();
})();
