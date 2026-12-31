"use client";

/** Estudo: o desenho da etiqueta de condição e efeito no canto da mesa. */

import { type CSSProperties, type ReactNode, useState } from "react";
import { Bandage, X } from "lucide-react";
import { textoDaCondicao } from "@/features/vtt/combate/condicoes";
import { IconeDaCondicao, IconeDaMagia } from "@/features/vtt/combate/icones";
import { useDicaPortal } from "@/features/vtt/painel/ui/DicaPortal";

type Tipo = "condicao" | "efeito" | "ferimento";
interface Marca { id: string; tipo: Tipo; nome: string; nivel?: number; max?: number; /** Só na opção que escreve o efeito. */ curto: string; faz: string; sai?: string; icone: (tam: number, traco: number) => ReactNode }

const condicao = (slug: string, nome: string, curto: string, nivel?: number, max?: number): Marca => {
  const t = textoDaCondicao(slug, nivel ?? 1)!;
  return { id: slug, tipo: "condicao", nome, nivel, max, curto, faz: t.faz, sai: t.sai, icone: (tam, traco) => <IconeDaCondicao slug={slug} tam={tam} traco={traco} /> };
};
const SANGRANDO = condicao("sangrando", "Sangrando", "1d10 no fim da rodada", 3, 3);
const SANGRANDO_1 = condicao("sangrando", "Sangrando", "1d6 no fim da rodada", 1, 3);
const CAIDO = condicao("caido", "Caído", "Metade do deslocamento, –1 nos ataques");
const INCONSCIENTE = condicao("inconsciente", "Inconsciente", "Não age nem usa Reações");
const GUILLOTINE: Marca = {
  id: "sintonia", tipo: "efeito", nome: "Alvo da Guillotine", curto: "A armadura atingida perde 3 MIT", faz: "Se a Guillotine acertar de novo e a armadura mitigar o dano, a peça atingida perde 3 MIT em vez de 1, mesmo com Resistência.",
  sai: "Acaba se a Guillotine acertar outra criatura ou se quem a empunha encerrar um turno sem atacar este alvo.", icone: (tam, traco) => <IconeDaMagia magia="sintonia" tam={tam} traco={traco} />,
};
const BRACO: Marca = { id: "braco", tipo: "ferimento", nome: "Braço direito ferido", curto: "Membro Ferido", faz: "Membro Ferido.", icone: (tam, traco) => <Bandage size={tam} strokeWidth={traco} aria-hidden="true" /> };

const OPCOES: { id: string; nome: string; sobre: string }[] = [
  { id: "hoje", nome: "Antes", sobre: "Contorno em volta de tudo. A mesa usa a 5 desde 30/12/2026." },
  { id: "solta", nome: "1 · Sem caixa", sobre: "Ícone e nome soltos, com um fio entre eles. A mais leve: parece parte do cartão, não um botão." },
  { id: "bloco", nome: "2 · Ícone em bloco cheio", sobre: "A cor fica só no quadrado do ícone, chapada. O nome vem num fundo neutro, sem contorno." },
  { id: "numero", nome: "3 · Nível como número", sobre: "O nível ganha o número grande de PV, PE e Mana. Condição sem nível mostra só o nome." },
  { id: "peca", nome: "4 · Peça de ícone", sobre: "Quadrada, como as peças da armadura. O nome fica na dica. Ocupa menos e cabe muita coisa." },
  { id: "degraus", nome: "5 · Degraus de nível", sobre: "O nível vira traços inclinados, como os PA. Dá para ver quanto falta para o máximo." },
  { id: "tarja", nome: "6 · Tarja inclinada", sobre: "Cor chapada com letra escura e o corte das placas de turno. A que mais chama a atenção." },
  { id: "linha", nome: "7 · Uma por linha, com o efeito", sobre: "Diz o efeito sem precisar da dica. Ocupa mais altura do mapa." },
];
const CORES = [["ambar", "Âmbar"], ["gelo", "Branco-gelo"], ["tipo", "Uma cor por tipo"]] as const;
type Cor = (typeof CORES)[number][0];
const corDe = (cor: Cor, tipo: Tipo) => (tipo === "ferimento" ? "#ff6b7d" : cor === "gelo" ? "#cfeff4" : cor === "tipo" && tipo === "efeito" ? "#00d4ff" : "#ff8a1f");

function Etiqueta({ m, opcao, cor, onTirar }: { m: Marca; opcao: string; cor: Cor; onTirar?: () => void }) {
  const comNome = opcao === "peca";
  const { alvo, dica } = useDicaPortal(
    <span className="rv-dica-linhas">{comNome && <b>{m.nome}{m.nivel ? ` ${m.nivel}` : ""}</b>}<span>{m.faz}</span>{m.sai && <small>{m.sai}</small>}</span>,
    { lado: "abaixo", frase: true, noInicio: true },
  );
  const separado = opcao === "numero" || opcao === "peca" || opcao === "degraus";
  const dentro = (
    <>
      <span className="et-ic">{m.icone(opcao === "peca" ? 17 : opcao === "bloco" ? 14 : 13, opcao === "bloco" || opcao === "tarja" ? 2.4 : 2)}</span>
      {opcao !== "peca" && <span className="et-no">{m.nome}{m.nivel && !separado ? ` ${m.nivel}` : ""}</span>}
      {m.nivel && (opcao === "numero" || opcao === "peca") ? <span className="et-nv">{m.nivel}</span> : null}
      {m.nivel && m.max && opcao === "degraus" ? <span className="et-dg" role="img" aria-label={`nível ${m.nivel} de ${m.max}`}>{Array.from({ length: m.max }, (_, i) => <span key={i} data-on={i < m.nivel! || undefined} />)}</span> : null}
      {opcao === "linha" && <span className="et-cu">{m.curto}</span>}
      {onTirar && <X className="et-x" size={11} strokeWidth={2.6} aria-hidden="true" />}
    </>
  );
  const estilo = { "--e": corDe(cor, m.tipo) } as CSSProperties, nome = `${m.nome}${m.nivel ? ` ${m.nivel}` : ""}`;
  return (
    <>
      {onTirar
        ? <button type="button" className="et" style={estilo} aria-label={`Tirar ${nome}`} onClick={onTirar} {...alvo}>{dentro}</button>
        : <span className="et" style={estilo} aria-label={nome} {...alvo}>{dentro}</span>}
      {dica}
    </>
  );
}

function Numero({ nome, atual, max }: { nome: string; atual: number; max: number }) {
  return <span className="nu"><span className="ro">{nome}</span><span className="vl">{atual}</span><span className="mx">/{max}</span></span>;
}
const parte = (a: number, m: number) => ({ width: `${(a / m) * 100}%` });

function Canto({ nome, sigla, lado, completo, marcas, opcao, cor }: { nome: string; sigla: string; lado: string; completo: boolean; marcas: Marca[]; opcao: string; cor: Cor }) {
  const [fora, setFora] = useState<string[]>([]);
  const vistas = marcas.filter((m) => !fora.includes(m.id));
  return (
    <div className="cbt dve-palco">
      <div className="cr ra so" role="group" aria-label={`Recursos de ${nome}`} style={{ "--k": lado } as CSSProperties}>
        {completo && <div className="z pv"><Numero nome="PV" atual={7} max={15} /><span className="br"><i className="g" style={parte(7, 15)} /><i className="w" style={parte(7, 15)} /></span></div>}
        <span className="ros x"><span /><b>{sigla}</b></span>
        <b className="no">{nome}</b>
        <div className="dz">
          {completo && <><div className="z pe"><span className="f"><i className="w" style={parte(16, 16)} /></span><Numero nome="PE" atual={16} max={16} /></div>
            <div className="z mana"><span className="f"><i className="w" style={parte(17, 17)} /></span><Numero nome="Mana" atual={17} max={17} /></div></>}
        </div>
        <div className={`chs ets ets-${opcao}`}>{vistas.map((m) => <Etiqueta key={m.id} m={m} opcao={opcao} cor={cor} onTirar={completo ? () => setFora((l) => [...l, m.id]) : undefined} />)}</div>
      </div>
      {fora.length > 0 && <button type="button" className="botao botao--ghost botao--p dve-volta" onClick={() => setFora([])}>Pôr de volta</button>}
    </div>
  );
}

export function PreviewEtiquetas() {
  const [cor, setCor] = useState<Cor>("ambar");
  return (
    <main className="dve">
      <header>
        <h1>Etiqueta de condição</h1>
        <p>À esquerda, o seu personagem, com o X para tirar. À direita, um PN visto pelo jogador. Passe o mouse para ver a dica.</p>
        <div className="dve-cores" role="group" aria-label="Cor">
          {CORES.map(([id, nome]) => <button key={id} type="button" className={`botao botao--p ${cor === id ? "botao--soft" : "botao--outline"}`} aria-pressed={cor === id} onClick={() => setCor(id)}>{nome}</button>)}
        </div>
      </header>
      {OPCOES.map((o) => (
        <section key={o.id} id={o.id}>
          <h2>{o.nome}</h2>
          <p>{o.sobre}</p>
          <div className="dve-par">
            <Canto nome="Hilda Norren" sigla="HN" lado="#e08a3c" completo marcas={[SANGRANDO, CAIDO, GUILLOTINE, BRACO]} opcao={o.id} cor={cor} />
            <Canto nome="Sentinela" sigla="SE" lado="#e0455e" completo={false} marcas={[INCONSCIENTE, SANGRANDO_1]} opcao={o.id} cor={cor} />
          </div>
        </section>
      ))}
    </main>
  );
}
