"use client";

/** O que a arma sabe fazer além do ataque comum, no cartão de quem vai ser atacado. */

import { ChevronsUp, CircleDot, Flame, Focus, Hammer, type LucideIcon, MapPin, MoveRight, Radar, Swords, Triangle, Waves, Zap } from "lucide-react";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import type { Golpe } from "./arsenal";
import type { Efeito } from "./efeitos";
import type { EstadoDoCorpo } from "./estado";
import {
  type EscolhaDaArma, type IdDaEscolha, ENTRE_OS_DA_VARREDURA, METROS_DA_VARREDURA, METROS_DO_DESVIO, acelerou, acesaDe, ajustesDaArma, alternar, cadenciaDe, coneDasEscolhas, danoDaArea, doGolpe, ehSidewinder, escolhasDaArma, escolhasValidas, reparteOsDesvios, semSeDeslocar,
} from "./familias";
import { Passo } from "./FaixaDaTroca";
import { Retrato, corDoLado, estiloVar } from "./pecas";
import type { DadoExtra, Parcela } from "./troca";

const ICONE: Record<IdDaEscolha, LucideIcon> = {
  sobretensao_1: ChevronsUp, sobretensao_2: ChevronsUp, feixe: Focus, neurochoque: Zap, pulso: Radar, rastreadora: MapPin, fica: CircleDot, varredura: Swords, uppercut: ChevronsUp, ariete: MoveRight, martelo: Hammer, sismico: Waves, aberto: Triangle, labareda: Flame,
};
interface Perto { token: TokenApresentacao; metros: number; /** Até o alvo. */ doAlvo: number }
export interface NaHabilidade {
  opcoes: readonly EscolhaDaArma[];
  ativas: string[];
  /** PA a mais; a Cadência tira 1. */
  pa: number;
  extras: DadoExtra[];
  ajustes: Parcela[];
  /** Quem mais entra no golpe, quando a habilidade diz. */
  alvos: Record<string, number> | null;
  cone: number | null;
  /** Quem pode entrar junto, e o que isso faz. */
  juntar: { faz: "varredura" | "desvio"; quem: Perto[] } | null;
  notas: string[];
  pedido: { habilidades?: string[]; desvios?: { tokenId: string; disparos: number }[] };
}
/** `marcadas`: o que a pessoa ligou; `null` = ainda como a arma vem. `junto`: quem ela pôs no desvio ou na Varredura. */
export function naHabilidade(x: {
  golpe: Golpe; quem: { id: string; mov?: unknown; estado: EstadoDoCorpo }; alvoId: string; metros: number; disparos: number; dividida: boolean; segunda: boolean; marcadas: string[] | null; junto: Record<string, number>; perto: readonly Perto[]; efeitos: readonly Efeito[]; noCone: (alvoId: string, metros: number) => string[];
}): NaHabilidade {
  const { modelo } = x.golpe, slug = modelo?.slug, arma = x.golpe.armaInstanceId, longe = !x.golpe.corpoACorpo;
  const opcoes = x.segunda || !slug ? [] : escolhasDaArma(slug, longe).filter((o) => o.id !== "labareda" || (!!arma && !!acesaDe(x.efeitos, x.quem.id, arma)));
  const validas = escolhasValidas(slug, longe, x.marcadas ?? opcoes.filter((o) => o.ligada).map((o) => o.id)).filter((o) => opcoes.includes(o) && !(semSeDeslocar(o.id) && x.quem.mov)), ativas = validas.map((o) => o.id as string);
  const cone = coneDasEscolhas(validas), varre = ativas.includes("varredura"), cadencia = x.segunda ? null : cadenciaDe(x.efeitos, x.quem.id, arma, x.alvoId);
  const g = doGolpe({ item: modelo ?? null, metros: x.metros, escolhas: ativas, mira: x.quem.estado.marcas.some((m) => m.nome === "Mira"), efeitos: x.efeitos, de: x.quem.id, alvo: x.alvoId, arma });
  const juntar: NaHabilidade["juntar"] = varre ? { faz: "varredura", quem: x.perto.filter((v) => v.metros <= METROS_DA_VARREDURA && v.doAlvo <= ENTRE_OS_DA_VARREDURA) } : ehSidewinder(slug) && !x.dividida ? { faz: "desvio", quem: x.perto.filter((v) => v.doAlvo <= METROS_DO_DESVIO) } : null;
  const juntos = Object.entries(x.junto).filter(([id]) => juntar?.quem.some((v) => v.token.id === id));
  const desvios = juntar?.faz !== "desvio" ? [] : juntos.map(([tokenId, n]) => ({ tokenId, disparos: reparteOsDesvios(slug) ? Math.min(n, x.disparos) : x.disparos }));
  return {
    opcoes, ativas, cone, juntar: juntar?.quem.length ? juntar : null, pa: validas.reduce((s, o) => s + o.pa, 0) - (cadencia ? 1 : 0), extras: danoDaArea(ativas) ? [] : g.extras.filter((e) => e.n !== 0), ajustes: longe ? ajustesDaArma(modelo, x.metros) : [],
    alvos: cone ? Object.fromEntries([x.alvoId, ...x.noCone(x.alvoId, cone).filter((id) => id !== x.alvoId)].slice(0, 12).map((id) => [id, 1])) : varre ? Object.fromEntries([x.alvoId, ...juntos.map(([id]) => id)].slice(0, 2).map((id) => [id, 1])) : null,
    notas: [...(cadencia ? ["Cadência Ressonante: 1 PA a menos"] : []), ...(g.gastaMit ? [`Ressonância: a Perfuração gasta ${g.gastaMit} de MIT`] : []), ...(acelerou(slug, x.metros) ? [`Segunda etapa: ignora ${g.ignoraMit} de MIT${g.dobraPd ? " e dobra o dano na cobertura" : ""}`] : [])],
    pedido: { ...(ativas.length ? { habilidades: ativas } : {}), ...(desvios.length ? { desvios } : {}) },
  };
}

export function HabilidadesDaArma({ h, slug, longe, deslocou, disparos, junto, onMarcar, onJuntar }: {
  h: NaHabilidade; slug: string | undefined; longe: boolean; deslocou: boolean; disparos: number; junto: Record<string, number>; onMarcar: (l: string[]) => void; onJuntar: (j: Record<string, number>) => void;
}) {
  const reparte = h.juntar?.faz === "desvio" && reparteOsDesvios(slug) && disparos > 1, usados = Object.values(junto).reduce((s, n) => s + n, 0);
  const alterna = (id: string) => { const { [id]: ja, ...resto } = junto; onJuntar(ja ? resto : reparte ? (usados < disparos ? { ...junto, [id]: 1 } : junto) : { [id]: 1 }); };
  return (
    <>
      {h.opcoes.map((o) => {
        const Icone = ICONE[o.id], on = h.ativas.includes(o.id), preso = semSeDeslocar(o.id) && deslocou, custo = [o.pa && `+${o.pa} PA`, o.cargas && `+${o.cargas} carga`].filter(Boolean).join(" · ");
        return (
          <button key={o.id} type="button" className="u alv hab" aria-pressed={on} aria-disabled={preso || undefined} onClick={() => { if (!preso) onMarcar(alternar(slug, longe, h.ativas, o.id)); }} data-testid={`combate-habilidade-${o.id}`}>
            <Icone size={16} strokeWidth={1.8} aria-hidden="true" /><span><b>{o.nome}</b><small>{preso ? "Só sem ter se deslocado no turno" : o.resumo}</small></span>{custo && <em>{custo}</em>}
          </button>
        );
      })}
      {h.juntar && (
        <div className="hbj" role="group" aria-label={h.juntar.faz === "desvio" ? "Desviar para" : "Acertar também"}>
          <small>{h.juntar.faz === "desvio" ? "Se acertar, desvia para" : "Acertar também"}</small>
          <div>
            {h.juntar.quem.map(({ token: t }) => {
              const n = junto[t.id] ?? 0;
              return (
                <span key={t.id} className="hbp">
                  <button type="button" className="u" aria-pressed={n > 0} style={estiloVar({ "--k": corDoLado(t.lado) })} onClick={() => alterna(t.id)} data-testid={`combate-junto-${t.id}`}><span className="ps"><Retrato token={t} lado={t.lado === "pj" ? "pj" : "pn"} /></span>{t.nome}</button>
                  {reparte && n > 0 && <Passo valor={n} rotulo={`disparos que desviam para ${t.nome}`} onMudar={(d) => { const novo = n + d; if (novo < 1) alterna(t.id); else if (usados + d <= disparos) onJuntar({ ...junto, [t.id]: novo }); }} />}
                </span>
              );
            })}
          </div>
        </div>
      )}
      {h.notas.map((n) => <p key={n} className="ntc hbn">{n}</p>)}
    </>
  );
}

/** O cone do disparo, no palco, enquanto o cartão está aberto. */
export const ConeNoPalco = ({ pontos }: { pontos: readonly { x: number; y: number }[] }) => (
  <svg className="cbt-cone" aria-hidden="true" data-testid="combate-cone"><polygon points={pontos.map((p) => `${p.x},${p.y}`).join(" ")} /></svg>
);
