import { useState, useEffect, useRef } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";
import { StatusBadge, PrioridadeBadge, Modal } from "../components/components";
import { fmt, fmtDate, isAtrasada, isHoje, STATUS_CONFIG } from "../constants/constants";
import { OSDetalhe } from "./OrdensServico";
import {
  FileText, PlayCircle, Clock, AlertTriangle, AlertCircle, Calendar,
  TrendingUp, CheckCircle2, XCircle, DollarSign, BarChart3,
  RefreshCw, Wrench, Factory, Truck, Scissors, RotateCcw, Tv, X, CheckSquare, Square
} from "lucide-react";

// ─── CSS GLOBAL ───────────────────────────────────
const DASH_STYLES = `
  @keyframes kf-pulse { 0%,100% { transform: scale(1); box-shadow: 0 2px 8px rgba(0,0,0,0.12); } 50% { transform: scale(1.05); box-shadow: 0 12px 32px rgba(0,0,0,0.28); } }
  @keyframes kf-blink-red { 0%,100% { box-shadow: 0 2px 8px rgba(239,68,68,0.3); } 50% { box-shadow: 0 0 0 12px rgba(239,68,68,0.22), 0 4px 20px rgba(239,68,68,0.6); transform: scale(1.03); } }
  @keyframes kf-shake-orange { 0%,100% { transform: scale(1) rotate(0deg); box-shadow: 0 2px 8px rgba(249,115,22,0.3); } 20% { transform: scale(1.04) rotate(-1.5deg); } 40% { transform: scale(1.04) rotate(1.5deg); box-shadow: 0 8px 28px rgba(249,115,22,0.65); } 60% { transform: scale(1.03) rotate(-1deg); } 80% { transform: scale(1.02) rotate(1deg); } }
  @keyframes kf-glow-violet { 0%,100% { box-shadow: 0 2px 8px rgba(124,58,237,0.35); transform: scale(1); } 50% { box-shadow: 0 0 0 10px rgba(124,58,237,0.2), 0 4px 24px rgba(124,58,237,0.7); transform: scale(1.03); } }
  @keyframes kf-spin-retrab { 0% { box-shadow: 0 2px 8px rgba(159,18,57,0.4); transform: scale(1) rotate(0deg); } 25% { transform: scale(1.04) rotate(-2deg); box-shadow: 0 6px 24px rgba(159,18,57,0.6); } 50% { transform: scale(1.06) rotate(2deg); box-shadow: 0 8px 32px rgba(159,18,57,0.7); } 75% { transform: scale(1.04) rotate(-1deg); } 100% { transform: scale(1) rotate(0deg); box-shadow: 0 2px 8px rgba(159,18,57,0.4); } }
  .dash-card { cursor: pointer; } .dash-card:hover { filter: brightness(1.1) !important; transform: translateY(-4px) scale(1.02) !important; transition: all 0.15s !important; }
  .eff-pulse { animation: kf-pulse 2.5s ease-in-out infinite; } .eff-blink-red { animation: kf-blink-red 1.3s ease-in-out infinite; } .eff-shake-orange { animation: kf-shake-orange 2.2s ease-in-out infinite; } .eff-glow-violet { animation: kf-glow-violet 2s ease-in-out infinite; } .eff-spin-retrab { animation: kf-spin-retrab 2.8s ease-in-out infinite; }
  .tv-mode-overlay { position: fixed; inset: 0; z-index: 9999; background: #0F172A; display: flex; flex-direction: column; } .tv-card { border-radius: 20px; cursor: pointer; display: flex; flex-direction: column; justify-content: space-between; transition: filter 0.2s; } .tv-card:hover { filter: brightness(1.12); }
`;

function OSListModal({ title, ordens, allEtapas, onClose }) {
  const [selectedOS, setSelectedOS] = useState(null);
  
  const isInterna = title.toLowerCase().includes("interna");
  const isExterna = title.toLowerCase().includes("externa");
  const isGeral   = title.toLowerCase().includes("produção geral");

  return (
    <>
      <Modal title={title} onClose={onClose} size="xl">
        <p style={{ margin: "0 0 16px", fontSize: 13, color: "#6B7280" }}>Clique no cabeçalho de uma O.S. para abri-la por completo.</p>
        <div style={{ overflowX: "auto", maxHeight: "65vh", paddingRight: 8 }}>
          {ordens.length === 0 ? (
            <p style={{ textAlign: "center", color: "#9CA3AF", padding: 40 }}>Nenhuma O.S. encontrada.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {ordens.map(os => {
                const atrasada = isAtrasada(os);
                let etapasRender = allEtapas.filter(e => e.os_id === os.id);
                
                if (isInterna) {
                  const temTags = etapasRender.some(e => e.nome_etapa?.includes("[Interna]") || e.nome_etapa?.includes("[Externa]"));
                  if (temTags) etapasRender = etapasRender.filter(e => e.nome_etapa?.includes("[Interna]"));
                } else if (isExterna) {
                  const temTags = etapasRender.some(e => e.nome_etapa?.includes("[Interna]") || e.nome_etapa?.includes("[Externa]"));
                  if (temTags) etapasRender = etapasRender.filter(e => e.nome_etapa?.includes("[Externa]"));
                }

                return (
                  <div key={os.id} 
                    style={{ border: "1px solid #E5E7EB", borderRadius: 12, padding: "16px 20px", background: atrasada ? "#FFF7F7" : "#FAFAFA", borderLeft: `5px solid ${atrasada ? "#EF4444" : (STATUS_CONFIG[os.status]?.border || "#ccc")}`, boxShadow: "0 2px 6px rgba(0,0,0,0.04)" }}
                  >
                    <div onClick={() => setSelectedOS(os)} style={{ cursor: "pointer", paddingBottom: 12, borderBottom: etapasRender.length > 0 ? "1px solid #E5E7EB" : "none" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <span style={{ fontSize: 16, fontWeight: 900, color: "#7C3AED" }}>#{os.numero_os}</span>
                          <span style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>{os.titulo}</span>
                          {atrasada && <span style={{ background: "#FEE2E2", color: "#991B1B", padding: "2px 8px", borderRadius: 6, fontSize: 10, fontWeight: 700 }}>⚠ ATRASADA</span>}
                        </div>
                        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                          {os.tipo_producao && (
                            <div style={{ display: "flex", gap: 4 }}>
                              {os.tipo_producao.includes("interna") && <span style={{ background: "#EFF6FF", color: "#1D4ED8", padding: "2px 6px", borderRadius: 6, fontSize: 10, fontWeight: 700 }}>🏭 Interna</span>}
                              {os.tipo_producao.includes("externa") && <span style={{ background: "#F0F9FF", color: "#0EA5E9", padding: "2px 6px", borderRadius: 6, fontSize: 10, fontWeight: 700 }}>🚚 Externa</span>}
                            </div>
                          )}
                          <StatusBadge status={os.status} />
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 20, fontSize: 12, color: "#475569" }}>
                        <span style={{ fontWeight: 600 }}>👤 Cliente: <span style={{ fontWeight: 400 }}>{os.clientes?.nome || "—"}</span></span>
                        <span style={{ fontWeight: 600 }}>📅 Entrega: <span style={{ fontWeight: 400, color: atrasada ? "#DC2626" : "inherit" }}>{fmtDate(os.data_entrega_prevista)}</span></span>
                        <span style={{ fontWeight: 600 }}>💰 Valor: <span style={{ fontWeight: 400 }}>{fmt(os.valor_total)}</span></span>
                      </div>
                    </div>

                    {etapasRender.length > 0 && (
                      <div style={{ background: "#fff", border: "1px solid #E2E8F0", borderRadius: 8, padding: "12px 16px", marginTop: 12 }}>
                        <div style={{ fontSize: 11, fontWeight: 800, color: "#64748B", marginBottom: 10, textTransform: "uppercase" }}>Etapas Ancoradas e Responsáveis</div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          {etapasRender.map(et => (
                            <div key={et.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: 6, borderBottom: "1px dashed #F1F5F9" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                {et.concluida ? <CheckSquare size={15} color="#16A34A" /> : <Square size={15} color="#9CA3AF" />}
                                <span style={{ fontSize: 13, color: et.concluida ? "#6B7280" : "#1E293B", fontWeight: 600, textDecoration: et.concluida ? "line-through" : "none" }}>{et.nome_etapa?.replace('[Interna]','').replace('[Externa]','').trim()}</span>
                              </div>
                              <span style={{ fontSize: 11, fontWeight: 700, color: et.funcionarios?.nome ? "#7C3AED" : "#9CA3AF", background: et.funcionarios?.nome ? "#F5F3FF" : "#F3F4F6", padding: "3px 10px", borderRadius: 6 }}>
                                {et.funcionarios?.nome ? `👤 ${et.funcionarios.nome}` : "Sem responsável"}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {(isInterna || isExterna || isGeral) && etapasRender.length === 0 && (
                      <div style={{ fontSize: 12, color: "#EF4444", fontWeight: 600, marginTop: 10, background: "#FEF2F2", padding: "8px 12px", borderRadius: 6, display: "inline-block" }}>
                        ⚠️ Atenção: Nenhuma etapa foi ancorada para esta O.S. neste setor.
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>
      {selectedOS && <Modal title={`O.S. #${selectedOS.numero_os} — ${selectedOS.titulo}`} onClose={() => setSelectedOS(null)} size="lg"><OSDetalhe os={selectedOS} onClose={() => setSelectedOS(null)} /></Modal>}
    </>
  );
}

function TVMode({ cards, stats, onClose, load }) {
  const [tick, setTick] = useState(0);
  const [modalFiltro, setModalFiltro] = useState(null);

  useEffect(() => {
    const id = setInterval(() => { load(); setTick(t => t+1); }, 60000);
    return () => clearInterval(id);
  }, []);

  const now = new Date();
  const hora = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const data = now.toLocaleDateString("pt-BR", { weekday:"long", day:"numeric", month:"long" });
  const tvCards = cards.filter(c => !["valorTotal","valorAbertas","valorConcluidas"].includes(c._key));

  return (
    <div className="tv-mode-overlay">
      <style>{DASH_STYLES}</style>
      <div style={{ padding: "18px 32px", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #1E293B", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ background: "#7C3AED", borderRadius: 12, padding: "8px 10px" }}><Tv size={22} color="#fff" /></div>
          <div><div style={{ color: "#fff", fontSize: 18, fontWeight: 800 }}>OSWeb 1.0 — Painel de Produção</div><div style={{ color: "#64748B", fontSize: 13, marginTop: 2, textTransform: "capitalize" }}>{data}</div></div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ textAlign: "right" }}><div style={{ color: "#fff", fontSize: 28, fontWeight: 900, lineHeight: 1 }}>{hora}</div><div style={{ color: "#475569", fontSize: 11, marginTop: 2 }}>Atualização automática a cada 60s</div></div>
          <button onClick={onClose} style={{ background: "#1E293B", border: "1px solid #334155", color: "#94A3B8", borderRadius: 10, padding: "10px 16px", cursor: "pointer", display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600 }}><X size={16} /> Sair do Modo TV</button>
        </div>
      </div>
      <div style={{ flex: 1, padding: "24px 28px", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 18, alignContent: "start", overflowY: "auto" }}>
        {tvCards.map(({ label, value, Icon, bg, icon, color, effect, filtroFn }) => (
          <div key={label} onClick={() => filtroFn && setModalFiltro({ title: label, fn: filtroFn })} className={`tv-card${effect ? " eff-" + effect : ""}`} style={{ background: bg, padding: "28px 26px", minHeight: 160, boxShadow: "0 4px 16px rgba(0,0,0,0.3)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <p style={{ margin: 0, fontSize: 14, color: color === "#fff" ? "rgba(255,255,255,0.8)" : "#6B7280", fontWeight: 700, textTransform: "uppercase" }}>{label}</p>
              <div style={{ background: "rgba(255,255,255,0.2)", borderRadius: 12, padding: 10 }}><Icon size={24} color={icon} /></div>
            </div>
            <p style={{ margin: "16px 0 8px", fontSize: 56, fontWeight: 900, color, lineHeight: 1 }}>{value}</p>
            <p style={{ margin: 0, fontSize: 11, color: color === "#fff" ? "rgba(255,255,255,0.5)" : "#9CA3AF" }}>▸ toque para ver OS</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { usuario } = useAuth();
  const [all, setAll] = useState([]);
  const [allEtapas, setAllEtapas] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [modalFiltro, setModalFiltro] = useState(null);
  const [ultimaOS, setUltimaOS] = useState(null);
  const [tvMode, setTvMode] = useState(false);

  const cardDrag = useRef({ startX: 0, startY: 0, moved: false });
  const onCardMouseDown = (e) => { cardDrag.current = { startX: e.clientX, startY: e.clientY, moved: false }; };
  const onCardMouseMove = (e) => { if (Math.abs(e.clientX - cardDrag.current.startX) > 6 || Math.abs(e.clientY - cardDrag.current.startY) > 6) cardDrag.current.moved = true; };
  const guardClick = (fn) => (e) => { if (cardDrag.current.moved) return; fn && fn(e); };

  const isAdmin = usuario?.perfil === "admin";

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    const hoje = new Date().toISOString().split("T")[0];
    
    const [{ data: osData }, { data: etData }] = await Promise.all([
      supabase.from("ordens_servico").select("*, clientes(nome)").order("created_at", { ascending: false }),
      supabase.from("os_etapas").select("*, funcionarios(nome)")
    ]);

    const lista = osData || [];
    setAll(lista);
    setAllEtapas(etData || []);
    
    const isProdGeral = (o) => ["em_producao", "producao_interna", "producao_externa"].includes(o.status) || (o.tipo_producao && (o.tipo_producao.includes("interna") || o.tipo_producao.includes("externa")) && !["concluida", "cancelada"].includes(o.status));
    const isProdInt = (o) => o.tipo_producao && o.tipo_producao.includes("interna") && !["concluida", "cancelada"].includes(o.status);
    const isProdExt = (o) => o.tipo_producao && o.tipo_producao.includes("externa") && !["concluida", "cancelada"].includes(o.status);

    setStats({
      total:                lista.length,
      em_aberto:            lista.filter(o => o.status === "em_aberto").length,
      aguardando_aprovacao: lista.filter(o => o.status === "aguardando_aprovacao").length,
      aprovada:             lista.filter(o => o.status === "aprovada").length,
      em_producao:          lista.filter(isProdGeral).length,
      producao_interna:     lista.filter(isProdInt).length,
      producao_externa:     lista.filter(isProdExt).length,
      acabamento:           lista.filter(o => o.status === "acabamento").length,
      em_instalacao:        lista.filter(o => o.status === "em_instalacao").length,
      atrasadas:            lista.filter(isAtrasada).length,
      hoje:                 lista.filter(o => isHoje(o) && !["concluida","cancelada"].includes(o.status)).length,
      lancadasHoje:         lista.filter(o => o.data_lancamento?.startsWith(hoje)).length,
      concluida:            lista.filter(o => o.status === "concluida").length,
      cancelada:            lista.filter(o => o.status === "cancelada").length,
      retrabalho:           lista.filter(o => o.status === "retrabalho").length,
      valorTotal:           lista.reduce((s,o) => s+(o.valor_total||0), 0),
      valorAbertas:         lista.filter(o => !["concluida","cancelada"].includes(o.status)).reduce((s,o) => s+(o.valor_total||0), 0),
      valorConcluidas:      lista.filter(o => o.status==="concluida").reduce((s,o) => s+(o.valor_total||0), 0),
    });
    setLoading(false);
  };

  const abrirFiltro = (title, filtroFn) => setModalFiltro({ title, ordens: all.filter(filtroFn), allEtapas });

  if (loading) return <div style={{ padding:40, textAlign:"center", color:"#6B7280" }}>Carregando...</div>;
  if (!stats) return null;

  const hoje = new Date().toISOString().split("T")[0];

  const cards = [
    { _key:"total",    label:"Total de OS",       value:stats.total,                Icon:FileText,      bg:"linear-gradient(135deg,#6D28D9,#8B5CF6)", icon:"#fff", color:"#fff", effect:null, filtroFn:()=>true },
    { _key:"em_aberto", label:"Em Aberto",         value:stats.em_aberto,            Icon:Clock,         bg:"linear-gradient(135deg,#0284C7,#38BDF8)", icon:"#fff", color:"#fff", effect:"pulse", filtroFn:o=>o.status==="em_aberto" },
    { _key:"aguard",   label:"Aguard. Aprovação",  value:stats.aguardando_aprovacao, Icon:AlertCircle,   bg:"linear-gradient(135deg,#EA580C,#FB923C)", icon:"#fff", color:"#fff", effect:"shake-orange", filtroFn:o=>o.status==="aguardando_aprovacao" },
    { _key:"aprovada", label:"Aprovada",           value:stats.aprovada,             Icon:CheckCircle2,  bg:"linear-gradient(135deg,#059669,#34D399)", icon:"#fff", color:"#fff", effect:null, filtroFn:o=>o.status==="aprovada" },
    { _key:"em_prod",  label:"Em Produção Geral",  value:stats.em_producao,          Icon:PlayCircle,    bg:"linear-gradient(135deg,#7C3AED,#A78BFA)", icon:"#fff", color:"#fff", effect:null, filtroFn:o=>["em_producao", "producao_interna", "producao_externa"].includes(o.status) || (o.tipo_producao && (o.tipo_producao.includes("interna") || o.tipo_producao.includes("externa")) && !["concluida", "cancelada"].includes(o.status)) },
    { _key:"prod_int", label:"Prod. Interna",      value:stats.producao_interna,      Icon:Factory,       bg:"linear-gradient(135deg,#1D4ED8,#60A5FA)", icon:"#fff", color:"#fff", effect:null, filtroFn:o=>o.tipo_producao && o.tipo_producao.includes("interna") && !["concluida", "cancelada"].includes(o.status) },
    { _key:"prod_ext", label:"Prod. Externa",      value:stats.producao_externa,      Icon:Truck,         bg:"linear-gradient(135deg,#0F766E,#2DD4BF)", icon:"#fff", color:"#fff", effect:null, filtroFn:o=>o.tipo_producao && o.tipo_producao.includes("externa") && !["concluida", "cancelada"].includes(o.status) },
    { _key:"acabam",   label:"Acabamento",         value:stats.acabamento,            Icon:Scissors,      bg:"linear-gradient(135deg,#A21CAF,#E879F9)", icon:"#fff", color:"#fff", effect:null, filtroFn:o=>o.status==="acabamento" },
    { _key:"em_inst",  label:"Em Instalação",      value:stats.em_instalacao,        Icon:Wrench,        bg:"linear-gradient(135deg,#D97706,#FCD34D)", icon:"#fff", color:"#fff", effect:null, filtroFn:o=>o.status==="em_instalacao" },
    { _key:"atraso",   label:"Em Atraso",          value:stats.atrasadas,            Icon:AlertTriangle, bg:"linear-gradient(135deg,#DC2626,#F87171)", icon:"#fff", color:"#fff", effect:"blink-red", filtroFn:isAtrasada },
    { _key:"hoje",     label:"Para Hoje",          value:stats.hoje,                 Icon:Calendar,      bg:"linear-gradient(135deg,#BE185D,#F472B6)", icon:"#fff", color:"#fff", effect:"glow-violet", filtroFn:o=>isHoje(o)&&!["concluida","cancelada"].includes(o.status) },
    { _key:"lancadas", label:"Lançadas Hoje",      value:stats.lancadasHoje,         Icon:TrendingUp,    bg:"linear-gradient(135deg,#047857,#6EE7B7)", icon:"#fff", color:"#fff", effect:null, filtroFn:o=>o.data_lancamento?.startsWith(hoje) },
    { _key:"concl",    label:"Concluídas",         value:stats.concluida,            Icon:CheckCircle2,  bg:"linear-gradient(135deg,#16A34A,#4ADE80)", icon:"#fff", color:"#fff", effect:null, filtroFn:o=>o.status==="concluida" },
    { _key:"retrab",   label:"Retrabalho",         value:stats.retrabalho,           Icon:RotateCcw,     bg:"linear-gradient(135deg,#9F1239,#FB7185)", icon:"#fff", color:"#fff", effect:"spin-retrab", filtroFn:o=>o.status==="retrabalho" },
    { _key:"cancel",   label:"Canceladas",         value:stats.cancelada,            Icon:XCircle,       bg:"linear-gradient(135deg,#374151,#6B7280)", icon:"#9CA3AF", color:"#E5E7EB", effect:null, filtroFn:o=>o.status==="cancelada" },
  ];

  const valorCards = [
    { label:"Valor Total Geral", value:fmt(stats.valorTotal),      Icon:DollarSign, bg:"linear-gradient(135deg,#5B21B6,#8B5CF6)", filtroFn:()=>true },
    { label:"Valor em Aberto",   value:fmt(stats.valorAbertas),    Icon:BarChart3,  bg:"linear-gradient(135deg,#C2410C,#FB923C)", filtroFn:o=>!["concluida","cancelada"].includes(o.status) },
    { label:"Valor Concluído",   value:fmt(stats.valorConcluidas), Icon:TrendingUp, bg:"linear-gradient(135deg,#166534,#4ADE80)", filtroFn:o=>o.status==="concluida" },
  ];

  if (tvMode) return <TVMode cards={cards} stats={stats} onClose={() => setTvMode(false)} load={load} />;

  return (
    <div>
      <style>{DASH_STYLES}</style>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:28 }}>
        <div>
          <h1 style={{ margin:0, fontSize:26, fontWeight:800, color:"#111827" }}>Dashboard</h1>
          <p style={{ margin:"4px 0 0", color:"#6B7280", fontSize:14 }}>{new Date().toLocaleDateString("pt-BR",{weekday:"long",year:"numeric",month:"long",day:"numeric"})}</p>
        </div>
        <div style={{ display:"flex", gap:10 }}>
          <button onClick={() => setTvMode(true)} style={{ background:"#7C3AED", color:"#fff", border:"none", padding:"10px 18px", borderRadius:10, fontSize:13, fontWeight:700, cursor:"pointer", display:"inline-flex", alignItems:"center", gap:7, boxShadow:"0 2px 8px rgba(124,58,237,0.35)" }}><Tv size={15} /> Modo TV</button>
          <button onClick={load} style={{ background:"#F3F4F6", color:"#374151", border:"1px solid #D1D5DB", padding:"10px 18px", borderRadius:10, fontSize:13, fontWeight:600, cursor:"pointer", display:"inline-flex", alignItems:"center", gap:6 }}><RefreshCw size={14} /> Atualizar</button>
        </div>
      </div>

      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill, minmax(160px, 1fr))", gap:14, marginBottom:24 }}>
        {cards.map(({ label, value, Icon, bg, icon, color, filtroFn, effect }) => (
          <div key={label} onMouseDown={onCardMouseDown} onMouseMove={onCardMouseMove} onClick={guardClick(() => abrirFiltro(label, filtroFn))} className={`dash-card${effect ? " eff-"+effect : ""}`} style={{ background:bg, borderRadius:16, padding:"18px 20px", boxShadow:"0 2px 8px rgba(0,0,0,0.12)" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
              <div><p style={{ margin:0, fontSize:11.5, color:color==="#fff"?"rgba(255,255,255,0.8)":"#6B7280", fontWeight:600 }}>{label}</p><p style={{ margin:"8px 0 0", fontSize:32, fontWeight:900, color, lineHeight:1 }}>{value}</p></div>
              <div style={{ background:"rgba(255,255,255,0.22)", borderRadius:12, padding:9, flexShrink:0 }}><Icon size={20} color={icon} /></div>
            </div>
            <p style={{ margin:"10px 0 0", fontSize:10.5, color:color==="#fff"?"rgba(255,255,255,0.6)":"#9CA3AF" }}>▸ ver detalhes</p>
          </div>
        ))}
      </div>

      {isAdmin && (
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill, minmax(220px, 1fr))", gap:14, marginBottom:30 }}>
          {valorCards.map(({ label, value, Icon, bg, filtroFn }) => (
            <div key={label} onMouseDown={onCardMouseDown} onMouseMove={onCardMouseMove} onClick={guardClick(() => abrirFiltro(label, filtroFn))} className="dash-card" style={{ background:bg, borderRadius:16, padding:"20px 24px", boxShadow:"0 2px 8px rgba(0,0,0,0.12)" }}>
              <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:10 }}><div style={{ background:"rgba(255,255,255,0.25)", borderRadius:10, padding:7 }}><Icon size={18} color="#fff" /></div><span style={{ fontSize:12, color:"rgba(255,255,255,0.85)", fontWeight:600 }}>{label}</span></div>
              <p style={{ margin:0, fontSize:24, fontWeight:900, color:"#fff" }}>{value}</p>
            </div>
          ))}
        </div>
      )}

      <div style={{ background:"#fff", borderRadius:14, padding:24, border:"1px solid #E5E7EB", marginBottom:24 }}>
        <h3 style={{ margin:"0 0 16px", fontSize:15, fontWeight:700, color:"#111827" }}>Distribuição por Status</h3>
        <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
          {Object.entries(STATUS_CONFIG).map(([key, cfg]) => {
            const count = stats[key] || 0;
            const pct = stats.total ? Math.round((count/stats.total)*100) : 0;
            return (
              <div key={key} style={{ flex:"1 1 120px", cursor:"pointer" }}
                onClick={guardClick(() => abrirFiltro(`OS — ${cfg.label}`, o => o.status===key))}>
                <div style={{ display:"flex", justifyContent:"space-between", marginBottom:4 }}>
                  <span style={{ fontSize:12, fontWeight:600, color:cfg.text }}>{cfg.label}</span>
                  <span style={{ fontSize:12, color:"#6B7280" }}>{count}</span>
                </div>
                <div style={{ height:6, background:"#F3F4F6", borderRadius:3 }}>
                  <div style={{ height:"100%", width:`${pct}%`, background:cfg.border, borderRadius:3, transition:"width 0.5s" }}/>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div style={{ background:"#fff", borderRadius:14, border:"1px solid #E5E7EB", overflow:"hidden" }}>
        <div style={{ padding:"18px 24px", borderBottom:"1px solid #E5E7EB", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <h3 style={{ margin:0, fontSize:15, fontWeight:700, color:"#111827" }}>Últimas Ordens de Serviço</h3>
        </div>
        <div style={{ overflowX:"auto" }}>
          <table style={{ width:"100%", borderCollapse:"collapse", fontSize:13 }}>
            <thead>
              <tr style={{ background:"#F9FAFB" }}>
                {["Nº OS","Cliente","Título","Status","Prioridade","Entrega","Valor"].map(h => (
                  <th key={h} style={{ padding:"10px 16px", textAlign:"left", fontWeight:600, color:"#6B7280", whiteSpace:"nowrap" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {all.length===0
                ? <tr><td colSpan={7} style={{ textAlign:"center", padding:40, color:"#9CA3AF" }}>Nenhuma OS cadastrada ainda</td></tr>
                : all.slice(0,8).map((os,i) => (
                  <tr key={os.id} onMouseDown={onCardMouseDown} onMouseMove={onCardMouseMove} onClick={guardClick(() => setUltimaOS(os))}
                    style={{ borderTop:"1px solid #F3F4F6", background:isAtrasada(os)?"#FFF7F7":i%2===0?"#fff":"#FAFAFA", cursor:"pointer" }}
                    onMouseEnter={e => e.currentTarget.style.background="#F5F3FF"}
                    onMouseLeave={e => e.currentTarget.style.background=isAtrasada(os)?"#FFF7F7":i%2===0?"#fff":"#FAFAFA"}
                  >
                    <td style={{ padding:"12px 16px", fontWeight:700, color:"#7C3AED" }}>#{os.numero_os}</td>
                    <td style={{ padding:"12px 16px" }}>{os.clientes?.nome||"—"}</td>
                    <td style={{ padding:"12px 16px", maxWidth:180, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{os.titulo}</td>
                    <td style={{ padding:"12px 16px" }}><StatusBadge status={os.status}/></td>
                    <td style={{ padding:"12px 16px" }}><PrioridadeBadge prioridade={os.prioridade}/></td>
                    <td style={{ padding:"12px 16px", color:isAtrasada(os)?"#DC2626":"#374151", fontWeight:isAtrasada(os)?700:400 }}>{fmtDate(os.data_entrega_prevista)}</td>
                    <td style={{ padding:"12px 16px", fontWeight:600 }}>{fmt(os.valor_total)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalFiltro && <OSListModal title={modalFiltro.title} ordens={modalFiltro.ordens} allEtapas={allEtapas} onClose={() => setModalFiltro(null)} />}
      {ultimaOS && <Modal title={`O.S. #${ultimaOS.numero_os}`} onClose={() => setUltimaOS(null)} size="lg"><OSDetalhe os={ultimaOS} onClose={() => {setUltimaOS(null); load();}} /></Modal>}
    </div>
  );
}
