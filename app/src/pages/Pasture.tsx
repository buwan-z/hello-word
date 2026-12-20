import React, { useEffect, useState } from "react";

type PastureItem = {
  id: string;
  item_key: string;
  name: string;
  category: string;
  icon: string;
  price: number;
  mood_bonus: number;
  intimacy_bonus: number;
  exp_bonus: number;
  description: string;
  sort_order: number;
};

type InventoryItem = PastureItem & {
  inventory_id: string;
  grid_x: number;
  grid_y: number;
};

type TabType = "pasture" | "shop";

export default function Pasture() {
  const [pet, setPet] = useState<any>(null);
  const [dashboard, setDashboard] = useState<any>(null);
  const [shopItems, setShopItems] = useState<PastureItem[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState<TabType>("pasture");
  const [shopCategory, setShopCategory] = useState("consumable");

  useEffect(() => {
    load();
  }, []);

  async function load() {
    const [p, d, items, inv] = await Promise.all([
      window.wordIsekai.getPet(),
      window.wordIsekai.getDashboard(),
      window.wordIsekai.getPastureShopItems(),
      window.wordIsekai.getPastureInventory(),
    ]);
    setPet(p);
    setDashboard(d);
    setShopItems(items as PastureItem[]);
    setInventory(inv as InventoryItem[]);
  }

  async function buyItem(itemKey: string) {
    const result = await window.wordIsekai.purchasePastureItem(itemKey);
    if (!result?.success) {
      setMessage("金币不足，先去复习赚金币吧。");
      setTimeout(() => setMessage(""), 2500);
      return;
    }
    if (result.game_state) {
      setDashboard((prev: any) => ({ ...prev, game_state: result.game_state }));
    }
    if (result.pet) {
      setPet(result.pet);
    }
    if (result.inventory) {
      setInventory(result.inventory);
    }
    const icon = result.item?.icon || "✅";
    const name = result.item?.name || "物品";
    if (result.action === "consumed") {
      setMessage(`${icon} ${name} 已使用，宠物状态提升了！`);
    } else {
      setMessage(`${icon} ${name} 已购买，放置到牧场了！`);
    }
    setTimeout(() => setMessage(""), 3000);
  }

  const coins = dashboard?.game_state?.coins || 0;
  const expRequired = pet?.exp_required || 50;
  const decorations = inventory.filter((i) => i.category === "decoration");
  const animals = inventory.filter((i) => i.category === "animal");

  const filteredShop = shopItems.filter((i) => i.category === shopCategory);

  return (
    <div>
      <h1 className="page-title">🏠 桌面牧场</h1>

      {/* 标签切换 */}
      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <button
          className={`btn ${tab === "pasture" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setTab("pasture")}
        >
          🌿 牧场
        </button>
        <button
          className={`btn ${tab === "shop" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setTab("shop")}
        >
          🛒 商店
        </button>
        <div style={{ flex: 1 }} />
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "6px 14px",
            background: "var(--bg-secondary)",
            borderRadius: 8,
            border: "1px solid var(--border)",
          }}
        >
          <span style={{ fontSize: 16 }}>🪙</span>
          <span style={{ fontWeight: 700, color: "#ffd700" }}>{coins}</span>
        </div>
      </div>

      {message && (
        <div
          className="card"
          style={{
            borderColor: message.includes("不足")
              ? "var(--danger)"
              : "var(--success)",
            padding: 12,
            textAlign: "center",
            marginBottom: 16,
          }}
        >
          {message}
        </div>
      )}

      {/* 牧场视图 */}
      {tab === "pasture" && (
        <div>
          {/* 像素风牧场场景 */}
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div
              style={{
                position: "relative",
                width: "100%",
                height: 320,
                background:
                  "linear-gradient(180deg, #87ceeb 0%, #87ceeb 45%, #4a8c3f 45%, #3d7a33 100%)",
                imageRendering: "pixelated",
              }}
            >
              {/* 太阳 */}
              <div
                style={{
                  position: "absolute",
                  top: 20,
                  right: 40,
                  fontSize: 32,
                  filter: "drop-shadow(0 0 8px #ffd700)",
                }}
              >
                ☀️
              </div>
              {/* 云 */}
              <div
                style={{
                  position: "absolute",
                  top: 30,
                  left: "15%",
                  fontSize: 24,
                  opacity: 0.8,
                  animation: "float 6s ease-in-out infinite",
                }}
              >
                ☁️
              </div>
              <div
                style={{
                  position: "absolute",
                  top: 50,
                  left: "60%",
                  fontSize: 20,
                  opacity: 0.6,
                  animation: "float 8s ease-in-out infinite 2s",
                }}
              >
                ☁️
              </div>

              {/* 栅栏 */}
              <div
                style={{
                  position: "absolute",
                  bottom: 120,
                  left: 0,
                  right: 0,
                  height: 30,
                  display: "flex",
                  alignItems: "flex-end",
                  justifyContent: "center",
                  gap: 2,
                }}
              >
                {Array.from({ length: 20 }).map((_, i) => (
                  <span key={i} style={{ fontSize: 16, color: "#8B6914" }}>
                    🪵
                  </span>
                ))}
              </div>

              {/* 主宠物 */}
              <div
                style={{
                  position: "absolute",
                  bottom: 50,
                  left: "50%",
                  transform: "translateX(-50%)",
                  textAlign: "center",
                  animation: "petBounce 2s ease-in-out infinite",
                }}
              >
                <div style={{ fontSize: 48 }}>🐾</div>
                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    color: "#fff",
                    textShadow: "1px 1px 2px rgba(0,0,0,0.5)",
                    marginTop: 2,
                  }}
                >
                  {pet?.name || "小词灵"} Lv.{pet?.level || 1}
                </div>
              </div>

              {/* 已拥有的动物伙伴 */}
              {animals.map((a, i) => (
                <div
                  key={a.inventory_id}
                  style={{
                    position: "absolute",
                    bottom: 40 + (i % 3) * 15,
                    left: `${15 + ((i * 12) % 70)}%`,
                    fontSize: 28,
                    animation: `petBounce ${2 + i * 0.5}s ease-in-out infinite ${i * 0.3}s`,
                  }}
                >
                  {a.icon}
                </div>
              ))}

              {/* 已拥有的装饰 */}
              {decorations.map((d, i) => (
                <div
                  key={d.inventory_id}
                  style={{
                    position: "absolute",
                    bottom: 130 + (i % 2) * 30,
                    left: `${10 + ((i * 15) % 80)}%`,
                    fontSize: 22,
                  }}
                >
                  {d.icon}
                </div>
              ))}

              {/* 草地装饰 */}
              <div
                style={{
                  position: "absolute",
                  bottom: 100,
                  left: "8%",
                  fontSize: 14,
                }}
              >
                🌱
              </div>
              <div
                style={{
                  position: "absolute",
                  bottom: 105,
                  left: "25%",
                  fontSize: 12,
                }}
              >
                🌿
              </div>
              <div
                style={{
                  position: "absolute",
                  bottom: 100,
                  right: "15%",
                  fontSize: 14,
                }}
              >
                🌱
              </div>
              <div
                style={{
                  position: "absolute",
                  bottom: 108,
                  right: "30%",
                  fontSize: 12,
                }}
              >
                🌿
              </div>
            </div>
          </div>

          {/* 宠物状态 */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: 10,
              marginTop: 16,
            }}
          >
            <div className="stat-card">
              <div className="stat-label">🪙 金币</div>
              <div className="stat-value gold">{coins}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">⭐ 等级</div>
              <div className="stat-value">{pet?.level || 1}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">❤️ 心情</div>
              <div className="stat-value green">{pet?.mood || 80}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">💕 亲密度</div>
              <div className="stat-value">{pet?.intimacy || 50}</div>
            </div>
          </div>

          <div className="card" style={{ marginTop: 12 }}>
            <h2 style={{ fontSize: 16, marginBottom: 12 }}>
              {pet?.name || "小词灵"} Lv.{pet?.level || 1}
            </h2>
            <div style={{ display: "grid", gap: 10 }}>
              <Progress
                label="经验"
                value={pet?.exp || 0}
                max={expRequired}
                color="var(--accent)"
              />
              <Progress
                label="心情"
                value={pet?.mood || 80}
                max={100}
                color="var(--success)"
              />
              <Progress
                label="亲密度"
                value={pet?.intimacy || 50}
                max={100}
                color="#4fc3f7"
              />
            </div>
          </div>

          {/* 牧场物品一览 */}
          {inventory.length > 0 && (
            <div className="card" style={{ marginTop: 12 }}>
              <h3 style={{ fontSize: 14, marginBottom: 10 }}>
                🎒 牧场物品 ({inventory.length})
              </h3>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {inventory.map((item) => (
                  <div
                    key={item.inventory_id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "4px 10px",
                      background: "var(--bg-secondary)",
                      borderRadius: 8,
                      border: "1px solid var(--border)",
                      fontSize: 13,
                    }}
                  >
                    <span style={{ fontSize: 18 }}>{item.icon}</span>
                    <span>{item.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 商店视图 */}
      {tab === "shop" && (
        <div>
          {/* 分类标签 */}
          <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
            {[
              { key: "consumable", label: "🍖 消耗品" },
              { key: "decoration", label: "🌸 装饰" },
              { key: "animal", label: "🐾 动物" },
            ].map((cat) => (
              <button
                key={cat.key}
                className={`btn btn-sm ${shopCategory === cat.key ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setShopCategory(cat.key)}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
              gap: 12,
            }}
          >
            {filteredShop.map((item) => {
              const canAfford = coins >= item.price;
              return (
                <div
                  key={item.item_key}
                  className="card"
                  style={{
                    padding: 16,
                    cursor: canAfford ? "pointer" : "not-allowed",
                    opacity: canAfford ? 1 : 0.5,
                    transition: "transform 0.15s, box-shadow 0.15s",
                    borderColor: canAfford ? "var(--border)" : "var(--danger)",
                  }}
                  onClick={() => canAfford && buyItem(item.item_key)}
                  onMouseEnter={(e) => {
                    if (canAfford) {
                      e.currentTarget.style.transform = "translateY(-2px)";
                      e.currentTarget.style.boxShadow =
                        "0 4px 12px rgba(0,0,0,0.2)";
                    }
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = "";
                    e.currentTarget.style.boxShadow = "";
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      marginBottom: 8,
                    }}
                  >
                    <span style={{ fontSize: 36 }}>{item.icon}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>
                        {item.name}
                      </div>
                      <div
                        style={{ fontSize: 12, color: "var(--text-secondary)" }}
                      >
                        {item.description}
                      </div>
                    </div>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        fontSize: 11,
                        color: "var(--text-secondary)",
                      }}
                    >
                      {item.mood_bonus > 0 && <span>❤️+{item.mood_bonus}</span>}
                      {item.intimacy_bonus > 0 && (
                        <span>💕+{item.intimacy_bonus}</span>
                      )}
                      {item.exp_bonus > 0 && <span>⭐+{item.exp_bonus}</span>}
                    </div>
                    <div
                      style={{
                        fontWeight: 700,
                        color: "#ffd700",
                        fontSize: 14,
                      }}
                    >
                      🪙 {item.price}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <style>{`
        @keyframes float {
          0%, 100% { transform: translateX(0); }
          50% { transform: translateX(20px); }
        }
        @keyframes petBounce {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }
      `}</style>
    </div>
  );
}

function Progress({
  label,
  value,
  max,
  color,
}: {
  label: string;
  value: number;
  max: number;
  color: string;
}) {
  const pct = Math.min(100, Math.round((value / Math.max(1, max)) * 100));
  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 12,
          color: "var(--text-secondary)",
          marginBottom: 4,
        }}
      >
        <span>{label}</span>
        <span>
          {value}/{max}
        </span>
      </div>
      <div
        style={{ height: 8, borderRadius: 999, background: "var(--border)" }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: 8,
            borderRadius: 999,
            background: color,
            transition: "width 0.3s",
          }}
        />
      </div>
    </div>
  );
}
