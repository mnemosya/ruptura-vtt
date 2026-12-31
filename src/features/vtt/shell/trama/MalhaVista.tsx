"use client";

/** A malha como uma Sessão a conhece: para quem opera (grande) e para quem assiste (pequena). */

import { useEffect, useMemo, useRef, useState } from "react";
import { LockOpen } from "lucide-react";
import { chave, espacoDe, xy, type Grade } from "../../dominio/trama";
import { andou, controleDe, defesasVistas, nivelDoEspaco, nomeDaPeca, pecasVistas, type Olhar } from "../../dominio/tramaDoOperador";
import { desenharTrama, type MedidasTrama } from "../../dominio/tramaDesenho";
import { emRodadas, restam } from "../../dominio/tramaSessao";
import { ICONE_DO_TIPO, TokenDaRede, VERMELHO, type Rosto } from "./pecas";
import { RedeDesenhada, type AparenciaDaPeca } from "./RedeDesenhada";
import type { CameraDaMalha } from "./useCameraDaMalha";

const PASSO_MS = 62;
/** O avatar anda espaço por espaço até onde a Sessão diz que ele está. */
export function useAvatarAndando(g: Grade, pos: string): string {
  const [em, setEm] = useState(pos), agora = useRef(pos), grade = useRef(g);
  grade.current = g;
  useEffect(() => {
    if (agora.current === pos) return;
    const ir = (k: string) => { agora.current = k; setEm(k); };
    const rota = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? [] : andou(grade.current, agora.current, pos);
    if (rota.length < 3) { ir(pos); return; }
    let i = 1;
    const id = window.setInterval(() => { ir(rota[i]); if (++i >= rota.length) window.clearInterval(id); }, PASSO_MS);
    return () => window.clearInterval(id);
  }, [pos]);
  return em;
}

/** Quanto a rede já revelada ocupa, em pontos da malha. */
export function limitesDaMalha(o: Olhar, d: number) {
  const ps = [...Object.keys(o.s.vista).map(espacoDe), ...Object.values(o.s.els).map((e) => e.c)].map((c) => xy(c, d));
  if (!ps.length) ps.push(xy(espacoDe(o.s.pos), d));
  const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

export function MalhaVista({ o, medidas, cam, parada, avatar, rosto, rota, sel, tituloMin, leitura }: {
  o: Olhar; medidas: MedidasTrama; cam: CameraDaMalha; parada?: boolean;
  /** Espaço onde o avatar aparece agora. */
  avatar: string; rosto: Rosto; rota?: readonly string[] | null; sel?: string | null; tituloMin: number;
  /** Quem assiste não clica em nada. */
  leitura?: boolean;
}) {
  const { d } = medidas, [ax, ay] = xy(espacoDe(avatar), d);
  const defesas = useMemo(() => defesasVistas(o.s).map(([id, e]) => {
    const [x, y] = xy(e.c, d), junto = chave(e.c) === avatar, f = d / 42;
    return { id, n: e.n, sigla: e.t === "sen" ? "SE" : "AD", x: junto ? x + 21 * f : x, y: junto ? y - 19 * f : y, efeito: restam(e.ofuscada, o.rodada) ? "Ofuscada" : restam(e.exposta, o.rodada) ? `Exposta · ${emRodadas(restam(e.exposta, o.rodada))}` : "" };
  }), [o, d, avatar]);
  const desenho = useMemo(() => {
    const topo = Math.min(...Object.keys(o.s.vista).map((k) => xy(espacoDe(k), d)[1]));
    return desenharTrama({
      medidas, pecas: pecasVistas(o.s), grade: o.g, vista: (k) => o.s.vista[k] !== undefined, nome: (id) => nomeDaPeca(o, id), nivelDe: nivelDoEspaco(o.s),
      cobertos: new Set([avatar, ...defesasVistas(o.s).map(([, e]) => chave(e.c))]), rota: rota ?? undefined, topo: Number.isFinite(topo) ? topo : undefined, tituloMin,
      outros: leitura ? [] : defesas.map((f) => ({ id: f.id, x: f.x, y: f.y, nome: f.n, sub: f.efeito })),
    });
  }, [o, medidas, d, avatar, rota, tituloMin, leitura, defesas]);
  const aparencia = (id: string): AparenciaDaPeca => {
    const e = o.s.els[id], sl = sel === id ? " sl" : "";
    if (!e?.t) return { classe: `vul${sl}`, icone: null, rotulo: "Não identificado" };
    const aberto = e.t === "blo" && !!e.ab;
    return { classe: `${controleDe(o, id) ? "ctl" : e.t === "blo" ? (aberto ? "bla" : "blo") : ""}${sl}`, icone: aberto ? LockOpen : ICONE_DO_TIPO[e.t], rotulo: e.n };
  };
  return (
    <RedeDesenhada desenho={desenho} medidas={medidas} cam={cam} parada={parada} aparencia={aparencia} semFoco={leitura} avatares={[{ id: o.s.token, x: ax, y: ay, rosto, pulsa: true, passoMs: PASSO_MS }]}>
      {defesas.map((f) => (
        <div key={f.id} style={{ display: "contents" }}>
          <div className="ava" style={{ left: f.x, top: f.y }}><TokenDaRede rosto={{ sigla: f.sigla, nome: f.n, cor: VERMELHO, defesa: true }} /></div>
          {!leitura && <>
            <button type="button" className={`rv-mt-tm u dfs${sel === f.id ? " sl" : ""}`} style={{ left: f.x, top: f.y }} data-peca={f.id} aria-label={f.n} />
            <div className={`rot${desenho.emCima[f.id] === false ? "" : " cima"}`} style={{ left: f.x, top: f.y + (desenho.emCima[f.id] === false ? 31 : -31) }}><b>{f.n}</b>{f.efeito && <small className="vv">{f.efeito}</small>}</div>
          </>}
        </div>
      ))}
    </RedeDesenhada>
  );
}
