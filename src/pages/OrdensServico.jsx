import { useState, useEffect, useCallback } from "react";
import { toast } from "react-hot-toast";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";
import { Modal, FormField, StatusBadge, PrioridadeBadge } from "../components/components";
import { STATUS_CONFIG, PRIORIDADE_CONFIG, fmt, fmtDate, fmtDateTime, isAtrasada, isHoje, inputStyle, btnPrimary, btnSecondary, btnDanger } from "../constants/constants";
import { Plus, Search, Eye, Edit2, Layers, CheckSquare, Square, Trash2, RotateCcw } from "lucide-react";

const uuidOuNull = (v) => (v && String(v).trim() !== "" ? v : null);

// ─── NOVA OS FORM ─────────────────────────────────────────────
export function NovaOS({ onSaved }) {
  const { usuario } = useAuth();
  const [form, setForm] = useState({
    titulo: "", descricao: "", observacoes_internas: "",
    cliente_id: "", tipo_os_id: "", servico_id: "", forma_pagamento_id: "",
    status: "em_aberto", prioridade: "normal",
    data_entrega_prevista: "", valor_total: "",
    numero_os_externo: "", cidade: "", estado: "",
    desconto_valor: "", desconto_percentual: "",
  });
  
  const [touched, setTouched] = useState({});
  const [etapasDisponiveis, setEtapasDisponiveis] = useState([]);
  const [etapasSelecionadas, setEtapasSelecionadas] = useState([]);
  const [etapasResponsaveis, setEtapasResponsaveis] = useState({});
  const [itens, setItens] = useState([]);
  const [refs, setRefs] = useState({ clientes: [], tipos: [], servicos: [], pagamentos: [], funcionarios: [] });
  const [loading, setLoading] = useState(false);

  useEffect(() => { loadRefs(); }, []);

  const loadRefs = async () => {
    const [{ data: c }, { data: t }, { data: s }, { data: p }, { data: f }] = await Promise.all([
      supabase.from("clientes").select("id, nome").eq("ativo", true).order("nome"),
      supabase.from("tipos_os").select("id, codigo, nome").eq("ativo", true).order("codigo"),
      supabase.from("servicos").select("id, nome, valor_base").eq("ativo", true).order("nome"),
      supabase.from("formas_pagamento").select("id, nome").eq("ativo", true).order("nome"),
      supabase.from("funcionarios").select("id, nome").eq("ativo", true).order("nome"),
    ]);
    setRefs({ clientes: c || [], tipos: t || [], servicos: s || [], pagamentos: p || [], funcionarios: f || [] });
  };

  const handleServicoChange = async (servicoId) => {
    setForm(f => ({ ...f, servico_id: servicoId }));
    if (!servicoId) { setEtapasDisponiveis([]); return; }
    const { data } = await supabase.from("etapas_servico").select("*").eq("servico_id", servicoId).eq("ativo", true).order("ordem");
    setEtapasDisponiveis(data || []);
    setEtapasSelecionadas((data || []).map(e => e.id));
  };

  const toggleEtapa = (id) => setEtapasSelecionadas(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  const addItem = () => {
    setItens(prev => [...prev, { servico_id: "", descricao: "", quantidade: 1, valor_unitario: 0 }]);
  };

  const removeItem = (idx) => {
    setItens(prev => {
      const next = prev.filter((_, i) => i !== idx);
      const total = next.reduce((s, it) => s + (parseFloat(it.quantidade) || 0) * (parseFloat(it.valor_unitario) || 0), 0);
      setForm(f => ({ ...f, valor_total: total.toFixed(2), _valor_bruto: total.toFixed(2) }));
      return next;
    });
  };

  const updateItem = (idx, field, value) => {
    setItens(prev => {
      const next = prev.map((it, i) => {
        if (i !== idx) return it;
        const updated = { ...it, [field]: value };
        if (field === "servico_id" && value) {
          const svc = refs.servicos.find(s => s.id === value);
          if (svc) { updated.descricao = svc.nome; updated.valor_unitario = svc.valor_base; }
        }
        return updated;
      });
      const total = next.reduce((s, it) => s + (parseFloat(it.quantidade) || 0) * (parseFloat(it.valor_unitario) || 0), 0);
      setTimeout(() => setForm(f => ({ ...f, valor_total: total.toFixed(2), _valor_bruto: total.toFixed(2) })), 0);
      return next;
    });
  };

  const touch = (field) => setTouched(t => ({ ...t, [field]: true }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({ titulo: true, cliente: true });

    if (!form.titulo?.trim()) { toast.error("⚠️ Informe o título da O.S."); return; }
    if (!form.cliente_id)     { toast.error("⚠️ Selecione um cliente."); return; }

    const payload = {
      titulo:               form.titulo.trim(),
      descricao:            form.descricao || null,
      observacoes_internas: form.observacoes_internas || null,
      numero_os_externo:    form.numero_os_externo?.trim() || null,
      cidade:               form.cidade?.trim() || null,
      estado:               form.estado?.trim() || null,
      desconto_valor:       parseFloat(form.desconto_valor) || 0,
      desconto_percentual:  parseFloat(form.desconto_percentual) || 0,
      cliente_id:           form.cliente_id,
      tipo_os_id:           uuidOuNull(form.tipo_os_id),
      servico_id:           uuidOuNull(form.servico_id),
      forma_pagamento_id:   uuidOuNull(form.forma_pagamento_id),
      status:               form.status,
      prioridade:           form.prioridade,
      data_entrega_prevista: form.data_entrega_prevista || null,
      valor_total:          parseFloat(form.valor_total) || 0,
      usuario_lancamento_id: usuario.id,
    };

    setLoading(true);
    try {
      const { data: os, error } = await supabase.from("ordens_servico").insert(payload).select().single();
      if (error) throw error;

      if (etapasSelecionadas.length > 0) {
        const ep = etapasDisponiveis.filter(e => etapasSelecionadas.includes(e.id))
          .map(e => ({
            os_id: os.id, etapa_id: e.id, nome_etapa: e.nome, ordem: e.ordem,
            funcionario_id: etapasResponsaveis[e.id] ? etapasResponsaveis[e.id] : null,
          }));
        await supabase.from("os_etapas").insert(ep);
      }
      if (itens.length > 0) {
        await supabase.from("os_itens").insert(itens.map(it => ({
          os_id: os.id, servico_id: uuidOuNull(it.servico_id), descricao: it.descricao,
          quantidade: parseFloat(it.quantidade) || 1, valor_unitario: parseFloat(it.valor_unitario) || 0,
        })));
      }
      await supabase.from("os_historico").insert({ os_id: os.id, usuario_id: usuario.id, tipo_evento: "criada", descricao: "OS criada" });
      toast.success(`✅ O.S. #${os.numero_os} criada com sucesso!`);
      onSaved && onSaved(os);
    } catch (err) { toast.error("⚠️ Erro ao criar O.S.: " + err.message); } finally { setLoading(false); }
  };

  const sel = { ...inputStyle, appearance: "none" };
  const errStyle = (cond) => ({ ...inputStyle, borderColor: cond ? "#EF4444" : "#D1D5DB" });
  const errSel   = (cond) => ({ ...sel,        borderColor: cond ? "#EF4444" : "#D1D5DB" });

  return (
    <form onSubmit={handleSubmit}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <div>
          <h3 style={{ margin: "0 0 16px", fontSize: 13, fontWeight: 700, color: "#6B7280", textTransform: "uppercase", letterSpacing: 1 }}>Dados Principais</h3>
          <FormField label="Título" required><input style={errStyle(touched.titulo && !form.titulo?.trim())} value={form.titulo} onChange={e => setForm(f => ({ ...f, titulo: e.target.value }))} onBlur={() => touch("titulo")} placeholder="O que será feito?" /></FormField>
          <FormField label="Cliente" required><select style={errSel(touched.cliente && !form.cliente_id)} value={form.cliente_id} onChange={e => setForm(f => ({ ...f, cliente_id: e.target.value }))} onBlur={() => touch("cliente")}><option value="">Selecione o cliente...</option>{refs.clientes.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></FormField>
          
          <div style={{ display: "grid", gridTemplateColumns: "150px 1fr", gap: 12 }}>
            <FormField label="Estado (UF)"><input style={inputStyle} value={form.estado} onChange={e => setForm(f => ({ ...f, estado: e.target.value }))} placeholder="Ex: SP" maxLength={2} /></FormField>
            <FormField label="Cidade"><input style={inputStyle} value={form.cidade} onChange={e => setForm(f => ({ ...f, cidade: e.target.value }))} placeholder="Nome da cidade" /></FormField>
          </div>
          
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <FormField label="Tipo OS"><select style={sel} value={form.tipo_os_id} onChange={e => setForm(f => ({ ...f, tipo_os_id: e.target.value }))}><option value="">...</option>{refs.tipos.map(t => <option key={t.id} value={t.id}>[{t.codigo}] {t.nome}</option>)}</select></FormField>
            <FormField label="Pagamento"><select style={sel} value={form.forma_pagamento_id} onChange={e => setForm(f => ({ ...f, forma_pagamento_id: e.target.value }))}><option value="">...</option>{refs.pagamentos.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></FormField>
          </div>
          <FormField label="Data de Entrega Prevista"><input type="date" style={inputStyle} value={form.data_entrega_prevista} onChange={e => setForm(f => ({ ...f, data_entrega_prevista: e.target.value }))} /></FormField>
          <FormField label="Nº O.S. Externo"><input style={inputStyle} value={form.numero_os_externo} onChange={e => setForm(f => ({ ...f, numero_os_externo: e.target.value }))} placeholder="Para rastreabilidade interna" /></FormField>
        </div>
        <div>
          <h3 style={{ margin: "0 0 16px", fontSize: 13, fontWeight: 700, color: "#6B7280", textTransform: "uppercase", letterSpacing: 1 }}>Serviço e Valores</h3>
          <FormField label="Serviço Base"><select style={sel} value={form.servico_id} onChange={e => handleServicoChange(e.target.value)}><option value="">Selecione o serviço...</option>{refs.servicos.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></FormField>
          
          {etapasDisponiveis.length > 0 && (
            <div style={{ background: "#F5F3FF", borderRadius: 10, padding: 14, marginBottom: 16, border: "1px solid #DDD6FE" }}>
              <p style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 700, color: "#5B21B6" }}><Layers size={13} style={{ verticalAlign: "middle", marginRight: 4 }} /> Etapas do Serviço</p>
              {etapasDisponiveis.map((et, i) => (
                <div key={et.id} style={{ marginBottom: 10, background: etapasSelecionadas.includes(et.id) ? "#EDE9FE" : "transparent", borderRadius: 8, padding: "4px 10px", transition: "all 0.2s" }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", marginBottom: etapasSelecionadas.includes(et.id) ? 6 : 0 }}>
                    <div onClick={() => toggleEtapa(et.id)} style={{ cursor: "pointer", flexShrink: 0 }}>{etapasSelecionadas.includes(et.id) ? <CheckSquare size={17} color="#7C3AED" /> : <Square size={17} color="#9CA3AF" />}</div>
                    <span style={{ fontSize: 13, color: "#374151", flex: 1 }}>{i + 1}. {et.nome}</span>
                  </label>
                  {etapasSelecionadas.includes(et.id) && (
                    <select style={{ width: "100%", padding: "4px 8px", border: "1px solid #DDD6FE", borderRadius: 6, fontSize: 12, background: "#fff", color: "#374151" }} value={etapasResponsaveis[et.id] || ""} onChange={e => setEtapasResponsaveis(prev => ({ ...prev, [et.id]: e.target.value }))}>
                      <option value="">— Responsável pela etapa (opcional) —</option>{refs.funcionarios?.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
                    </select>
                  )}
                </div>
              ))}
            </div>
          )}

          <h3 style={{ margin: "16px 0 10px", fontSize: 13, fontWeight: 700, color: "#6B7280", textTransform: "uppercase", letterSpacing: 1 }}>Itens / Produtos</h3>

          {itens.map((item, i) => (
            <div key={i} style={{ background: "#F9FAFB", borderRadius: 8, padding: 10, marginBottom: 8, border: "1px solid #E5E7EB" }}>
              <div style={{ display: "grid", gridTemplateColumns: "2fr 80px 100px auto", gap: 6, alignItems: "center", marginBottom: 4 }}>
                <input style={{ ...inputStyle, fontSize: 12 }} value={item.descricao} onChange={e => updateItem(i, "descricao", e.target.value)} placeholder="Descrição do item" />
                <input type="number" style={{ ...inputStyle, fontSize: 12 }} value={item.quantidade} onChange={e => updateItem(i, "quantidade", e.target.value)} placeholder="Qtd" min="0.001" step="0.001" />
                <input type="number" style={{ ...inputStyle, fontSize: 12 }} value={item.valor_unitario} onChange={e => updateItem(i, "valor_unitario", e.target.value)} placeholder="Valor unit." min="0" step="0.01" />
                <button type="button" onClick={() => removeItem(i)} style={{ ...btnDanger, padding: "6px 8px" }}><Trash2 size={13} /></button>
              </div>
              <div style={{ textAlign: "right", fontSize: 11, color: "#6B7280" }}>Subtotal: {fmt((parseFloat(item.quantidade) || 0) * (parseFloat(item.valor_unitario) || 0))}</div>
            </div>
          ))}

          <button type="button" onClick={addItem} style={{ ...btnSecondary, fontSize: 12, marginBottom: 14 }}><Plus size={13} /> Adicionar Item</button>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <FormField label="Desconto em R$">
              <input type="number" style={{ ...inputStyle, borderColor: "#FDE68A" }} value={form.desconto_valor} onChange={e => { const dv = parseFloat(e.target.value) || 0; const vb = parseFloat(form._valor_bruto || form.valor_total) || 0; const pct = vb > 0 ? ((dv / vb) * 100).toFixed(2) : ""; setForm(f => ({ ...f, desconto_valor: e.target.value, desconto_percentual: pct, _valor_bruto: vb || f._valor_bruto, valor_total: Math.max(0, vb - dv).toFixed(2) })); }} placeholder="0,00" min="0" step="0.01" />
            </FormField>
            <FormField label="Desconto em %">
              <input type="number" style={{ ...inputStyle, borderColor: "#FDE68A" }} value={form.desconto_percentual} onChange={e => { const pct = parseFloat(e.target.value) || 0; const vb = parseFloat(form._valor_bruto || form.valor_total) || 0; const dv = ((pct / 100) * vb).toFixed(2); setForm(f => ({ ...f, desconto_percentual: e.target.value, desconto_valor: dv, _valor_bruto: vb || f._valor_bruto, valor_total: Math.max(0, vb - parseFloat(dv)).toFixed(2) })); }} placeholder="0,00" min="0" max="100" step="0.01" />
            </FormField>
          </div>

          <FormField label="Valor Total (R$)">
            <input type="number" style={{ ...inputStyle, fontWeight: 700, fontSize: 15, background: "#F0FDF4", borderColor: "#86EFAC" }} value={form.valor_total} onChange={e => setForm(f => ({ ...f, valor_total: e.target.value, _valor_bruto: e.target.value, desconto_valor: "", desconto_percentual: "" }))} placeholder="0,00" min="0" step="0.01" />
          </FormField>
        </div>
      </div>
      <div style={{ borderTop: "1px solid #E5E7EB", paddingTop: 18, marginTop: 8, display: "flex", justifyContent: "flex-end", gap: 10 }}>
        <button type="submit" disabled={loading} style={{ ...btnPrimary, padding: "12px 28px" }}>Criar Ordem de Serviço</button>
      </div>
    </form>
  );
}

// ─── EDITAR OS FORM ──────────────────────────────────────────
export function EditarOS({ os, onSaved, onClose }) {
  const { usuario } = useAuth();
  const [form, setForm] = useState({
    titulo:               os.titulo               || "",
    descricao:            os.descricao            || "",
    observacoes_internas: os.observacoes_internas || "",
    numero_os_externo:    os.numero_os_externo    || "",
    cidade:               os.cidade               || "",
    estado:               os.estado               || "",
    desconto_valor:       os.desconto_valor       || "",
    desconto_percentual:  os.desconto_percentual  || "",
    _valor_bruto:         os.valor_total          || "",
    cliente_id:           os.cliente_id           || "",
    tipo_os_id:           os.tipo_os_id           || "",
    servico_id:           os.servico_id           || "",
    forma_pagamento_id:   os.forma_pagamento_id   || "",
    status:               os.status               || "em_aberto",
    prioridade:           os.prioridade           || "normal",
    data_entrega_prevista: os.data_entrega_prevista ? os.data_entrega_prevista.split("T")[0] : "",
    valor_total:          os.valor_total          || "",
  });
  const [refs, setRefs] = useState({ clientes: [], tipos: [], servicos: [], pagamentos: [] });
  const [loading, setLoading] = useState(false);
  const sel = { ...inputStyle, appearance: "none" };

  useEffect(() => {
    Promise.all([
      supabase.from("clientes").select("id, nome").eq("ativo", true).order("nome"),
      supabase.from("tipos_os").select("id, codigo, nome").eq("ativo", true).order("codigo"),
      supabase.from("servicos").select("id, nome, valor_base").eq("ativo", true).order("nome"),
      supabase.from("formas_pagamento").select("id, nome").eq("ativo", true).order("nome"),
    ]).then(([{data:c},{data:t},{data:s},{data:p}]) =>
      setRefs({ clientes: c||[], tipos: t||[], servicos: s||[], pagamentos: p||[] })
    );
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.titulo?.trim()) { toast.error("⚠️ Informe o título da O.S."); return; }
    if (!form.cliente_id)     { toast.error("⚠️ Selecione um cliente."); return; }

    const payload = {
      titulo: form.titulo.trim(), descricao: form.descricao || null, observacoes_internas: form.observacoes_internas || null,
      numero_os_externo: form.numero_os_externo?.trim() || null, cidade: form.cidade?.trim() || null, estado: form.estado?.trim() || null,
      desconto_valor: parseFloat(form.desconto_valor) || 0, desconto_percentual: parseFloat(form.desconto_percentual) || 0,
      cliente_id: form.cliente_id, tipo_os_id: uuidOuNull(form.tipo_os_id), servico_id: uuidOuNull(form.servico_id),
      forma_pagamento_id: uuidOuNull(form.forma_pagamento_id), status: form.status, prioridade: form.prioridade,
      data_entrega_prevista: form.data_entrega_prevista || null, valor_total: parseFloat(form.valor_total) || 0,
    };

    setLoading(true);
    try {
      await supabase.from("ordens_servico").update(payload).eq("id", os.id);
      if (form.status !== os.status) {
        await supabase.from("os_historico").insert({
          os_id: os.id, usuario_id: usuario?.id || null, tipo_evento: "status_alterado",
          descricao: `Status alterado: ${STATUS_CONFIG[os.status]?.label} → ${STATUS_CONFIG[form.status]?.label}`,
          valor_anterior: os.status, valor_novo: form.status,
        });
      }
      toast.success(`✅ O.S. atualizada!`);
      onSaved();
    } catch (err) { toast.error("⚠️ Erro ao salvar."); } finally { setLoading(false); }
  };

  return (
    <form onSubmit={handleSubmit}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <div>
          <FormField label="Título" required><input style={inputStyle} value={form.titulo} onChange={e => setForm(f => ({...f, titulo: e.target.value}))} required /></FormField>
          <FormField label="Cliente" required><select style={sel} value={form.cliente_id} onChange={e => setForm(f => ({...f, cliente_id: e.target.value}))} required><option value="">Selecione...</option>{refs.clientes.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></FormField>
          <div style={{ display: "grid", gridTemplateColumns: "150px 1fr", gap: 12 }}>
            <FormField label="Estado (UF)"><input style={inputStyle} value={form.estado} onChange={e => setForm(f => ({...f, estado: e.target.value}))} placeholder="Ex: SP" maxLength={2} /></FormField>
            <FormField label="Cidade"><input style={inputStyle} value={form.cidade} onChange={e => setForm(f => ({...f, cidade: e.target.value}))} placeholder="Nome da cidade" /></FormField>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <FormField label="Tipo de O.S."><select style={sel} value={form.tipo_os_id} onChange={e => setForm(f => ({...f, tipo_os_id: e.target.value}))}><option value="">Selecione...</option>{refs.tipos.map(t => <option key={t.id} value={t.id}>[{t.codigo}] {t.nome}</option>)}</select></FormField>
            <FormField label="Forma de Pagamento"><select style={sel} value={form.forma_pagamento_id} onChange={e => setForm(f => ({...f, forma_pagamento_id: e.target.value}))}><option value="">Selecione...</option>{refs.pagamentos.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></FormField>
          </div>
          <FormField label="Data de Entrega Prevista"><input type="date" style={inputStyle} value={form.data_entrega_prevista} onChange={e => setForm(f => ({...f, data_entrega_prevista: e.target.value}))} /></FormField>
          <FormField label="Valor Total (R$)"><input type="number" style={{...inputStyle, fontWeight:700}} value={form.valor_total} onChange={e => setForm(f => ({...f, valor_total: e.target.value}))} min="0" step="0.01" /></FormField>
        </div>
        <div>
          <FormField label="Serviço Base"><select style={sel} value={form.servico_id} onChange={e => setForm(f => ({...f, servico_id: e.target.value}))}><option value="">Selecione...</option>{refs.servicos.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></FormField>
          <FormField label="Nº O.S. Externo"><input style={inputStyle} value={form.numero_os_externo} onChange={e => setForm(f => ({...f, numero_os_externo: e.target.value}))} placeholder="Ex: OP-2024-001" /></FormField>
          <FormField label="Descrição Detalhada"><textarea style={{...inputStyle, minHeight:80, resize:"vertical"}} value={form.descricao} onChange={e => setForm(f => ({...f, descricao: e.target.value}))} /></FormField>
          <FormField label="Observações Internas"><textarea style={{...inputStyle, minHeight:60, resize:"vertical", background:"#FFFBEB"}} value={form.observacoes_internas} onChange={e => setForm(f => ({...f, observacoes_internas: e.target.value}))} /></FormField>
          <div style={{ background: "#F5F3FF", borderRadius: 10, padding: 14, marginTop: 8 }}>
            <p style={{ margin: 0, fontSize: 13, color: "#7C3AED", fontWeight: 600 }}>Para alterar os itens e as etapas, abra a Visualização (👁️) da OS.</p>
          </div>
        </div>
      </div>
      <div style={{ borderTop: "1px solid #E5E7EB", paddingTop: 18, marginTop: 14, display: "flex", justifyContent: "flex-end", gap: 10 }}>
        <button type="button" onClick={onClose} style={btnSecondary}>Cancelar</button>
        <button type="submit" disabled={loading} style={btnPrimary}>Salvar Alterações</button>
      </div>
    </form>
  );
}

// ─── OS DETALHE (CORREÇÃO DE BUG FATAL E PROTEÇÃO DE ESTADO) ───
export function OSDetalhe({ os, onClose }) {
  const { usuario } = useAuth();
  
  // A declaração que faltava na versão que deu tela branca!
  const [osAtual, setOsAtual] = useState(os); 
  
  const [etapas, setEtapas] = useState([]);
  const [historico, setHistorico] = useState([]);
  const [itens, setItens] = useState([]);
  const [status, setStatus] = useState(os.status);
  const [loading, setLoading] = useState(false);
  
  const [showInstaladorModal, setShowInstaladorModal] = useState(false);
  const [showProducaoModal, setShowProducaoModal] = useState(false);
  const [showConclusaoModal, setShowConclusaoModal] = useState(false);
  const [showRetrabalhoModal, setShowRetrabalhoModal] = useState(false);
  
  const [funcionarios, setFuncionarios] = useState([]);
  const [instaladorId, setInstaladorId] = useState("");
  const [horarioInstalacao, setHorarioInstalacao] = useState("");
  
  // Produção Multi-Tipo 
  const [prodInternaActive, setProdInternaActive] = useState(false);
  const [prodExternaActive, setProdExternaActive] = useState(false);
  const [etapasProducaoDisponiveis, setEtapasProducaoDisponiveis] = useState([]);
  const [etapasProducaoSelecionadas, setEtapasProducaoSelecionadas] = useState([]); 
  const [etapasProducaoResponsaveis, setEtapasProducaoResponsaveis] = useState({});
  
  // Conclusão
  const [nomeRecebedor, setNomeRecebedor] = useState("");
  const [entregue, setEntregue] = useState(false);
  const [dataEntregaReal, setDataEntregaReal] = useState("");
  
  // Retrabalho
  const [motivoRetrabalho, setMotivoRetrabalho] = useState("");
  const [cobrarRetrabalho, setCobrarRetrabalho] = useState(false);
  const [itensRetrabalho, setItensRetrabalho] = useState([]);
  const [servicos, setServicos] = useState([]);

  useEffect(() => {
    Promise.all([
      supabase.from("funcionarios").select("id, nome").eq("ativo", true).order("nome"),
      supabase.from("servicos").select("id, nome, valor_base").eq("ativo", true).order("nome"),
    ]).then(([{ data: funcs }, { data: svcs }]) => {
      setFuncionarios(funcs || []);
      setServicos(svcs || []);
    });
  }, []);

  useEffect(() => { loadDetalhes(); }, []);

  const loadDetalhes = async () => {
    const [{ data: osRefreshed }, { data: et }, { data: hist }, { data: it }] = await Promise.all([
      supabase.from("ordens_servico").select("*, clientes(nome), resp_instalacao:responsavel_instalacao_id(nome), usuarios!usuario_lancamento_id(funcionarios(nome))").eq("id", os.id).single(),
      supabase.from("os_etapas").select("*, funcionarios(nome)").eq("os_id", os.id).order("ordem"),
      supabase.from("os_historico").select("*, usuarios(funcionarios(nome))").eq("os_id", os.id).order("created_at", { ascending: false }),
      supabase.from("os_itens").select("*").eq("os_id", os.id),
    ]);
    if (osRefreshed) {
      setOsAtual(osRefreshed);
      setStatus(osRefreshed.status);
    }
    setEtapas(et || []);
    setHistorico(hist || []);
    setItens(it || []);
  };

  const toggleEtapa = async (etapa) => {
    const concluida = !etapa.concluida;
    await supabase.from("os_etapas").update({ concluida, data_conclusao: concluida ? new Date().toISOString() : null }).eq("id", etapa.id);
    loadDetalhes();
  };

  const addRetrabalhoItem = () => setItensRetrabalho(prev => [...prev, { servico_id: "", descricao: "", quantidade: 1, valor_unitario: 0 }]);
  const removeRetrabalhoItem = (idx) => setItensRetrabalho(prev => prev.filter((_, i) => i !== idx));
  const updateRetrabalhoItem = (idx, field, value) => {
    setItensRetrabalho(prev => prev.map((it, i) => {
      if (i !== idx) return it;
      const upd = { ...it, [field]: value };
      if (field === "servico_id" && value) {
        const svc = servicos.find(s => s.id === value);
        if (svc) { upd.descricao = svc.nome; upd.valor_unitario = svc.valor_base; }
      }
      return upd;
    }));
  };
  const totalRetrabalho = itensRetrabalho.reduce((s, it) => s + (parseFloat(it.quantidade)||0)*(parseFloat(it.valor_unitario)||0), 0);

  useEffect(() => {
    if (!showProducaoModal) return;
    const fetchEtapas = async () => {
      const selectedTypes = [];
      if (prodInternaActive) selectedTypes.push('interna');
      if (prodExternaActive) selectedTypes.push('externa');
      if (selectedTypes.length > 0) selectedTypes.push('ambas');

      if (selectedTypes.length === 0) {
        setEtapasProducaoDisponiveis([]); setEtapasProducaoSelecionadas([]); return;
      }
      
      const query = osAtual.servico_id
        ? supabase.from("etapas_servico").select("*").eq("servico_id", osAtual.servico_id).in("tipo_producao", selectedTypes).eq("ativo", true).order("ordem")
        : supabase.from("etapas_servico").select("*, servicos(nome)").in("tipo_producao", selectedTypes).eq("ativo", true).order("ordem");
      
      const { data } = await query;
      const fetched = data || [];
      setEtapasProducaoDisponiveis(fetched);

      const preSelected = [];
      if (prodInternaActive) { fetched.filter(e => e.tipo_producao === 'interna' || e.tipo_producao === 'ambas').forEach(e => preSelected.push(`${e.id}_interna`)); }
      if (prodExternaActive) { fetched.filter(e => e.tipo_producao === 'externa' || e.tipo_producao === 'ambas').forEach(e => preSelected.push(`${e.id}_externa`)); }
      setEtapasProducaoSelecionadas(preSelected);
    };
    fetchEtapas();
  }, [prodInternaActive, prodExternaActive, showProducaoModal, osAtual.servico_id]);

  const toggleIndependentStep = (id, contexto) => {
    const compId = `${id}_${contexto}`;
    const oposto = contexto === 'interna' ? `${id}_externa` : `${id}_interna`;
    setEtapasProducaoSelecionadas(prev => {
       if (prev.includes(compId)) { return prev.filter(x => x !== compId); } 
       else { return [...prev.filter(x => x !== oposto), compId]; }
    });
  };

  const confirmarProducao = async () => {
    if (!prodInternaActive && !prodExternaActive) { toast.error("Ative pelo menos um tipo de produção."); return; }
    
    setShowProducaoModal(false);
    setLoading(true);
    try {
      const novoStatus = prodInternaActive && prodExternaActive ? "em_producao" : prodInternaActive ? "producao_interna" : "producao_externa";
      const tiposStr = []; if (prodInternaActive) tiposStr.push("interna"); if (prodExternaActive) tiposStr.push("externa");

      await supabase.from("ordens_servico").update({ status: novoStatus, tipo_producao: tiposStr.join("+") }).eq("id", osAtual.id);

      const rowsToInsert = etapasProducaoSelecionadas.map(compId => {
        const [baseId, contexto] = compId.split('_');
        const baseEtapa = etapasProducaoDisponiveis.find(e => e.id === baseId);
        if (!baseEtapa) return null;
        const sufixo = baseEtapa.tipo_producao === 'ambas' ? (contexto === 'interna' ? ' [Interna]' : ' [Externa]') : '';
        return { os_id: osAtual.id, etapa_id: baseEtapa.id, nome_etapa: `${baseEtapa.nome}${sufixo}`, ordem: baseEtapa.ordem, funcionario_id: etapasProducaoResponsaveis[compId] || null };
      }).filter(Boolean);
        
      if (rowsToInsert.length > 0) { await supabase.from("os_etapas").insert(rowsToInsert); }

      const anterior  = STATUS_CONFIG[osAtual.status]?.label || osAtual.status;
      const novo      = STATUS_CONFIG[novoStatus]?.label || novoStatus;
      const tipoLabel = tiposStr.map(t => t==="interna"?"Interna":"Externa").join(" + ");
      
      await supabase.from("os_historico").insert({
        os_id:osAtual.id, usuario_id:usuario?.id||null, tipo_evento:"status_alterado",
        descricao:`Status alterado: ${anterior} → ${novo} · Modalidade: ${tipoLabel}`,
        valor_anterior:osAtual.status, valor_novo:novoStatus,
      });
      
      toast.success(`✅ Produção iniciada!`);
      loadDetalhes(); 
    } catch (err) { toast.error("Erro: " + err.message); } finally { setLoading(false); }
  };

  const confirmarConclusao = async () => {
    if (entregue && !nomeRecebedor.trim()) { toast.error("⚠️ Informe o nome de quem recebeu."); return; }
    setShowConclusaoModal(false);
    setLoading(true);
    try {
      const extra = {
        data_conclusao: new Date().toISOString(), entregue, nome_recebedor: entregue ? nomeRecebedor.trim() : null,
        data_entrega_real: entregue && dataEntregaReal ? dataEntregaReal : (entregue ? new Date().toISOString() : null),
      };
      await supabase.from("ordens_servico").update({ status: "concluida", ...extra }).eq("id", osAtual.id);
      
      const anterior = STATUS_CONFIG[osAtual.status]?.label || osAtual.status;
      await supabase.from("os_historico").insert({
        os_id: osAtual.id, usuario_id: usuario?.id || null, tipo_evento: "status_alterado",
        descricao: `Status alterado: ${anterior} → Concluída${entregue ? ` · Entregue a: ${nomeRecebedor}` : ""}`,
        valor_anterior: osAtual.status, valor_novo: "concluida",
      });
      toast.success(`✅ OS concluída!`);
      loadDetalhes();
      onClose();
    } catch (err) { toast.error("Erro: " + err.message); } finally { setLoading(false); }
  };

  const confirmarRetrabalho = async () => {
    if (!motivoRetrabalho.trim()) { toast.error("⚠️ Informe o motivo do retrabalho."); return; }
    setShowRetrabalhoModal(false);
    setLoading(true);
    try {
      let novoValorTotal = parseFloat(osAtual.valor_total) || 0;
      if (cobrarRetrabalho) novoValorTotal += totalRetrabalho;

      await supabase.from("ordens_servico").update({ 
        status: "retrabalho", tem_retrabalho: true, motivo_retrabalho: motivoRetrabalho.trim(), cobrar_retrabalho: cobrarRetrabalho,
        valor_retrabalho: totalRetrabalho, valor_total: novoValorTotal 
      }).eq("id", osAtual.id);

      if (itensRetrabalho.length > 0) {
        await supabase.from("os_itens").insert(
          itensRetrabalho.filter(it => it.descricao?.trim()).map(it => ({
            os_id: osAtual.id, servico_id: uuidOuNull(it.servico_id), descricao: it.descricao, quantidade: parseFloat(it.quantidade) || 1,
            valor_unitario: parseFloat(it.valor_unitario) || 0, is_retrabalho: true
          }))
        );
      }

      await supabase.from("os_historico").insert({
        os_id: osAtual.id, usuario_id: usuario?.id || null, tipo_evento: "status_alterado",
        descricao: `Retrabalho: ${motivoRetrabalho} (Custo Extra: ${fmt(totalRetrabalho)} · ${cobrarRetrabalho ? "Cobrado do Cliente" : "Absorvido pela empresa"})`,
        valor_anterior: osAtual.status, valor_novo: "retrabalho",
      });
      toast.success("🔄 OS enviada para Retrabalho!");
      loadDetalhes();
      onClose();
    } catch (err) { toast.error("Erro: " + err.message); } finally { setLoading(false); }
  };

  const reabrirOS = async () => {
    if (!confirm("Interromper e abrir Retrabalho?")) return;
    setItensRetrabalho([]);
    setShowRetrabalhoModal(true);
  };

  const confirmarInstalador = async () => {
    if (!instaladorId) { toast.error("⚠️ Selecione o responsável pela instalação."); return; }
    setShowInstaladorModal(false);
    await executarSalvarStatus("em_instalacao", instaladorId, horarioInstalacao);
  };

  const salvarStatus = async () => {
    if (status === osAtual.status) return;
    if (status === "em_instalacao") { setShowInstaladorModal(true); return; }
    if (status === "producao_interna" || status === "producao_externa" || status === "em_producao") { setShowProducaoModal(true); return; }
    if (status === "concluida") { setShowConclusaoModal(true); return; }
    if (status === "retrabalho") { setShowRetrabalhoModal(true); return; }
    await executarSalvarStatus(status, null);
  };

  const executarSalvarStatus = async (novoStatus, responsavelInstalacaoId, horarioInst) => {
    setLoading(true);
    try {
      const extra = {};
      if (novoStatus === "concluida")    extra.data_conclusao = new Date().toISOString();
      if (responsavelInstalacaoId)       extra.responsavel_instalacao_id = responsavelInstalacaoId;
      if (horarioInst)                   extra.horario_instalacao = horarioInst;

      await supabase.from("ordens_servico").update({ status: novoStatus, ...extra }).eq("id", osAtual.id);
      
      const anterior = STATUS_CONFIG[osAtual.status]?.label || osAtual.status;
      const novo     = STATUS_CONFIG[novoStatus]?.label || novoStatus;
      const descHorario = horarioInst ? ` · Horário: ${new Date(horarioInst).toLocaleString("pt-BR")}` : "";
      const descExtra = (responsavelInstalacaoId ? ` · Responsável: ${funcionarios.find(f => f.id === responsavelInstalacaoId)?.nome}` : "") + descHorario;

      await supabase.from("os_historico").insert({
        os_id: osAtual.id, usuario_id: usuario?.id || null, tipo_evento: "status_alterado",
        descricao: `Status alterado: ${anterior} → ${novo}${descExtra}`,
        valor_anterior: osAtual.status, valor_novo: novoStatus,
      });
      toast.success(`✅ Status alterado com sucesso.`);
      loadDetalhes();
    } catch (err) { toast.error("Erro: " + err.message); } 
    finally { setLoading(false); }
  };

  const infoRows = [
    ["Lançamento",        fmtDateTime(osAtual.data_lancamento)],
    ["Entrega Prevista",  fmtDate(osAtual.data_entrega_prevista)],
    ["Cliente",           osAtual.clientes?.nome],
    ["Estado/Cidade",     [osAtual.estado, osAtual.cidade].filter(Boolean).join(" — ") || null],
    ["Lançado por",       osAtual.usuarios?.funcionarios?.nome],
    ["Nº OS Externo",     osAtual.numero_os_externo],
    ["Resp. Instalação",  osAtual.resp_instalacao?.nome],
    ["Horário Instalação", osAtual.horario_instalacao ? new Date(osAtual.horario_instalacao).toLocaleString("pt-BR") : null],
    ["Entregue a",         osAtual.entregue && osAtual.nome_recebedor ? `${osAtual.nome_recebedor}${osAtual.data_entrega_real ? " em " + new Date(osAtual.data_entrega_real).toLocaleString("pt-BR") : ""}` : null],
    ["Retrabalho",         osAtual.tem_retrabalho ? `${osAtual.motivo_retrabalho || "Sim"}${osAtual.cobrar_retrabalho ? " · Cobrado" : " · Absorvido pela empresa"}` : null],
    ["Desconto",          (osAtual.desconto_valor > 0 || osAtual.desconto_percentual > 0) ? `${fmt(osAtual.desconto_valor)} (${osAtual.desconto_percentual}%)` : null],
    ["Valor Total",       fmt(osAtual.valor_total)],
  ].filter(([, v]) => v);

  return (
    <div style={{ paddingBottom: 20 }}>
      <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: 24, marginBottom: 24 }}>
        <div>
          <h4 style={{ margin: "0 0 10px", fontSize: 12, fontWeight: 700, color: "#6B7280", textTransform: "uppercase" }}>Informações</h4>
          {infoRows.map(([l, v]) => (
            <div key={l} style={{ display: "flex", gap: 8, padding: "7px 0", borderBottom: "1px solid #F3F4F6" }}>
              <span style={{ fontSize: 12, color: "#6B7280", fontWeight: 600, minWidth: 120, flexShrink: 0 }}>{l}</span>
              <span style={{ fontSize: 13, color: "#111827" }}>{v}</span>
            </div>
          ))}
          {osAtual.descricao && (
            <div style={{ background: "#F9FAFB", borderRadius: 8, padding: 12, marginTop: 10 }}>
              <p style={{ margin: 0, fontSize: 13, color: "#374151", lineHeight: 1.6 }}>{osAtual.descricao}</p>
            </div>
          )}
          {osAtual.observacoes_internas && (
             <div style={{ background: "#fffbeb", borderRadius: 8, padding: 12, marginTop: 10 }}>
                <p style={{ margin: 0, fontSize: 12, fontWeight: 700, color: "#d97706" }}>OBSERVAÇÕES INTERNAS</p>
                <p style={{ margin: "5px 0 0", fontSize: 13, color: "#92400e", lineHeight: 1.6 }}>{osAtual.observacoes_internas}</p>
             </div>
          )}
        </div>
        <div>
          <h4 style={{ margin: "0 0 10px", fontSize: 12, fontWeight: 700, color: "#6B7280", textTransform: "uppercase" }}>Alterar Status</h4>
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10 }}>
            <select value={status} onChange={e => setStatus(e.target.value)} style={{ ...inputStyle, flex: 1 }}>
              {Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <button onClick={salvarStatus} disabled={loading} style={btnPrimary}>{loading ? "..." : "Mudar"}</button>
          </div>
          <div style={{ marginBottom: 12, display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}>
            <StatusBadge status={osAtual.status} size="lg" />
            
            {osAtual.status !== "retrabalho" && (
              <button onClick={reabrirOS}
                style={{ background:"#FFF1F2", color:"#BE123C", border:"1px solid #FDA4AF", padding:"5px 12px", borderRadius:8, fontSize:12, fontWeight:700, cursor:"pointer", display:"flex", alignItems:"center", gap:5, width:"100%", justifyContent:"center", marginTop: 10 }}>
                <RotateCcw size={14}/> Registrar Retrabalho / Falha
              </button>
            )}
          </div>
        </div>
      </div>

      {itens.length > 0 && (
        <div style={{ marginBottom: 18 }}>
          <h4 style={{ margin: "0 0 8px", fontSize: 12, fontWeight: 700, color: "#6B7280", textTransform: "uppercase" }}>Itens</h4>
          <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
            <thead><tr style={{ background: "#F9FAFB" }}>{["Descrição","Qtd","Valor Unit.","Subtotal"].map(h => <th key={h} style={{ padding: "7px 12px", textAlign: "left", fontSize: 11, fontWeight: 600, color: "#6B7280" }}>{h}</th>)}</tr></thead>
            <tbody>
              {itens.map(it => (
                <tr key={it.id} style={{ borderTop: "1px solid #F3F4F6", background: it.is_retrabalho ? "#FFF1F2" : "transparent" }}>
                  <td style={{ padding: "8px 12px" }}>
                    {it.descricao}
                    {it.is_retrabalho && <span style={{ marginLeft:6, fontSize:10, background:"#FDA4AF", color:"#BE123C", padding:"1px 6px", borderRadius:4, fontWeight:700 }}>Retrabalho</span>}
                  </td>
                  <td style={{ padding: "8px 12px" }}>{it.quantidade}</td>
                  <td style={{ padding: "8px 12px" }}>{fmt(it.valor_unitario)}</td>
                  <td style={{ padding: "8px 12px", fontWeight: 600 }}>{fmt(it.valor_total || (it.quantidade * it.valor_unitario))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {etapas.length > 0 && (
        <div style={{ marginBottom: 24, background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 12, padding: 16 }}>
          <h4 style={{ margin: "0 0 12px", fontSize: 14, fontWeight: 800, color: "#475569", display: "flex", alignItems: "center", gap: 8 }}>
             <Layers size={18} color="#7C3AED" /> Roteiro de Produção Compilado
          </h4>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {etapas.map((et, i) => (
              <div key={et.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", borderRadius: 8, background: et.concluida ? "#F0FDF4" : "#fff", border: `1px solid ${et.concluida ? "#86EFAC" : "#E2E8F0"}`, boxShadow: "0 1px 2px rgba(0,0,0,0.05)" }}>
                <div style={{ display:"flex", alignItems:"center", gap:12 }}>
                  <button onClick={() => toggleEtapa(et)} style={{ border:"none", background:"none", cursor:"pointer", padding:0, flexShrink:0 }}>
                    {et.concluida ? <CheckSquare size={18} color="#16A34A" /> : <Square size={18} color="#9CA3AF" />}
                  </button>
                  <span style={{ fontSize:14, fontWeight: et.concluida ? 500 : 600, textDecoration: et.concluida ? "line-through" : "none", color: et.concluida ? "#9CA3AF" : "#1E293B" }}>
                    {i + 1}. {et.nome_etapa}
                  </span>
                </div>
                {et.funcionarios?.nome ? (
                  <span style={{ fontSize:11, color:"#7C3AED", background: "#F5F3FF", padding: "4px 10px", borderRadius: 6, fontWeight:700 }}>👤 Resp: {et.funcionarios.nome}</span>
                ) : (
                  <span style={{ fontSize:11, color:"#9CA3AF", fontStyle: "italic" }}>Sem responsável</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {historico.length > 0 && (
        <div>
          <h4 style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 800, color: "#475569", textTransform: "uppercase", background: "#F1F5F9", padding: "8px 12px", borderRadius: 8 }}>Histórico de Alterações</h4>
          <div style={{ maxHeight: 250, overflowY: "auto", paddingRight: 8 }}>
             {historico.map(h => {
               const cfgA = STATUS_CONFIG[h.valor_anterior];
               const cfgN = STATUS_CONFIG[h.valor_novo];
               return (
                 <div key={h.id} style={{ display: "flex", gap: 12, padding: "12px 14px", marginBottom: 8, borderRadius: 10, background: "#fff", border: "1px solid #E2E8F0", alignItems: "flex-start", boxShadow: "0 1px 2px rgba(0,0,0,0.03)" }}>
                   <div style={{ flexShrink: 0, minWidth: 110 }}>
                     <div style={{ color: "#64748B", fontSize: 11, fontWeight: 600 }}>{fmtDateTime(h.created_at)}</div>
                     <div style={{ color: "#7C3AED", fontSize: 12, fontWeight: 800, marginTop: 4 }}>{h.usuarios?.funcionarios?.nome || "Sistema"}</div>
                   </div>
                   <div style={{ flex: 1, paddingLeft: 12, borderLeft: "1px solid #F1F5F9" }}>
                     <div style={{ color: "#1E293B", fontSize: 13, fontWeight: 600, lineHeight: 1.4 }}>{h.descricao}</div>
                     {h.valor_anterior && h.valor_novo && h.valor_anterior !== h.valor_novo && (
                       <div style={{ marginTop: 8, display: "flex", gap: 6, alignItems: "center" }}>
                         <span style={{ background: cfgA?.bg || "#eee", color: cfgA?.text || "#333", padding: "3px 8px", borderRadius: 6, fontSize: 10, fontWeight:700 }}>{cfgA?.label || h.valor_anterior}</span>
                         <span style={{ color: "#9CA3AF", fontSize: 12 }}>→</span>
                         <span style={{ background: cfgN?.bg || "#eee", color: cfgN?.text || "#333", padding: "3px 8px", borderRadius: 6, fontSize: 10, fontWeight:700 }}>{cfgN?.label || h.valor_novo}</span>
                       </div>
                     )}
                   </div>
                 </div>
               );
             })}
          </div>
        </div>
      )}

      {showProducaoModal && (
        <div style={{ position:"fixed", inset:0, zIndex:2000, background:"rgba(15,23,42,0.7)", display:"flex", alignItems:"center", justifyContent:"center", padding:20 }}>
          <div style={{ background:"#fff", borderRadius:20, maxWidth:700, width:"100%", overflow:"hidden", boxShadow:"0 32px 80px rgba(0,0,0,0.3)", display:"flex", flexDirection:"column", maxHeight:"90vh" }}>
            
            <div style={{ padding:"20px 24px", background:"#F5F3FF", borderBottom:"2px solid #DDD6FE" }}>
              <div style={{ fontSize:16, fontWeight:800, color:"#0F172A" }}>Configurar Produção</div>
              <div style={{ fontSize:13, color:"#6B7280", marginTop:4 }}>Ative os tipos de produção para ancorar as etapas e responsáveis</div>
            </div>
            
            <div style={{ padding:"16px 24px", display:"flex", gap:10 }}>
               <button onClick={() => setProdInternaActive(!prodInternaActive)}
                 style={{ flex:1, padding:"16px 12px", border:`2px solid ${prodInternaActive?"#7C3AED":"#E2E8F0"}`, background:prodInternaActive?"#F5F3FF":"#F8FAFC", borderRadius:12, cursor:"pointer", transition:"all 0.2s" }}>
                 <div style={{ fontSize:15, fontWeight:700, color:prodInternaActive?"#7C3AED":"#374151" }}>🏭 Produção Interna</div>
               </button>

               <button onClick={() => setProdExternaActive(!prodExternaActive)}
                 style={{ flex:1, padding:"16px 12px", border:`2px solid ${prodExternaActive?"#0EA5E9":"#E2E8F0"}`, background:prodExternaActive?"#F0F9FF":"#F8FAFC", borderRadius:12, cursor:"pointer", transition:"all 0.2s" }}>
                 <div style={{ fontSize:15, fontWeight:700, color:prodExternaActive?"#0EA5E9":"#374151" }}>🚚 Produção Externa</div>
               </button>
            </div>

            <div style={{ padding:"0 24px 16px", maxHeight:"45vh", overflowY:"auto" }}>
              {!prodInternaActive && !prodExternaActive ? (
                 <p style={{ textAlign:"center", fontSize:13, color:"#9CA3AF", padding:"20px 0" }}>👆 Selecione acima para carregar as etapas.</p>
              ) : etapasProducaoDisponiveis.length > 0 ? (
                <div style={{ display: "grid", gridTemplateColumns: prodInternaActive && prodExternaActive ? "1fr 1fr" : "1fr", gap: 16 }}>
                  
                  {prodInternaActive && (
                    <div>
                      <div style={{ fontSize:12, fontWeight:700, color:"#7C3AED", marginBottom:8, textTransform:"uppercase" }}>Etapas Internas</div>
                      {etapasProducaoDisponiveis.filter(e => e.tipo_producao === 'interna' || e.tipo_producao === 'ambas').map(et => {
                        const compId = `${et.id}_interna`; const sel = etapasProducaoSelecionadas.includes(compId);
                        return (
                          <div key={compId} style={{ background: sel ? "#F5F3FF" : "#F9FAFB", borderRadius: 8, padding: "8px 10px", border: `1px solid ${sel ? "#DDD6FE" : "#E5E7EB"}`, marginBottom:6 }}>
                            <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", marginBottom: sel ? 6 : 0 }}>
                              <input type="checkbox" checked={sel} style={{ width: 14, height: 14, accentColor: "#7C3AED" }} onChange={() => toggleIndependentStep(et.id, 'interna')} />
                              <span style={{ fontSize: 12, fontWeight: 600, color: "#374151" }}>{et.nome}</span>
                            </label>
                            {sel && (
                              <select style={{ width: "100%", padding: "4px 8px", border: "1px solid #D1D5DB", borderRadius: 6, fontSize: 11 }} value={etapasProducaoResponsaveis[compId] || ""} onChange={e => setEtapasProducaoResponsaveis(p => ({ ...p, [compId]: e.target.value }))}>
                                <option value="">— Responsável (opcional) —</option>
                                {funcionarios.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
                              </select>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {prodExternaActive && (
                    <div>
                      <div style={{ fontSize:12, fontWeight:700, color:"#0EA5E9", marginBottom:8, textTransform:"uppercase" }}>Etapas Externas (Terceiros)</div>
                      {etapasProducaoDisponiveis.filter(e => e.tipo_producao === 'externa' || e.tipo_producao === 'ambas').map(et => {
                        const compId = `${et.id}_externa`; const sel = etapasProducaoSelecionadas.includes(compId);
                        return (
                          <div key={compId} style={{ background: sel ? "#F0F9FF" : "#F9FAFB", borderRadius: 8, padding: "8px 10px", border: `1px solid ${sel ? "#BAE6FD" : "#E5E7EB"}`, marginBottom:6 }}>
                            <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", marginBottom: sel ? 6 : 0 }}>
                              <input type="checkbox" checked={sel} style={{ width: 14, height: 14, accentColor: "#0EA5E9" }} onChange={() => toggleIndependentStep(et.id, 'externa')} />
                              <span style={{ fontSize: 12, fontWeight: 600, color: "#374151" }}>{et.nome}</span>
                            </label>
                            {sel && (
                              <select style={{ width: "100%", padding: "4px 8px", border: "1px solid #D1D5DB", borderRadius: 6, fontSize: 11 }} value={etapasProducaoResponsaveis[compId] || ""} onChange={e => setEtapasProducaoResponsaveis(p => ({ ...p, [compId]: e.target.value }))}>
                                <option value="">— Responsável (opcional) —</option>
                                {funcionarios.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
                              </select>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}

                </div>
              ) : (
                <p style={{ textAlign:"center", fontSize:13, color:"#9CA3AF" }}>Nenhuma etapa cadastrada para as produções selecionadas.</p>
              )}
            </div>

            <div style={{ padding:"14px 24px", borderTop:"1px solid #E5E7EB", display:"flex", justifyContent:"flex-end", gap:10, background:"#F8FAFC" }}>
              <button onClick={() => { setShowProducaoModal(false); setProdInternaActive(false); setProdExternaActive(false); }} style={btnSecondary}>Cancelar</button>
              <button disabled={!prodInternaActive && !prodExternaActive} onClick={confirmarProducao} style={{...btnPrimary, background: (prodInternaActive || prodExternaActive) ? "#1D4ED8" : "#E2E8F0", color: (prodInternaActive || prodExternaActive) ? "#fff" : "#9CA3AF" }}>✅ Confirmar e Iniciar Produção</button>
            </div>
          </div>
        </div>
      )}

      {showConclusaoModal && (
        <div style={{ position:"fixed", inset:0, zIndex:2000, background:"rgba(15,23,42,0.7)", display:"flex", alignItems:"center", justifyContent:"center", padding:20 }}>
          <div style={{ background:"#fff", borderRadius:20, maxWidth:440, width:"100%", overflow:"hidden", boxShadow:"0 32px 80px rgba(0,0,0,0.3)" }}>
            <div style={{ padding:"20px 24px", background:"#DCFCE7", borderBottom:"2px solid #86EFAC" }}>
              <div style={{ fontSize:16, fontWeight:800, color:"#0F172A" }}>✅ Concluir OS #{osAtual.numero_os}</div>
              <div style={{ fontSize:13, color:"#6B7280", marginTop:4 }}>Informe os dados de entrega</div>
            </div>
            <div style={{ padding:"20px 24px" }}>
              <label style={{ display:"flex", alignItems:"center", gap:10, marginBottom:16, cursor:"pointer", background:"#F0FDF4", padding:"12px 14px", borderRadius:10, border:"1px solid #86EFAC" }}>
                <input type="checkbox" checked={entregue} onChange={e => setEntregue(e.target.checked)} style={{ width:18, height:18 }} />
                <span style={{ fontSize:14, fontWeight:600, color:"#166534" }}>Serviço foi entregue ao cliente</span>
              </label>
              {entregue && (<>
                <div style={{ marginBottom:14 }}>
                  <label style={{ fontSize:13, fontWeight:600, color:"#374151", display:"block", marginBottom:6 }}>Nome de quem recebeu *</label>
                  <input value={nomeRecebedor} onChange={e => setNomeRecebedor(e.target.value)} placeholder="Nome completo do recebedor"
                    style={{ width:"100%", padding:"10px 12px", border:"1.5px solid #D1D5DB", borderRadius:8, fontSize:14, boxSizing:"border-box" }} />
                </div>
                <div style={{ marginBottom:14 }}>
                  <label style={{ fontSize:13, fontWeight:600, color:"#374151", display:"block", marginBottom:6 }}>Data e hora da entrega</label>
                  <input type="datetime-local" value={dataEntregaReal} onChange={e => setDataEntregaReal(e.target.value)}
                    style={{ width:"100%", padding:"10px 12px", border:"1.5px solid #D1D5DB", borderRadius:8, fontSize:14, boxSizing:"border-box" }} />
                </div>
              </>)}
            </div>
            <div style={{ padding:"14px 24px", borderTop:"1px solid #E5E7EB", display:"flex", gap:10, justifyContent:"flex-end" }}>
              <button onClick={() => setShowConclusaoModal(false)} style={{ background:"#F3F4F6", color:"#374151", border:"1px solid #D1D5DB", padding:"10px 18px", borderRadius:8, fontSize:14, fontWeight:600, cursor:"pointer" }}>Cancelar</button>
              <button onClick={confirmarConclusao} style={{ background:"#16A34A", color:"#fff", border:"none", padding:"10px 20px", borderRadius:8, fontSize:14, fontWeight:700, cursor:"pointer" }}>✅ Confirmar Conclusão</button>
            </div>
          </div>
        </div>
      )}

      {showRetrabalhoModal && (
        <div style={{ position:"fixed", inset:0, zIndex:2000, background:"rgba(15,23,42,0.8)", display:"flex", alignItems:"center", justifyContent:"center", padding:20 }}>
          <div style={{ background:"#fff", borderRadius:20, maxWidth:580, width:"100%", overflow:"hidden", boxShadow:"0 32px 80px rgba(0,0,0,0.5)" }}>
            <div style={{ padding:"20px 24px", background:"#FFF1F2", borderBottom:"2px solid #FDA4AF" }}>
              <div style={{ fontSize:16, fontWeight:800, color:"#0F172A" }}>🔄 Reabrir para Retrabalho — OS #{osAtual.numero_os}</div>
              <div style={{ fontSize:13, color:"#6B7280", marginTop:4 }}>Informe os motivos e adicione custos extras se houver.</div>
            </div>
            
            <div style={{ padding:"20px 24px", maxHeight: "60vh", overflowY: "auto" }}>
              <div style={{ marginBottom:20 }}>
                <label style={{ fontSize:13, fontWeight:600, color:"#374151", display:"block", marginBottom:6 }}>Motivo do retrabalho *</label>
                <textarea value={motivoRetrabalho} onChange={e => setMotivoRetrabalho(e.target.value)}
                  placeholder="Descreva o que precisa ser refeito e por que..."
                  style={{ width:"100%", padding:"10px 12px", border:"1.5px solid #FDA4AF", borderRadius:8, fontSize:14, boxSizing:"border-box", minHeight:80, resize:"vertical" }} />
              </div>
              
              <h4 style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 700, color: "#6B7280", textTransform: "uppercase" }}>Custos do Retrabalho (Opcional)</h4>
              
              {itensRetrabalho.map((item, i) => (
                <div key={i} style={{ background: "#F9FAFB", borderRadius: 8, padding: 10, marginBottom: 8, border: "1px solid #E5E7EB" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "2fr 80px 100px auto", gap: 6, alignItems: "center" }}>
                    <input
                      style={{ ...inputStyle, fontSize: 12 }} value={item.descricao}
                      onChange={e => updateRetrabalhoItem(i, "descricao", e.target.value)} placeholder="Insumo/Material"
                    />
                    <input
                      type="number" style={{ ...inputStyle, fontSize: 12 }} value={item.quantidade}
                      onChange={e => updateRetrabalhoItem(i, "quantidade", e.target.value)} placeholder="Qtd" min="0.001" step="0.001"
                    />
                    <input
                      type="number" style={{ ...inputStyle, fontSize: 12 }} value={item.valor_unitario}
                      onChange={e => updateRetrabalhoItem(i, "valor_unitario", e.target.value)} placeholder="R$ Unit." min="0" step="0.01"
                    />
                    <button type="button" onClick={() => removeRetrabalhoItem(i)} style={{ ...btnDanger, padding: "6px 8px" }}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}

              <button type="button" onClick={addRetrabalhoItem} style={{ ...btnSecondary, fontSize: 12, marginBottom: 14, padding: "6px 12px" }}>
                <Plus size={13} /> Adicionar Insumo Extra
              </button>

              <div style={{ padding: "12px", background: "#F8FAFC", borderRadius: 8, border: "1px dashed #CBD5E1", marginBottom: 16 }}>
                <span style={{ fontSize:13, fontWeight:600, color:"#475569" }}>Total Adicionado: </span>
                <span style={{ fontSize:14, fontWeight:800, color:"#0F172A" }}>
                  {fmt(itensRetrabalho.reduce((s, it) => s + (parseFloat(it.quantidade)||0)*(parseFloat(it.valor_unitario)||0), 0))}
                </span>
              </div>

              <label style={{ display:"flex", alignItems:"center", gap:10, cursor:"pointer", background:"#FFF1F2", padding:"12px 14px", borderRadius:10, border:"1px solid #FDA4AF" }}>
                <input type="checkbox" checked={cobrarRetrabalho} onChange={e => setCobrarRetrabalho(e.target.checked)} style={{ width:18, height:18 }} />
                <span style={{ fontSize:14, fontWeight:600, color:"#BE123C" }}>Cobrar custos deste retrabalho do cliente</span>
              </label>
              {cobrarRetrabalho && <p style={{ fontSize:11, color:"#991B1B", margin:"6px 0 0 32px" }}>O valor dos itens acima será somado ao Valor Total da OS.</p>}
              {!cobrarRetrabalho && itensRetrabalho.length > 0 && <p style={{ fontSize:11, color:"#991B1B", margin:"6px 0 0 32px" }}>A empresa absorverá o prejuízo financeiro deste retrabalho.</p>}
            </div>

            <div style={{ padding:"14px 24px", borderTop:"1px solid #E5E7EB", display:"flex", gap:10, justifyContent:"flex-end" }}>
              <button onClick={() => setShowRetrabalhoModal(false)} style={{ background:"#F3F4F6", color:"#374151", border:"1px solid #D1D5DB", padding:"10px 18px", borderRadius:8, fontSize:14, fontWeight:600, cursor:"pointer" }}>Cancelar</button>
              <button onClick={confirmarRetrabalho} style={{ background:"#E11D48", color:"#fff", border:"none", padding:"10px 20px", borderRadius:8, fontSize:14, fontWeight:700, cursor:"pointer" }}>🔄 Reabrir e Salvar</button>
            </div>
          </div>
        </div>
      )}

      {showInstaladorModal && (
        <div style={{ position: "fixed", inset: 0, zIndex: 2000, background: "rgba(15,23,42,0.65)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ background: "#fff", borderRadius: 20, width: "100%", maxWidth: 420, boxShadow: "0 32px 80px rgba(0,0,0,0.3)", overflow: "hidden" }}>
            <div style={{ padding: "20px 24px", background: "#FFF7ED", borderBottom: "2px solid #FB923C" }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: "#0F172A" }}>🔧 Responsável pela Instalação</div>
              <div style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>OS #{osAtual.numero_os} — {osAtual.titulo}</div>
            </div>
            <div style={{ padding: "20px 24px" }}>
              <p style={{ margin: "0 0 14px", fontSize: 14, color: "#374151" }}>
                Selecione o funcionário responsável por executar a instalação:
              </p>
              <select
                value={instaladorId}
                onChange={e => setInstaladorId(e.target.value)}
                style={{ ...inputStyle, width: "100%", marginBottom: 16 }}
              >
                <option value="">Selecione o responsável...</option>
                {funcionarios.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
              </select>

              <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 }}>
                Horário previsto para instalação
              </label>
              <input
                type="datetime-local"
                value={horarioInstalacao}
                onChange={e => setHorarioInstalacao(e.target.value)}
                style={{ ...inputStyle, width: "100%", marginBottom: 20, boxSizing: "border-box" }}
              />
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                <button
                  onClick={() => { setShowInstaladorModal(false); setInstaladorId(""); setHorarioInstalacao(""); }}
                  style={{ ...btnSecondary }}
                >
                  Cancelar
                </button>
                <button
                  onClick={confirmarInstalador}
                  style={{ ...btnPrimary, background: "#F97316" }}
                >
                  ✅ Confirmar Instalação
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── LISTAGEM DE OS (COM BOTÃO PARA VER ETAPAS RÁPIDO) ──────────────
export function OrdensServico() {
  const { usuario } = useAuth();
  const [ordens, setOrdens] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filtros, setFiltros] = useState({ status: "", prioridade: "", busca: "" });
  const [showModal, setShowModal] = useState(false);
  const [selectedOS, setSelectedOS] = useState(null);
  const [editOS, setEditOS] = useState(null);
  
  const [viewEtapasOS, setViewEtapasOS] = useState(null);
  const [viewEtapasLoading, setViewEtapasLoading] = useState(false);
  const [viewEtapasLista, setViewEtapasLista] = useState([]);

  useEffect(() => { loadOrdens(); }, []);

  const loadOrdens = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("ordens_servico")
      .select("*, clientes(nome), tipos_os(codigo, nome), usuarios!usuario_lancamento_id(funcionarios(nome)), resp_instalacao:responsavel_instalacao_id(nome), horario_instalacao")
      .order("created_at", { ascending: false });
    setOrdens(data || []);
    setLoading(false);
  };

  const handleOpenRoteiro = async (os, e) => {
    e.stopPropagation();
    setViewEtapasOS(os);
    setViewEtapasLoading(true);
    const { data } = await supabase.from("os_etapas").select("*, funcionarios(nome)").eq("os_id", os.id).order("ordem");
    setViewEtapasLista(data || []);
    setViewEtapasLoading(false);
  };

  const filtradas = ordens.filter(os => {
    if (filtros.status    && os.status    !== filtros.status)    return false;
    if (filtros.prioridade && os.prioridade !== filtros.prioridade) return false;
    if (filtros.busca) {
      const q = filtros.busca.toLowerCase();
      if (!os.titulo?.toLowerCase().includes(q) &&
          !String(os.numero_os).includes(q) &&
          !(os.clientes?.nome || "").toLowerCase().includes(q) &&
          !(os.numero_os_externo || "").toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const updateStatus = async (osItem, novoStatus) => {
    if (novoStatus === osItem.status) return;
    const { error } = await supabase.from("ordens_servico")
      .update({ status: novoStatus, ...(novoStatus === "concluida" ? { data_conclusao: new Date().toISOString() } : {}) })
      .eq("id", osItem.id);
    if (!error) {
      const anterior = STATUS_CONFIG[osItem.status]?.label || osItem.status;
      const novo     = STATUS_CONFIG[novoStatus]?.label    || novoStatus;
      await supabase.from("os_historico").insert({
        os_id: osItem.id, usuario_id: usuario?.id || null,
        tipo_evento: "status_alterado",
        descricao: `Status alterado: ${anterior} → ${novo}`,
        valor_anterior: osItem.status, valor_novo: novoStatus,
      });
      toast.success(`Status → "${novo}"`);
      loadOrdens();
    } else {
      toast.error("Erro: " + error.message);
    }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: "#111827" }}>Ordens de Serviço</h1>
        <button onClick={() => setShowModal(true)} style={btnPrimary}><Plus size={16} /> Nova O.S.</button>
      </div>

      <div style={{ background: "#fff", borderRadius: 12, padding: 16, marginBottom: 20, border: "1px solid #E5E7EB", display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ position: "relative", flex: "1 1 200px" }}>
          <Search size={14} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#9CA3AF" }} />
          <input
            style={{ ...inputStyle, paddingLeft: 32 }}
            placeholder="Buscar por nº, cliente, título, OP externa..."
            value={filtros.busca}
            onChange={e => setFiltros(f => ({ ...f, busca: e.target.value }))}
          />
        </div>
        <select style={{ ...inputStyle, width: 170 }} value={filtros.status} onChange={e => setFiltros(f => ({ ...f, status: e.target.value }))}>
          <option value="">Todos os status</option>
          {Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <select style={{ ...inputStyle, width: 150 }} value={filtros.prioridade} onChange={e => setFiltros(f => ({ ...f, prioridade: e.target.value }))}>
          <option value="">Todas prioridades</option>
          {Object.entries(PRIORIDADE_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <span style={{ fontSize: 13, color: "#6B7280" }}>{filtradas.length} registros</span>
      </div>

      <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E5E7EB", overflow: "hidden" }}>
        <div
          ref={el => {
            if (!el) return;
            const ds = { down: false, moved: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 };
            el._ds = ds;

            el.onmousedown = e => {
              if (e.target.closest("button") || e.target.closest("select")) return;
              ds.down = true; ds.moved = false; ds.startX = e.clientX; ds.startY = e.clientY;
              ds.scrollLeft = el.scrollLeft; ds.scrollTop = el.scrollTop; el.style.cursor = "grabbing";
            };
            el.onmouseleave = () => { ds.down = false; el.style.cursor = "default"; };
            el.onmouseup    = () => { ds.down = false; el.style.cursor = "default"; };
            el.onmousemove  = e => {
              if (!ds.down) return;
              const dx = Math.abs(e.clientX - ds.startX); const dy = Math.abs(e.clientY - ds.startY);
              if (dx > 4 || dy > 4) { ds.moved = true; el.style.cursor = "grabbing"; el.scrollLeft = ds.scrollLeft - (e.clientX - ds.startX); el.scrollTop  = ds.scrollTop  - (e.clientY - ds.startY); }
            };
          }}
          data-scroll-container="true" style={{ overflowX: "auto", overflowY: "auto", maxHeight: "65vh", cursor: "default", touchAction: "pan-x pan-y", userSelect: "none", WebkitUserSelect: "none" }}
        >
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ background: "#F9FAFB", borderBottom: "1px solid #E5E7EB" }}>
                {["Nº","Data","Cliente","Título","Tipo","Status","Prioridade","Entrega","Valor","Lançado por","Ações"].map(h => (
                  <th key={h} style={{ padding: "11px 13px", textAlign: "left", fontWeight: 600, color: "#6B7280", whiteSpace: "nowrap", fontSize: 12 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading
                ? <tr><td colSpan={11} style={{ textAlign: "center", padding: 40, color: "#9CA3AF" }}>Carregando...</td></tr>
                : filtradas.length === 0
                ? <tr><td colSpan={11} style={{ textAlign: "center", padding: 40, color: "#9CA3AF" }}>Nenhuma OS encontrada</td></tr>
                : filtradas.map((os, i) => (
                  <tr
                    key={os.id}
                    onClick={e => {
                      const container = e.currentTarget.closest("[data-scroll-container]");
                      if (container?._ds?.moved) return;
                      setSelectedOS(os);
                    }} 
                    style={{ borderTop: "1px solid #F3F4F6", background: isAtrasada(os) ? "#FFF7F7" : i % 2 === 0 ? "#fff" : "#FAFAFA", cursor: "pointer", transition: "background 0.1s" }}
                    onMouseEnter={e => { if (!e.currentTarget.closest("[data-scroll-container]")?._ds?.moved) e.currentTarget.style.background = "#F5F3FF"; }}
                    onMouseLeave={e => e.currentTarget.style.background = isAtrasada(os) ? "#FFF7F7" : i % 2 === 0 ? "#fff" : "#FAFAFA"}
                  >
                    <td style={{ padding: "11px 13px", fontWeight: 700, color: "#7C3AED" }}>
                      #{os.numero_os}
                      {os.numero_os_externo && <div style={{ fontSize: 10, color: "#9CA3AF", marginTop: 1 }}>↳ {os.numero_os_externo}</div>}
                    </td>
                    <td style={{ padding: "11px 13px", color: "#6B7280", whiteSpace: "nowrap" }}>{fmtDate(os.data_lancamento)}</td>
                    <td style={{ padding: "11px 13px" }}>
                      {os.clientes?.nome || "—"}
                      {os.cidade && <div style={{ fontSize: 11, color: "#9CA3AF" }}>{os.cidade}</div>}
                    </td>
                    <td style={{ padding: "11px 13px", maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{os.titulo}</td>
                    <td style={{ padding: "11px 13px" }}>
                      {os.tipos_os && <span style={{ background: "#F5F3FF", color: "#7C3AED", padding: "2px 7px", borderRadius: 6, fontSize: 11, fontWeight: 600 }}>{os.tipos_os.codigo}</span>}
                    </td>
                    <td style={{ padding: "11px 13px" }}><StatusBadge status={os.status} /></td>
                    <td style={{ padding: "11px 13px" }}><PrioridadeBadge prioridade={os.prioridade} /></td>
                    <td style={{ padding: "11px 13px", color: isAtrasada(os) ? "#DC2626" : "#374151", fontWeight: isAtrasada(os) ? 700 : 400, whiteSpace: "nowrap" }}>
                      {fmtDate(os.data_entrega_prevista)}
                      {isAtrasada(os) && <div style={{ fontSize: 10, color: "#DC2626" }}>⚠ ATRASADA</div>}
                      {isHoje(os) && !isAtrasada(os) && <div style={{ fontSize: 10, color: "#D97706" }}>📅 HOJE</div>}
                    </td>
                    <td style={{ padding: "11px 13px", fontWeight: 600, whiteSpace: "nowrap" }}>{fmt(os.valor_total)}</td>
                    <td style={{ padding: "11px 13px", color: "#6B7280", whiteSpace: "nowrap" }}>{os.usuarios?.funcionarios?.nome || "—"}</td>
                    
                    <td style={{ padding: "11px 13px", whiteSpace: "nowrap" }} onClick={e => e.stopPropagation()}>
                      <div style={{ display: "flex", gap: 5 }}>
                        <button title="Visualizar" onClick={(e)=>{e.stopPropagation(); setSelectedOS(os);}} style={{ background: "#F5F3FF", color: "#7C3AED", border: "1px solid #DDD6FE", padding: "5px 8px", borderRadius: 7, cursor: "pointer", display: "inline-flex" }}><Eye size={12} /></button>
                        <button title="Ver Roteiro de Produção" onClick={(e) => handleOpenRoteiro(os, e)} style={{ background: "#EFF6FF", color: "#1D4ED8", border: "1px solid #BFDBFE", padding: "5px 8px", borderRadius: 7, cursor: "pointer", display: "inline-flex" }}><Layers size={12}/></button>
                        <button title="Editar" onClick={(e)=>{e.stopPropagation(); setEditOS(os);}} style={{ background: "#F0FDF4", color: "#16A34A", border: "1px solid #86EFAC", padding: "5px 8px", borderRadius: 7, cursor: "pointer", display: "inline-flex" }}><Edit2 size={12} /></button>
                        <select value={os.status} onChange={(e)=>{e.stopPropagation(); updateStatus(os, e.target.value);}} style={{ fontSize: 11, padding: "4px 5px", border: "1px solid #D1D5DB", borderRadius: 6, cursor: "pointer", background: "#fff", maxWidth: 120 }}>
                          {Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                        </select>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && <Modal title="Nova O.S." onClose={() => setShowModal(false)} size="xl"><NovaOS onSaved={() => { setShowModal(false); loadOrdens(); }} /></Modal>}
      {selectedOS && <Modal title={`O.S. #${selectedOS.numero_os} — ${selectedOS.titulo}`} onClose={() => setSelectedOS(null)} size="lg"><OSDetalhe os={selectedOS} onClose={() => { setSelectedOS(null); loadOrdens(); }} /></Modal>}
      {editOS && <Modal title={`Editar O.S. #${editOS.numero_os} — ${editOS.titulo}`} onClose={() => setEditOS(null)} size="xl"><EditarOS os={editOS} onSaved={() => { setEditOS(null); loadOrdens(); }} onClose={() => setEditOS(null)} /></Modal>}
      
      {/* MODAL RAPIDO PARA VER AS ETAPAS DA LISTA */}
      {viewEtapasOS && (
         <Modal title={`Roteiro de Produção — OS #${viewEtapasOS.numero_os}`} onClose={() => setViewEtapasOS(null)} size="md">
            {viewEtapasLoading ? (
               <p style={{textAlign:"center", color:"#999", padding:20}}>Carregando etapas...</p>
            ) : viewEtapasLista.length === 0 ? (
               <div style={{textAlign:"center", padding:30, color:"#999"}}>
                  <Layers size={30} style={{opacity:0.3, marginBottom:10}} />
                  <p style={{margin:0}}>Nenhuma etapa foi ancorada a esta OS.</p>
               </div>
            ) : (
               <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight:"60vh", overflowY:"auto" }}>
                 {viewEtapasLista.map((et, i) => (
                   <div key={et.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", borderRadius: 8, background: et.concluida ? "#F0FDF4" : "#F9FAFB", border: `1px solid ${et.concluida ? "#86EFAC" : "#E2E8F0"}` }}>
                     <div style={{ display:"flex", alignItems:"center", gap:12 }}>
                       {et.concluida ? <CheckSquare size={16} color="#16A34A" /> : <Square size={16} color="#9CA3AF" />}
                       <span style={{ fontSize:14, fontWeight: et.concluida ? 500 : 600, textDecoration: et.concluida ? "line-through" : "none", color: et.concluida ? "#9CA3AF" : "#1E293B" }}>
                         {i + 1}. {et.nome_etapa}
                       </span>
                     </div>
                     {et.funcionarios?.nome ? (
                       <span style={{ fontSize:11, color:"#7C3AED", background: "#F5F3FF", padding: "3px 10px", borderRadius: 6, fontWeight:700 }}>👤 Resp: {et.funcionarios.nome}</span>
                     ) : (
                       <span style={{ fontSize:11, color:"#9CA3AF", fontStyle: "italic" }}>Sem responsável</span>
                     )}
                   </div>
                 ))}
               </div>
            )}
         </Modal>
       )}
    </div>
  );
}
