import React, { useState, useEffect, useRef } from "react";
import type { EcdictStatus } from "../types";

export default function Settings() {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [exportStatus, setExportStatus] = useState("");
  const [importStatus, setImportStatus] = useState("");
  const [providerDraft, setProviderDraft] = useState<Record<string, string>>(
    {},
  );
  const [providerStatus, setProviderStatus] = useState("");
  const [ecdictStatus, setEcdictStatus] = useState<EcdictStatus | null>(null);
  const [ecdictMessage, setEcdictMessage] = useState("");
  const [isImportingEcdict, setIsImportingEcdict] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadSettings();
    loadEcdictStatus();
  }, []);

  async function loadSettings() {
    const s = await window.wordIsekai.getSettings();
    setSettings(s);
    setProviderDraft(s);
  }

  async function loadEcdictStatus() {
    const status = await window.wordIsekai.getEcdictStatus();
    setEcdictStatus(status);
  }

  async function save(key: string, value: string) {
    await window.wordIsekai.updateSettings({ [key]: value });
    setSettings((prev) => ({ ...prev, [key]: value }));
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function saveProviderSettings() {
    const payload: Record<string, string> = {
      online_lookup_enabled: providerDraft.online_lookup_enabled || "false",
      lookup_provider: "openai",
      llm_base_url: providerDraft.llm_base_url || "",
      llm_api_key: providerDraft.llm_api_key || "",
      llm_model: providerDraft.llm_model || "",
      lookup_timeout_ms: providerDraft.lookup_timeout_ms || "12000",
    };
    try {
      await window.wordIsekai.updateSettings(payload);
      setSettings((prev) => ({ ...prev, ...payload }));
      setProviderStatus("已保存在线查词配置");
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      setTimeout(() => setProviderStatus(""), 3000);
    } catch (e: any) {
      setProviderStatus(`保存失败：${e?.message || String(e)}`);
    }
  }

  async function saveEcdictSetting(key: string, value: string) {
    await window.wordIsekai.updateSettings({ [key]: value });
    setSettings((prev) => ({ ...prev, [key]: value }));
    await loadEcdictStatus();
    setEcdictMessage("已保存离线词典设置");
    setTimeout(() => setEcdictMessage(""), 3000);
  }

  async function handleImportEcdict() {
    setIsImportingEcdict(true);
    setEcdictMessage("正在导入 ECDICT，词库较大，请稍候...");
    try {
      const result = await window.wordIsekai.importEcdict(
        settings.ecdict_csv_path || ecdictStatus?.csv_path,
      );
      await loadEcdictStatus();
      setEcdictMessage(
        `导入完成：${result.imported} 条，耗时 ${Math.round(result.ms / 1000)} 秒`,
      );
    } catch (e: any) {
      setEcdictMessage(`导入失败：${e?.message || String(e)}`);
    } finally {
      setIsImportingEcdict(false);
    }
  }

  async function handleExport(format: "json" | "csv") {
    try {
      const data = await window.wordIsekai.exportWords(format);
      if (!data) {
        setExportStatus("❌ 导出失败：无数据");
        setTimeout(() => setExportStatus(""), 3000);
        return;
      }
      const blob = new Blob([data], {
        type: format === "json" ? "application/json" : "text/csv",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `word-isekai-export.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setExportStatus(`✅ 已导出 ${format.toUpperCase()} 文件`);
      setTimeout(() => setExportStatus(""), 3000);
    } catch (e) {
      setExportStatus("❌ 导出失败");
      setTimeout(() => setExportStatus(""), 3000);
    }
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const format = file.name.endsWith(".json") ? "json" : "csv";
    const reader = new FileReader();
    reader.onload = async (event) => {
      const content = event.target?.result as string;
      if (!content) return;
      const result = await window.wordIsekai.importWords(content, format);
      if (result.success) {
        setImportStatus(
          `✅ 导入成功：${result.imported} 个新词，${result.skipped} 个跳过`,
        );
      } else {
        setImportStatus(`❌ 导入失败：${result.error || "格式错误"}`);
      }
      setTimeout(() => setImportStatus(""), 5000);
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  return (
    <div>
      <h1 className="page-title">⚙️ 设置</h1>

      {saved && (
        <div
          className="card"
          style={{
            borderColor: "var(--success)",
            textAlign: "center",
            padding: 8,
            marginBottom: 16,
          }}
        >
          ✅ 已保存
        </div>
      )}

      <div className="card">
        <h3 style={{ marginBottom: 16 }}>📚 学习设置</h3>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 12,
          }}
        >
          <span>每日目标词数</span>
          <input
            className="input"
            type="number"
            style={{ width: 80, textAlign: "center" }}
            value={settings.daily_goal || "20"}
            onChange={(e) => save("daily_goal", e.target.value)}
            min={5}
            max={100}
          />
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 16 }}>⌨️ 快捷键</h3>
        <div
          style={{
            fontSize: 13,
            color: "var(--text-secondary)",
            marginBottom: 12,
          }}
        >
          应用内快捷键：Ctrl+1~5 切换页面，复习中按 1-4 选答案，Space
          播放发音，Enter 下一题，Esc 关闭弹窗
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 12,
          }}
        >
          <span>全局快捷键 (Ctrl+Shift+L)</span>
          <button
            className={`btn btn-sm ${settings.enable_global_shortcut === "true" ? "btn-success" : "btn-secondary"}`}
            onClick={() =>
              save(
                "enable_global_shortcut",
                settings.enable_global_shortcut === "true" ? "false" : "true",
              )
            }
          >
            {settings.enable_global_shortcut === "true" ? "已启用" : "已禁用"}
          </button>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 12,
          }}
        >
          <span>剪贴板监听</span>
          <button
            className={`btn btn-sm ${settings.enable_clipboard_monitor === "true" ? "btn-success" : "btn-secondary"}`}
            onClick={() =>
              save(
                "enable_clipboard_monitor",
                settings.enable_clipboard_monitor === "true" ? "false" : "true",
              )
            }
          >
            {settings.enable_clipboard_monitor === "true" ? "已启用" : "已禁用"}
          </button>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 16 }}>🔊 其他</h3>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 12,
          }}
        >
          <span>TTS 发音</span>
          <button
            className={`btn btn-sm ${settings.enable_tts === "true" ? "btn-success" : "btn-secondary"}`}
            onClick={() =>
              save(
                "enable_tts",
                settings.enable_tts === "true" ? "false" : "true",
              )
            }
          >
            {settings.enable_tts === "true" ? "已启用" : "已禁用"}
          </button>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span>主题</span>
          <select
            className="input"
            style={{ width: 120 }}
            value={settings.theme || "dark"}
            onChange={(e) => save("theme", e.target.value)}
          >
            <option value="dark">深色</option>
            <option value="light">浅色</option>
          </select>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 16 }}>📖 离线词典</h3>
        <div
          style={{
            fontSize: 13,
            color: "var(--text-secondary)",
            marginBottom: 16,
          }}
        >
          ECDICT 用于本地英汉查词和输入联想，速度快且不消耗 API
          额度。在线查词只在离线词典未命中时作为兜底。
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "160px 1fr",
            gap: 12,
            alignItems: "center",
            marginBottom: 12,
          }}
        >
          <span>启用 ECDICT</span>
          <button
            className={`btn btn-sm ${settings.ecdict_enabled !== "false" ? "btn-success" : "btn-secondary"}`}
            onClick={() =>
              saveEcdictSetting(
                "ecdict_enabled",
                settings.ecdict_enabled === "false" ? "true" : "false",
              )
            }
          >
            {settings.ecdict_enabled === "false" ? "已禁用" : "已启用"}
          </button>

          <span>自动导入</span>
          <button
            className={`btn btn-sm ${settings.ecdict_auto_import !== "false" ? "btn-success" : "btn-secondary"}`}
            onClick={() =>
              saveEcdictSetting(
                "ecdict_auto_import",
                settings.ecdict_auto_import === "false" ? "true" : "false",
              )
            }
          >
            {settings.ecdict_auto_import === "false" ? "已禁用" : "已启用"}
          </button>

          <span>CSV 路径</span>
          <input
            className="input"
            value={settings.ecdict_csv_path || ecdictStatus?.csv_path || ""}
            onChange={(e) =>
              setSettings((prev) => ({
                ...prev,
                ecdict_csv_path: e.target.value,
              }))
            }
            onBlur={(e) => saveEcdictSetting("ecdict_csv_path", e.target.value)}
            placeholder="../ECDICT/ecdict.csv"
          />

          <span>词库状态</span>
          <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
            {ecdictStatus
              ? `${ecdictStatus.csv_exists ? "已检测到 CSV" : "未找到 CSV"}，已导入 ${ecdictStatus.entry_count.toLocaleString()} 条`
              : "读取中"}
          </div>

          <span>上次导入</span>
          <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
            {ecdictStatus?.last_import_at || "尚未导入"}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
          }}
        >
          <div
            style={{
              fontSize: 13,
              color: ecdictMessage.startsWith("导入失败")
                ? "var(--danger)"
                : "var(--success)",
              minHeight: 20,
            }}
          >
            {ecdictMessage}
          </div>
          <button
            className="btn btn-primary"
            disabled={isImportingEcdict}
            onClick={handleImportEcdict}
          >
            {isImportingEcdict ? "导入中" : "导入/重建 ECDICT"}
          </button>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 16 }}>🌐 在线查词</h3>
        <div
          style={{
            fontSize: 13,
            color: "var(--text-secondary)",
            marginBottom: 16,
          }}
        >
          本地词库未收录时自动查询。使用 OpenAI-compatible API
          补全音标、词性和例句。同时用于竞技场 AI 机器人对战。
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "160px 1fr",
            gap: 12,
            alignItems: "center",
            marginBottom: 12,
          }}
        >
          <span>启用在线查词</span>
          <button
            className={`btn btn-sm ${providerDraft.online_lookup_enabled === "true" ? "btn-success" : "btn-secondary"}`}
            onClick={() =>
              setProviderDraft((prev) => ({
                ...prev,
                online_lookup_enabled:
                  prev.online_lookup_enabled === "true" ? "false" : "true",
              }))
            }
          >
            {providerDraft.online_lookup_enabled === "true"
              ? "已启用"
              : "已禁用"}
          </button>

          <span>LLM Base URL</span>
          <input
            className="input"
            value={providerDraft.llm_base_url || ""}
            onChange={(e) =>
              setProviderDraft((prev) => ({
                ...prev,
                llm_base_url: e.target.value,
              }))
            }
            placeholder="https://example.com/v1"
          />

          <span>LLM API Token</span>
          <input
            className="input"
            type="password"
            value={providerDraft.llm_api_key || ""}
            onChange={(e) =>
              setProviderDraft((prev) => ({
                ...prev,
                llm_api_key: e.target.value,
              }))
            }
            placeholder="sk-..."
          />

          <span>LLM Model</span>
          <input
            className="input"
            value={providerDraft.llm_model || ""}
            onChange={(e) =>
              setProviderDraft((prev) => ({
                ...prev,
                llm_model: e.target.value,
              }))
            }
            placeholder="mimo 或兼容模型名"
          />

          <span>查询超时</span>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input
              className="input"
              type="number"
              min={3000}
              max={30000}
              step={1000}
              style={{ maxWidth: 160 }}
              value={providerDraft.lookup_timeout_ms || "12000"}
              onChange={(e) =>
                setProviderDraft((prev) => ({
                  ...prev,
                  lookup_timeout_ms: e.target.value,
                }))
              }
            />
            <span style={{ color: "var(--text-secondary)", fontSize: 13 }}>
              毫秒
            </span>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
          }}
        >
          <div
            style={{
              fontSize: 13,
              color: providerStatus.startsWith("保存失败")
                ? "var(--danger)"
                : "var(--success)",
              minHeight: 20,
            }}
          >
            {providerStatus}
          </div>
          <button className="btn btn-primary" onClick={saveProviderSettings}>
            保存在线查词配置
          </button>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 16 }}>💾 数据管理</h3>
        <div
          style={{
            fontSize: 13,
            color: "var(--text-secondary)",
            marginBottom: 16,
          }}
        >
          数据库位置: {settings.db_path || "应用数据目录/word-isekai.db"}
        </div>

        <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
          <button
            className="btn btn-primary"
            onClick={() => handleExport("json")}
          >
            📄 导出 JSON
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => handleExport("csv")}
          >
            📊 导出 CSV
          </button>
        </div>
        {exportStatus && (
          <div
            style={{
              fontSize: 13,
              marginBottom: 12,
              padding: "6px 12px",
              borderRadius: 8,
              background: exportStatus.includes("✅")
                ? "rgba(0,212,170,0.1)"
                : "rgba(255,107,107,0.1)",
            }}
          >
            {exportStatus}
          </div>
        )}

        <div
          style={{
            borderTop: "1px solid var(--border)",
            paddingTop: 16,
            marginTop: 8,
          }}
        >
          <div
            style={{
              fontSize: 13,
              marginBottom: 8,
              color: "var(--text-secondary)",
            }}
          >
            导入数据（支持 JSON / CSV 格式）
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.csv"
            style={{ display: "none" }}
            onChange={handleImport}
          />
          <button
            className="btn btn-secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            📥 导入数据
          </button>
          {importStatus && (
            <div
              style={{
                fontSize: 13,
                marginTop: 8,
                padding: "6px 12px",
                borderRadius: 8,
                background: importStatus.includes("✅")
                  ? "rgba(0,212,170,0.1)"
                  : "rgba(255,107,107,0.1)",
              }}
            >
              {importStatus}
            </div>
          )}
        </div>
      </div>

      <div className="card" style={{ borderColor: "var(--border)" }}>
        <div
          style={{
            fontSize: 13,
            color: "var(--text-secondary)",
            textAlign: "center",
          }}
        >
          单词异世界 v0.1.0 MVP
          <br />
          学习工具优先，轻游戏化增强留存
        </div>
      </div>
    </div>
  );
}
