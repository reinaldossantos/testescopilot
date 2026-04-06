import { useState, useRef } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";
import { toast } from "react-hot-toast";
import { Camera, Lock, User, Save, Eye, EyeOff, CheckCircle2 } from "lucide-react";

// ── Avatar component — reutilizável em todo o sistema ────────
export function Avatar({ usuario, size = 38, onClick }) {
  const nome  = usuario?.funcionarios?.nome || usuario?.nome || "?";
  const foto  = usuario?.avatar_url;
  const ini   = nome.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
  const cores = ["#7C3AED","#0369A1","#047857","#B45309","#9D174D","#1D4ED8","#0F766E","#86198F"];
  const cor   = cores[nome.charCodeAt(0) % cores.length];

  return (
    <div
      onClick={onClick}
      title={onClick ? "Editar perfil" : nome}
      style={{
        width: size, height: size, borderRadius: "50%",
        background: foto ? "transparent" : cor,
        display: "flex", alignItems: "center", justifyContent: "center",
        overflow: "hidden", flexShrink: 0,
        cursor: onClick ? "pointer" : "default",
        border: onClick ? "2px solid rgba(255,255,255,0.3)" : "none",
        transition: "opacity 0.15s",
        position: "relative",
      }}
      onMouseEnter={e => onClick && (e.currentTarget.style.opacity = "0.82")}
      onMouseLeave={e => onClick && (e.currentTarget.style.opacity = "1")}
    >
      {foto ? (
        <img src={foto} alt={nome} style={{ width:"100%", height:"100%", objectFit:"cover" }} />
      ) : (
        <span style={{ fontSize: size * 0.36, fontWeight: 700, color: "#fff", lineHeight: 1 }}>{ini}</span>
      )}
    </div>
  );
}

// ── Página de Edição de Perfil ────────────────────────────────
export default function PerfilPage() {
  const { user, usuario, loading: authLoading } = useAuth();
  const fileRef = useRef(null);

  const [tab, setTab]         = useState("dados"); // "dados" | "senha"
  const [nome, setNome]       = useState(usuario?.funcionarios?.nome || "");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving]   = useState(false);

  // Senha
  const [senhaAtual, setSenhaAtual]       = useState("");
  const [senhaNova, setSenhaNova]         = useState("");
  const [senhaConfirm, setSenhaConfirm]   = useState("");
  const [showSenhas, setShowSenhas]       = useState(false);
  const [senhaOk, setSenhaOk]             = useState(false);

  const inp = {
    width:"100%", padding:"10px 14px", border:"1.5px solid #E2E8F0",
    borderRadius:10, fontSize:14, color:"#0F172A", outline:"none",
    background:"#F8FAFC", boxSizing:"border-box",
  };

  // ── Upload de foto ──────────────────────────────────────────
  const handleFotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) { toast.error("Selecione uma imagem."); return; }
    if (file.size > 3 * 1024 * 1024) { toast.error("A imagem deve ter no máximo 3 MB."); return; }

    setUploading(true);
    try {
      const ext  = file.name.split(".").pop();
      const path = `${user.id}/avatar.${ext}`;

      const { error: upErr } = await supabase.storage
        .from("avatars")
        .upload(path, file, { upsert: true, contentType: file.type });
      if (upErr) throw upErr;

      const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(path);
      const publicUrl = urlData.publicUrl + `?v=${Date.now()}`;

      const { error: dbErr } = await supabase
        .from("usuarios")
        .update({ avatar_url: publicUrl })
        .eq("id", usuario.id);
      if (dbErr) throw dbErr;

      // Força reload do AuthContext
      window.location.reload();
    } catch (err) {
      toast.error("Erro ao enviar foto: " + err.message);
    } finally {
      setUploading(false);
    }
  };

  // ── Salvar nome ─────────────────────────────────────────────
  const salvarNome = async () => {
    if (!nome.trim()) { toast.error("Informe o nome."); return; }
    setSaving(true);
    try {
      const { error } = await supabase
        .from("funcionarios")
        .update({ nome: nome.trim() })
        .eq("id", usuario.funcionario_id);
      if (error) throw error;
      toast.success("✅ Nome atualizado!");
    } catch (err) {
      toast.error("Erro: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  // ── Alterar senha ───────────────────────────────────────────
  const alterarSenha = async () => {
    if (!senhaAtual)              { toast.error("Informe a senha atual."); return; }
    if (senhaNova.length < 6)     { toast.error("A nova senha deve ter pelo menos 6 caracteres."); return; }
    if (senhaNova !== senhaConfirm){ toast.error("As senhas não conferem."); return; }

    setSaving(true);
    try {
      // Verifica senha atual fazendo re-login
      const { error: signErr } = await supabase.auth.signInWithPassword({
        email: user.email, password: senhaAtual,
      });
      if (signErr) throw new Error("Senha atual incorreta.");

      const { error } = await supabase.auth.updateUser({ password: senhaNova });
      if (error) throw error;

      toast.success("✅ Senha alterada com sucesso!");
      setSenhaAtual(""); setSenhaNova(""); setSenhaConfirm("");
      setSenhaOk(true);
      setTimeout(() => setSenhaOk(false), 3000);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const perfil = usuario?.perfil === "admin" ? "Administrador" : "Usuário Básico";
  const email  = usuario?.funcionarios?.email || user?.email || "";

  return (
    <div>
      <h1 style={{ margin:"0 0 24px", fontSize:22, fontWeight:800, color:"#0F172A" }}>Meu Perfil</h1>

      <div style={{ display:"grid", gridTemplateColumns:"260px 1fr", gap:24, alignItems:"start" }}>

        {/* ── Card foto ── */}
        <div style={{ background:"#fff", borderRadius:16, border:"1px solid #E5E7EB", padding:28, textAlign:"center" }}>
          {/* Avatar grande + botão câmera */}
          <div style={{ position:"relative", display:"inline-block", marginBottom:16 }}>
            <div style={{
              width:96, height:96, borderRadius:"50%",
              background: usuario?.avatar_url ? "transparent" : "#7C3AED",
              display:"flex", alignItems:"center", justifyContent:"center",
              overflow:"hidden", margin:"0 auto",
              border:"3px solid #EDE9FE",
              boxShadow:"0 4px 20px rgba(124,58,237,0.25)",
            }}>
              {usuario?.avatar_url
                ? <img src={usuario.avatar_url} alt="avatar" style={{ width:"100%", height:"100%", objectFit:"cover" }} />
                : <span style={{ fontSize:32, fontWeight:800, color:"#fff" }}>
                    {(usuario?.funcionarios?.nome||"?").split(" ").map(n=>n[0]).join("").toUpperCase().slice(0,2)}
                  </span>
              }
            </div>

            {/* Botão câmera */}
            <button
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              style={{
                position:"absolute", bottom:0, right:0,
                width:30, height:30, borderRadius:"50%",
                background:"#7C3AED", border:"2px solid #fff",
                cursor: uploading ? "not-allowed" : "pointer",
                display:"flex", alignItems:"center", justifyContent:"center",
                boxShadow:"0 2px 8px rgba(0,0,0,0.2)",
              }}
              title="Trocar foto"
            >
              <Camera size={14} color="#fff" />
            </button>
            <input ref={fileRef} type="file" accept="image/*" style={{ display:"none" }} onChange={handleFotoChange} />
          </div>

          <div style={{ fontSize:16, fontWeight:700, color:"#0F172A" }}>{usuario?.funcionarios?.nome || "—"}</div>
          <div style={{ fontSize:13, color:"#7C3AED", fontWeight:600, marginTop:3 }}>{perfil}</div>
          <div style={{ fontSize:12, color:"#94A3B8", marginTop:4 }}>{email}</div>

          {uploading && (
            <div style={{ marginTop:12, fontSize:12, color:"#7C3AED", fontWeight:600 }}>
              📤 Enviando foto...
            </div>
          )}

          <div style={{ marginTop:16, fontSize:11, color:"#CBD5E1", lineHeight:1.5 }}>
            Clique no ícone 📷 para trocar a foto.<br/>
            Formatos: JPG, PNG, WebP · Max 3MB
          </div>
        </div>

        {/* ── Formulários ── */}
        <div style={{ background:"#fff", borderRadius:16, border:"1px solid #E5E7EB", overflow:"hidden" }}>
          {/* Tabs */}
          <div style={{ display:"flex", borderBottom:"1px solid #E5E7EB" }}>
            {[
              { key:"dados", label:"Dados pessoais", Icon:User },
              { key:"senha", label:"Alterar senha",  Icon:Lock },
            ].map(({ key, label, Icon }) => (
              <button key={key} onClick={() => setTab(key)}
                style={{
                  display:"flex", alignItems:"center", gap:7, padding:"14px 22px",
                  border:"none", cursor:"pointer", fontSize:13, fontWeight:600,
                  background:"transparent",
                  color: tab===key ? "#7C3AED" : "#6B7280",
                  borderBottom: tab===key ? "2px solid #7C3AED" : "2px solid transparent",
                  transition:"all 0.15s",
                }}>
                <Icon size={15} /> {label}
              </button>
            ))}
          </div>

          <div style={{ padding:28 }}>
            {/* ── Aba Dados ── */}
            {tab === "dados" && (
              <div>
                <div style={{ marginBottom:20 }}>
                  <label style={{ display:"block", fontSize:13, fontWeight:600, color:"#374151", marginBottom:7 }}>Nome completo</label>
                  <input
                    style={inp}
                    value={nome}
                    onChange={e => setNome(e.target.value)}
                    placeholder="Seu nome completo"
                    onFocus={e => e.target.style.borderColor="#7C3AED"}
                    onBlur={e => e.target.style.borderColor="#E2E8F0"}
                  />
                </div>

                <div style={{ marginBottom:20 }}>
                  <label style={{ display:"block", fontSize:13, fontWeight:600, color:"#374151", marginBottom:7 }}>Email</label>
                  <input
                    style={{ ...inp, background:"#F3F4F6", color:"#9CA3AF" }}
                    value={email}
                    disabled
                    title="O email não pode ser alterado aqui"
                  />
                  <p style={{ fontSize:11, color:"#9CA3AF", marginTop:5 }}>O email é usado para login e não pode ser alterado.</p>
                </div>

                <div style={{ marginBottom:24 }}>
                  <label style={{ display:"block", fontSize:13, fontWeight:600, color:"#374151", marginBottom:7 }}>Perfil</label>
                  <div style={{ padding:"10px 14px", background:"#F5F3FF", borderRadius:10, border:"1px solid #DDD6FE", fontSize:13, color:"#5B21B6", fontWeight:600 }}>
                    {perfil}
                  </div>
                  <p style={{ fontSize:11, color:"#9CA3AF", marginTop:5 }}>O perfil só pode ser alterado por um Administrador.</p>
                </div>

                <button onClick={salvarNome} disabled={saving}
                  style={{ background: saving?"#A78BFA":"#7C3AED", color:"#fff", border:"none", padding:"11px 24px", borderRadius:10, fontSize:14, fontWeight:700, cursor: saving?"not-allowed":"pointer", display:"flex", alignItems:"center", gap:8, boxShadow:"0 2px 8px rgba(124,58,237,0.3)" }}>
                  <Save size={15} /> {saving ? "Salvando..." : "Salvar alterações"}
                </button>
              </div>
            )}

            {/* ── Aba Senha ── */}
            {tab === "senha" && (
              <div>
                {senhaOk && (
                  <div style={{ display:"flex", alignItems:"center", gap:10, background:"#DCFCE7", border:"1px solid #86EFAC", borderRadius:10, padding:"12px 16px", marginBottom:20 }}>
                    <CheckCircle2 size={18} color="#16A34A" />
                    <span style={{ fontSize:13, fontWeight:600, color:"#166534" }}>Senha alterada com sucesso!</span>
                  </div>
                )}

                {[
                  { label:"Senha atual",     val:senhaAtual,    set:setSenhaAtual,    ph:"••••••••" },
                  { label:"Nova senha",      val:senhaNova,     set:setSenhaNova,     ph:"Mínimo 6 caracteres" },
                  { label:"Confirmar senha", val:senhaConfirm,  set:setSenhaConfirm,  ph:"Repita a nova senha" },
                ].map(({ label, val, set, ph }) => (
                  <div key={label} style={{ marginBottom:18 }}>
                    <label style={{ display:"block", fontSize:13, fontWeight:600, color:"#374151", marginBottom:7 }}>{label}</label>
                    <div style={{ position:"relative" }}>
                      <input
                        type={showSenhas ? "text" : "password"}
                        value={val}
                        onChange={e => set(e.target.value)}
                        placeholder={ph}
                        style={{ ...inp, paddingRight:44 }}
                        onFocus={e => e.target.style.borderColor="#7C3AED"}
                        onBlur={e => e.target.style.borderColor="#E2E8F0"}
                      />
                      {label === "Senha atual" && (
                        <button type="button" onClick={() => setShowSenhas(!showSenhas)}
                          style={{ position:"absolute", right:12, top:"50%", transform:"translateY(-50%)", border:"none", background:"none", cursor:"pointer", color:"#94A3B8" }}>
                          {showSenhas ? <EyeOff size={16}/> : <Eye size={16}/>}
                        </button>
                      )}
                    </div>
                    {/* Barra de força da nova senha */}
                    {label === "Nova senha" && val.length > 0 && (
                      <div style={{ marginTop:6 }}>
                        <div style={{ height:4, background:"#F3F4F6", borderRadius:99, overflow:"hidden" }}>
                          <div style={{
                            height:"100%", borderRadius:99, transition:"width 0.3s",
                            width: val.length < 6 ? "25%" : val.length < 10 ? "60%" : "100%",
                            background: val.length < 6 ? "#EF4444" : val.length < 10 ? "#F59E0B" : "#16A34A",
                          }}/>
                        </div>
                        <span style={{ fontSize:11, color: val.length<6?"#EF4444":val.length<10?"#D97706":"#16A34A" }}>
                          {val.length < 6 ? "Fraca" : val.length < 10 ? "Média" : "Forte"}
                        </span>
                      </div>
                    )}
                  </div>
                ))}

                <button onClick={alterarSenha} disabled={saving}
                  style={{ background: saving?"#A78BFA":"#7C3AED", color:"#fff", border:"none", padding:"11px 24px", borderRadius:10, fontSize:14, fontWeight:700, cursor: saving?"not-allowed":"pointer", display:"flex", alignItems:"center", gap:8, boxShadow:"0 2px 8px rgba(124,58,237,0.3)" }}>
                  <Lock size={15} /> {saving ? "Salvando..." : "Alterar senha"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
