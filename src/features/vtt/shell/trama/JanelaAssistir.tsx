"use client";

/** O grupo vendo a Sessão de alguém: só o que essa pessoa já revelou, sem mexer em nada. Portada de G2 e G3. */

import { useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { CLASSES_TRAMA } from "@/lib/rulesetV12/trama";
import type { TramaDoJogador } from "../../acoes/tramaActions";
import { espacoDe, xy } from "../../dominio/trama";
import type { Olhar } from "../../dominio/tramaDoOperador";
import { MINI } from "../../dominio/tramaDesenho";
import { MalhaVista, useAvatarAndando } from "./MalhaVista";
import { Botao, Chevron, JanelaTrama, Mini, Segmentos, TokenDaRede, type Rosto } from "./pecas";
import { useCameraDaMalha } from "./useCameraDaMalha";

const W = 530, H = 356;
function Malha({ o, rosto }: { o: Olhar; rosto: Rosto }) {
  const vp = useRef<HTMLDivElement>(null), avatar = useAvatarAndando(o.g, o.s.pos), camera = useCameraDaMalha(vp, { x: W / 2, y: H / 2, z: 1 });
  const { solta, setSolta } = camera, [mexendo, setMexendo] = useState(false), z = camera.cam.z, [ax, ay] = xy(espacoDe(avatar), MINI.d);
  // A janela acompanha o avatar até alguém mover a malha; quando ele anda, volta a acompanhar.
  useLayoutEffect(() => { setSolta(false); }, [o.s.pos, setSolta]);
  const cam = solta ? camera.cam : { x: W / 2 - ax * z, y: H / 2 - ay * z, z };
  useLayoutEffect(() => { camera.camRef.current = cam; });
  const largar = () => { camera.soltar(); setMexendo(false); };
  return (
    <div ref={vp} className="vp lei" style={{ height: H }} onContextMenu={(e) => e.preventDefault()} onPointerDown={(e) => { if (camera.apertar(e)) { e.currentTarget.setPointerCapture(e.pointerId); setMexendo(true); } }}
      onPointerMove={(e) => { camera.mover(e); }} onPointerUp={largar} onPointerCancel={largar}>
      <MalhaVista o={o} medidas={MINI} cam={cam} parada={mexendo || solta} avatar={avatar} rosto={rosto} tituloMin={(12 - cam.y) / cam.z} leitura />
    </div>
  );
}

export function JanelaAssistir({ trama: v, olhar: o, rosto, onParar }: { trama: TramaDoJogador; olhar: Olhar; rosto: Rosto; onParar: () => void }) {
  const [recolhida, setRecolhida] = useState(false), { s } = o, limite = CLASSES_TRAMA[v.classe].limite;
  const segs = <Segmentos className={`p${v.alerta ? " z" : ""}`} total={limite} cheios={v.det} />, nome = v.alerta ? "Alerta" : "Detecção";
  return (
    <JanelaTrama rotulo={`${s.nome} na Trama`} largura={recolhida ? 468 : 532} canto="baixo" testId="trama-assistir" cabeca={(cab) => (
      <div {...cab} style={{ height: 64, padding: "0 12px 0 10px", gap: 8 }}>
        <span className="mtk" style={{ width: 56, height: 56 }}><TokenDaRede rosto={rosto} /></span>
        <span className="cba"><b>{s.nome}</b><small>{v.nome} · Nível {s.nivel}</small></span>
        {recolhida && <span className={`val${v.alerta ? " ale" : ""}`} role="img" aria-label={`${nome} ${v.det} de ${limite}`}>{segs}</span>}
        <Botao className="jf-mini" aria-expanded={!recolhida} aria-label={recolhida ? "Expandir" : "Recolher"} onClick={() => setRecolhida(!recolhida)}><Chevron recolhida={recolhida} /></Botao>
        <Mini rotulo="Parar de assistir" icone={X} onClick={onParar} />
      </div>
    )}>
      {!recolhida && <>
        <Malha key={s.token} o={o} rosto={rosto} />
        <div className="fxa" style={{ height: 58, gap: 26, padding: "0 20px" }}>
          <span className="val"><b>{s.ram}<small>/{s.ramMax}</small></b><span>RAM</span></span>
          <span className="val"><b>{s.rastro}</b><span>Rastro</span></span>
          <span className={`val${v.alerta ? " ale" : ""}`} style={{ marginLeft: "auto" }}><span>{nome}</span>{segs}</span>
        </div>
      </>}
    </JanelaTrama>
  );
}
