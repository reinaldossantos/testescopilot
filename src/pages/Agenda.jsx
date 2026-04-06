import { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";
import { StatusBadge, Modal } from "../components/components";
import { 
  fmtDate, 
  isAtrasada, 
  STATUS_CONFIG, 
  PRIORIDADE_CONFIG,
  btnPrimary,
  btnSecondary 
} from "../constants/constants";
import { OSDetalhe } from "./OrdensServico";
import {
  ChevronLeft, ChevronRight, CalendarDays, List,
  Clock, AlertTriangle, AlertCircle, CheckCircle2, Calendar, PlayCircle, Wrench, Tv, X,
  Factory, Truck, Scissors, RotateCcw
} from "lucide-react";

// ─── HELPERS ─────────────────────────────────────────────────
const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const DIAS_SEMANA_CURTO = ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];

function getDiasDoMes(ano, mes) {
  const primeiro = new Date(ano, mes, 1);
  const ultimo   = new Date(ano, mes + 1, 0);
  const dias = [];
  for (let i = 0; i < primeiro.getDay(); i++) {
    const d = new Date(ano, mes, -primeiro.getDay() + i + 1);
    dias.push({ date: d, outroMes: true });
  }
  for (let d = 1; d <= ultimo.getDate(); d++) {
    dias.push({ date: new Date(ano, mes, d), outroMes: false });
  }
  while (dias.length < 42) {
    const last = dias[dias.length - 1].date;
    const next = new Date(last);
    next.setDate(next.getDate() + 1);
    dias.push({ date: next, outroMes: true });
  }
  return dias;
}

function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() &&
         a.getMonth()    === b.getMonth()    &&
         a.getDate()     === b.getDate();
}

function dateKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

// ─── OS PILL ──────────────────────
function OSPill({ os, onClick }) {
  const cfg = STATUS_CONFIG[os.status] || STATUS_CONFIG.em_aberto;
  const atrasada = isAtrasada(os);
  const pillDrag = { startX: 0, startY: 0, moved: false };
  return (
    <div
      data-pill="true"
      onMouseDown={e => { pillDrag.startX = e.clientX; pillDrag.startY = e.clientY; pillDrag.moved = false; }}
      onMouseMove={e => { if (Math.abs(e.clientX - pillDrag.startX) > 5 || Math.abs(e.clientY - pillDrag.startY) > 5) pillDrag.moved = true; }}
      onClick={e => { e.stopPropagation(); if (!pillDrag.moved) onClick(os); }}
      style={{
        background: atrasada ? "#FEE2E2" : cfg.bg,
        border: `1px solid ${atrasada ? "#FCA5A5" : cfg.border}`,
        color: atrasada ? "#991B1B" : cfg.text,
        borderRadius: 6, padding: "2px 7px", fontSize: 10, fontWeight: 700,
        whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
        cursor: "pointer", marginBottom: 2, display: "block"
      }}
    >
      #{os.numero_os} {os.titulo}
    </div>
  );
}

// ─── MODAL DETALHE DO DIA ─────────────────────────────────────
function DiaModal({ date, ordens, onClose, onSelectOS }) {
  const fmt2 = (d) => d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return (
    <div onClick={e => e.target === e.currentTarget && onClose()} style={{ position: "fixed", inset: 0, zIndex: 1100, background: "rgba(15,23,42,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ background: "#fff", borderRadius: 20, width: "100%", maxWidth: 540, maxHeight: "80vh", overflow: "auto", boxShadow: "0 32px 80px rgba(0,0,0,0.3)" }}>
        <div style={{ padding: "20px 24px", borderBottom: "1px solid #E5E7EB", display: "flex", justifyContent: "space-between", alignItems: "center", background: "#F5F3FF", borderRadius: "20px 20px 0 0" }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, color: "#7C3AED", textTransform: "uppercase" }}>Entregas do dia</div>
            <div style={{ fontSize: 17, fontWeight: 700, color: "#0F172A", marginTop: 2 }}>{fmt2(date)}</div>
          </div>
          <button onClick={onClose} style={{ border: "none", background: "#fff", borderRadius: 10, width: 34, height: 34, cursor: "pointer", fontSize: 18 }}>×</button>
        </div>
        <div style={{ padding: 20 }}>
          {ordens.map(os => (
            <div key={os.id} onClick={() => { onClose(); onSelectOS(os); }} style={{ border: "1px solid #E5E7EB", borderRadius: 12, padding: 14, marginBottom: 10, cursor: "pointer", background: "#FAFAFA" }}>
               <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "#7C3AED" }}>OS #{os.numero_os}</span>
                  <StatusBadge status={os.status} />
               </div>
               <div style={{ fontSize: 14, fontWeight: 600 }}>{os.titulo}</div>
               <div style={{ fontSize: 12, color: "#6B7280", marginTop: 4 }}>👤 {os.clientes?.nome || "—"}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── PÁGINA AGENDA ────────────────────────────────────────────
export default function Agenda() {
  const hoje = new Date();
  const [ano,  setAno]  = useState(hoje.getFullYear());
  const [mes,  setMes]  = useState(hoje.getMonth());
  const [modo, setModo] = useState("calendario");
  const [ordens, setOrdens] = useState([]);
  const [loading, setLoading] = useState(true);
  const [osDetalhe, setOsDetalhe] = useState(null);
  const [diaModal, setDiaModal] = useState(null);
  const [filtroModal, setFiltroModal] = useState(null);
  const [tvMode, setTvMode] = useState(false);

  useEffect(() => { loadOrdens(); }, [ano, mes]);

  const loadOrdens = async () => {
    setLoading(true);
    const inicio = new Date(ano, mes, 1).toISOString().split("T")[0];
    const fim    = new Date(ano, mes + 1, 0).toISOString().split("T")[0];
    const { data } = await supabase.from("ordens_servico").select("*, clientes(nome), tipos_os(codigo, nome), usuarios!usuario_lancamento_id(funcionarios(nome))")
      .gte("data_entrega_prevista", inicio).lte("data_entrega_prevista", fim)
      .not("status", "eq", "cancelada").order("data_entrega_prevista", { ascending: true });
    setOrdens(data || []);
    setLoading(false);
  };

  const navMes = (delta) => {
    let novoMes = mes + delta; let novoAno = ano;
    if (novoMes < 0)  { novoMes = 11; novoAno--; }
    if (novoMes > 11) { novoMes = 0;  novoAno++; }
    setMes(novoMes); setAno(novoAno);
  };

  const mapaOS = {};
  ordens.forEach(os => {
    const key = os.data_entrega_prevista?.split("T")[0];
    if (key) { if (!mapaOS[key]) mapaOS[key] = []; mapaOS[key].push(os); }
  });

  const stats = [
    { label: "Entregas no mês", value: ordens.length, color: "#7C3AED", bg: "#F5F3FF", Icon: Calendar, status: null },
    { label: "Em Aberto", value: ordens.filter(o => o.status === "em_aberto").length, color: "#0369A1", bg: "#F0F9FF", Icon: Clock, status: "em_aberto" },
    { label: "Aprovadas", value: ordens.filter(o => o.status === "aprovada").length, color: "#065F46", bg: "#ECFDF5", Icon: CheckCircle2, status: "aprovada" },
    { label: "Prod. Interna", value: ordens.filter(o => o.status === "producao_interna").length, color: "#5B21B6", bg: "#EDE9FE", Icon: Factory, status: "producao_interna" },
    { label: "Prod. Externa", value: ordens.filter(o => o.status === "producao_externa").length, color: "#0369A1", bg: "#E0F2FE", Icon: Truck, status: "producao_externa" },
    { label: "Acabamento", value: ordens.filter(o => o.status === "acabamento").length, color: "#7E22CE", bg: "#FDF4FF", Icon: Scissors, status: "acabamento" },
    { label: "Instalação", value: ordens.filter(o => o.status === "em_instalacao").length, color: "#C2410C", bg: "#FFF7ED", Icon: Wrench, status: "em_instalacao" },
    { label: "Retrabalho", value: ordens.filter(o => o.status === "retrabalho").length, color: "#BE123C", bg: "#FFF1F2", Icon: RotateCcw, status: "retrabalho" },
    { label: "Em Atraso", value: ordens.filter(isAtrasada).length, color: "#DC2626", bg: "#FEF2F2", Icon: AlertTriangle, status: "atraso" },
  ];

  if (tvMode) {
    const diasTv = getDiasDoMes(ano, mes);
    const hora = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

    return (
      <div style={{ position: "fixed", inset: 0, zIndex: 9999, background: "#0F172A", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div style={{ padding: "16px 32px", borderBottom: "1px solid #1E293B", background: "#1E293B", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 15 }}>
            <CalendarDays size={28} color="#A78BFA" />
            <h1 style={{ color: "#fff", fontSize: 22, fontWeight: 900, margin: 0 }}>AGENDA DE ENTREGAS — {MESES[mes].toUpperCase()} {ano}</h1>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
            <div style={{ color: "#A78BFA", fontSize: 32, fontWeight: 900 }}>{hora}</div>
            <button onClick={() => setTvMode(false)} style={{ background: "#334155", color: "#fff", border: "none", padding: "10px 20px", borderRadius: 12, cursor: "pointer", fontWeight: 700 }}>SAIR DO MODO TV</button>
          </div>
        </div>

        <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "10px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 5, marginBottom: 5 }}>
            {DIAS_SEMANA_CURTO.map(d => (
              <div key={d} style={{ textAlign: "center", color: "#64748B", fontWeight: 800, fontSize: 14 }}>{d.toUpperCase()}</div>
            ))}
          </div>
          <div style={{ flex: 1, display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gridTemplateRows: "repeat(6, 1fr)", gap: 5 }}>
            {diasTv.map(({ date, outroMes }, idx) => {
              const key = dateKey(date);
              const osNoDia = mapaOS[key] || [];
              const isToday = isSameDay(date, hoje);
              const temOS = osNoDia.length > 0;
              
              return (
                <div key={idx} style={{ 
                  background: temOS ? (isToday ? "#2E1065" : "#1E1B4B") : (outroMes ? "#0F172A" : "#111827"),
                  border: isToday ? "2px solid #7C3AED" : "1px solid #1E293B",
                  borderRadius: 12, padding: 8, opacity: outroMes ? 0.3 : 1,
                  display: "flex", flexDirection: "column"
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", color: isToday ? "#A78BFA" : "#64748B", fontWeight: 800 }}>
                    <span style={{ fontSize: 16 }}>{date.getDate()}</span>
                    {temOS && <span style={{ fontSize: 12, background: "#7C3AED", color: "#fff", padding: "0 6px", borderRadius: 8 }}>{osNoDia.length} OS</span>}
                  </div>
                  <div style={{ marginTop: 4, flex: 1, overflow: "hidden" }}>
                    {osNoDia.slice(0, 4).map(os => {
                      const c = STATUS_CONFIG[os.status] || {};
                      return (
                        <div key={os.id} style={{ fontSize: 10, fontWeight: 700, color: c.text, background: c.bg, padding: "2px 5px", borderRadius: 4, marginBottom: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          #{os.numero_os} {os.titulo}
                        </div>
                      )
                    })}
                    {osNoDia.length > 4 && <div style={{ color: "#475569", fontSize: 9, fontWeight: 700 }}>+ {osNoDia.length - 4} MAIS</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ paddingBottom: 40 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>Agenda de Entregas</h1>
          <p style={{ margin: 0, color: "#64748B" }}>Fluxo de produtividade por data de entrega</p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button onClick={() => setTvMode(true)} style={{ ...btnPrimary, background: "#7C3AED" }}><Tv size={16} /> Modo TV</button>
          <div style={{ background: "#F1F5F9", padding: 4, borderRadius: 12, display: "flex", gap: 4 }}>
             <button onClick={() => setModo("calendario")} style={{ border: "none", padding: "8px 16px", borderRadius: 8, cursor: "pointer", fontWeight: 700, background: modo === "calendario" ? "#fff" : "transparent", color: modo === "calendario" ? "#7C3AED" : "#64748B" }}>Sintético</button>
             <button onClick={() => setModo("lista")} style={{ border: "none", padding: "8px 16px", borderRadius: 8, cursor: "pointer", fontWeight: 700, background: modo === "lista" ? "#fff" : "transparent", color: modo === "lista" ? "#7C3AED" : "#64748B" }}>Expandido</button>
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: 12, marginBottom: 24 }}>
        {stats.map(s => (
          <div key={s.label} onClick={() => s.status && setFiltroModal({ label: s.label, ordens: s.status === "atraso" ? ordens.filter(isAtrasada) : ordens.filter(o => o.status === s.status) })} 
            style={{ background: s.bg, padding: 15, borderRadius: 16, cursor: s.status ? "pointer" : "default" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
              <s.Icon size={18} color={s.color} />
              <span style={{ fontSize: 18, fontWeight: 900, color: s.color }}>{s.value}</span>
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, color: s.color, opacity: 0.8 }}>{s.label}</div>
          </div>
        ))}
      </div>

      <div style={{ background: "#fff", borderRadius: 20, border: "1px solid #E2E8F0", overflow: "hidden" }}>
        <div style={{ padding: 20, borderBottom: "1px solid #E2E8F0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", gap: 15, alignItems: "center" }}>
            <button onClick={() => navMes(-1)} style={btnSecondary}><ChevronLeft size={18}/></button>
            <h2 style={{ margin: 0, fontSize: 20, minWidth: 140, textAlign: "center" }}>{MESES[mes]} {ano}</h2>
            <button onClick={() => navMes(1)} style={btnSecondary}><ChevronRight size={18}/></button>
          </div>
          <button onClick={() => { setAno(hoje.getFullYear()); setMes(hoje.getMonth()); }} style={btnSecondary}>Hoje</button>
        </div>

        <div style={{ padding: 20 }}>
          {modo === "calendario" ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 10 }}>
              {DIAS_SEMANA_CURTO.map(d => <div key={d} style={{ textAlign: "center", fontWeight: 700, color: "#94A3B8", fontSize: 12, paddingBottom: 10 }}>{d}</div>)}
              {getDiasDoMes(ano, mes).map(({ date, outroMes }, i) => {
                const key = dateKey(date);
                const osNoDia = mapaOS[key] || [];
                const isToday = isSameDay(date, hoje);
                return (
                  <div key={i} onClick={() => osNoDia.length > 0 && setDiaModal({ date, ordens: osNoDia })} style={{ 
                    minHeight: 100, border: "1px solid #E2E8F0", borderRadius: 12, padding: 8,
                    background: osNoDia.length > 0 ? "#F5F3FF" : (isToday ? "#F1F5F9" : "#fff"),
                    opacity: outroMes ? 0.4 : 1, cursor: osNoDia.length > 0 ? "pointer" : "default"
                  }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: isToday ? "#7C3AED" : "#1E293B" }}>{date.getDate()}</div>
                    {osNoDia.slice(0, 3).map(os => <OSPill key={os.id} os={os} onClick={() => setOsDetalhe(os)} />)}
                    {osNoDia.length > 3 && <div style={{ fontSize: 10, color: "#7C3AED", fontWeight: 700 }}>+ {osNoDia.length - 3} mais</div>}
                  </div>
                )
              })}
            </div>
          ) : (
            <div>
              {ordens.map(os => (
                <div key={os.id} onClick={() => setOsDetalhe(os)} style={{ padding: 15, borderBottom: "1px solid #F1F5F9", cursor: "pointer", display: "flex", justifyContent: "space-between" }}>
                  <div>
                    <div style={{ fontWeight: 700 }}>#{os.numero_os} - {os.titulo}</div>
                    <div style={{ fontSize: 12, color: "#64748B" }}>Entrega: {fmtDate(os.data_entrega_prevista)} | Cliente: {os.clientes?.nome}</div>
                  </div>
                  <StatusBadge status={os.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {diaModal && <DiaModal date={diaModal.date} ordens={diaModal.ordens} onClose={() => setDiaModal(null)} onSelectOS={setOsDetalhe} />}
      {osDetalhe && (
        <Modal title={`OS #${osDetalhe.numero_os}`} onClose={() => setOsDetalhe(null)} size="lg"> 
           <OSDetalhe os={osDetalhe} onClose={() => { setOsDetalhe(null); loadOrdens(); }} /> 
        </Modal>
      )}
      {filtroModal && <Modal title={filtroModal.label} onClose={() => setFiltroModal(null)} size="lg">
        {filtroModal.ordens.map(os => (
           <div key={os.id} onClick={() => { setFiltroModal(null); setOsDetalhe(os); }} style={{ padding: 12, borderBottom: "1px solid #F1F5F9", cursor: "pointer" }}>
              <div style={{ fontWeight: 700 }}>#{os.numero_os} - {os.titulo}</div>
              <div style={{ fontSize: 12 }}>Entrega: {fmtDate(os.data_entrega_prevista)}</div>
           </div>
        ))}
      </Modal>}
    </div>
  );
}