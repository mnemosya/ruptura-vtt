"use client";

import { useState } from "react";
import { BatteryCharging, Bomb, Crosshair, Expand, EyeOff, Minus, Plus, Scale, ShieldPlus, Split, Timer, Zap, type LucideIcon } from "lucide-react";
import { SURTOS_SOBRECARGA } from "../../../../../lib/rulesetV12/ruptura";
import { useDicaPortal } from "../../../../mesas/[campaignId]/vtt/_painel/ui/DicaPortal";
import { ArteJanela, JanelaFicha } from "./JanelaFicha";

const ICONE: Record<string, LucideIcon> = {
  "Surto de Energia": BatteryCharging,
  "Surto de Foco": Crosshair,
  "Surto de Desequilíbrio": Scale,
  "Surto de Impacto": Bomb,
  "Surto de Urgência": Timer,
  "Surto de Discrição": EyeOff,
  "Surto de Expansão": Expand,
  "Surto de Proteção": ShieldPlus,
  "Surto de Difusão": Split,
};

const NOME_MARCA: Record<string, string> = { expansao_arcana: "Expansão Arcana", pelicula_arcana: "Película Arcana", poder_difuso: "Poder Difuso" };
const curto = (n: string) => n.replace(/^Surto de /, "");

/** Surto de Sobrecarga: lista à esquerda, o escolhido à direita (efeito, uso, preço) e Liberar. */
export function SurtoJanela({ usada, limite, dado, marcas, onEscolher, onFechar }: {
  usada: number;
  limite: number;
  /** Dado do dano psíquico por ponto (ex.: "1d4"). */
  dado: string;
  marcas: string[];
  onEscolher: (tipo: string, pontos: number) => void;
  onFechar: () => void;
}) {
  const restante = Math.max(0, limite - usada);
  const ok = (s: (typeof SURTOS_SOBRECARGA)[number]) => s.custo.min <= restante && (!s.exigeMarcaId || marcas.includes(s.exigeMarcaId));
  const [nome, setNome] = useState((SURTOS_SOBRECARGA.find(ok) ?? SURTOS_SOBRECARGA[0]).nome);
  const [pts, setPts] = useState(1);
  const [enviando, setEnviando] = useState(false);
  const surto = SURTOS_SOBRECARGA.find((s) => s.nome === nome) ?? SURTOS_SOBRECARGA[0];
  const disponivel = ok(surto);
  const maxPts = Math.min(surto.custo.max, restante);
  const pontos = surto.custo.min === surto.custo.max ? surto.custo.min : Math.min(Math.max(pts, surto.custo.min), Math.max(surto.custo.min, maxPts));
  const depois = usada + pontos;
  const Icone = ICONE[surto.nome] ?? Zap;
  const motivo = (s: (typeof SURTOS_SOBRECARGA)[number]) =>
    ok(s) ? "" : s.exigeMarcaId && !marcas.includes(s.exigeMarcaId) ? `Exige a Marca ${NOME_MARCA[s.exigeMarcaId] ?? s.exigeMarcaId}` : "Passaria do limite de Sobrecarga";
  const cheio = restante === 0;

  return (
    <JanelaFicha
      titulo="Surto de Sobrecarga"
      tom="var(--hx-amb)"
      largura={600}
      classe={cheio ? undefined : "pf-surto"}
      sub={[<span key="l" className="pf-tag hx-amb">Ação livre</span>]}
      onFechar={onFechar}
      arte={
        <ArteJanela ident={[<span key="s" className="pf-tag hx-dim">Surto</span>, <><span className="pf-tag hx-dim">Sobrecarga</span><b className="hx-amb">{usada}</b></>]}>
          <span className="pf-heroi-ic"><Icone size={34} strokeWidth={2} aria-hidden="true" /></span>
        </ArteJanela>
      }
      rodape={cheio ? undefined : (
        <button type="button" className="pf-rolar" disabled={!disponivel || enviando} data-testid="surto-liberar"
          onClick={() => { if (enviando || !disponivel) return; setEnviando(true); onEscolher(surto.nome, pontos); }}>
          Liberar <small>{curto(surto.nome)}</small>
        </button>
      )}
    >
      {cheio ? (
        <p className="pf-desc">Sobrecarga no limite ({usada}/{limite}). Novos surtos só depois de um descanso longo.</p>
      ) : <>
        <div className="pf-sx-lista" role="listbox" aria-label="Surtos">
          {SURTOS_SOBRECARGA.map((s) => (
            <ItemSurto key={s.nome} nome={curto(s.nome)} Icone={ICONE[s.nome] ?? Zap} custo={s.custo.min === s.custo.max ? String(s.custo.min) : `${s.custo.min}–${s.custo.max}`}
              selecionado={s.nome === surto.nome} motivo={motivo(s)} onEscolher={() => setNome(s.nome)} />
          ))}
        </div>
        <section className="pf-sx-det" aria-live="polite">
          <div className="pf-sx-cab"><span className="pf-sx-ic"><Icone size={20} strokeWidth={2} aria-hidden="true" /></span><h3>{curto(surto.nome)}</h3></div>
          <dl className="pf-dl"><dt>Efeito</dt><dd>{surto.efeito}</dd><dt>Uso</dt><dd className="pf-dim">{surto.quando}</dd></dl>
          <div className="pf-linhas">
            {surto.custo.max > surto.custo.min && (
              <div><span className="pf-tag hx-dim">Pontos (−PA na magia)</span>
                <span className="pf-passo">
                  <button type="button" aria-label="Menos um ponto" disabled={pontos <= surto.custo.min} onClick={() => setPts(pontos - 1)}><Minus size={10} strokeWidth={2.5} /></button>
                  <span>{pontos}</span>
                  <button type="button" aria-label="Mais um ponto" disabled={pontos >= maxPts} onClick={() => setPts(pontos + 1)}><Plus size={10} strokeWidth={2.5} /></button>
                </span>
              </div>
            )}
            <div><span className="pf-tag hx-dim">Sobrecarga <b className="hx-amb">+{pontos}</b></span>
              <span className="pf-trilha-sx" aria-label={`Sobrecarga ${usada} de ${limite}${disponivel ? `, vai a ${depois}` : ""}`}>
                <span>{Array.from({ length: limite }, (_, i) => <i key={i} data-estado={i < usada ? "usado" : disponivel && i < depois ? "novo" : "livre"} />)}</span>
                <span className="pf-sx-num">{usada}{disponivel && pontos > 0 && <><i aria-hidden="true">→</i><b>{depois}</b></>}<small>/{limite}</small></span>
              </span>
            </div>
            <div><span className="pf-tag hx-dim">Dano psíquico</span><span className="pf-sx-val">{pontos > 1 ? `${pontos} × ${dado}` : dado} <small>em PE</small></span></div>
          </div>
          {disponivel && depois >= limite && (
            <div className="pf-aviso" role="note">Alcança o limite: teste de Vontade CD 7 (falha: Atordoado por 1 rodada) e uma Ruptura, resolvida na aba Ruptura.</div>
          )}
        </section>
      </>}
    </JanelaFicha>
  );
}

function ItemSurto({ nome, Icone, custo, selecionado, motivo, onEscolher }: {
  nome: string; Icone: LucideIcon; custo: string; selecionado: boolean; motivo: string; onEscolher: () => void;
}) {
  const { alvo, dica } = useDicaPortal(motivo, { lado: "direita" });
  return (
    <>
      <button type="button" role="option" aria-selected={selecionado} className="pf-sx-item" data-trava={motivo ? "" : undefined}
        onClick={onEscolher} {...(motivo ? alvo : {})}>
        <Icone size={16} strokeWidth={2} aria-hidden="true" /><span>{nome}</span><small>{custo}</small>
      </button>
      {motivo && dica}
    </>
  );
}
