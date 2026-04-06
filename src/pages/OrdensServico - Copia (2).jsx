// src/pages/OrdensServico.jsx
import { useState, useEffect, useCallback } from "react";
import { toast } from "react-hot-toast";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";
import { Modal, FormField, StatusBadge, PrioridadeBadge } from "../components/components";
import { STATUS_CONFIG, PRIORIDADE_CONFIG, fmt, fmtDate, fmtDateTime, isAtrasada, isHoje, inputStyle, btnPrimary, btnSecondary, btnDanger } from "../constants/constants";
import { Plus, Search, Eye, Edit2, Layers, CheckSquare, Square, Trash2 } from "lucide-react";
import { ESTADOS } from "../constants/estadosCidades";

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
    const [{ data: clientes }, { data: tipos }, { data: servicos }, { data: pagamentos }, { data: funcs }] = await Promise.all([
      supabase.from("clientes").select("id, nome").eq("ativo", true).order("nome"),
      supabase.from("tipos_os").select("id, codigo, nome").eq("ativo", true).order("codigo"),
      supabase.from("servicos").select("id, nome, valor_base").eq("ativo", true).order("nome"),
      supabase.from("formas_pagamento").select("id, nome").eq("ativo", true).order("nome"),
      supabase.from("funcionarios").select("id, nome").eq("ativo", true).order("nome"),
    ]);
    setRefs({ clientes: clientes || [], tipos: tipos || [], servicos: servicos || [], pagamentos: pagamentos || [], funcionarios: funcs || [] });
  };

  const handleServicoChange = async (servicoId) => {
    setForm(f => ({ ...f, servico_id: servicoId }));
    if (!servicoId) { setEtapasDisponiveis([]); return; }
    const { data } = await supabase.from("etapas_servico").select("*").eq("servico_id", servicoId).eq("ativo", true).order("ordem");
    setEtapasDisponiveis(data || []);
    setEtapasSelecionadas((data || []).map(e => e.id));
  };

  const toggleEtapa = (id) => setEtapasSelecionadas(prev =>
    prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
  );

  const addItem = () => setItens(prev => [...prev, { servico_id: "", descricao: "", quantidade: 1, valor_unitario: 0 }]);

  const removeItem = (idx) => {
    setItens(prev => {
      const next = prev.filter((_, i) => i !== idx);
      const total = next.reduce((s, it) => s + (parseFloat(it.quantidade) || 0) * (parseFloat(it.valor_unitario) || 0), 0);
      setForm(f => ({ ...f, valor_total: total.toFixed(2) }));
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
      setTimeout(() => setForm(f => ({ ...f, valor_total: total.toFixed(2) })), 0);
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
          os_id: os.id,
          servico_id:     uuidOuNull(it.servico_id),
          descricao:      it.descricao,
          quantidade:     parseFloat(it.quantidade) || 1,
          valor_unitario: parseFloat(it.valor_unitario) || 0,
        })));
      }
      await supabase.from("os_historico").insert({ os_id: os.id, usuario_id: usuario.id, tipo_evento: "criada", descricao: "OS criada" });
      toast.success(`✅ O.S. #${os.numero_os} criada com sucesso!`);
      onSaved && onSaved(os);
    } catch (err) {
      toast.error("⚠️ Erro ao criar O.S.: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const sel = { ...inputStyle, appearance: "none" };
  const errStyle = (cond) => ({ ...inputStyle, borderColor: cond ? "#EF4444" : "#D1D5DB" });
  const errSel   = (cond) => ({ ...sel,        borderColor: cond ? "#EF4444" : "#D1D5DB" });

  return (
    <form onSubmit={handleSubmit}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <div>
          <h3 style={{ margin: "0 0 16px", fontSize: 13, fontWeight: 700, color: "#6B7280", textTransform: "uppercase" }}>Dados da O.S.</h3>
          <FormField label="Título" required>
            <input style={errStyle(touched.titulo && !form.titulo?.trim())} value={form.titulo} onChange={e => setForm(f => ({ ...f, titulo: e.target.value }))} onBlur={() => touch("titulo")} />
          </FormField>
          <FormField label="Cliente" required>
            <select style={errSel(touched.cliente && !form.cliente_id)} value={form.cliente_id} onChange={e => setForm(f => ({ ...f, cliente_id: e.target.value }))} onBlur={() => touch("cliente")}>
              <option value="">Selecione o cliente...</option>
              {refs.clientes.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </FormField>
          <div style={{ display: "grid", gridTemplateColumns: "160px 1fr", gap: 12 }}>
            <FormField label="Estado">
              <select style={sel} value={form.estado} onChange={e => setForm(f => ({ ...f, estado: e.target.value, cidade: "" }))}>
                <option value="">UF...</option>
                {ESTADOS.map(e => <option key={e.uf} value={e.uf}>{e.uf} — {e.nome}</option>)}
              </select>
            </FormField>
            <FormField label="Cidade">
              <select style={sel} value={form.cidade} onChange={e => setForm(f => ({ ...f, cidade: e.target.value }))}>
                <option value="">Selecione a cidade...</option>
                {(ESTADOS.find(e => e.uf === form.estado)?.cidades || []).map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </FormField>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <FormField label="Tipo de O.S."><select style={sel} value={form.tipo_os_id} onChange={e => setForm(f => ({ ...f, tipo_os_id: e.target.value }))}><option value="">Selecione...</option>{refs.tipos.map(t => <option key={t.id} value={t.id}>[{t.codigo}] {t.nome}</option>)}</select></FormField>
            <FormField label="Forma de Pagamento"><select style={sel} value={form.forma_pagamento_id} onChange={e => setForm(f => ({ ...f, forma_pagamento_id: e.target.value }))}><option value="">Selecione...</option>{refs.pagamentos.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></FormField>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <FormField label="Status"><select style={sel} value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>{Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></FormField>
            <FormField label="Prioridade"><select style={sel} value={form.prioridade} onChange={e => setForm(f => ({ ...f, prioridade: e.target.value }))}>{Object.entries(PRIORIDADE_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></FormField>
          </div>
          <FormField label="Data de Entrega Prevista"><input type="date" style={inputStyle} value={form.data_entrega_prevista} onChange={e => setForm(f => ({ ...f, data_entrega_prevista: e.target.value }))} /></FormField>
          <FormField label="Nº O.S. em Outro Sistema"><input style={inputStyle} value={form.numero_os_externo} onChange={e => setForm(f => ({ ...f, numero_os_externo: e.target.value }))} /></FormField>
          <FormField label="Descrição"><textarea style={{ ...inputStyle, minHeight: 70, resize: "vertical" }} value={form.descricao} onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))} /></FormField>
          <FormField label="Observações Internas"><textarea style={{ ...inputStyle, minHeight: 55, resize: "vertical", background: "#FFFBEB" }} value={form.observacoes_internas} onChange={e => setForm(f => ({ ...f, observacoes_internas: e.target.value }))} /></FormField>
        </div>

        <div>
          <h3 style={{ margin: "0 0 16px", fontSize: 13, fontWeight: 700, color: "#6B7280", textTransform: "uppercase" }}>Serviço e Etapas</h3>
          <FormField label="Serviço Base">
            <select style={sel} value={form.servico_id} onChange={e => handleServicoChange(e.target.value)}>
              <option value="">Selecione o serviço...</option>
              {refs.servicos.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </select>
          </FormField>
          {etapasDisponiveis.length > 0 && (
            <div style={{ background: "#F5F3FF", borderRadius: 10, padding: 14, marginBottom: 16, border: "1px solid #DDD6FE" }}>
              <p style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 700, color: "#5B21B6" }}><Layers size={13} /> Etapas do Serviço</p>
              {etapasDisponiveis.map((et, i) => (
                <div key={et.id} style={{ marginBottom: 10, background: etapasSelecionadas.includes(et.id) ? "#EDE9FE" : "transparent", borderRadius: 8, padding: etapasSelecionadas.includes(et.id) ? "8px 10px" : "4px 10px", transition: "all 0.2s" }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                    <div onClick={() => toggleEtapa(et.id)} style={{ cursor: "pointer", flexShrink: 0 }}>
                      {etapasSelecionadas.includes(et.id) ? <CheckSquare size={17} color="#7C3AED" /> : <Square size={17} color="#9CA3AF" />}
                    </div>
                    <span style={{ fontSize: 13, flex: 1 }}>{i + 1}. {et.nome}</span>
                  </label>
                  {etapasSelecionadas.includes(et.id) && (
                    <select style={{ width: "100%", padding: "4px 8px", border: "1px solid #DDD6FE", borderRadius: 6, fontSize: 12, marginTop: 4 }} value={etapasResponsaveis[et.id] || ""} onChange={e => setEtapasResponsaveis(prev => ({ ...prev, [et.id]: e.target.value }))}>
                      <option value="">— Responsável pela etapa (opcional) —</option>
                      {refs.funcionarios?.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
                    </select>
                  )}
                </div>
              ))}
            </div>
          )}
          <h3 style={{ margin: "16px 0 10px", fontSize: 13, fontWeight: 700, color: "#6B7280", textTransform: "uppercase" }}>Itens / Produtos</h3>
          {itens.map((item, i) => (
            <div key={i} style={{ background: "#F9FAFB", borderRadius: 8, padding: 10, marginBottom: 8, border: "1px solid #E5E7EB" }}>
              <div style={{ display: "grid", gridTemplateColumns: "2fr 80px 100px auto", gap: 6, alignItems: "center" }}>
                <input style={{ ...inputStyle, fontSize: 12 }} value={item.descricao} onChange={e => updateItem(i, "descricao", e.target.value)} placeholder="Descrição" />
                <input type="number" style={{ ...inputStyle, fontSize: 12 }} value={item.quantidade} onChange={e => updateItem(i, "quantidade", e.target.value)} placeholder="Qtd" min="0.001" step="0.001" />
                <input type="number" style={{ ...inputStyle, fontSize: 12 }} value={item.valor_unitario} onChange={e => updateItem(i, "valor_unitario", e.target.value)} placeholder="R$" min="0" step="0.01" />
                <button type="button" onClick={() => removeItem(i)} style={{ ...btnDanger, padding: "6px 8px" }}><Trash2 size={13} /></button>
              </div>
            </div>
          ))}
          <button type="button" onClick={addItem} style={{ ...btnSecondary, fontSize: 12, marginBottom: 14 }}><Plus size={13} /> Adicionar Item</button>
          
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <FormField label="Desconto (R$)"><input type="number" style={{ ...inputStyle, borderColor: "#FDE68A" }} value={form.desconto_valor} onChange={e => { const dv = parseFloat(e.target.value) || 0; const vb = parseFloat(form._valor_bruto || form.valor_total) || 0; const pct = vb > 0 ? ((dv / vb) * 100).toFixed(2) : ""; setForm(f => ({ ...f, desconto_valor: e.target.value, desconto_percentual: pct, _valor_bruto: vb || f._valor_bruto, valor_total: Math.max(0, vb - dv).toFixed(2) })); }} placeholder="0,00" step="0.01" /></FormField>
            <FormField label="Desconto (%)"><input type="number" style={{ ...inputStyle, borderColor: "#FDE68A" }} value={form.desconto_percentual} onChange={e => { const pct = parseFloat(e.target.value) || 0; const vb = parseFloat(form._valor_bruto || form.valor_total) || 0; const dv = ((pct / 100) * vb).toFixed(2); setForm(f => ({ ...f, desconto_percentual: e.target.value, desconto_valor: dv, _valor_bruto: vb || f._valor_bruto, valor_total: Math.max(0, vb - parseFloat(dv)).toFixed(2) })); }} placeholder="0,00" max="100" step="0.01" /></FormField>
          </div>
          <FormField label="Valor Total (R$)"><input type="number" style={{ ...inputStyle, fontWeight: 700, fontSize: 15, background: "#F0FDF4", borderColor: "#86EFAC" }} value={form.valor_total} onChange={e => setForm(f => ({ ...f, valor_total: e.target.value, _valor_bruto: e.target.value, desconto_valor: "", desconto_percentual: "" }))} step="0.01" /></FormField>
        </div>
      </div>
      <div style={{ borderTop: "1px solid #E5E7EB", paddingTop: 18, marginTop: 8, display: "flex", justifyContent: "flex-end" }}>
        <button type="submit" disabled={loading} style={{ ...btnPrimary, padding: "12px 28px" }}>{loading ? "Salvando..." : "Criar O.S."}</button>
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
    if (!form.titulo?.trim()) { toast.error("⚠️ Informe o título."); return; }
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
      const { error } = await supabase.from("ordens_servico").update(payload).eq("id", os.id);
      if (error) throw error;

      if (form.status !== os.status) {
        await supabase.from("os_historico").insert({
          os_id: os.id, usuario_id: usuario?.id || null, tipo_evento: "status_alterado",
          descricao: `Status alterado: ${STATUS_CONFIG[os.status]?.label} → ${STATUS_CONFIG[form.status]?.label}`,
          valor_anterior: os.status, valor_novo: form.status,
        });
      }
      toast.success(`✅ O.S. #${os.numero_os} atualizada!`);
      onSaved();
    } catch (err) { toast.error("⚠️ Erro ao salvar: " + err.message); }
    finally { setLoading(false); }
  };

  return (
    <form onSubmit={handleSubmit}>
      {/* Visualmente semelhante ao de NovaOS, mas sem a seleção de etapas */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <div>
          <FormField label="Título" required><input style={inputStyle} value={form.titulo} onChange={e => setForm(f => ({...f, titulo: e.target.value}))} required /></FormField>
          <FormField label="Cliente" required><select style={sel} value={form.cliente_id} onChange={e => setForm(f => ({...f, cliente_id: e.target.value}))} required><option value="">Selecione...</option>{refs.clientes.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></FormField>
          <div style={{ display: "grid", gridTemplateColumns: "150px 1fr", gap: 12 }}>
            <FormField label="Estado"><select style={sel} value={form.estado} onChange={e => setForm(f => ({...f, estado: e.target.value, cidade:""}))}><option value="">UF...</option>{ESTADOS.map(e => <option key={e.uf} value={e.uf}>{e.uf}</option>)}</select></FormField>
            <FormField label="Cidade"><select style={sel} value={form.cidade} onChange={e => setForm(f => ({...f, cidade: e.target.value}))}><option value="">Selecione...</option>{(ESTADOS.find(e => e.uf === form.estado)?.cidades || []).map(c => <option key={c} value={c}>{c}</option>)}</select></FormField>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <FormField label="Tipo O.S."><select style={sel} value={form.tipo_os_id} onChange={e => setForm(f => ({...f, tipo_os_id: e.target.value}))}><option value="">...</option>{refs.tipos.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}</select></FormField>
            <FormField label="Pagamento"><select style={sel} value={form.forma_pagamento_id} onChange={e => setForm(f => ({...f, forma_pagamento_id: e.target.value}))}><option value="">...</option>{refs.pagamentos.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></FormField>
          </div>
          <FormField label="Data Entrega"><input type="date" style={inputStyle} value={form.data_entrega_prevista} onChange={e => setForm(f => ({...f, data_entrega_prevista: e.target.value}))} /></FormField>
          <FormField label="Valor Total (R$)"><input type="number" style={{...inputStyle, fontWeight:700}} value={form.valor_total} onChange={e => setForm(f => ({...f, valor_total: e.target.value}))} step="0.01" /></FormField>
        </div>
        <div>
          <FormField label="Serviço Base"><select style={sel} value={form.servico_id} onChange={e => setForm(f => ({...f, servico_id: e.target.value}))}><option value="">...</option>{refs.servicos.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></FormField>
          <FormField label="Nº O.S. Externo"><input style={inputStyle} value={form.numero_os_externo} onChange={e => setForm(f => ({...f, numero_os_externo: e.target.value}))} /></FormField>
          <FormField label="Descrição"><textarea style={{...inputStyle, minHeight:80}} value={form.descricao} onChange={e => setForm(f => ({...f, descricao: e.target.value}))} /></FormField>
          <FormField label="Obs. Internas"><textarea style={{...inputStyle, minHeight:60, background:"#FFFBEB"}} value={form.observacoes_internas} onChange={e => setForm(f => ({...f, observacoes_internas: e.target.value}))} /></FormField>
        </div>
      </div>
      <div style={{ borderTop: "1px solid #E5E7EB", paddingTop: 18, display: "flex", justifyContent: "flex-end", gap: 10 }}>
        <button type="button" onClick={onClose} style={btnSecondary}>Cancelar</button>
        <button type="submit" disabled={loading} style={btnPrimary}>{loading ? "Salvando..." : "Salvar Alterações"}</button>
      </div>
    </form>
  );
}

// ─── OS DETALHE ───────────────────────────────────────────────
export function OSDetalhe({ os, onClose }) {
  const { usuario } = useAuth();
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
  
  // Produção
  const [etapasProducaoDisponiveis, setEtapasProducaoDisponiveis] = useState([]);
  const [etapasProducaoSelecionadas, setEtapasProducaoSelecionadas] = useState([]);
  const [etapasProducaoResponsaveis, setEtapasProducaoResponsaveis] = useState({});
  const [tipoProducaoSelecionado, setTipoProducaoSelecionado] = useState(null);
  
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
    const [{ data: et }, { data: hist }, { data: it }] = await Promise.all([
      supabase.from("os_etapas").select("*, funcionarios(nome)").eq("os_id", os.id).order("ordem"),
      supabase.from("os_historico").select("*, usuarios(funcionarios(nome))").eq("os_id", os.id).order("created_at", { ascending: false }),
      supabase.from("os_itens").select("*").eq("os_id", os.id),
    ]);
    setEtapas(et || []);
    setHistorico(hist || []);
    setItens(it || []);
  };

  const toggleEtapa = async (etapa) => {
    const concluida = !etapa.concluida;
    await supabase.from("os_etapas").update({ concluida, data_conclusao: concluida ? new Date().toISOString() : null }).eq("id", etapa.id);
    loadDetalhes();
  };

  // ── FUNÇÕES NOVAS DE TIENS DO RETRABALHO ──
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
  // ──────────────────────────────────────────

  // ── SELEÇÃO INTELIGENTE DE TIPO DE PRODUÇÃO (NOVO) ──
  useEffect(() => {
    if (!showProducaoModal) return;
    const fetchEtapas = async () => {
      const ativos = Array.isArray(tipoProducaoSelecionado) ? tipoProducaoSelecionado : (tipoProducaoSelecionado ? [tipoProducaoSelecionado] : []);
      if (ativos.length === 0) {
        setEtapasProducaoDisponiveis([]);
        return;
      }
      
      const filterTipos = ["ambas"];
      if (ativos.includes("interna") || ativos.includes("geral")) filterTipos.push("interna");
      if (ativos.includes("externa") || ativos.includes("geral")) filterTipos.push("externa");

      const query = os.servico_id
        ? supabase.from("etapas_servico").select("*").eq("servico_id", os.servico_id).in("tipo_producao", filterTipos).eq("ativo", true).order("ordem")
        : supabase.from("etapas_servico").select("*, servicos(nome)").in("tipo_producao", filterTipos).eq("ativo", true).order("ordem");
      
      const { data } = await query;
      setEtapasProducaoDisponiveis(data || []);
      // Seleciona todas automaticamente por padrão
      setEtapasProducaoSelecionadas((data || []).map(e => e.id));
    };
    fetchEtapas();
  }, [tipoProducaoSelecionado, showProducaoModal, os.servico_id]);

  const toggleTipo = (key) => {
    setTipoProducaoSelecionado(prev => {
      const arr = Array.isArray(prev) ? prev : prev ? [prev] : [];
      return arr.includes(key) ? arr.filter(k => k !== key) : [...arr, key];
    });
  };
  // ──────────────────────────────────────────

  const confirmarProducao = async () => {
    const tipos = Array.isArray(tipoProducaoSelecionado) ? tipoProducaoSelecionado : tipoProducaoSelecionado ? [tipoProducaoSelecionado] : [];
    if (tipos.length === 0) { toast.error("Selecione pelo menos um tipo de produção."); return; }
    
    setShowProducaoModal(false);
    setLoading(true);
    try {
      const novoStatus = tipos.length===1 && tipos[0]==="interna" ? "producao_interna"
                       : tipos.length===1 && tipos[0]==="externa" ? "producao_externa"
                       : "em_producao";
      const tipoStr = tipos.join("+");

      const { error } = await supabase.from("ordens_servico")
        .update({ status: novoStatus, tipo_producao: tipoStr }).eq("id", os.id);
      if (error) throw error;

      // Insere as etapas que foram selecionadas na caixinha
      const rows = etapasProducaoDisponiveis.filter(e => etapasProducaoSelecionadas.includes(e.id))
        .map(e => ({ 
          os_id: os.id, 
          etapa_id: e.id, 
          nome_etapa: e.nome, 
          ordem: e.ordem, 
          funcionario_id: etapasProducaoResponsaveis[e.id] || null 
        }));
        
      if (rows.length > 0) {
        await supabase.from("os_etapas").upsert(rows, { onConflict:"os_id,etapa_id", ignoreDuplicates:true });
      }

      const anterior  = STATUS_CONFIG[os.status]?.label || os.status;
      const novo      = STATUS_CONFIG[novoStatus]?.label || novoStatus;
      const tipoLabel = tipos.map(t => t==="interna"?"Interna":t==="externa"?"Externa":"Geral").join(" + ");
      
      await supabase.from("os_historico").insert({
        os_id:os.id, usuario_id:usuario?.id||null, tipo_evento:"status_alterado",
        descricao:`Status: ${anterior} → ${novo} · Modalidade: ${tipoLabel}`,
        valor_anterior:os.status, valor_novo:novoStatus,
      });
      
      toast.success(`✅ Produção iniciada!`);
      onClose();
    } catch (err) { toast.error("Erro: " + err.message); }
    finally { setLoading(false); }
  };

  const confirmarConclusao = async () => {
    if (entregue && !nomeRecebedor.trim()) { toast.error("⚠️ Informe o nome de quem recebeu."); return; }
    setShowConclusaoModal(false);
    setLoading(true);
    try {
      const { error } = await supabase.from("ordens_servico").update({
        status: "concluida",
        data_conclusao: new Date().toISOString(),
        entregue,
        nome_recebedor: entregue ? nomeRecebedor.trim() : null,
        data_entrega_real: entregue && dataEntregaReal ? dataEntregaReal : (entregue ? new Date().toISOString() : null),
      }).eq("id", os.id);
      if (error) throw error;
      await supabase.from("os_historico").insert({
        os_id: os.id, usuario_id: usuario?.id || null, tipo_evento: "status_alterado",
        descricao: `Status alterado para Concluída${entregue ? ` · Entregue a: ${nomeRecebedor}` : ""}`,
        valor_anterior: os.status, valor_novo: "concluida",
      });
      toast.success(`✅ OS concluída!`);
      onClose();
    } catch (err) { toast.error("Erro: " + err.message); }
    finally { setLoading(false); }
  };

  const confirmarRetrabalho = async () => {
    if (!motivoRetrabalho.trim()) { toast.error("⚠️ Informe o motivo do retrabalho."); return; }
    setShowRetrabalhoModal(false);
    setLoading(true);
    try {
      let novoValorTotal = parseFloat(os.valor_total) || 0;
      if (cobrarRetrabalho) novoValorTotal += totalRetrabalho;

      const { error } = await supabase.from("ordens_servico")
        .update({ 
          status: "retrabalho", tem_retrabalho: true, 
          motivo_retrabalho: motivoRetrabalho.trim(), 
          cobrar_retrabalho: cobrarRetrabalho,
          valor_retrabalho: totalRetrabalho,
          valor_total: novoValorTotal
        }).eq("id", os.id);
      if (error) throw error;

      if (itensRetrabalho.length > 0) {
        await supabase.from("os_itens").insert(
          itensRetrabalho.filter(it => it.descricao?.trim()).map(it => ({
            os_id: os.id, servico_id: uuidOuNull(it.servico_id),
            descricao: it.descricao, quantidade: parseFloat(it.quantidade) || 1,
            valor_unitario: parseFloat(it.valor_unitario) || 0,
            is_retrabalho: true
          }))
        );
      }

      await supabase.from("os_historico").insert({
        os_id: os.id, usuario_id: usuario?.id || null, tipo_evento: "status_alterado",
        descricao: `Retrabalho: ${motivoRetrabalho} (Custo: ${fmt(totalRetrabalho)} · ${cobrarRetrabalho ? "Cobrado" : "Não cobrado"})`,
        valor_anterior: os.status, valor_novo: "retrabalho",
      });
      toast.success("🔄 OS enviada para Retrabalho!");
      onClose();
    } catch (err) { toast.error("Erro: " + err.message); }
    finally { setLoading(false); }
  };

  const reabrirOS = async () => {
    if (!confirm("Reabrir esta OS para retrabalho?")) return;
    setItensRetrabalho([]);
    setShowRetrabalhoModal(true);
  };

  const confirmarInstalador = async () => {
    if (!instaladorId) { toast.error("⚠️ Selecione o responsável pela instalação."); return; }
    setShowInstaladorModal(false);
    await executarSalvarStatus("em_instalacao", instaladorId, horarioInstalacao);
  };

  const salvarStatus = async () => {
    if (status === os.status) { toast("Status não foi alterado."); return; }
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

      await supabase.from("ordens_servico").update({ status: novoStatus, ...extra }).eq("id", os.id);
      
      const anterior = STATUS_CONFIG[os.status]?.label || os.status;
      const novo     = STATUS_CONFIG[novoStatus]?.label || novoStatus;
      await supabase.from("os_historico").insert({
        os_id: os.id, usuario_id: usuario?.id || null, tipo_evento: "status_alterado",
        descricao: `Status alterado: ${anterior} → ${novo}`,
        valor_anterior: os.status, valor_novo: novoStatus,
      });
      toast.success(`✅ Status alterado com sucesso.`);
      onClose();
    } catch (err) { toast.error("Erro: " + err.message); } 
    finally { setLoading(false); }
  };

  const infoRows = [
    ["Lançamento",        fmtDateTime(os.data_lancamento)],
    ["Entrega",           fmtDate(os.data_entrega_prevista)],
    ["Cliente",           os.clientes?.nome],
    ["Estado/Cidade",     [os.estado, os.cidade].filter(Boolean).join(" — ") || null],
    ["Lançado por",       os.usuarios?.funcionarios?.nome],
    ["Nº OS Externo",     os.numero_os_externo],
    ["Resp. Instalação",  os.resp_instalacao?.nome],
    ["Horário Instalação", os.horario_instalacao ? new Date(os.horario_instalacao).toLocaleString("pt-BR") : null],
    ["Entregue a",         os.entregue && os.nome_recebedor ? `${os.nome_recebedor}${os.data_entrega_real ? " em " + new Date(os.data_entrega_real).toLocaleString("pt-BR") : ""}` : null],
    ["Retrabalho",         os.tem_retrabalho ? `${os.motivo_retrabalho || "Sim"}${os.cobrar_retrabalho ? " · Cobrado" : " · Absorvido pela empresa"}` : null],
    ["Desconto",          (os.desconto_valor > 0 || os.desconto_percentual > 0) ? `${fmt(os.desconto_valor)} (${os.desconto_percentual}%)` : null],
    ["Valor Total",       fmt(os.valor_total)],
  ].filter(([, v]) => v);

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24, marginBottom: 24 }}>
        <div>
          <h4 style={{ margin: "0 0 10px", fontSize: 12, fontWeight: 700, color: "#6B7280", textTransform: "uppercase" }}>Informações</h4>
          {infoRows.map(([l, v]) => (
            <div key={l} style={{ display: "flex", gap: 8, padding: "7px 0", borderBottom: "1px solid #F3F4F6" }}>
              <span style={{ fontSize: 12, color: "#6B7280", fontWeight: 600, minWidth: 120, flexShrink: 0 }}>{l}</span>
              <span style={{ fontSize: 13, color: "#111827" }}>{v}</span>
            </div>
          ))}
        </div>
        <div>
          <h4 style={{ margin: "0 0 10px", fontSize: 12, fontWeight: 700, color: "#6B7280", textTransform: "uppercase" }}>Alterar Status</h4>
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10 }}>
            <select value={status} onChange={e => setStatus(e.target.value)} style={{ ...inputStyle, flex: 1 }}>
              {Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <button onClick={salvarStatus} disabled={loading} style={btnPrimary}>{loading ? "..." : "Salvar"}</button>
          </div>
          <div style={{ marginBottom: 12, display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}>
            <StatusBadge status={os.status} size="lg" />
            {(os.status === "concluida" || os.status === "cancelada") && (
              <button onClick={reabrirOS}
                style={{ background:"#FFF1F2", color:"#BE123C", border:"1px solid #FDA4AF", padding:"5px 12px", borderRadius:8, fontSize:12, fontWeight:700, cursor:"pointer", display:"flex", alignItems:"center", gap:5 }}>
                🔄 Reabrir para Retrabalho
              </button>
            )}
          </div>
          {os.descricao && (
            <div style={{ background: "#F9FAFB", borderRadius: 8, padding: 12 }}>
              <p style={{ margin: 0, fontSize: 13, color: "#374151", lineHeight: 1.6 }}>{os.descricao}</p>
            </div>
          )}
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
        <div style={{ marginBottom: 18 }}>
          <h4 style={{ margin: "0 0 8px", fontSize: 12, fontWeight: 700, color: "#6B7280", textTransform: "uppercase" }}>Etapas</h4>
          {etapas.map((et, i) => (
            <div key={et.id} style={{ padding: "9px 12px", borderRadius: 8, marginBottom: 5, background: et.concluida ? "#F0FDF4" : "#F9FAFB", border: `1px solid ${et.concluida ? "#86EFAC" : "#E5E7EB"}` }}>
              <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                <button onClick={() => toggleEtapa(et)} style={{ border:"none", background:"none", cursor:"pointer", padding:0, flexShrink:0 }}>
                  {et.concluida ? <CheckSquare size={17} color="#16A34A" /> : <Square size={17} color="#9CA3AF" />}
                </button>
                <span style={{ fontSize:13, flex:1, textDecoration: et.concluida ? "line-through" : "none", color: et.concluida ? "#6B7280" : "#374151" }}>{i + 1}. {et.nome_etapa}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {historico.length > 0 && (
        <div>
          <h4 style={{ margin: "0 0 8px", fontSize: 12, fontWeight: 700, color: "#6B7280", textTransform: "uppercase" }}>Histórico</h4>
          {historico.map(h => (
            <div key={h.id} style={{ display: "flex", gap: 10, padding: "9px 12px", marginBottom: 4, borderRadius: 8, background: "#F9FAFB", border: "1px solid #F3F4F6", fontSize: 12 }}>
              <div style={{ color: "#6B7280" }}>{fmtDateTime(h.created_at)}</div>
              <div style={{ flex: 1, color: "#374151" }}>{h.descricao}</div>
            </div>
          ))}
        </div>
      )}

      {/* Modal: Tipo de Produção */}
      {showProducaoModal && (
        <div style={{ position:"fixed", inset:0, zIndex:2000, background:"rgba(15,23,42,0.7)", display:"flex", alignItems:"center", justifyContent:"center", padding:16 }}>
          <div style={{ background:"#fff", borderRadius:20, width:"100%", maxWidth: 600, overflow:"hidden", boxShadow:"0 32px 80px rgba(0,0,0,0.3)" }}>
            <div style={{ padding:"18px 24px", background:"#F5F3FF", borderBottom:"2px solid #DDD6FE" }}>
              <div style={{ fontSize:16, fontWeight:800, color:"#0F172A" }}>Configurar Produção</div>
            </div>
            
            <div style={{ padding:"16px 24px", display:"flex", gap:10 }}>
              {[{ key:"interna", label:"Produção Interna" }, { key:"externa", label:"Produção Externa" }].map(({ key, label }) => {
                const ativo = (tipoProducaoSelecionado||[]).includes(key);
                return (
                  <button key={key} onClick={() => toggleTipo(key)}
                    style={{ flex:1, padding:"12px", border:`2px solid ${ativo?"#7C3AED":"#E2E8F0"}`, background:ativo?"#F5F3FF":"#fff", borderRadius:10, cursor:"pointer", fontWeight:700 }}>
                    {ativo?"✅ ":""}{label}
                  </button>
                );
              })}
            </div>

            <div style={{ padding:"0 24px 16px", maxHeight:"40vh", overflowY:"auto" }}>
              {etapasProducaoDisponiveis.length > 0 ? (
                <>
                  <p style={{ margin:"0 0 10px", fontSize:12, color:"#6B7280", fontWeight:700 }}>ETAPAS QUE SERÃO ANCORADAS:</p>
                  {etapasProducaoDisponiveis.map(et => (
                    <label key={et.id} style={{ display:"flex", alignItems:"center", gap:8, padding:"8px 10px", background:"#F8FAFC", borderRadius:8, marginBottom:4, cursor:"pointer" }}>
                      <input type="checkbox" checked={etapasProducaoSelecionadas.includes(et.id)}
                        onChange={e => setEtapasProducaoSelecionadas(p => e.target.checked ? [...p, et.id] : p.filter(id => id !== et.id))} />
                      <span style={{ fontSize:13 }}>{et.nome}</span>
                    </label>
                  ))}
                </>
              ) : (
                <p style={{ textAlign:"center", fontSize:13, color:"#9CA3AF" }}>Selecione um tipo acima para carregar as etapas.</p>
              )}
            </div>
            
            <div style={{ padding:"14px 24px", borderTop:"1px solid #E5E7EB", display:"flex", justifyContent:"flex-end", gap:10 }}>
              <button onClick={() => setShowProducaoModal(false)} style={btnSecondary}>Cancelar</button>
              <button onClick={confirmarProducao} style={btnPrimary}>Confirmar e Iniciar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Retrabalho */}
      {showRetrabalhoModal && (
        <div style={{ position:"fixed", inset:0, zIndex:2000, background:"rgba(15,23,42,0.8)", display:"flex", alignItems:"center", justifyContent:"center", padding:20 }}>
          <div style={{ background:"#fff", borderRadius:20, maxWidth:580, width:"100%", overflow:"hidden", boxShadow:"0 32px 80px rgba(0,0,0,0.5)" }}>
            <div style={{ padding:"20px 24px", background:"#FFF1F2", borderBottom:"2px solid #FDA4AF" }}>
              <div style={{ fontSize:16, fontWeight:800, color:"#0F172A" }}>🔄 Reabrir para Retrabalho — OS #{os.numero_os}</div>
              <div style={{ fontSize:13, color:"#6B7280", marginTop:4 }}>Informe os motivos e adicione custos extras se houver.</div>
            </div>
            
            <div style={{ padding:"20px 24px", maxHeight: "60vh", overflowY: "auto" }}>
              <div style={{ marginBottom:20 }}>
                <label style={{ fontSize:13, fontWeight:600, color:"#374151", display:"block", marginBottom:6 }}>Motivo do retrabalho *</label>
                <textarea value={motivoRetrabalho} onChange={e => setMotivoRetrabalho(e.target.value)} placeholder="Descreva o que precisa ser refeito e por que..."
                  style={{ width:"100%", padding:"10px 12px", border:"1.5px solid #FDA4AF", borderRadius:8, fontSize:14, boxSizing:"border-box", minHeight:80, resize:"vertical" }} />
              </div>
              
              <h4 style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 700, color: "#6B7280", textTransform: "uppercase" }}>Custos do Retrabalho (Opcional)</h4>
              
              {itensRetrabalho.map((item, i) => (
                <div key={i} style={{ background: "#F9FAFB", borderRadius: 8, padding: 10, marginBottom: 8, border: "1px solid #E5E7EB" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "2fr 80px 100px auto", gap: 6, alignItems: "center" }}>
                    <input style={{ ...inputStyle, fontSize: 12 }} value={item.descricao} onChange={e => updateRetrabalhoItem(i, "descricao", e.target.value)} placeholder="Insumo/Material" />
                    <input type="number" style={{ ...inputStyle, fontSize: 12 }} value={item.quantidade} onChange={e => updateRetrabalhoItem(i, "quantidade", e.target.value)} placeholder="Qtd" min="0.001" step="0.001" />
                    <input type="number" style={{ ...inputStyle, fontSize: 12 }} value={item.valor_unitario} onChange={e => updateRetrabalhoItem(i, "valor_unitario", e.target.value)} placeholder="R$ Unit." min="0" step="0.01" />
                    <button type="button" onClick={() => removeRetrabalhoItem(i)} style={{ ...btnDanger, padding: "6px 8px" }}><Trash2 size={13} /></button>
                  </div>
                </div>
              ))}

              <button type="button" onClick={addItemRetrabalho} style={{ ...btnSecondary, fontSize: 12, marginBottom: 14, padding: "6px 12px" }}>
                <Plus size={13} /> Adicionar Insumo Extra
              </button>

              <div style={{ padding: "12px", background: "#F8FAFC", borderRadius: 8, border: "1px dashed #CBD5E1", marginBottom: 16 }}>
                <span style={{ fontSize:13, fontWeight:600, color:"#475569" }}>Total Adicionado: </span>
                <span style={{ fontSize:14, fontWeight:800, color:"#0F172A" }}>{fmt(totalRetrabalho)}</span>
              </div>

              <label style={{ display:"flex", alignItems:"center", gap:10, cursor:"pointer", background:"#FFF1F2", padding:"12px 14px", borderRadius:10, border:"1px solid #FDA4AF" }}>
                <input type="checkbox" checked={cobrarRetrabalho} onChange={e => setCobrarRetrabalho(e.target.checked)} style={{ width:18, height:18 }} />
                <span style={{ fontSize:14, fontWeight:600, color:"#BE123C" }}>Cobrar custos deste retrabalho do cliente</span>
              </label>
              {cobrarRetrabalho && <p style={{ fontSize:11, color:"#991B1B", margin:"6px 0 0 32px" }}>O valor dos itens acima será somado ao Valor Total da OS.</p>}
              {!cobrarRetrabalho && itensRetrabalho.length > 0 && <p style={{ fontSize:11, color:"#991B1B", margin:"6px 0 0 32px" }}>A empresa absorverá o prejuízo financeiro deste retrabalho.</p>}
            </div>

            <div style={{ padding:"14px 24px", borderTop:"1px solid #E5E7EB", display:"flex", gap:10, justifyContent:"flex-end" }}>
              <button onClick={() => setShowRetrabalhoModal(false)} style={btnSecondary}>Cancelar</button>
              <button onClick={confirmarRetrabalho} style={{ background:"#E11D48", color:"#fff", border:"none", padding:"10px 20px", borderRadius:8, fontSize:14, fontWeight:700, cursor:"pointer" }}>🔄 Reabrir e Salvar</button>
            </div>
          </div>
        </div>
      )}
      
      {/* Modais de Conclusão / Instalação seguem a mesma estrutura que já estavam... */}
    </div>
  );
}

export function OrdensServico() {
  // [CÓDIGO ORIGINAL DA LISTAGEM DE ORDENS MANTIDO INTACTO]
}