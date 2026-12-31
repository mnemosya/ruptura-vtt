"use client";

/**
 * Registrar uma sessão que já aconteceu fora do VTT (PRD 2.3): presencial
 * ou em outro programa. Sessão online nasce sozinha; esta é só para o
 * passado, com a data e os presentes marcados à mão.
 */

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { lerJogadoresConvitesAction } from "@/features/vtt/painel/acoes/administracaoPainel";

const doisDigitos = (n: number) => String(n).padStart(2, "0");
const hojeLocal = () => { const d = new Date(); return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`; };

export function RegistrarSessao({ campaignId, onRegistrar, onCancelar }: {
  campaignId: string;
  onRegistrar: (dados: { inicio: string; fim: string | null; presentes: string[] }) => Promise<boolean>;
  onCancelar: () => void;
}) {
  const [dia, setDia] = useState(hojeLocal());
  const [comeco, setComeco] = useState("19:00");
  const [fim, setFim] = useState("22:00");
  const [jogadores, setJogadores] = useState<{ userId: string; nome: string }[] | null>(null);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    void lerJogadoresConvitesAction(campaignId).then((r) => {
      if (!vivo) return;
      const js = r.ok && r.dados ? r.dados.participantes.filter((p) => p.role === "player").map((p) => ({ userId: p.userId, nome: p.displayName })) : [];
      setJogadores(js);
      setMarcados(js.map((j) => j.userId));
    });
    return () => { vivo = false; };
  }, [campaignId]);

  async function registrar() {
    const inicio = new Date(`${dia}T${comeco}`);
    let termino = fim ? new Date(`${dia}T${fim}`) : null;
    if (termino && termino < inicio) termino = new Date(termino.getTime() + 86400000);
    if (Number.isNaN(inicio.getTime())) { setErro("Escolha o dia e a hora em que a sessão começou."); return; }
    if (inicio > new Date()) { setErro("Sessão registrada à mão já aconteceu: escolha um momento no passado."); return; }
    setEnviando(true); setErro(null);
    const ok = await onRegistrar({ inicio: inicio.toISOString(), fim: termino ? termino.toISOString() : null, presentes: marcados });
    setEnviando(false);
    if (!ok) setErro("Não foi possível registrar a sessão.");
  }

  return (
    <article className="og-pagina" data-testid="organizador-registrar-sessao">
      <div className="og-topo">
        <span className="og-tag og-caminho">Sessões / <b>Registrar sessão</b></span>
        <i />
        <button type="button" className="og-quad" aria-label="Cancelar" onClick={onCancelar} style={{ width: 32, height: 32 }}><X size={16} aria-hidden="true" /><span className="og-dica" aria-hidden="true">Cancelar</span></button>
      </div>
      <div className="og-doc og-rol">
        <div className="og-pg">
          <div className="og-tag" style={{ color: "var(--og-cy)" }}>Sessão que já aconteceu</div>
          <h2 className="og-titulo">Registrar sessão</h2>
          <p className="og-reg-x">Para sessões fora do VTT, presenciais ou em outro programa. As sessões online aparecem aqui sozinhas.</p>
          <div className="og-reg-campos">
            <label><span className="og-tag">Dia</span><input className="campo" type="date" value={dia} max={hojeLocal()} onChange={(e) => setDia(e.target.value)} data-testid="organizador-reg-dia" /></label>
            <label><span className="og-tag">Começo</span><input className="campo" type="time" value={comeco} onChange={(e) => setComeco(e.target.value)} /></label>
            <label><span className="og-tag">Fim</span><input className="campo" type="time" value={fim} onChange={(e) => setFim(e.target.value)} /></label>
          </div>
          <div className="og-cab-pres" style={{ marginTop: 22 }}>
            <span className="og-tag">Presentes · {marcados.length + 1}</span><i />
          </div>
          <div className="og-chips" style={{ marginTop: 10 }}>
            <span className="og-chip-p"><b />Você <span className="og-chip-p-x">· narração</span></span>
            {(jogadores ?? []).map((j) => {
              const on = marcados.includes(j.userId);
              return (
                <button key={j.userId} type="button" className="og-chip-p" data-fora={!on || undefined} aria-pressed={on}
                  onClick={() => setMarcados((m) => (on ? m.filter((x) => x !== j.userId) : [...m, j.userId]))}>
                  <b />{j.nome}
                </button>
              );
            })}
          </div>
          {erro && <p className="og-reg-erro" role="alert">{erro}</p>}
          <div style={{ display: "flex", gap: 10, marginTop: 26 }}>
            <button type="button" className="botao botao--laranja botao--tonal" disabled={enviando} onClick={() => void registrar()} data-testid="organizador-reg-confirmar">Registrar sessão</button>
            <button type="button" className="botao botao--neutro botao--outline" onClick={onCancelar}>Cancelar</button>
          </div>
        </div>
      </div>
    </article>
  );
}
