import { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";
import { StatusBadge } from "../components/components";
import { fmt, fmtDate, STATUS_CONFIG, isAtrasada } from "../constants/constants";
import { BarChart3, FileText, DollarSign, Users, Calendar, Filter, Wrench, RotateCcw } from "lucide-react";
import { OSDetalhe } from "./OrdensServico";
import { Modal } from "../components/components";

const inputStyle = {
  padding: "8px 12px", border: "1px solid #D1D5DB", borderRadius: 8,
  fontSize: 14, color: "#111827", outline: "none", background: "#fff",
};

const groupBy = (arr, key) => arr.reduce((acc, item) => {
  const k = key(item) || "Não informado";
  acc[k] = acc[k] || [];
  acc[k].push(item);
  return acc;
}, {});

function SectionCard({ title, icon: Icon, children }) {
  return (
    <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E5E7EB", overflow: "hidden", marginBottom: 24 }}>
      <div style={{ padding: "16px 24px", borderBottom: "1px solid #E5E7EB", display: "flex", alignItems: "center", gap: 10, background: "#F9FAFB" }}>
        {Icon && <Icon size={18} color="#7C3AED" />}
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#111827" }}>{title}</h2>
      </div>
      <div style={{ padding: 24 }}>{children}</div>
    </div>
  );
}

export default function Relatorios() {
  const [ordens, setOrdens] = useState([]);
  const [loading, setLoading] = useState(true);
  const [abaAtiva, setAbaAtiva] = useState("status");
  const [filtroModal, setFiltroModal] = useState(null);
  const [osDetalhe, setOsDetalhe] = useState(null);
  const [filtros, setFiltros] = useState({
    dataInicio: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split("T")[0],
    dataFim: new Date().toISOString().split("T")[0],
  });
  const [buscaExterna, setBuscaExterna] = useState("");
  const [etapasColaborador, setEtapasColaborador] = useState([]);
  const [expandidoColab, setExpandidoColab] = useState({});

  useEffect(() => { load(); }, [filtros]);

  const load = async () => {
    setLoading(true);

    const [{ data: osData }, { data: histData }, { data: etapasData }] = await Promise.all([
      supabase
        .from("ordens_servico")
        .select("*, clientes(nome), tipos_os(codigo, nome), usuarios!usuario_lancamento_id(funcionarios(nome)), resp_instalacao:responsavel_instalacao_id(nome), horario_instalacao, tem_retrabalho, motivo_retrabalho, cobrar_retrabalho, valor_retrabalho")
        .gte("data_lancamento", filtros.dataInicio + "T00:00:00")
        .lte("data_lancamento", filtros.dataFim + "T23:59:59")
        .order("data_lancamento", { ascending: false }),
      supabase
        .from("os_historico")
        .select("os_id, usuarios(funcionarios(nome)), created_at")
        .eq("valor_novo", "concluida")
        .order("created_at", { ascending: false }),
      // Etapas com funcionário responsável no período
      supabase
        .from("os_etapas")
        .select("*, funcionarios(nome), ordens_servico!inner(numero_os, titulo, status, data_lancamento, clientes(nome), servicos:servico_id(nome))")
        .gte("ordens_servico.data_lancamento", filtros.dataInicio + "T00:00:00")
        .lte("ordens_servico.data_lancamento", filtros.dataFim + "T23:59:59")
        .not("funcionario_id", "is", null),
    ]);

    // Mapeia: os_id → nome do usuário que finalizou (primeiro registro encontrado)
    const finalizadoPorMap = {};
    (histData || []).forEach(h => {
      if (!finalizadoPorMap[h.os_id]) {
        finalizadoPorMap[h.os_id] = h.usuarios?.funcionarios?.nome || "—";
      }
    });

    // Injeta "finalizado_por" em cada OS
    const ordens = (osData || []).map(os => ({
      ...os,
      finalizado_por: os.status === "concluida" ? (finalizadoPorMap[os.id] || "—") : "—",
    }));

    setOrdens(ordens);
    setEtapasColaborador(etapasData || []);
    setLoading(false);
  };

  // Aplica filtro de nº externo em tempo real (sem refetch)
  const ordensVisiveis = buscaExterna.trim()
    ? ordens.filter(o => (o.numero_os_externo || "").toLowerCase().includes(buscaExterna.toLowerCase()))
    : ordens;

  const abas = [
    { key: "status",      label: "Por Status",       Icon: BarChart3  },
    { key: "cliente",     label: "Por Cliente",      Icon: Users      },
    { key: "tipo",        label: "Por Tipo OS",      Icon: FileText   },
    { key: "financeiro",  label: "Financeiro",       Icon: DollarSign },
    { key: "colaborador", label: "Por Colaborador",  Icon: Users      },
    { key: "retrabalhos", label: "Retrabalhos",      Icon: RotateCcw  },
    { key: "instalacoes", label: "Instalações",      Icon: Wrench     },
    { key: "lista",       label: "Lista Completa",   Icon: Calendar   },
  ];

  // ── Por Status ───────────────────────────────────────────────
  const renderStatus = () => {
    const grupos = Object.entries(STATUS_CONFIG).map(([key, cfg]) => {
      const lista = ordensVisiveis.filter(o => o.status === key);
      return { key, cfg, count: lista.length, valor: lista.reduce((s, o) => s + (o.valor_total || 0), 0) };
    });
    return (
      <>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 12, marginBottom: 24 }}>
          {grupos.map(({ key, cfg, count, valor }) => (
            <div
              key={key}
              onClick={() => count > 0 && setFiltroModal({ label: cfg.label, lista: ordensVisiveis.filter(o => o.status === key) })}
              style={{ background: cfg.bg, border: `1px solid ${cfg.border}`, borderRadius: 12, padding: "16px 18px", cursor: count > 0 ? "pointer" : "default", transition: "all 0.15s" }}
              onMouseEnter={e => count > 0 && (e.currentTarget.style.transform = "translateY(-2px)", e.currentTarget.style.boxShadow = "0 6px 20px rgba(0,0,0,0.1)")}
              onMouseLeave={e => (e.currentTarget.style.transform = "translateY(0)", e.currentTarget.style.boxShadow = "none")}
            >
              <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color: cfg.text }}>{cfg.label}</p>
              <p style={{ margin: "6px 0 2px", fontSize: 26, fontWeight: 800, color: cfg.text }}>{count}</p>
              <p style={{ margin: 0, fontSize: 11, color: cfg.text, opacity: 0.8 }}>{fmt(valor)}</p>
              {count > 0 && <p style={{ margin: "4px 0 0", fontSize: 10, color: cfg.text, opacity: 0.5 }}>clique para ver</p>}
            </div>
          ))}
        </div>
        {grupos.filter(g => g.count > 0).map(({ key, cfg, count, valor }) => (
          <div key={key} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid #F3F4F6" }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: cfg.text }}>{cfg.label}</span>
            <div style={{ display: "flex", gap: 16 }}>
              <span style={{ fontSize: 13, color: "#6B7280" }}>{fmt(valor)}</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: cfg.text }}>{count} OS</span>
            </div>
          </div>
        ))}
        <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", marginTop: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: "#DC2626" }}>⚠ Em atraso</span>
          <span style={{ fontSize: 13, fontWeight: 700, color: "#DC2626" }}>{ordensVisiveis.filter(isAtrasada).length} OS</span>
        </div>
      </>
    );
  };

  // ── Por Cliente ──────────────────────────────────────────────
  const renderCliente = () => {
    const grupos = groupBy(ordens, o => o.clientes?.nome);
    const sorted = Object.entries(grupos).sort((a, b) => b[1].length - a[1].length);
    if (sorted.length === 0) return <p style={{ color: "#9CA3AF", textAlign: "center" }}>Nenhuma OS no período.</p>;
    return sorted.map(([nome, lista]) => {
      const valor = lista.reduce((s, o) => s + (o.valor_total || 0), 0);
      const pct = Math.round((lista.length / ordensVisiveis.length) * 100);
      return (
        <div key={nome} style={{ marginBottom: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 500 }}>{nome}</span>
            <span style={{ fontSize: 13, color: "#6B7280" }}>{lista.length} OS · {fmt(valor)}</span>
          </div>
          <div style={{ height: 8, background: "#F3F4F6", borderRadius: 4 }}>
            <div style={{ height: "100%", width: `${pct}%`, background: "#7C3AED", borderRadius: 4 }} />
          </div>
        </div>
      );
    });
  };

  // ── Por Tipo ─────────────────────────────────────────────────
  const renderTipo = () => {
    const grupos = groupBy(ordens, o => o.tipos_os ? `[${o.tipos_os.codigo}] ${o.tipos_os.nome}` : "Sem tipo");
    const sorted = Object.entries(grupos).sort((a, b) => b[1].length - a[1].length);
    if (sorted.length === 0) return <p style={{ color: "#9CA3AF", textAlign: "center" }}>Nenhuma OS no período.</p>;
    return (
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr style={{ background: "#F9FAFB" }}>
            {["Tipo", "Qtd", "% Total", "Valor Total", "Ticket Médio"].map(h => (
              <th key={h} style={{ padding: "10px 16px", textAlign: "left", fontWeight: 600, color: "#6B7280", fontSize: 12 }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map(([tipo, lista], i) => {
            const valor = lista.reduce((s, o) => s + (o.valor_total || 0), 0);
            return (
              <tr key={tipo} style={{ borderTop: "1px solid #F3F4F6", background: i % 2 === 0 ? "#fff" : "#FAFAFA" }}>
                <td style={{ padding: "12px 16px", fontWeight: 500 }}>{tipo}</td>
                <td style={{ padding: "12px 16px" }}><span style={{ background: "#F5F3FF", color: "#7C3AED", borderRadius: 20, padding: "2px 10px", fontWeight: 700, fontSize: 12 }}>{lista.length}</span></td>
                <td style={{ padding: "12px 16px", color: "#6B7280" }}>{Math.round((lista.length / ordensVisiveis.length) * 100)}%</td>
                <td style={{ padding: "12px 16px", fontWeight: 600 }}>{fmt(valor)}</td>
                <td style={{ padding: "12px 16px", color: "#6B7280" }}>{fmt(lista.length > 0 ? valor / lista.length : 0)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  };

  // ── Financeiro ───────────────────────────────────────────────
  const renderFinanceiro = () => {
    const concluidas  = ordensVisiveis.filter(o => o.status === "concluida");
    const abertas     = ordensVisiveis.filter(o => !["concluida","cancelada"].includes(o.status));
    const canceladas  = ordensVisiveis.filter(o => o.status === "cancelada");
    const valorTotal  = ordensVisiveis.reduce((s, o) => s + (o.valor_total || 0), 0);
    const valorConc   = concluidas.reduce((s, o) => s + (o.valor_total || 0), 0);
    const valorAberto = abertas.reduce((s, o) => s + (o.valor_total || 0), 0);
    const valorCanc   = canceladas.reduce((s, o) => s + (o.valor_total || 0), 0);

    const summaryCards = [
      { label: "Faturamento Total",   value: fmt(valorTotal),                              color: "#7C3AED", bg: "#F5F3FF" },
      { label: "Valor Concluído",     value: fmt(valorConc),                               color: "#16A34A", bg: "#DCFCE7" },
      { label: "Valor em Aberto",     value: fmt(valorAberto),                             color: "#D97706", bg: "#FEF3C7" },
      { label: "Valor Cancelado",     value: fmt(valorCanc),                               color: "#DC2626", bg: "#FEF2F2" },
      { label: "Ticket Médio",        value: fmt(ordensVisiveis.length > 0 ? valorTotal / ordensVisiveis.length : 0), color: "#7C3AED", bg: "#F5F3FF" },
      { label: "Total de OS",         value: ordensVisiveis.length,                                color: "#059669", bg: "#ECFDF5" },
    ];

    return (
      <>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 14, marginBottom: 28 }}>
          {summaryCards.map(({ label, value, color, bg }) => (
            <div key={label} style={{ background: bg, borderRadius: 12, padding: "16px 18px" }}>
              <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color, opacity: 0.8 }}>{label}</p>
              <p style={{ margin: "6px 0 0", fontSize: 20, fontWeight: 800, color }}>{value}</p>
            </div>
          ))}
        </div>
        <h4 style={{ margin: "0 0 12px", fontSize: 13, fontWeight: 700, color: "#6B7280", textTransform: "uppercase" }}>Top 10 OS por Valor</h4>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ background: "#F9FAFB" }}>
              {["Nº OS", "Cliente", "Título", "Status", "Valor"].map(h => (
                <th key={h} style={{ padding: "10px 16px", textAlign: "left", fontWeight: 600, color: "#6B7280", fontSize: 12 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...ordens].sort((a, b) => (b.valor_total || 0) - (a.valor_total || 0)).slice(0, 10).map((os, i) => (
              <tr key={os.id} style={{ borderTop: "1px solid #F3F4F6", background: i % 2 === 0 ? "#fff" : "#FAFAFA" }}>
                <td style={{ padding: "12px 16px", fontWeight: 700, color: "#7C3AED" }}>#{os.numero_os}</td>
                <td style={{ padding: "12px 16px" }}>{os.clientes?.nome || "—"}</td>
                <td style={{ padding: "12px 16px", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{os.titulo}</td>
                <td style={{ padding: "12px 16px" }}><StatusBadge status={os.status} /></td>
                <td style={{ padding: "12px 16px", fontWeight: 700, color: "#16A34A" }}>{fmt(os.valor_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </>
    );
  };

  // ── Lista Completa ───────────────────────────────────────────
  const renderLista = () => (
    <div style={{ overflowX: "auto" }}>
      <p style={{ margin: "0 0 12px", fontSize: 12, color: "#9CA3AF" }}>{ordens.length} registros no período.</p>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr style={{ background: "#F9FAFB", borderBottom: "1px solid #E5E7EB" }}>
            {["Nº", "Data", "Cliente", "Título", "Tipo", "Status", "Entrega", "Lançado por", "Finalizado por", "Valor"].map(h => (
              <th key={h} style={{ padding: "10px 14px", textAlign: "left", fontWeight: 600, color: "#6B7280", fontSize: 12, whiteSpace: "nowrap" }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ordens.length === 0
            ? <tr><td colSpan={10} style={{ textAlign: "center", padding: 40, color: "#9CA3AF" }}>Nenhuma OS no período.</td></tr>
            : ordens.map((os, i) => (
              <tr
                key={os.id}
                onClick={() => setOsDetalhe(os)}
                style={{ borderTop: "1px solid #F3F4F6", background: isAtrasada(os) ? "#FFF7F7" : i % 2 === 0 ? "#fff" : "#FAFAFA", cursor: "pointer" }}
                onMouseEnter={e => e.currentTarget.style.background = "#F5F3FF"}
                onMouseLeave={e => e.currentTarget.style.background = isAtrasada(os) ? "#FFF7F7" : i % 2 === 0 ? "#fff" : "#FAFAFA"}
              >
                <td style={{ padding: "10px 14px", fontWeight: 700, color: "#7C3AED" }}>#{os.numero_os}</td>
                <td style={{ padding: "10px 14px", color: "#6B7280", whiteSpace: "nowrap" }}>{fmtDate(os.data_lancamento)}</td>
                <td style={{ padding: "10px 14px" }}>{os.clientes?.nome || "—"}</td>
                <td style={{ padding: "10px 14px", maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{os.titulo}</td>
                <td style={{ padding: "10px 14px" }}>
                  {os.tipos_os && <span style={{ background: "#F5F3FF", color: "#7C3AED", padding: "2px 6px", borderRadius: 4, fontSize: 11, fontWeight: 600 }}>{os.tipos_os.codigo}</span>}
                </td>
                <td style={{ padding: "10px 14px" }}><StatusBadge status={os.status} /></td>
                <td style={{ padding: "10px 14px", color: isAtrasada(os) ? "#DC2626" : "#374151", whiteSpace: "nowrap", fontWeight: isAtrasada(os) ? 700 : 400 }}>
                  {fmtDate(os.data_entrega_prevista)}
                  {isAtrasada(os) && <span style={{ display: "block", fontSize: 10 }}>⚠ ATRASADA</span>}
                </td>
                <td style={{ padding: "10px 14px", color: "#6B7280" }}>{os.usuarios?.funcionarios?.nome || "—"}</td>
                <td style={{ padding: "10px 14px", color: os.finalizado_por !== "—" ? "#16A34A" : "#9CA3AF", fontWeight: os.finalizado_por !== "—" ? 600 : 400 }}>
                  {os.finalizado_por}
                </td>
                <td style={{ padding: "10px 14px", fontWeight: 600 }}>{fmt(os.valor_total)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );

  // ── Instalações ─────────────────────────────────────────────
  const renderInstalacoes = () => {
    const instaladas   = ordensVisiveis.filter(o => o.status === "em_instalacao" || o.horario_instalacao);
    const concluidas   = ordensVisiveis.filter(o => o.status === "concluida" && o.horario_instalacao);
    const emAndamento  = ordensVisiveis.filter(o => o.status === "em_instalacao");

    if (instaladas.length === 0) return (
      <div style={{ textAlign: "center", padding: 48, color: "#9CA3AF" }}>
        <Wrench size={40} style={{ opacity: 0.3, marginBottom: 12 }} />
        <p style={{ margin: 0, fontSize: 15 }}>Nenhuma instalação no período.</p>
      </div>
    );

    return (
      <div>
        {/* Resumo */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 12, marginBottom: 24 }}>
          {[
            { label: "Total de Instalações", value: instaladas.length,  color: "#C2410C", bg: "#FFF7ED" },
            { label: "Em Andamento",         value: emAndamento.length,  color: "#F59E0B", bg: "#FFFBEB" },
            { label: "Concluídas",           value: concluidas.length,   color: "#16A34A", bg: "#DCFCE7" },
          ].map(({ label, value, color, bg }) => (
            <div key={label} style={{ background: bg, borderRadius: 12, padding: "16px 18px" }}>
              <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color, opacity: 0.8 }}>{label}</p>
              <p style={{ margin: "6px 0 0", fontSize: 26, fontWeight: 800, color }}>{value}</p>
            </div>
          ))}
        </div>

        {/* Tabela */}
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ background: "#F9FAFB", borderBottom: "1px solid #E5E7EB" }}>
                {["Nº OS","Cliente","Título","Status","Responsável","Horário Previsto","Entrega","Valor"].map(h => (
                  <th key={h} style={{ padding: "10px 14px", textAlign: "left", fontWeight: 600, color: "#6B7280", fontSize: 12, whiteSpace: "nowrap" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {instaladas.length === 0
                ? <tr><td colSpan={8} style={{ textAlign: "center", padding: 40, color: "#9CA3AF" }}>Nenhuma instalação no período.</td></tr>
                : instaladas.map((os, i) => (
                  <tr key={os.id} style={{ borderTop: "1px solid #F3F4F6", background: i % 2 === 0 ? "#fff" : "#FAFAFA" }}>
                    <td style={{ padding: "10px 14px", fontWeight: 700, color: "#7C3AED" }}>#{os.numero_os}</td>
                    <td style={{ padding: "10px 14px" }}>{os.clientes?.nome || "—"}</td>
                    <td style={{ padding: "10px 14px", maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{os.titulo}</td>
                    <td style={{ padding: "10px 14px" }}><StatusBadge status={os.status} /></td>
                    <td style={{ padding: "10px 14px", fontWeight: 600, color: "#C2410C" }}>
                      {os.resp_instalacao?.nome || <span style={{ color: "#9CA3AF", fontWeight: 400 }}>—</span>}
                    </td>
                    <td style={{ padding: "10px 14px", whiteSpace: "nowrap", color: "#374151" }}>
                      {os.horario_instalacao
                        ? new Date(os.horario_instalacao).toLocaleString("pt-BR", { day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit" })
                        : <span style={{ color: "#9CA3AF" }}>—</span>}
                    </td>
                    <td style={{ padding: "10px 14px", whiteSpace: "nowrap", color: isAtrasada(os) ? "#DC2626" : "#374151", fontWeight: isAtrasada(os) ? 700 : 400 }}>
                      {fmtDate(os.data_entrega_prevista)}
                      {isAtrasada(os) && <span style={{ display: "block", fontSize: 10 }}>⚠ ATRASADA</span>}
                    </td>
                    <td style={{ padding: "10px 14px", fontWeight: 600 }}>{fmt(os.valor_total)}</td>
                  </tr>
                ))
              }
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // ── Produção por Colaborador ─────────────────────────────────
  const renderColaborador = () => {
    // Agrupar OS lançadas por colaborador
    const por = {};
    ordensVisiveis.forEach(os => {
      const nome = os.usuarios?.funcionarios?.nome || "Não identificado";
      if (!por[nome]) por[nome] = { lancadas:0, concluidas:0, retrabalhos:0, instalacoes:0, valor:0, etapas:[] };
      por[nome].lancadas++;
      if (os.status === "concluida") por[nome].concluidas++;
      if (os.status === "retrabalho" || os.tem_retrabalho) por[nome].retrabalhos++;
      por[nome].valor += os.valor_total || 0;
    });

    // Instalações por responsável
    ordensVisiveis.filter(o => o.resp_instalacao?.nome).forEach(os => {
      const nome = os.resp_instalacao.nome;
      if (!por[nome]) por[nome] = { lancadas:0, concluidas:0, retrabalhos:0, instalacoes:0, valor:0, etapas:[] };
      por[nome].instalacoes++;
    });

    // Etapas por funcionário
    etapasColaborador.forEach(et => {
      const nome = et.funcionarios?.nome;
      if (!nome) return;
      if (!por[nome]) por[nome] = { lancadas:0, concluidas:0, retrabalhos:0, instalacoes:0, valor:0, etapas:[] };
      por[nome].etapas.push(et);
    });

    const sorted = Object.entries(por).sort((a,b) => b[1].lancadas - a[1].lancadas);
    if (sorted.length === 0) return <p style={{ textAlign:"center", color:"#9CA3AF", padding:40 }}>Nenhum dado no período.</p>;

    // Summary cards
    const totalEtapas    = etapasColaborador.length;
    const totalConcluidas= etapasColaborador.filter(e => e.concluida).length;
    const totalHoras     = etapasColaborador.reduce((s,e) => s + (e.duracao_minutos || 0), 0) / 60;

    return (
      <div>
        {/* Cards de resumo geral */}
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(160px,1fr))", gap:12, marginBottom:20 }}>
          {[
            { label:"Colaboradores ativos",  value:sorted.length,          color:"#4C1D95", bg:"#F5F3FF" },
            { label:"Total de etapas",        value:totalEtapas,            color:"#1D4ED8", bg:"#EFF6FF" },
            { label:"Etapas concluídas",      value:totalConcluidas,        color:"#166534", bg:"#DCFCE7" },
            { label:"Horas em etapas",        value:`${totalHoras.toFixed(1)}h`, color:"#B45309", bg:"#FFF7ED" },
          ].map(({ label, value, color, bg }) => (
            <div key={label} style={{ background:bg, borderRadius:12, padding:"14px 16px" }}>
              <p style={{ margin:0, fontSize:11, fontWeight:600, color, opacity:0.8 }}>{label}</p>
              <p style={{ margin:"6px 0 0", fontSize:22, fontWeight:800, color }}>{value}</p>
            </div>
          ))}
        </div>

        <div style={{ marginBottom:16, background:"#F5F3FF", borderRadius:10, padding:"10px 16px", fontSize:12, color:"#5B21B6" }}>
          📊 Clique no nome do colaborador para ver as etapas detalhadas por OS e serviço.
        </div>

        {sorted.map(([nome, d], idx) => {
          const aberto = expandidoColab[nome];
          const etapasConcluidas = d.etapas.filter(e => e.concluida).length;
          const minutosTotal = d.etapas.reduce((s,e) => s + (parseFloat(e.duracao_minutos)||0), 0);
          const horasTotal   = minutosTotal >= 60 ? `${(minutosTotal/60).toFixed(1)}h` : minutosTotal > 0 ? `${minutosTotal}min` : "—";

          return (
            <div key={nome} style={{ marginBottom:12, border:"1px solid #E5E7EB", borderRadius:14, overflow:"hidden" }}>
              {/* Header do colaborador — clicável */}
              <div
                onClick={() => setExpandidoColab(p => ({...p, [nome]: !p[nome]}))}
                style={{ display:"grid", gridTemplateColumns:"2fr 1fr 1fr 1fr 1fr 1fr 1fr auto", gap:8, padding:"14px 18px", background: aberto?"#F5F3FF":"#fff", cursor:"pointer", alignItems:"center", transition:"background 0.15s" }}>
                <div style={{ fontWeight:700, color:"#0F172A", fontSize:14 }}>{nome}</div>
                <div style={{ textAlign:"center" }}><span style={{ background:"#F5F3FF", color:"#7C3AED", padding:"2px 10px", borderRadius:20, fontSize:12, fontWeight:700 }}>{d.lancadas}</span><div style={{ fontSize:10, color:"#9CA3AF", marginTop:2 }}>lançadas</div></div>
                <div style={{ textAlign:"center" }}><span style={{ background:"#DCFCE7", color:"#166534", padding:"2px 10px", borderRadius:20, fontSize:12, fontWeight:700 }}>{d.concluidas}</span><div style={{ fontSize:10, color:"#9CA3AF", marginTop:2 }}>concluídas</div></div>
                <div style={{ textAlign:"center" }}><span style={{ background:d.retrabalhos>0?"#FFF1F2":"#F3F4F6", color:d.retrabalhos>0?"#BE123C":"#9CA3AF", padding:"2px 10px", borderRadius:20, fontSize:12, fontWeight:700 }}>{d.retrabalhos}</span><div style={{ fontSize:10, color:"#9CA3AF", marginTop:2 }}>retrabalhos</div></div>
                <div style={{ textAlign:"center" }}><span style={{ background:d.instalacoes>0?"#FFF7ED":"#F3F4F6", color:d.instalacoes>0?"#B45309":"#9CA3AF", padding:"2px 10px", borderRadius:20, fontSize:12, fontWeight:700 }}>{d.instalacoes}</span><div style={{ fontSize:10, color:"#9CA3AF", marginTop:2 }}>instalações</div></div>
                <div style={{ textAlign:"center" }}><span style={{ background:d.etapas.length>0?"#EFF6FF":"#F3F4F6", color:d.etapas.length>0?"#1D4ED8":"#9CA3AF", padding:"2px 10px", borderRadius:20, fontSize:12, fontWeight:700 }}>{d.etapas.length > 0 ? `${etapasConcluidas}/${d.etapas.length}` : "—"}</span><div style={{ fontSize:10, color:"#9CA3AF", marginTop:2 }}>etapas</div></div>
                <div style={{ textAlign:"right", fontSize:12, fontWeight:600, color:"#374151" }}>{fmt(d.valor)}</div>
                <div style={{ fontSize:16, color:"#7C3AED", fontWeight:700 }}>{aberto ? "▲" : "▼"}</div>
              </div>

              {/* Detalhes expandidos: etapas por OS */}
              {aberto && d.etapas.length > 0 && (
                <div style={{ background:"#F8FAFC", borderTop:"1px solid #E5E7EB", padding:"12px 18px" }}>
                  <div style={{ fontSize:12, fontWeight:700, color:"#374151", marginBottom:8, textTransform:"uppercase", letterSpacing:0.5 }}>
                    Etapas executadas no período
                  </div>
                  <div style={{ overflowX:"auto" }}>
                    <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12 }}>
                      <thead>
                        <tr style={{ background:"#F1F5F9" }}>
                          {["OS","Cliente","Título da OS","Serviço","Etapa","Duração","Status"].map(h => (
                            <th key={h} style={{ padding:"7px 12px", textAlign:"left", fontWeight:600, color:"#6B7280", fontSize:11, whiteSpace:"nowrap" }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {d.etapas.map((et, i) => {
                          const os = et.ordens_servico;
                          const dur = et.duracao_minutos
                            ? et.duracao_minutos >= 60 ? `${(et.duracao_minutos/60).toFixed(1)}h` : `${et.duracao_minutos}min`
                            : "—";
                          return (
                            <tr key={et.id} style={{ borderTop:"1px solid #E5E7EB", background:i%2===0?"#fff":"#F8FAFC" }}>
                              <td style={{ padding:"7px 12px", fontWeight:700, color:"#7C3AED", whiteSpace:"nowrap" }}>#{os?.numero_os}</td>
                              <td style={{ padding:"7px 12px", color:"#374151" }}>{os?.clientes?.nome || "—"}</td>
                              <td style={{ padding:"7px 12px", maxWidth:160, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", color:"#374151" }}>{os?.titulo || "—"}</td>
                              <td style={{ padding:"7px 12px", color:"#6B7280" }}>{os?.servicos?.nome || "—"}</td>
                              <td style={{ padding:"7px 12px", fontWeight:500, color:"#1E293B" }}>{et.nome_etapa}</td>
                              <td style={{ padding:"7px 12px" }}>
                                <span style={{ background:"#FFF7ED", color:"#B45309", padding:"2px 8px", borderRadius:12, fontSize:11, fontWeight:600 }}>{dur}</span>
                              </td>
                              <td style={{ padding:"7px 12px" }}>
                                <span style={{ background: et.concluida?"#DCFCE7":"#F1F5F9", color: et.concluida?"#166534":"#64748B", padding:"2px 8px", borderRadius:12, fontSize:11, fontWeight:600 }}>
                                  {et.concluida ? "✅ Concluída" : "⏳ Pendente"}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      {/* Totalizador */}
                      <tfoot>
                        <tr style={{ background:"#EFF6FF", borderTop:"2px solid #BFDBFE" }}>
                          <td colSpan={5} style={{ padding:"7px 12px", fontWeight:700, color:"#1D4ED8", fontSize:12 }}>
                            Total: {etapasConcluidas} de {d.etapas.length} etapas concluídas
                          </td>
                          <td style={{ padding:"7px 12px", fontWeight:700, color:"#B45309" }}>{horasTotal}</td>
                          <td style={{ padding:"7px 12px", fontSize:11, color:"#6B7280" }}>
                            {d.etapas.length > 0 ? `${((etapasConcluidas/d.etapas.length)*100).toFixed(0)}% concluído` : ""}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}
              {aberto && d.etapas.length === 0 && (
                <div style={{ background:"#F8FAFC", borderTop:"1px solid #E5E7EB", padding:"14px 18px", fontSize:13, color:"#9CA3AF", textAlign:"center" }}>
                  Nenhuma etapa atribuída a este colaborador no período.
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

    const renderAba = () => {
    if (loading) return <p style={{ textAlign: "center", color: "#9CA3AF", padding: 40 }}>Carregando...</p>;
    switch (abaAtiva) {
      case "status":      return renderStatus();
      case "cliente":     return renderCliente();
      case "tipo":        return renderTipo();
      case "financeiro":  return renderFinanceiro();
      case "colaborador": return renderColaborador();
      case "retrabalhos": return renderRetrabalhos();
      case "instalacoes": return renderInstalacoes();
      case "lista":       return renderLista();
      default:            return null;
    }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ background: "#F5F3FF", borderRadius: 10, padding: 10 }}>
            <BarChart3 size={20} color="#7C3AED" />
          </div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: "#111827" }}>Relatórios</h1>
        </div>
      </div>

      {/* Filtro de período */}
      <div style={{ background: "#fff", borderRadius: 12, padding: 16, marginBottom: 24, border: "1px solid #E5E7EB", display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
        <Filter size={16} color="#6B7280" />
        <span style={{ fontSize: 13, fontWeight: 600, color: "#374151" }}>Período:</span>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <label style={{ fontSize: 12, color: "#6B7280" }}>De</label>
          <input type="date" style={{ ...inputStyle, fontSize: 13 }} value={filtros.dataInicio} onChange={e => setFiltros(f => ({ ...f, dataInicio: e.target.value }))} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <label style={{ fontSize: 12, color: "#6B7280" }}>Até</label>
          <input type="date" style={{ ...inputStyle, fontSize: 13 }} value={filtros.dataFim} onChange={e => setFiltros(f => ({ ...f, dataFim: e.target.value }))} />
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:8 }}>
          <input
            style={{ ...inputStyle, width:200, fontSize:13 }}
            placeholder="🔍 Filtrar por Nº OS externo..."
            value={buscaExterna}
            onChange={e => setBuscaExterna(e.target.value)}
          />
          {buscaExterna && (
            <button onClick={() => setBuscaExterna("")}
              style={{ background:"#FEE2E2", color:"#DC2626", border:"none", borderRadius:6, padding:"5px 10px", cursor:"pointer", fontSize:12, fontWeight:600 }}>
              ✕
            </button>
          )}
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 16, fontSize: 13 }}>
          <span style={{ color: "#6B7280" }}><strong style={{ color: "#111827" }}>{ordensVisiveis.length}</strong> OS {buscaExterna ? "(filtrado)" : "no período"}</span>
          <span style={{ color: "#6B7280" }}>Total: <strong style={{ color: "#16A34A" }}>{fmt(ordensVisiveis.reduce((s, o) => s + (o.valor_total || 0), 0))}</strong></span>
        </div>
      </div>

      {/* Abas */}
      <div style={{ display: "flex", gap: 4, marginBottom: 24, background: "#F3F4F6", padding: 4, borderRadius: 12, width: "fit-content", flexWrap: "wrap" }}>
        {abas.map(({ key, label, Icon }) => (
          <button key={key} onClick={() => setAbaAtiva(key)} style={{
            display: "flex", alignItems: "center", gap: 6, padding: "8px 16px",
            borderRadius: 8, border: "none", cursor: "pointer", fontSize: 13, fontWeight: 600,
            background: abaAtiva === key ? "#fff" : "transparent",
            color: abaAtiva === key ? "#7C3AED" : "#6B7280",
            boxShadow: abaAtiva === key ? "0 1px 4px rgba(0,0,0,0.1)" : "none",
            transition: "all 0.15s",
          }}>
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {/* Conteúdo */}
      <SectionCard title={abas.find(a => a.key === abaAtiva)?.label || ""} icon={abas.find(a => a.key === abaAtiva)?.Icon}>
        {renderAba()}
      </SectionCard>
      {/* Modal de filtro por status */}
      {filtroModal && (
        <div
          onClick={e => e.target === e.currentTarget && setFiltroModal(null)}
          style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(15,23,42,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
        >
          <div style={{ background: "#fff", borderRadius: 20, width: "100%", maxWidth: 700, maxHeight: "80vh", overflow: "auto", boxShadow: "0 32px 80px rgba(0,0,0,0.3)" }}>
            <div style={{ padding: "20px 24px", borderBottom: "1px solid #E5E7EB", display: "flex", justifyContent: "space-between", alignItems: "center", background: "#F5F3FF", borderRadius: "20px 20px 0 0" }}>
              <div style={{ fontSize: 17, fontWeight: 700, color: "#0F172A" }}>
                {filtroModal.label} — {filtroModal.lista.length} OS
              </div>
              <button onClick={() => setFiltroModal(null)} style={{ border: "none", background: "#fff", borderRadius: 10, width: 34, height: 34, cursor: "pointer", fontSize: 18, color: "#6B7280", display: "flex", alignItems: "center", justifyContent: "center" }}>×</button>
            </div>
            <div style={{ padding: 16 }}>
              {filtroModal.lista.length === 0
                ? <p style={{ textAlign: "center", color: "#9CA3AF", padding: 40 }}>Nenhuma OS.</p>
                : filtroModal.lista.map(os => {
                    const cfg = STATUS_CONFIG[os.status] || STATUS_CONFIG.em_aberto;
                    const atrasada = isAtrasada(os);
                    return (
                      <div
                        key={os.id}
                        onClick={() => { setFiltroModal(null); setOsDetalhe(os); }}
                        style={{ border: `1px solid ${atrasada ? "#FCA5A5" : "#E5E7EB"}`, borderLeft: `4px solid ${atrasada ? "#EF4444" : cfg.border}`, borderRadius: 12, padding: "14px 16px", marginBottom: 8, cursor: "pointer", background: "#FAFAFA", transition: "background 0.12s" }}
                        onMouseEnter={e => e.currentTarget.style.background = "#F5F3FF"}
                        onMouseLeave={e => e.currentTarget.style.background = "#FAFAFA"}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                          <span style={{ fontSize: 12, fontWeight: 700, color: "#7C3AED" }}>OS #{os.numero_os}</span>
                          <StatusBadge status={os.status} />
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 600, color: "#0F172A", marginBottom: 4 }}>{os.titulo}</div>
                        <div style={{ fontSize: 12, color: "#6B7280" }}>
                          {os.clientes?.nome} · {fmtDate(os.data_lancamento)}
                          {atrasada && <span style={{ color: "#DC2626", fontWeight: 700 }}> ⚠ ATRASADA</span>}
                        </div>
                      </div>
                    );
                  })
              }
            </div>
          </div>
        </div>
      )}

      {/* Modal detalhe da OS */}
      {osDetalhe && (
        <Modal title={`O.S. #${osDetalhe.numero_os} — ${osDetalhe.titulo}`} onClose={() => setOsDetalhe(null)} size="lg">
          <OSDetalhe os={osDetalhe} onClose={() => setOsDetalhe(null)} />
        </Modal>
      )}
    </div>
  );
}