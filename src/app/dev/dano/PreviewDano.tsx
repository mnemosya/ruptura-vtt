"use client";

/** Conferência do dano na tela: o cartão de verdade e a camada da borda, com números de exemplo. */

import { useState } from "react";
import { CartaoDeRecursos, pvCriticos } from "@/features/vtt/combate/CartaoDeRecursos";
import { EstadoNaBarra } from "@/features/vtt/combate/Colapso";
import { CamadaDoDano } from "@/features/vtt/combate/DanoNaTela";
import { esquecer, segurar, soltar } from "@/features/vtt/combate/animacao/ateOImpacto";
import { ESTADO_LIMPO, type EstadoDoCorpo } from "@/features/vtt/combate/estado";
import type { TokenApresentacao } from "@/features/vtt/dominio/tokenApresentacao";
import type { SelectedTokenHudData } from "@/lib/vtt/hudTypes";

const EU = "kestrel";
const OUTROS = [{ id: "vigia", x: 1228, y: 141, cor: "#c0392b" }, { id: "a", x: 79, y: 160, cor: "#e08a3c" }, { id: "b", x: 134, y: 180, cor: "#e0a03c" }, { id: "c", x: 1316, y: 142, cor: "#b5452f" }, { id: "d", x: 1338, y: 180, cor: "#a8402c" }];
type Estado = { pv: number; pe: number; mana: number; queda: "corpo" | "mente" | null };
const INICIO: Estado = { pv: 9, pe: 11, mana: 12, queda: null };

export function PreviewDano() {
  const [e, setE] = useState<Estado>(INICIO);
  const [golpe, setGolpe] = useState<{ n: number; tipo: "pv" | "pe" } | null>(null);
  const bate = (tipo: "pv" | "pe", muda: Partial<Estado>) => { setE((x) => ({ ...x, ...muda })); setGolpe((g) => ({ n: (g?.n ?? 0) + 1, tipo })); };
  const dados = { tokenId: EU, sceneId: "s", campaignId: "c", name: "Kestrel", initials: "KE", imageUrl: null, canControl: true, tokenRevision: 0,
    resources: { pv: { atual: e.pv, max: 13 }, pe: { atual: e.pe, max: 11 }, mana: { atual: e.mana, max: 12 } } } satisfies SelectedTokenHudData;
  const token = { id: EU, nome: "Kestrel", sigla: "KE", lado: "pj", retrato: null, condicoes: [], podeControlar: true } as unknown as TokenApresentacao;
  const corpo = { ...ESTADO_LIMPO, queda: e.queda ? { dim: e.queda, seg: 1, estavel: false, bonus: 1, inicio: "x", fim: null, marcador: true, resistiu: false, teste: null } : null } as unknown as EstadoDoCorpo;
  const caiu = e.queda === "corpo" ? "morrendo" : e.queda === "mente" ? "delirando" : null;
  const critico = !caiu && e.pv > 0 && pvCriticos(e.pv, 13), deficit = !caiu && e.pe <= 0;
  return (
    <main style={{ minHeight: "100vh", background: "#050d13", color: "#eaf6ff", padding: 24, fontFamily: "var(--font-corpo), sans-serif" }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        <button type="button" className="botao botao--neutro botao--p" data-testid="golpe" onClick={() => bate("pv", { pv: e.pv - 4 })}>Golpe: –4 PV</button>
        {/* Como na mesa: a conta muda na hora, e o golpe só chega no mapa 900 ms depois. */}
        <button type="button" className="botao botao--neutro botao--p" data-testid="golpe-no-ar" onClick={() => {
          esquecer("teste"); segurar("teste", [EU]); setE((x) => ({ ...x, pv: x.pv - 4 }));
          setTimeout(() => { soltar("teste", EU, "golpe"); setTimeout(() => setGolpe((g) => ({ n: (g?.n ?? 0) + 1, tipo: "pv" })), 50); }, 900);
          setTimeout(() => soltar("teste"), 1100);
        }}>Golpe que demora a chegar</button>
        <button type="button" className="botao botao--neutro botao--p" data-testid="perde-pe" onClick={() => bate("pe", { pe: e.pe - 4 })}>Perder 4 PE</button>
        <button type="button" className="botao botao--neutro botao--p" data-testid="gasta-mana" onClick={() => setE((x) => ({ ...x, mana: x.mana - 3 }))}>Gastar 3 de Mana</button>
        <button type="button" className="botao botao--neutro botao--p" data-testid="critico" onClick={() => setE({ ...INICIO, pv: 2 })}>PV críticos</button>
        <button type="button" className="botao botao--neutro botao--p" data-testid="deficit" onClick={() => setE({ ...INICIO, pe: -2 })}>PE em déficit</button>
        <button type="button" className="botao botao--neutro botao--p" data-testid="morrendo" onClick={() => setE({ ...INICIO, pv: 0, queda: "corpo" })}>Colapso físico</button>
        <button type="button" className="botao botao--neutro botao--p" data-testid="delirando" onClick={() => setE({ ...INICIO, pv: 7, pe: -6, queda: "mente" })}>Colapso mental</button>
        <button type="button" className="botao botao--neutro botao--p" data-testid="volta" onClick={() => { setE(INICIO); setGolpe(null); }}>Voltar</button>
      </div>
      <div className="rv-palco" data-dano={caiu ?? undefined} data-testid="palco" style={{ position: "relative", width: 1440, height: 900, background: "#070f15" }}>
        <div className="rv-mapa-camada">
          <svg className="rv-mapa" width="1440" height="900" viewBox="0 0 1440 900">
            <defs><pattern id="dvd-hex" width="44" height="76" patternUnits="userSpaceOnUse"><path d="M22 0 44 13v25L22 51 0 38V13zM22 51v25" fill="none" stroke="#1d4a5c" strokeWidth="1" /></pattern></defs>
            <rect width="1440" height="900" fill="#0d2a38" /><rect width="1440" height="900" fill="url(#dvd-hex)" />
            <path d="M0 124h190M342 124h308M364 0v124M650 124v90M0 212h256M298 212h352M408 232v180" stroke="#9fc4d6" strokeWidth="3" fill="none" />
            <g className="rv-token" data-token-id={EU} transform="translate(488 282)"><circle r="32" fill="#12303f" stroke="#e08a3c" strokeWidth="3" /><g className="rv-token-avatar"><circle r="24" fill="#e08a3c" /><circle cx="-8" cy="-5" r="3" fill="#07131c" /><circle cx="8" cy="-5" r="3" fill="#07131c" /><path d="M-9 9q9 7 18 0" stroke="#07131c" strokeWidth="3" fill="none" /></g></g>
            {OUTROS.map((o) => <g key={o.id} className="rv-token" data-token-id={o.id} transform={`translate(${o.x} ${o.y})`}><circle r="22" fill="#12303f" stroke={o.cor} strokeWidth="3" /><g className="rv-token-avatar"><circle r="16" fill={o.cor} /><circle cx="-5" cy="-3" r="2" fill="#07131c" /><circle cx="5" cy="-3" r="2" fill="#07131c" /><path d="M-6 6q6 5 12 0" stroke="#07131c" strokeWidth="2" fill="none" /></g></g>)}
          </svg>
        </div>
        <CamadaDoDano tokenId={EU} caiu={caiu} critico={critico} deficit={deficit} golpe={golpe} tunel={{ "--tx": `${488 / 14.4}%`, "--ty": `${282 / 9}%` } as React.CSSProperties}
          lado={{ "--gx": "100%", "--gy": "31%", "--ga": ".4" } as React.CSSProperties} />
        <div className="cbt cbt-mesa">
          <CartaoDeRecursos sente token={token} dados={dados} corpo={corpo} etiquetas={[]} efeitos={[]} rodada={3} onTirarEtiqueta={() => {}} onSegmento={() => {}} onTirarFerimento={() => {}} onEncerrar={() => {}}
            onMudar={(m) => { if (m.type === "resource") setE((x) => ({ ...x, [m.resource]: m.value })); }} />
          {e.queda && <div className="bs d" style={{ position: "absolute", left: 566, top: 826, display: "flex" }}><EstadoNaBarra e={corpo} /></div>}
        </div>
      </div>
    </main>
  );
}
