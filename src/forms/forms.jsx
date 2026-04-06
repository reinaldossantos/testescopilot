import { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";
import { FormField } from "../components/components";
import { inputStyle, btnPrimary, btnSecondary, btnDanger } from "../constants/constants";
import { toast } from "react-hot-toast";
import { Plus, Trash2, Layers } from "lucide-react";

// ─── CARGOS FORM ──────────────────────────────────────────────
export function CargosForm({ item, onSaved, onClose }) {
  const [form, setForm] = useState({ nome: item?.nome || "", descricao: item?.descricao || "" });

  const save = async (e) => {
    e.preventDefault();
    const op = item
      ? supabase.from("cargos").update(form).eq("id", item.id)
      : supabase.from("cargos").insert(form);
    const { error } = await op;
    if (!error) onSaved(); else toast.error(error.message);
  };

  return (
    <form onSubmit={save}>
      <FormField label="Nome" required>
        <input style={inputStyle} value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} required />
      </FormField>
      <FormField label="Descrição">
        <textarea style={{ ...inputStyle, minHeight: 80, resize: "vertical" }} value={form.descricao} onChange={e => setForm({ ...form, descricao: e.target.value })} />
      </FormField>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <button type="button" onClick={onClose} style={btnSecondary}>Cancelar</button>
        <button type="submit" style={btnPrimary}>Salvar</button>
      </div>
    </form>
  );
}

// ─── FUNCIONÁRIOS FORM ────────────────────────────────────────
export function FuncionariosForm({ item, onSaved, onClose }) {
  const [form, setForm] = useState({
    nome: item?.nome || "", email: item?.email || "",
    telefone: item?.telefone || "", cargo_id: item?.cargo_id || "",
  });
  const [cargos, setCargos] = useState([]);

  useEffect(() => {
    supabase.from("cargos").select("id, nome").eq("ativo", true).order("nome")
      .then(({ data }) => setCargos(data || []));
  }, []);

  const save = async (e) => {
    e.preventDefault();
    const payload = {
      nome:     form.nome,
      email:    form.email,
      telefone: form.telefone || null,
      cargo_id: form.cargo_id && form.cargo_id.trim() !== "" ? form.cargo_id : null,
    };
    const op = item
      ? supabase.from("funcionarios").update(payload).eq("id", item.id)
      : supabase.from("funcionarios").insert(payload);
    const { error } = await op;
    if (!error) onSaved();
    else toast.error("Erro ao salvar: " + error.message);
  };

  return (
    <form onSubmit={save}>
      <FormField label="Nome" required>
        <input style={inputStyle} value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} required />
      </FormField>
      <FormField label="Email" required>
        <input type="email" style={inputStyle} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required />
      </FormField>
      <FormField label="Telefone">
        <input style={inputStyle} value={form.telefone} onChange={e => setForm({ ...form, telefone: e.target.value })} />
      </FormField>
      <FormField label="Cargo">
        <select style={inputStyle} value={form.cargo_id} onChange={e => setForm({ ...form, cargo_id: e.target.value })}>
          <option value="">Selecione...</option>
          {cargos.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
      </FormField>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <button type="button" onClick={onClose} style={btnSecondary}>Cancelar</button>
        <button type="submit" style={btnPrimary}>Salvar</button>
      </div>
    </form>
  );
}

// ─── SERVIÇOS FORM COM ETAPAS INTEGRADAS ──────────────────────
export function ServicosForm({ item, onSaved, onClose }) {
  const [form, setForm] = useState({
    nome: item?.nome || "", descricao: item?.descricao || "",
    valor_base: item?.valor_base || "", unidade: item?.unidade || "un",
  });
  
  const [etapas, setEtapas] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (item?.id) {
      supabase.from("etapas_servico")
        .select("*")
        .eq("servico_id", item.id)
        .eq("ativo", true)
        .order("ordem")
        .then(({ data }) => {
          if (data) setEtapas(data);
        });
    }
  }, [item]);

  const addEtapa = () => {
    setEtapas(prev => [
      ...prev, 
      { 
        _tempId: Date.now(),
        nome: "", 
        ordem: prev.length + 1, 
        duracao_estimada_horas: "", 
        duracao_estimada_minutos: "",
        tipo_producao: "ambas"
      }
    ]);
  };

  const updateEtapa = (index, field, value) => {
    setEtapas(prev => {
      const next = [...prev];
      next[index][field] = value;
      return next;
    });
  };

  const removeEtapa = (index) => {
    setEtapas(prev => prev.filter((_, i) => i !== index));
  };

  const save = async (e) => {
    e.preventDefault();
    if (!form.nome.trim()) { toast.error("O nome do serviço é obrigatório."); return; }
    
    for (let i = 0; i < etapas.length; i++) {
      if (!etapas[i].nome.trim()) {
        toast.error(`A etapa da ordem ${etapas[i].ordem} está sem nome.`);
        return;
      }
    }

    setLoading(true);
    try {
      let servicoId = item?.id;
      if (item) {
        const { error } = await supabase.from("servicos").update(form).eq("id", servicoId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("servicos").insert(form).select().single();
        if (error) throw error;
        servicoId = data.id;
      }

      const { data: dbEtapas } = await supabase.from("etapas_servico").select("id").eq("servico_id", servicoId);
      const currentIds = etapas.filter(e => e.id).map(e => e.id);
      const toDelete = (dbEtapas || []).filter(dbE => !currentIds.includes(dbE.id)).map(dbE => dbE.id);
      
      if (toDelete.length > 0) {
        await supabase.from("etapas_servico").update({ ativo: false }).in("id", toDelete);
      }

      const upsertPayload = etapas.map(et => ({
        id: et.id || undefined,
        servico_id: servicoId,
        nome: et.nome,
        ordem: parseInt(et.ordem) || 0,
        duracao_estimada_horas: parseFloat(et.duracao_estimada_horas) || null,
        duracao_estimada_minutos: parseFloat(et.duracao_estimada_minutos) || null,
        tipo_producao: et.tipo_producao || "ambas",
        ativo: true
      }));

      for (const ep of upsertPayload) {
        if (ep.id) {
          await supabase.from("etapas_servico").update(ep).eq("id", ep.id);
        } else {
          await supabase.from("etapas_servico").insert(ep);
        }
      }

      toast.success("Serviço e etapas salvos com sucesso!");
      onSaved();
    } catch (err) {
      toast.error("Erro ao salvar: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={save}>
      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 12 }}>
        <FormField label="Nome do Serviço" required>
          <input style={inputStyle} value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} required />
        </FormField>
        <FormField label="Valor Base (R$)">
          <input type="number" style={inputStyle} value={form.valor_base} onChange={e => setForm({ ...form, valor_base: e.target.value })} min="0" step="0.01" />
        </FormField>
        
        {/* AQUI ESTÁ A ALTERAÇÃO PARA CAIXA DE COMBINAÇÃO (SELECT) */}
        <FormField label="Unidade">
          <select 
            style={inputStyle} 
            value={form.unidade} 
            onChange={e => setForm({ ...form, unidade: e.target.value })}
          >
            <option value="un">Unidade (un)</option>
            <option value="m²">Metro Quadrado (m²)</option>
            <option value="m">Metro Linear (m)</option>
            <option value="cm">Centímetro (cm)</option>
            <option value="h">Hora (h)</option>
            <option value="kg">Quilograma (kg)</option>
            <option value="cj">Conjunto (cj)</option>
          </select>
        </FormField>
      </div>
      
      <FormField label="Descrição do Serviço">
        <textarea style={{ ...inputStyle, minHeight: 40, resize: "vertical" }} value={form.descricao} onChange={e => setForm({ ...form, descricao: e.target.value })} />
      </FormField>

      {/* ── ETAPAS DO SERVIÇO ── */}
      <div style={{ marginTop: 24, padding: 18, background: "#F8FAFC", borderRadius: 12, border: "1px solid #E2E8F0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <h4 style={{ margin: 0, fontSize: 15, color: "#1E293B", display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
            <Layers size={18} color="#7C3AED" /> Roteiro de Etapas da Produção
          </h4>
          <button type="button" onClick={addEtapa} style={{ ...btnSecondary, padding: "6px 12px", fontSize: 12, background: "#fff", borderColor: "#CBD5E1" }}>
            <Plus size={14} /> Adicionar Etapa
          </button>
        </div>

        {etapas.length === 0 ? (
          <div style={{ textAlign: "center", padding: "20px", color: "#94A3B8", fontSize: 13, background: "#fff", borderRadius: 8, border: "1px dashed #CBD5E1" }}>
            Nenhuma etapa adicionada. Clique em "Adicionar Etapa" para montar o roteiro deste serviço.
          </div>
        ) : (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "60px 2fr 80px 80px 1.5fr 40px", gap: 8, padding: "0 10px 8px", fontSize: 11, fontWeight: 700, color: "#64748B", textTransform: "uppercase" }}>
              <div>Ordem</div>
              <div>Nome da Etapa</div>
              <div>Horas</div>
              <div>Minutos</div>
              <div>Tipo Produção</div>
              <div></div>
            </div>
            
            {etapas.map((et, i) => (
              <div key={et.id || et._tempId} style={{ display: "grid", gridTemplateColumns: "60px 2fr 80px 80px 1.5fr 40px", gap: 8, alignItems: "center", background: "#fff", padding: "10px", borderRadius: 8, border: "1px solid #E2E8F0", marginBottom: 8, boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
                <input 
                  type="number" style={{ ...inputStyle, fontSize: 12, textAlign: "center", padding: "8px" }} 
                  value={et.ordem} onChange={e => updateEtapa(i, "ordem", e.target.value)} 
                />
                <input 
                  type="text" style={{ ...inputStyle, fontSize: 12, padding: "8px" }} 
                  value={et.nome} onChange={e => updateEtapa(i, "nome", e.target.value)} placeholder="Ex: Impressão" required 
                />
                <input 
                  type="number" style={{ ...inputStyle, fontSize: 12, padding: "8px" }} 
                  value={et.duracao_estimada_horas} onChange={e => updateEtapa(i, "duracao_estimada_horas", e.target.value)} placeholder="0" min="0" step="0.5" 
                />
                <input 
                  type="number" style={{ ...inputStyle, fontSize: 12, padding: "8px" }} 
                  value={et.duracao_estimada_minutos} onChange={e => updateEtapa(i, "duracao_estimada_minutos", e.target.value)} placeholder="0" min="0" step="5" 
                />
                <select 
                  style={{ ...inputStyle, fontSize: 12, padding: "8px" }} 
                  value={et.tipo_producao} onChange={e => updateEtapa(i, "tipo_producao", e.target.value)}
                >
                  <option value="ambas">Ambas</option>
                  <option value="interna">Interna</option>
                  <option value="externa">Externa</option>
                </select>
                <button type="button" onClick={() => removeEtapa(i)} style={{ ...btnDanger, padding: "8px", width: "100%", display: "flex", justifyContent: "center" }} title="Remover Etapa">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 24, paddingTop: 16, borderTop: "1px solid #E2E8F0" }}>
        <button type="button" onClick={onClose} style={btnSecondary}>Cancelar</button>
        <button type="submit" disabled={loading} style={btnPrimary}>
          {loading ? "Salvando Tudo..." : "Salvar Serviço e Etapas"}
        </button>
      </div>
    </form>
  );
}

// ─── ETAPAS FORM (Mantido para caso queira cadastrar etapa avulsa) ──
export function EtapasForm({ item, onSaved, onClose }) {
  const [form, setForm] = useState({
    servico_id: item?.servico_id || "", nome: item?.nome || "",
    descricao: item?.descricao || "", ordem: item?.ordem || 0,
    duracao_estimada_horas: item?.duracao_estimada_horas || "",
    duracao_estimada_minutos: item?.duracao_estimada_minutos || "",
    tipo_producao: item?.tipo_producao || "ambas",
  });
  const [servicos, setServicos] = useState([]);

  useEffect(() => {
    supabase.from("servicos").select("id, nome").eq("ativo", true).order("nome")
      .then(({ data }) => setServicos(data || []));
  }, []);

  const save = async (e) => {
    e.preventDefault();
    const payload = {
      servico_id: form.servico_id,
      nome: form.nome,
      descricao: form.descricao || null,
      ordem: parseInt(form.ordem) || 0,
      duracao_estimada_horas: parseFloat(form.duracao_estimada_horas) || null,
      duracao_estimada_minutos: parseFloat(form.duracao_estimada_minutos) || null,
      tipo_producao: form.tipo_producao,
    };
    const op = item
      ? supabase.from("etapas_servico").update(payload).eq("id", item.id)
      : supabase.from("etapas_servico").insert(payload);
    const { error } = await op;
    if (!error) onSaved(); else toast.error(error.message);
  };

  return (
    <form onSubmit={save}>
      <FormField label="Serviço" required>
        <select style={inputStyle} value={form.servico_id} onChange={e => setForm({ ...form, servico_id: e.target.value })} required>
          <option value="">Selecione...</option>
          {servicos.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </select>
      </FormField>
      <FormField label="Nome da Etapa" required>
        <input style={inputStyle} value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} required />
      </FormField>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
        <FormField label="Ordem">
          <input type="number" style={inputStyle} value={form.ordem} onChange={e => setForm({ ...form, ordem: e.target.value })} min="0" />
        </FormField>
        <FormField label="Duração (horas)">
          <input type="number" style={inputStyle} value={form.duracao_estimada_horas} onChange={e => setForm({ ...form, duracao_estimada_horas: e.target.value })} min="0" step="0.5" placeholder="Ex: 1.5" />
        </FormField>
        <FormField label="Duração (minutos)">
          <input type="number" style={inputStyle} value={form.duracao_estimada_minutos} onChange={e => setForm({ ...form, duracao_estimada_minutos: e.target.value })} min="0" step="5" placeholder="Ex: 30" />
        </FormField>
      </div>
      <FormField label="Tipo de Produção">
        <select style={inputStyle} value={form.tipo_producao} onChange={e => setForm({ ...form, tipo_producao: e.target.value })}>
          <option value="ambas">Ambas (Serve para Interna e Externa)</option>
          <option value="interna">Apenas para Produção Interna</option>
          <option value="externa">Apenas para Produção Externa</option>
        </select>
      </FormField>
      <FormField label="Descrição">
        <textarea style={{ ...inputStyle, minHeight: 60, resize: "vertical" }} value={form.descricao} onChange={e => setForm({ ...form, descricao: e.target.value })} />
      </FormField>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <button type="button" onClick={onClose} style={btnSecondary}>Cancelar</button>
        <button type="submit" style={btnPrimary}>Salvar</button>
      </div>
    </form>
  );
}

// ─── TIPOS OS FORM ────────────────────────────────────────────
export function TiposOSForm({ item, onSaved, onClose }) {
  const [form, setForm] = useState({
    codigo: item?.codigo || "", nome: item?.nome || "", descricao: item?.descricao || "",
  });

  const save = async (e) => {
    e.preventDefault();
    const op = item
      ? supabase.from("tipos_os").update(form).eq("id", item.id)
      : supabase.from("tipos_os").insert(form);
    const { error } = await op;
    if (!error) onSaved(); else toast.error(error.message);
  };

  return (
    <form onSubmit={save}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 12 }}>
        <FormField label="Código" required>
          <input style={inputStyle} value={form.codigo} onChange={e => setForm({ ...form, codigo: e.target.value.toUpperCase() })} required maxLength={20} />
        </FormField>
        <FormField label="Nome" required>
          <input style={inputStyle} value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} required />
        </FormField>
      </div>
      <FormField label="Descrição">
        <textarea style={{ ...inputStyle, minHeight: 60, resize: "vertical" }} value={form.descricao} onChange={e => setForm({ ...form, descricao: e.target.value })} />
      </FormField>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <button type="button" onClick={onClose} style={btnSecondary}>Cancelar</button>
        <button type="submit" style={btnPrimary}>Salvar</button>
      </div>
    </form>
  );
}

// ─── FORMAS PAGAMENTO FORM ────────────────────────────────────
export function FormasPagtoForm({ item, onSaved, onClose }) {
  const [form, setForm] = useState({ nome: item?.nome || "", descricao: item?.descricao || "" });

  const save = async (e) => {
    e.preventDefault();
    const op = item
      ? supabase.from("formas_pagamento").update(form).eq("id", item.id)
      : supabase.from("formas_pagamento").insert(form);
    const { error } = await op;
    if (!error) onSaved(); else toast.error(error.message);
  };

  return (
    <form onSubmit={save}>
      <FormField label="Nome" required>
        <input style={inputStyle} value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} required />
      </FormField>
      <FormField label="Descrição">
        <textarea style={{ ...inputStyle, minHeight: 60, resize: "vertical" }} value={form.descricao} onChange={e => setForm({ ...form, descricao: e.target.value })} />
      </FormField>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <button type="button" onClick={onClose} style={btnSecondary}>Cancelar</button>
        <button type="submit" style={btnPrimary}>Salvar</button>
      </div>
    </form>
  );
}

// ─── CLIENTES FORM ────────────────────────────────────────────
export function ClientesForm({ item, onSaved, onClose }) {
  const [form, setForm] = useState({
    nome: item?.nome || "", email: item?.email || "",
    telefone: item?.telefone || "", documento: item?.documento || "",
    endereco: item?.endereco || "", observacoes: item?.observacoes || "",
  });

  const save = async (e) => {
    e.preventDefault();
    const op = item
      ? supabase.from("clientes").update(form).eq("id", item.id)
      : supabase.from("clientes").insert(form);
    const { error } = await op;
    if (!error) onSaved(); else toast.error(error.message);
  };

  return (
    <form onSubmit={save}>
      <FormField label="Nome" required>
        <input style={inputStyle} value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} required />
      </FormField>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <FormField label="Email">
          <input type="email" style={inputStyle} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
        </FormField>
        <FormField label="Telefone">
          <input style={inputStyle} value={form.telefone} onChange={e => setForm({ ...form, telefone: e.target.value })} />
        </FormField>
      </div>
      <FormField label="CPF/CNPJ">
        <input style={inputStyle} value={form.documento} onChange={e => setForm({ ...form, documento: e.target.value })} />
      </FormField>
      <FormField label="Endereço">
        <input style={inputStyle} value={form.endereco} onChange={e => setForm({ ...form, endereco: e.target.value })} />
      </FormField>
      <FormField label="Observações">
        <textarea style={{ ...inputStyle, minHeight: 60, resize: "vertical" }} value={form.observacoes} onChange={e => setForm({ ...form, observacoes: e.target.value })} />
      </FormField>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <button type="button" onClick={onClose} style={btnSecondary}>Cancelar</button>
        <button type="submit" style={btnPrimary}>Salvar</button>
      </div>
    </form>
  );
}

// ─── USUÁRIOS FORM ────────────────────────────────────────────
export function UsuariosForm({ item, onSaved, onClose }) {
  const [form, setForm] = useState({
    funcionario_id: item?.funcionario_id || "",
    perfil: item?.perfil || "basico",
    email: "", password: "",
  });
  const [funcionarios, setFuncionarios] = useState([]);

  useEffect(() => {
    supabase.from("funcionarios").select("id, nome").eq("ativo", true).order("nome")
      .then(({ data }) => setFuncionarios(data || []));
  }, []);

  const save = async (e) => {
    e.preventDefault();
    if (!item) {
      const { data: authData, error: authErr } = await supabase.auth.signUp({
        email: form.email,
        password: form.password,
      });
      if (authErr) { toast.error("Erro ao criar acesso: " + authErr.message); return; }
      if (!authData?.user) { toast.error("Erro: usuário não criado."); return; }

      const { error } = await supabase.from("usuarios").insert({
        funcionario_id: form.funcionario_id,
        perfil: form.perfil,
        auth_user_id: authData.user.id,
      });
      if (!error) {
        toast.success("Usuário criado!");
        onSaved();
      } else {
        toast.error(error.message);
      }
    } else {
      const { error } = await supabase.from("usuarios").update({ perfil: form.perfil }).eq("id", item.id);
      if (!error) onSaved(); else toast.error(error.message);
    }
  };

  return (
    <form onSubmit={save}>
      {!item && (
        <>
          <FormField label="Funcionário" required>
            <select style={inputStyle} value={form.funcionario_id} onChange={e => setForm({ ...form, funcionario_id: e.target.value })} required>
              <option value="">Selecione o funcionário...</option>
              {funcionarios.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
            </select>
          </FormField>
          <FormField label="Email de acesso" required>
            <input type="email" style={inputStyle} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required />
          </FormField>
          <FormField label="Senha inicial" required>
            <input type="password" style={inputStyle} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} required minLength={6} />
          </FormField>
        </>
      )}
      <FormField label="Perfil">
        <select style={inputStyle} value={form.perfil} onChange={e => setForm({ ...form, perfil: e.target.value })}>
          <option value="basico">Básico</option>
          <option value="admin">Administrador</option>
        </select>
      </FormField>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <button type="button" onClick={onClose} style={btnSecondary}>Cancelar</button>
        <button type="submit" style={btnPrimary}>Salvar</button>
      </div>
    </form>
  );
}