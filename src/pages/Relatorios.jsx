import { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";
import { StatusBadge, Modal } from "../components/components";
import { fmt, fmtDate, fmtDateTime, STATUS_CONFIG } from "../constants/constants";
import { BarChart3, FileText, DollarSign, Users, Calendar, Filter, Wrench, RotateCcw, Search, X, TrendingUp } from "lucide-react";

const inputStyle = { padding: "8px 12px", border: "1px solid #D1D5DB", borderRadius: 8, fontSize: 13, outline: "none", background: "#fff" };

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
  const [historico, setHistorico] = useState([]);
  const [etapas, setEtapas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [abaAtiva, setAbaAtiva] = useState("status");
  const [listModal, setListModal] = useState(null); 
  const [filtros, setFiltros] = useState({
    dataInicio: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split("T")[0],
    dataFim: new Date().toISOString().split("T")[0],
  });
  const [buscaExterna, setBuscaExterna] = useState("");

  useEffect(() => { load(); }, [filtros]);

  const load = async () => {
    setLoading(true);
    try {
      const [{ data: osData }, { data: histData }, { data: etapasData }] = await Promise.all([
        supabase
          .from("ordens_servico")
          .select("*, clientes(nome), tipos_os(codigo, nome), usuarios!usuario_lancamento_id(funcionarios(nome)), resp_instalacao:responsavel_instalacao_id(nome)")
          .gte("data_lancamento", filtros.dataInicio + "T00:00:00")
          .lte("data_lancamento", filtros.dataFim + "T23:59:59")
          .order("data_lancamento", { ascending: false }),
        supabase
          .from("os_historico")
          .select("os_id, valor_novo, tipo_evento, usuarios(funcionarios(nome)), created_at")
          .order("created_at", { ascending: false }),
        supabase
          .from("os_etapas")
          .select("*, funcionarios(nome), ordens_servico!inner(numero_os, titulo, status, data_lancamento, clientes(nome), servicos:servico_id(nome))")
          .gte("ordens_servico.data_lancamento", filtros.dataInicio + "T00:00:00")
          .lte("ordens_servico.data_lancamento", filtros.dataFim + "T23:59:59")
      ]);

      const finalizadoPorMap = {};
      const retrabalhoPorMap = {};
      
      (histData || []).forEach(h => {
        if (h.valor_novo === "concluida" && !finalizadoPorMap[h.os_id]) {
          finalizadoPorMap[h.os_id] = h.usuarios?.funcionarios?.nome || "—";
        }
        if ((h.valor_novo === "retrabalho" || h.tipo_evento === "retrabalho") && !retrabalhoPorMap[h.os_id]) {
          retrabalhoPorMap[h.os_id] = h.usuarios?.funcionarios?.nome || "—";
        }
      });

      const ordensMapped = (osData || []).map(os => ({
        ...os,
        finalizado_por: os.status === "concluida" ? (finalizadoPorMap[os.id] || "—") : "—",
        retrabalho_por: os.tem_retrabalho ? (retrabalhoPorMap[os.id] || "—") : "—",
      }));

      setOrdens(ordensMapped);
      setHistorico(histData || []);
      setEtapas(etapasData || []);
    } catch (e) { console.error(e); } finally { setLoading(false); }
  };

  const ordensVisiveis = ordens.filter(o => !buscaExterna || (o.numero_os_externo && o.numero_os_externo.toLowerCase().includes(buscaExterna.toLowerCase())));

  const abas = [
    { key: "status",      label: "Por Status",       Icon: BarChart3  },
    { key: "cliente",     label: "Por Cliente",      Icon: Users      },
    { key: "tipo",        label: "Por Tipo OS",      Icon: FileText   },
    { key: "financeiro",  label: "Financeiro",       Icon: DollarSign },
    { key: "colaborador", label: "Por Colaborador",  Icon: TrendingUp },
    { key: "retrabalhos", label: "Retrabalhos",      Icon: RotateCcw  },
    { key: "instalacoes", label: "Instalações",      Icon: Wrench     },
    { key: "lista",       label: "Lista Completa",   Icon: Calendar   },
  ];

  const openList = (titulo, ids) => {
    if(ids.length === 0) return;
    const list = ordensVisiveis.filter(o => ids.includes(o.id));
    setListModal({ title: titulo, data: list });
  };

  const renderStatus = () => {
    if (loading || !ordensVisiveis) return null;
    const counts = {}; const valores = {};
    Object.keys(STATUS_CONFIG).forEach(k => { counts[k]=0; valores[k]=0; });
    
    ordensVisiveis.forEach(o => {
      if (["em_producao", "producao_interna", "producao_externa"].includes(o.status)) {
        counts["em_producao"]++; valores["em_producao"] += (o.valor_total || 0);
        if (o.tipo_producao?.includes("interna")) { counts["producao_interna"]++; valores["producao_interna"] += (o.valor_total || 0); }
        if (o.tipo_producao?.includes("externa")) { counts["producao_externa"]++; valores["producao_externa"] += (o.valor_total || 0); }
      } else {
        counts[o.status]++; valores[o.status] += (o.valor_total || 0);
      }
    });

    const grupos = Object.entries(STATUS_CONFIG).map(([key, cfg]) => ({ key, cfg, count: counts[key], valor: valores[key] }));

    return (
      <>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 12, marginBottom: 24 }}>
          {grupos.map(({ key, cfg, count, valor }) => (
            <div key={key} onClick={() => count > 0 && setListModal({ title: cfg.label, data: ordensVisiveis.filter(o => o.status === key || (o.tipo_producao?.includes(key.replace('producao_','')))) })} style={{ background: cfg.bg, border: `1px solid ${cfg.border}`, borderRadius: 12, padding: "16px 18px", cursor: count > 0 ? "pointer" : "default" }}>
              <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color: cfg.text }}>{cfg.label}</p>
              <p style={{ margin: "6px 0 2px", fontSize: 26, fontWeight: 800, color: cfg.text }}>{count || 0}</p>
              <p style={{ margin: 0, fontSize: 11, color: cfg.text, opacity: 0.8 }}>{fmt(valor || 0)}</p>
            </div>
          ))}
        </div>
      </>
    );
  };

  const renderCliente = () => {
    if (loading || !ordensVisiveis) return null;
    const grupos = ordensVisiveis.reduce((acc, o) => { const k = o.clientes?.nome || "Sem Cliente"; acc[k] = acc[k] || []; acc[k].push(o); return acc; }, {});
    const sorted = Object.entries(grupos).sort((a, b) => b[1].length - a[1].length);
    if (sorted.length === 0) return <p style={{ color: "#9CA3AF", textAlign: "center" }}>Nenhuma OS no período.</p>;
    return sorted.map(([nome, lista]) => {
      const valor = lista.reduce((s, o) => s + (o.valor_total || 0), 0);
      const pct = Math.round((lista.length / ordensVisiveis.length) * 100);
      return (
        <div key={nome} style={{ marginBottom: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 500 }}>{nome}</span><span style={{ fontSize: 13, color: "#6B7280" }}>{lista.length} OS · {fmt(valor)}</span>
          </div>
          <div style={{ height: 8, background: "#F3F4F6", borderRadius: 4 }}><div style={{ height: "100%", width: `${pct}%`, background: "#7C3AED", borderRadius: 4 }} /></div>
        </div>
      );
    });
  };

  const renderTipo = () => {
    if (loading || !ordensVisiveis) return null;
    const grupos = ordensVisiveis.reduce((acc, o) => { const k = o.tipos_os ? `[${o.tipos_os.codigo}] ${o.tipos_os.nome}` : "Sem tipo"; acc[k] = acc[k] || []; acc[k].push(o); return acc; }, {});
    const sorted = Object.entries(grupos).sort((a, b) => b[1].length - a[1].length);
    if (sorted.length === 0) return <p style={{ color: "#9CA3AF", textAlign: "center" }}>Nenhuma OS no período.</p>;
    return (
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead><tr style={{ background: "#F9FAFB" }}>{["Tipo", "Qtd", "% Total", "Valor Total", "Ticket Médio"].map(h => <th key={h} style={{ padding: "10px 16px", textAlign: "left", fontWeight: 600, color: "#6B7280", fontSize: 12 }}>{h}</th>)}</tr></thead>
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

  const renderFinanceiro = () => {
    if (loading || !ordensVisiveis) return null;
    const concluidas  = ordensVisiveis.filter(o => o.status === "concluida");
    const abertas     = ordensVisiveis.filter(o => !["concluida","cancelada"].includes(o.status));
    const canceladas  = ordensVisiveis.filter(o => o.status === "cancelada");
    const valorTotal  = ordensVisiveis.reduce((s, o) => s + (o.valor_total || 0), 0);
    const valorConc   = concluidas.reduce((s, o) => s + (o.valor_total || 0), 0);
    const valorAberto = abertas.reduce((s, o) => s + (o.valor_total || 0), 0);
    const valorCanc   = canceladas.reduce((s, o) => s + (o.valor_total || 0), 0);

    const summaryCards = [
      { label: "Faturamento Total",   value: fmt(valorTotal), color: "#7C3AED", bg: "#F5F3FF" },
      { label: "Valor Concluído",     value: fmt(valorConc),  color: "#16A34A", bg: "#DCFCE7" },
      { label: "Valor em Aberto",     value: fmt(valorAberto),color: "#D97706", bg: "#FEF3C7" },
      { label: "Valor Cancelado",     value: fmt(valorCanc),  color: "#DC2626", bg: "#FEF2F2" },
      { label: "Ticket Médio",        value: fmt(ordensVisiveis.length > 0 ? valorTotal / ordensVisiveis.length : 0), color: "#7C3AED", bg: "#F5F3FF" },
      { label: "Total de OS",         value: ordensVisiveis.length, color: "#059669", bg: "#ECFDF5" },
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
      </>
    );
  };

  const renderColaborador = () => {
    if (loading || !ordensVisiveis || !historico) return null;
    const colab = {};
    ordensVisiveis.forEach(o => { 
      const n = o.usuarios?.funcionarios?.nome || "Sistema"; 
      if(!colab[n]) colab[n] = { abertasIds: [], concluidasIds: [], retrabalhosIds: [] };
      colab[n].abertasIds.push(o.id); 
    });
    historico.forEach(h => {
      const n = h.usuarios?.funcionarios?.nome || "Sistema";
      if(!colab[n]) colab[n] = { abertasIds: [], concluidasIds: [], retrabalhosIds: [] };
      if (h.valor_novo === "concluida") colab[n].concluidasIds.push(h.os_id);
      if (h.tipo_evento === "retrabalho" || h.valor_novo === "retrabalho") colab[n].retrabalhosIds.push(h.os_id);
    });

    return (
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead style={{ background: "#f8fafc" }}>
          <tr><th style={{ padding: 12, textAlign: "left" }}>Colaborador</th><th style={{ padding: 12 }}>OS Lançadas</th><th style={{ padding: 12 }}>OS Finalizadas</th><th style={{ padding: 12 }}>Retrabalhos</th></tr>
        </thead>
        <tbody>
          {Object.entries(colab).map(([nome, m]) => (
            <tr key={nome} style={{ borderTop: "1px solid #eee" }}>
              <td style={{ padding: 12, fontWeight: 700 }}>{nome}</td>
              <td onClick={()=>openList(`OS Lançadas por ${nome}`, m.abertasIds)} style={{ padding: 12, textAlign: "center", cursor:"pointer", color:"#7c3aed", fontWeight:700 }}>{m.abertasIds.length}</td>
              <td onClick={()=>openList(`OS Finalizadas por ${nome}`, m.concluidasIds)} style={{ padding: 12, textAlign: "center", color: "#16a34a", cursor:"pointer", fontWeight: 700 }}>{m.concluidasIds.length}</td>
              <td onClick={()=>openList(`Falhas registradas por ${nome}`, m.retrabalhosIds)} style={{ padding: 12, textAlign: "center", color: "#be123c", cursor:"pointer", fontWeight: 700 }}>{m.retrabalhosIds.length}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  };

  const renderRetrabalhos = () => {
    if (loading || !ordensVisiveis) return null;
    const list = ordensVisiveis.filter(o => o.tem_retrabalho);
    if (list.length === 0) return <p style={{textAlign:"center", color:"#999"}}>Nenhum retrabalho no período.</p>
    return (
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
        <thead style={{ background: "#fef2f2" }}>
           <tr><th style={{padding:10, textAlign:"left"}}>Data do Erro</th><th style={{padding:10, textAlign:"left"}}>Nº OS</th><th style={{padding:10, textAlign:"left"}}>Motivo</th><th style={{padding:10, textAlign:"right"}}>Custo Extra</th><th style={{padding:10}}>Responsáveis</th></tr>
        </thead>
        <tbody>
           {list.map(o => {
             const hRet = historico.find(h => h.os_id === o.id && (h.tipo_evento === 'retrabalho' || h.valor_novo === 'retrabalho'));
             const resps = etapas.filter(e => e.os_id === o.id).map(e => e.funcionarios?.nome).filter(Boolean);
             return (
               <tr key={o.id} style={{ borderTop:"1px solid #eee" }}>
                  <td style={{padding:10, color:"#666"}}>{hRet ? fmtDateTime(hRet.created_at) : '—'}</td>
                  <td style={{padding:10, fontWeight:800}}>#{o.numero_os}</td>
                  <td style={{padding:10, color:"#be123c"}}>{o.motivo_retrabalho}</td>
                  <td style={{padding:10, textAlign:"right", fontWeight:700}}>{fmt(o.valor_retrabalho)}</td>
                  <td style={{padding:10, fontSize:11}}>{Array.from(new Set(resps)).join(", ") || "—"}</td>
               </tr>
             )
           })}
        </tbody>
      </table>
    );
  };

  const renderInstalacoes = () => {
    if (loading || !ordensVisiveis) return null;
    const instaladas = ordensVisiveis.filter(o => o.status === "em_instalacao" || o.horario_instalacao);
    if (instaladas.length === 0) return <p style={{ textAlign: "center", color: "#9CA3AF" }}>Nenhuma instalação.</p>;

    return (
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr style={{ background: "#F9FAFB", borderBottom: "1px solid #E5E7EB" }}>{["Nº OS","Cliente","Responsável","Horário Previsto","Valor"].map(h => <th key={h} style={{ padding: "10px 14px", textAlign: "left", fontWeight: 600, color: "#6B7280", fontSize: 12 }}>{h}</th>)}</tr></thead>
          <tbody>
            {instaladas.map((os, i) => (
              <tr key={os.id} style={{ borderTop: "1px solid #F3F4F6", background: i % 2 === 0 ? "#fff" : "#FAFAFA" }}>
                <td style={{ padding: "10px 14px", fontWeight: 700, color: "#7C3AED" }}>#{os.numero_os}</td>
                <td style={{ padding: "10px 14px" }}>{os.clientes?.nome || "—"}</td>
                <td style={{ padding: "10px 14px", fontWeight: 600, color: "#C2410C" }}>{os.resp_instalacao?.nome || "—"}</td>
                <td style={{ padding: "10px 14px", color: "#374151" }}>{os.horario_instalacao ? new Date(os.horario_instalacao).toLocaleString() : "—"}</td>
                <td style={{ padding: "10px 14px", fontWeight: 600 }}>{fmt(os.valor_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const renderLista = () => {
    if (loading || !ordensVisiveis) return null;
    return (
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr style={{ background: "#F9FAFB", borderBottom: "1px solid #E5E7EB" }}>{["Nº", "Data", "Cliente", "Título", "Status", "Lançado por", "Finalizado por", "Valor"].map(h => <th key={h} style={{ padding: "10px 14px", textAlign: "left", fontWeight: 600, color: "#6B7280", fontSize: 12, whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>
          <tbody>
            {ordensVisiveis.map((os, i) => (
              <tr key={os.id} style={{ borderTop: "1px solid #F3F4F6", background: i % 2 === 0 ? "#fff" : "#FAFAFA" }}>
                <td style={{ padding: "10px 14px", fontWeight: 700, color: "#7C3AED" }}>#{os.numero_os}</td>
                <td style={{ padding: "10px 14px", color: "#6B7280" }}>{fmtDate(os.data_lancamento)}</td>
                <td style={{ padding: "10px 14px" }}>{os.clientes?.nome || "—"}</td>
                <td style={{ padding: "10px 14px" }}>{os.titulo}</td>
                <td style={{ padding: "10px 14px" }}>{os.status}</td>
                <td style={{ padding: "10px 14px", color: "#6B7280" }}>{os.usuarios?.funcionarios?.nome || "—"}</td>
                <td style={{ padding: "10px 14px" }}>{os.finalizado_por}</td>
                <td style={{ padding: "10px 14px", fontWeight: 600 }}>{fmt(os.valor_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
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
      case "colaborador": return renderPerformance();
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
          <input style={{ ...inputStyle, width:200, fontSize:13 }} placeholder="🔍 Filtrar por Nº OS externo..." value={buscaExterna} onChange={e => setBuscaExterna(e.target.value)} />
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 16, fontSize: 13 }}>
          <span style={{ color: "#6B7280" }}><strong style={{ color: "#111827" }}>{ordensVisiveis.length}</strong> OS no período</span>
          <span style={{ color: "#6B7280" }}>Total: <strong style={{ color: "#16A34A" }}>{fmt(ordensVisiveis.reduce((s, o) => s + (o.valor_total || 0), 0))}</strong></span>
        </div>
      </div>

      <div style={{ display: "flex", gap: 4, marginBottom: 24, background: "#F3F4F6", padding: 4, borderRadius: 12, width: "fit-content", flexWrap: "wrap" }}>
        {abas.map(({ key, label, Icon }) => (
          <button key={key} onClick={() => setAbaAtiva(key)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", borderRadius: 8, border: "none", cursor: "pointer", fontSize: 13, fontWeight: 600, background: abaAtiva === key ? "#fff" : "transparent", color: abaAtiva === key ? "#7C3AED" : "#6B7280", boxShadow: abaAtiva === key ? "0 1px 4px rgba(0,0,0,0.1)" : "none", transition: "all 0.15s" }}>
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      <SectionCard title={abas.find(a => a.key === abaAtiva)?.label || ""} icon={abas.find(a => a.key === abaAtiva)?.Icon}>
        {renderAba()}
      </SectionCard>

      {listModal && (
        <Modal title={listModal.title} onClose={() => setListModal(null)} size="lg">
          <div style={{maxHeight:400, overflowY:"auto"}}>
            {listModal.data.map(o => (
              <div key={o.id} style={{padding:12, borderBottom:"1px solid #eee", display:"flex", justifyContent:"space-between"}}>
                 <div><strong>#{o.numero_os}</strong> - {o.titulo} <div style={{fontSize:11, color:"#999", marginTop: 4}}>Cliente: {o.clientes?.nome} | Ref Ext: {o.numero_os_externo || '—'}</div></div>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
