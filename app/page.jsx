"use client";

import { useEffect, useMemo, useState } from "react";

const DEFAULT_DISCORD_WEBHOOK =
  "https://discord.com/api/webhooks/1482603771635699712/_y7ad1AHf0kz-KCy4B-0UBJALmKVboz3gtpdPCKySkuDF_XY4WLtPUPExIIwC_rZXp7I";

const WINDOW_24H = 24 * 60 * 60 * 1000;

const ITEM_CATALOG = [
  { id: "repair-kit", name: "Repair Kit", price: 1200, icon: "🧰" },
  { id: "cleaning-kit", name: "Cleaning Kit", price: 500, icon: "🧴" },
];

const colors = {
  bg: "#050505",
  card: "rgba(13,13,13,0.92)",
  panel: "rgba(22,22,22,0.95)",
  border: "rgba(255,255,255,0.08)",
  gold: "#e8d089",
  goldSoft: "rgba(232,208,137,0.22)",
  red: "#d73a3a",
  redSoft: "rgba(215,58,58,0.18)",
  text: "#f5f5f5",
  muted: "#a1a1aa",
  whiteSoft: "rgba(255,255,255,0.06)",
};

const currency = (value) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
  }).format(Number(value || 0));

function createInitialSelection() {
  return ITEM_CATALOG.reduce((acc, item) => {
    acc[item.id] = { selected: false, quantity: 0 };
    return acc;
  }, {});
}

function readJsonStorage(key, fallback) {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function getRepairHistory() {
  return readJsonStorage("repair_history", {});
}

function setRepairHistory(history) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem("repair_history", JSON.stringify(history));
}

function pruneRepairHistory(history, now = Date.now()) {
  const next = { ...history };

  Object.keys(next).forEach((customerId) => {
    next[customerId] = (next[customerId] || []).filter((entry) => now - entry.time < WINDOW_24H);
    if (!next[customerId].length) delete next[customerId];
  });

  return next;
}

function getRepairCountLast24h(customerId, now = Date.now()) {
  if (!customerId) return 0;
  const history = pruneRepairHistory(getRepairHistory(), now);
  setRepairHistory(history);
  return (history[customerId] || []).reduce((sum, entry) => sum + Number(entry.qty || 0), 0);
}

function addRepairPurchase(customerId, qty, now = Date.now()) {
  if (!customerId || qty <= 0) return;
  const history = pruneRepairHistory(getRepairHistory(), now);
  const current = history[customerId] || [];
  history[customerId] = [...current, { qty: Number(qty), time: now }];
  setRepairHistory(history);
}

function getCooldownRemainingMs(customerId, now = Date.now()) {
  if (!customerId) return 0;
  const history = pruneRepairHistory(getRepairHistory(), now);
  setRepairHistory(history);
  const entries = history[customerId] || [];
  if (!entries.length) return 0;
  const totalQty = entries.reduce((sum, entry) => sum + Number(entry.qty || 0), 0);
  if (totalQty < 3) return 0;
  const oldestRelevantTime = Math.min(...entries.map((entry) => entry.time));
  return Math.max(0, oldestRelevantTime + WINDOW_24H - now);
}

function formatRemainingTime(ms) {
  if (ms <= 0) return "00:00:00";
  const totalSeconds = Math.ceil(ms / 1000);
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${hours}:${minutes}:${seconds}`;
}

function StatCard({ label, value, accent = colors.gold }) {
  return (
    <div
      style={{
        background: `linear-gradient(180deg, rgba(255,255,255,0.03), rgba(255,255,255,0.015))`,
        border: `1px solid ${colors.border}`,
        borderLeft: `4px solid ${accent}`,
        borderRadius: 18,
        padding: 18,
      }}
    >
      <div style={{ color: colors.muted, fontSize: 13, marginBottom: 8 }}>{label}</div>
      <div style={{ color: colors.text, fontSize: 28, fontWeight: 800 }}>{value}</div>
    </div>
  );
}

export default function Page() {
  const [form, setForm] = useState({
    customerName: "",
    customerId: "",
    mechanicName: "",
    mechanicId: "",
  });
  const [items, setItems] = useState(() => createInitialSelection());
  const [sales, setSales] = useState([]);
  const [status, setStatus] = useState("");
  const [cooldownRemainingMs, setCooldownRemainingMs] = useState(0);

  useEffect(() => {
    setSales(readJsonStorage("sales", []));
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem("sales", JSON.stringify(sales));
  }, [sales]);

  useEffect(() => {
    if (!form.customerId) {
      setCooldownRemainingMs(0);
      return;
    }

    const updateCooldown = () => {
      setCooldownRemainingMs(getCooldownRemainingMs(form.customerId));
    };

    updateCooldown();
    const intervalId = window.setInterval(updateCooldown, 1000);
    return () => window.clearInterval(intervalId);
  }, [form.customerId, sales]);

  const selectedItems = useMemo(() => {
    return ITEM_CATALOG.map((item) => {
      const state = items[item.id] || { selected: false, quantity: 0 };
      const quantity = Number(state.quantity || 0);
      if (!state.selected || quantity <= 0) return null;
      return {
        ...item,
        quantity,
        subtotal: quantity * item.price,
      };
    }).filter(Boolean);
  }, [items]);

  const total = selectedItems.reduce((sum, item) => sum + item.subtotal, 0);
  const selectedRepairQty = selectedItems.find((item) => item.id === "repair-kit")?.quantity || 0;
  const repairLast24h = form.customerId ? getRepairCountLast24h(form.customerId) : 0;
  const projectedRepairTotal = repairLast24h + selectedRepairQty;
  const willHitRepairCooldown = selectedRepairQty > 0 && projectedRepairTotal > 3;
  const totalValue = sales.reduce((sum, sale) => sum + Number(sale.total || 0), 0);

  const updateFormField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const toggleItem = (id, checked) => {
    setItems((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        selected: Boolean(checked),
        quantity: checked ? Math.max(1, Number(prev[id]?.quantity || 0)) : 0,
      },
    }));
  };

  const updateQty = (id, value) => {
    const quantity = Math.max(0, Number(value || 0));
    setItems((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        quantity,
        selected: quantity > 0,
      },
    }));
  };

  const reset = () => {
    setForm({ customerName: "", customerId: "", mechanicName: "", mechanicId: "" });
    setItems(createInitialSelection());
  };

  const sendLog = async (sale) => {
    const description = sale.items.map((item) => `• ${item.name} x${item.quantity}`).join("\n");

    await fetch(DEFAULT_DISCORD_WEBHOOK, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        embeds: [
          {
            title: "Nova venda",
            description,
            color: 14235273,
            fields: [
              { name: "Nome", value: sale.customerName, inline: true },
              { name: "ID", value: sale.customerId, inline: true },
              { name: "Mecânico", value: sale.mechanicName, inline: true },
              { name: "ID do Mecânico", value: sale.mechanicId, inline: true },
              { name: "Total", value: currency(sale.total), inline: false },
            ],
          },
        ],
      }),
    });
  };

  const register = async () => {
    if (!form.customerId || !form.customerName || !form.mechanicName || !form.mechanicId) {
      setStatus("Preencha todos os campos obrigatórios.");
      return;
    }

    if (!selectedItems.length) {
      setStatus("Selecione pelo menos um item.");
      return;
    }

    if (repairLast24h + selectedRepairQty > 3) {
      const remaining = getCooldownRemainingMs(form.customerId);
      setCooldownRemainingMs(remaining);
      setStatus(`Este ID excedeu o limite de 3 Repair Kits em 24h. Libera em ${formatRemainingTime(remaining)}.`);
      return;
    }

    const sale = {
      id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      ...form,
      items: selectedItems,
      total,
      createdAt: Date.now(),
    };

    setSales((prev) => [sale, ...prev]);

    if (selectedRepairQty > 0) addRepairPurchase(form.customerId, selectedRepairQty);

    try {
      await sendLog(sale);
      setStatus("Venda registrada com sucesso.");
    } catch {
      setStatus("Venda registrada, mas houve falha no envio do webhook.");
    }

    setCooldownRemainingMs(getCooldownRemainingMs(form.customerId));
    reset();
  };

  const deleteSale = (saleId) => {
    setSales((prev) => prev.filter((sale) => sale.id !== saleId));
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(circle at top, rgba(215,58,58,0.14), transparent 28%), radial-gradient(circle at bottom right, rgba(232,208,137,0.12), transparent 25%), #050505",
        color: colors.text,
        fontFamily: "Inter, Arial, sans-serif",
        padding: 24,
      }}
    >
      <div style={{ maxWidth: 1440, margin: "0 auto" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(320px, 420px) 1fr",
            gap: 24,
            alignItems: "stretch",
            marginBottom: 24,
          }}
        >
          <div
            style={{
              background: `linear-gradient(180deg, rgba(255,255,255,0.04), rgba(255,255,255,0.02))`,
              border: `1px solid ${colors.border}`,
              borderRadius: 28,
              padding: 24,
              backdropFilter: "blur(10px)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              minHeight: 220,
            }}
          >
            <img
              src="/logo-vallar.png"
              alt="Vallar Originals"
              style={{
                width: "100%",
                maxWidth: 280,
                height: "auto",
                objectFit: "contain",
                marginBottom: 18,
                filter: "drop-shadow(0 12px 35px rgba(0,0,0,0.45))",
              }}
            />
            <div style={{ color: colors.gold, fontSize: 12, letterSpacing: 2.5, textTransform: "uppercase", marginBottom: 8 }}>
              Vallar Originals
            </div>
            <h1 style={{ fontSize: 34, lineHeight: 1.05, margin: 0, marginBottom: 10, fontWeight: 900 }}>
              Vallar Originals
            </h1>
            <p style={{ margin: 0, color: colors.muted, maxWidth: 520, fontSize: 15 }}>
              Painel de Vendas Individual.
            </p>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
              gap: 18,
              alignContent: "start",
            }}
          >
            <StatCard label="Vendas registradas" value={sales.length} />
            <StatCard label="Valor acumulado" value={currency(totalValue)} accent={colors.red} />
            <StatCard label="Repair Kits 24h" value={`${repairLast24h}/3`} />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "minmax(360px, 520px) 1fr", gap: 24 }}>
          <section
            style={{
              background: colors.card,
              border: `1px solid ${colors.border}`,
              borderRadius: 28,
              padding: 24,
              backdropFilter: "blur(10px)",
              boxShadow: "0 24px 80px rgba(0,0,0,0.35)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
              <div>
                <div style={{ color: colors.gold, fontSize: 12, letterSpacing: 2, textTransform: "uppercase", marginBottom: 6 }}>
                  Registro
                </div>
                <h2 style={{ margin: 0, fontSize: 28, fontWeight: 900 }}>Nova venda</h2>
              </div>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 16,
                  display: "grid",
                  placeItems: "center",
                  background: colors.goldSoft,
                  color: colors.gold,
                  fontSize: 22,
                }}
              >
                ⚙️
              </div>
            </div>

            <div style={{ display: "grid", gap: 14 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <input style={inputStyle()} placeholder="Nome" value={form.customerName} onChange={(e) => updateFormField("customerName", e.target.value)} />
                <input style={inputStyle()} placeholder="ID" value={form.customerId} onChange={(e) => updateFormField("customerId", e.target.value)} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <input style={inputStyle()} placeholder="Nome do Mecânico" value={form.mechanicName} onChange={(e) => updateFormField("mechanicName", e.target.value)} />
                <input style={inputStyle()} placeholder="ID do Mecânico" value={form.mechanicId} onChange={(e) => updateFormField("mechanicId", e.target.value)} />
              </div>
            </div>

            <div style={{ height: 1, background: colors.whiteSoft, margin: "22px 0" }} />

            <div style={{ display: "grid", gap: 12 }}>
              {ITEM_CATALOG.map((item) => {
                const selected = Boolean(items[item.id]?.selected);
                return (
                  <div
                    key={item.id}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "26px 1fr 120px",
                      gap: 14,
                      alignItems: "center",
                      padding: 16,
                      borderRadius: 18,
                      border: `1px solid ${selected ? colors.goldSoft : colors.border}`,
                      background: selected ? "rgba(232,208,137,0.07)" : colors.panel,
                      transition: "all .2s ease",
                    }}
                  >
                    <input type="checkbox" checked={selected} onChange={(e) => toggleItem(item.id, e.target.checked)} style={{ width: 18, height: 18, accentColor: colors.gold }} />
                    <div>
                      <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 4 }}>
                        {item.icon} {item.name}
                      </div>
                      <div style={{ color: colors.muted, fontSize: 13 }}>{currency(item.price)} por unidade</div>
                    </div>
                    <input style={inputStyle("center")} type="number" min="0" value={items[item.id]?.quantity ?? 0} onChange={(e) => updateQty(item.id, e.target.value)} />
                  </div>
                );
              })}
            </div>

            <div style={{ height: 1, background: colors.whiteSoft, margin: "22px 0" }} />

            {(form.customerId || selectedRepairQty > 0) && (
              <div
                style={{
                  border: `1px solid ${willHitRepairCooldown || repairLast24h >= 3 ? colors.redSoft : colors.goldSoft}`,
                  background: willHitRepairCooldown || repairLast24h >= 3 ? "rgba(215,58,58,0.08)" : "rgba(232,208,137,0.06)",
                  borderRadius: 18,
                  padding: 16,
                  marginBottom: 18,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", marginBottom: 8 }}>
                  <div style={{ fontWeight: 800 }}>Controle Repair Kit</div>
                  <div style={{ color: colors.gold, fontWeight: 900 }}>{repairLast24h}/3 em 24h</div>
                </div>
                {cooldownRemainingMs > 0 && repairLast24h >= 3 ? (
                  <div style={{ color: colors.red, fontWeight: 800 }}>
                    Cooldown ativo: {formatRemainingTime(cooldownRemainingMs)}
                  </div>
                ) : (
                  <div style={{ color: colors.muted, fontSize: 14 }}>
                    Limite ativo apenas para Repair Kit. Cleaning Kit continua liberado.
                  </div>
                )}
                {willHitRepairCooldown && (
                  <div style={{ color: colors.red, marginTop: 8, fontSize: 14 }}>
                    Esta venda ultrapassa o limite permitido para Repair Kit.
                  </div>
                )}
              </div>
            )}

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr auto",
                gap: 16,
                alignItems: "center",
                padding: 18,
                borderRadius: 22,
                background: "linear-gradient(135deg, rgba(232,208,137,1) 0%, rgba(214,176,76,1) 100%)",
                color: "#000",
                boxShadow: "0 12px 34px rgba(232,208,137,0.22)",
                marginBottom: 16,
              }}
            >
              <div>
                <div style={{ fontSize: 12, letterSpacing: 2, textTransform: "uppercase", opacity: 0.72, marginBottom: 4 }}>Resumo da venda</div>
                <div style={{ fontSize: 30, fontWeight: 900 }}>{currency(total)}</div>
              </div>
              <button
                type="button"
                onClick={register}
                style={{
                  border: "none",
                  background: "#090909",
                  color: colors.gold,
                  padding: "14px 18px",
                  borderRadius: 16,
                  fontWeight: 900,
                  cursor: "pointer",
                  minWidth: 140,
                  boxShadow: "0 12px 30px rgba(0,0,0,0.22)",
                }}
              >
                Registrar
              </button>
            </div>

            {status && (
              <div
                style={{
                  borderRadius: 16,
                  padding: 14,
                  background: status.toLowerCase().includes("falha") || status.toLowerCase().includes("excedeu") ? "rgba(215,58,58,0.12)" : "rgba(232,208,137,0.08)",
                  border: `1px solid ${status.toLowerCase().includes("falha") || status.toLowerCase().includes("excedeu") ? colors.redSoft : colors.goldSoft}`,
                  color: status.toLowerCase().includes("falha") || status.toLowerCase().includes("excedeu") ? "#ff7d7d" : colors.gold,
                  fontWeight: 700,
                }}
              >
                {status}
              </div>
            )}
          </section>

          <section
            style={{
              background: colors.card,
              border: `1px solid ${colors.border}`,
              borderRadius: 28,
              padding: 24,
              backdropFilter: "blur(10px)",
              boxShadow: "0 24px 80px rgba(0,0,0,0.35)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
              <div>
                <div style={{ color: colors.red, fontSize: 12, letterSpacing: 2, textTransform: "uppercase", marginBottom: 6 }}>
                  Histórico
                </div>
                <h2 style={{ margin: 0, fontSize: 28, fontWeight: 900 }}>Relatório de vendas</h2>
              </div>
              <div
                style={{
                  minWidth: 54,
                  height: 54,
                  borderRadius: 18,
                  display: "grid",
                  placeItems: "center",
                  background: colors.redSoft,
                  color: colors.red,
                  fontWeight: 900,
                }}
              >
                {sales.length}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 14, marginBottom: 16 }}>
              <StatCard label="Total de registros" value={sales.length} />
              <StatCard label="Valor total" value={currency(totalValue)} accent={colors.red} />
            </div>

            <div style={{ maxHeight: 720, overflowY: "auto", paddingRight: 4, display: "grid", gap: 14 }}>
              {sales.length === 0 ? (
                <div
                  style={{
                    border: `1px dashed ${colors.border}`,
                    borderRadius: 22,
                    padding: 28,
                    textAlign: "center",
                    color: colors.muted,
                    background: colors.panel,
                  }}
                >
                  Nenhuma venda registrada ainda.
                </div>
              ) : (
                sales.map((sale) => (
                  <div
                    key={sale.id}
                    style={{
                      border: `1px solid ${colors.border}`,
                      borderRadius: 22,
                      padding: 18,
                      background: colors.panel,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "start", marginBottom: 14 }}>
                      <div>
                        <div
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 8,
                            background: colors.gold,
                            color: "#000",
                            borderRadius: 999,
                            padding: "6px 12px",
                            fontSize: 13,
                            fontWeight: 900,
                            marginBottom: 10,
                          }}
                        >
                          {sale.customerName}
                        </div>
                        <div style={{ color: colors.muted, fontSize: 14, lineHeight: 1.6 }}>
                          <div>ID cliente: {sale.customerId}</div>
                          <div>Mecânico: {sale.mechanicName}</div>
                          <div>ID mecânico: {sale.mechanicId}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteSale(sale.id)}
                        style={{
                          border: `1px solid ${colors.border}`,
                          background: "transparent",
                          color: colors.text,
                          borderRadius: 12,
                          padding: "10px 12px",
                          cursor: "pointer",
                        }}
                      >
                        Excluir
                      </button>
                    </div>

                    <div style={{ display: "grid", gap: 10, marginBottom: 14 }}>
                      {sale.items.map((item) => (
                        <div
                          key={`${sale.id}-${item.id}`}
                          style={{
                            display: "grid",
                            gridTemplateColumns: "1fr auto auto",
                            gap: 12,
                            alignItems: "center",
                            padding: 12,
                            borderRadius: 14,
                            background: "rgba(255,255,255,0.03)",
                          }}
                        >
                          <div style={{ fontWeight: 700 }}>{item.name}</div>
                          <div style={{ color: colors.muted }}>x{item.quantity}</div>
                          <div style={{ fontWeight: 800 }}>{currency(item.subtotal)}</div>
                        </div>
                      ))}
                    </div>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        paddingTop: 12,
                        borderTop: `1px solid ${colors.border}`,
                      }}
                    >
                      <span style={{ color: colors.muted, fontSize: 14 }}>
                        {new Date(sale.createdAt).toLocaleString("pt-BR")}
                      </span>
                      <span style={{ fontSize: 22, fontWeight: 900 }}>{currency(sale.total)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function inputStyle(textAlign = "left") {
  return {
    width: "100%",
    boxSizing: "border-box",
    border: `1px solid ${colors.border}`,
    background: colors.panel,
    color: colors.text,
    borderRadius: 16,
    padding: "14px 16px",
    outline: "none",
    textAlign,
    fontSize: 15,
    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.03)",
  };
}
