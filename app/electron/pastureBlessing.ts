import { ipcMain } from "electron";
import { getDb } from "./db";

/**
 * 星辉祝福：复用设置页已保存的 OpenAI-compatible LLM 配置生成几句不同祝福。
 * API Key 只在主进程内用于请求，不写日志、不回传渲染进程；失败由前端本地文案兜底。
 */
export function registerPastureBlessingHandler() {
  ipcMain.handle("getPastureBlessing", async (_event, context: unknown) => {
    const db = getDb();
    if (!db) return { success: false, reason: "db_unavailable" };

    const settingsRows = db
      .prepare("SELECT key, value FROM settings")
      .all() as Array<{ key: string; value: string }>;
    const settings: Record<string, string> = {};
    settingsRows.forEach((row) => (settings[row.key] = row.value));
    const apiKey = String(settings.llm_api_key || "").trim();
    const model = String(settings.llm_model || "").trim();
    const baseUrl = String(settings.llm_base_url || "").trim().replace(/\/+$/, "");
    if (!apiKey || !model || !baseUrl) {
      return { success: false, reason: "not_configured" };
    }

    const endpoint = baseUrl.endsWith("/chat/completions")
      ? baseUrl
      : `${baseUrl}/chat/completions`;
    const ctx = (context && typeof context === "object" ? context : {}) as Record<string, unknown>;
    const clean = (value: unknown, limit: number) =>
      String(value == null ? "" : value)
        .replace(/[\r\n<>]/g, " ")
        .trim()
        .slice(0, limit);
    const name = clean(ctx.name, 20) || "小词灵";
    const level = Math.max(1, Math.min(999, Number(ctx.level) || 1));
    const mood = Math.max(0, Math.min(100, Number(ctx.mood) || 0));
    const recent = (Array.isArray(ctx.recent) ? ctx.recent : [])
      .map((item) => clean(item, 80))
      .filter((item) => item.length >= 6)
      .slice(-10);
    const recentText = recent.length ? recent.map((line) => `- ${line}`).join("\n") : "（暂无）";
    const timeLabel = new Intl.DateTimeFormat("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Asia/Shanghai",
    }).format(new Date());

    const systemPrompt =
      "你是《单词异世界》里住在星辉牧场的星绒小精灵，名字叫小词灵。你温暖、俏皮、有想象力，喜欢晨光、薄荷草、星星、小动物和学习。只输出最终祝福，不解释，不展示思考过程。";
    const userPrompt = `现在是北京时间 ${timeLabel}。小词灵当前 Lv.${level}，心情 ${mood}/100。请为正在认真背单词的伙伴写 4 句彼此不同的“星辉祝福”，每句 18 到 36 个汉字。
要求：
1. 只写 4 行，每行一句；不要编号、不要引号、不要项目符号、不要 emoji。
2. 每句角度不同，可以从晨光、星星、薄荷草、牧场里已有的小词灵/墨团猫/小柴犬/小兔子/小鹦鹉/小龙崽、复习、勇气、休息或小小收获中取意象；不要编造牧场里没有的动物。
3. 真诚、轻盈、有画面感，不油腻，不说教，不承诺分数或效果。
4. 称呼对方为“你”，可以自称“${name}”或提到小词灵，但不要每句重复名字。
5. 不要与下面最近用过的祝福相同或近似：
${recentText}`;

    const controller = new AbortController();
    const rawTimeout = Number(settings.lookup_timeout_ms);
    const timeoutMs = Math.max(
      8000,
      Math.min(Number.isFinite(rawTimeout) && rawTimeout > 0 ? rawTimeout : 20000, 30000),
    );
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          temperature: 1.0,
          // deepseek-flash 等推理型模型会先消耗 reasoning tokens；过小预算会只有思考、没有最终祝福。
          max_tokens: 1100,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        console.error(`[Pasture Blessing] LLM HTTP ${response.status}`);
        return { success: false, reason: `http_${response.status}` };
      }
      const data: any = await response.json();
      const content = String(data?.choices?.[0]?.message?.content || "").trim();
      if (!content) {
        console.error("[Pasture Blessing] LLM returned no final content");
        return { success: false, reason: "empty_response" };
      }

      const cleaned = content.replace(/```[a-z]*\s*/gi, "").replace(/```/g, "").trim();
      let lines: string[] = [];
      try {
        const parsed: unknown = JSON.parse(cleaned);
        if (Array.isArray(parsed)) lines = parsed.map((item) => String(item || ""));
      } catch {
        // 大多数模型会直接按行返回，上面的 JSON 解析仅作为兼容分支。
      }
      if (!lines.length) lines = cleaned.split(/\r?\n/);

      const blessings: string[] = [];
      const seen = new Set<string>();
      for (const line of lines) {
        let value = String(line || "").trim();
        value = value
          .replace(/^[\s>*#•·\-–—]+/, "")
          .replace(/^\d+\s*[.、)）:：]\s*/, "")
          .replace(/^(?:星辉祝福|祝福)\s*\d*\s*[:：]\s*/, "")
          .replace(/^[“”"'‘’「」『』]+|[“”"'‘’「」『』]+$/g, "")
          .replace(/\s+/g, " ")
          .trim();
        const key = value
          .replace(/[\s，。！？、；：“”"'‘’…,.!?;:()（）—\-]/g, "")
          .toLowerCase();
        if (value.length < 8 || value.length > 72 || !/[\u4e00-\u9fff]/.test(value) || seen.has(key)) {
          continue;
        }
        seen.add(key);
        blessings.push(value);
        if (blessings.length >= 6) break;
      }
      if (!blessings.length) {
        console.error("[Pasture Blessing] LLM response could not be parsed into lines");
        return { success: false, reason: "parse_error" };
      }
      console.log(`[Pasture Blessing] Generated ${blessings.length} lines via ${model}`);
      return { success: true, blessings, model, generatedAt: Date.now() };
    } catch (error: any) {
      const reason = error?.name === "AbortError" ? "timeout" : "network_error";
      console.error(`[Pasture Blessing] LLM request failed: ${reason}`);
      return { success: false, reason };
    } finally {
      clearTimeout(timer);
    }
  });
}
