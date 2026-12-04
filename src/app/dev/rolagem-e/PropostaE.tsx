"use client";

/**
 * PROPOSTA E — CARTA (refinada).
 *
 * A janela "Rolar Dados" sai da barra de ferramentas (botão R), com a
 * moldura das outras janelas de ferramenta (`JanelaFerramenta`, pele F).
 * Dentro dela, a composição da carta: a perícia como título, o
 * atributo, a conta e a CD. Rolar não muda a janela — o resultado vai
 * para o Chat Log.
 *
 * A Sobrecarga se usa no CARTÃO DO CHAT: a régua das dez faces (a da
 * proposta D) mostra onde caiu o Normal e onde caiu o Sobrecarga; o par
 * Normal/Sobrecarga dá os dois totais; e a faixa "Usar Sobrecarga", com
 * o preço num selo, faz a troca. Depois da troca, a mesma faixa vira a
 * consequência com o Desfazer.
 *
 * Cor: o Sobrecarga tem a cor do PREÇO (violeta +1, magenta Ruptura,
 * vermelho Integridade) — no selo, na faixa e na luz do dado na mesa.
 */

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Dices, Eye, Lock, Menu, Undo2, Users } from "lucide-react";
import { RollButton } from "../../mesas/[campaignId]/vtt/_dados3d/ResultadoRolagem";
import { Chevron } from "../../mesas/[campaignId]/vtt/_dados3d/icones";
import { createPortal } from "react-dom";
import { useDicaFlutuante } from "../../mesas/[campaignId]/vtt/_shell/DicaFlutuante";
import { JanelaFerramenta } from "../../mesas/[campaignId]/vtt/_shell/JanelaFerramenta";
import { ATALHO_FERRAMENTA, ROTULO_FERRAMENTA, type FerramentaId } from "../../mesas/[campaignId]/vtt/_ferramentas/controlador";
import { Prototipo } from "../rolagem/_base/Prototipo";
import { PolyDie } from "../../mesas/[campaignId]/vtt/_dados3d/PolyDie";
import { AvatarSigla, SeletorToken } from "../rolagem/_base/Janela";
import {
  parcelasDe, resolucao, resolucaoAntes, trocada, usado, useProto, type Proposta, type Rolagem, type Visibilidade,
} from "../rolagem/_base/estado";
import { CartaoTeste, LinhaVeredito, PALETA_ATUAL, corDaLeitura, margemTexto, rotuloDaLeitura } from "../rolagem/_base/pecas";
import { resolverTeste, type Alvo, type CustoTroca, type Resolucao } from "../rolagem/_base/regra";
import type { MesaApi } from "../rolagem/_base/MesaDupla";
import {
  Escolha, Passo, consequenciaDaTroca, precoDaTroca, useComposicao, type TomPreco,
} from "../rolagem/_base/compor";

const CIANO = "#00d4ff";
/** O Dado de Sobrecarga é laranja (o da proposta A). */
const AMBAR = "#ff8a1f";
const PALETA = PALETA_ATUAL;
const COR_TOM: Record<TomPreco, string> = { ponto: "#9d8cff", ruptura: "#ff4fd8", integridade: "#ff5f74", ultima: "#ff5f74" };

function corDe(res: Resolucao | null): string {
  return corDaLeitura(res, PALETA).hex;
}

/** O que se perde ao usar o Sobrecarga: o número do selo. */
function seloDoCusto(c: CustoTroca): string {
  if (c.faixa === "abaixo") return "+1";
  if (c.faixa === "alcanca") return `−${c.perdaIntegridade}`;
  return `${c.d4}d4`;
}

/* ── barra de ferramentas (a da mesa, horizontal no pé do palco) ────── */

const FERRAMENTAS: FerramentaId[] = ["interagir", "dados", "areas", "medir", "marcar", "desenhar", "rodadas"];

function Barra({ ativa, onEscolher }: { ativa: FerramentaId; onEscolher: (id: FerramentaId) => void }) {
  return (
    <aside className="rv-ferramentas re-barra" aria-label="Ferramentas do mapa">
      <div className="rv-menu-cena">
        <button type="button" className="rv-ferr-btn rv-ferr-menu" data-janela-id="menu" aria-label="Menu da mesa" title="Menu da mesa">
          <Menu size={17} aria-hidden="true" />
        </button>
      </div>
      <span className="rv-ferr-sep" />
      {FERRAMENTAS.map((id) => {
        const rotulo = id === "desenhar" ? "Anotar" : ROTULO_FERRAMENTA[id];
        const mascara = `url(/vtt/trilha-compacta/${id}.svg)`;
        return (
          <button key={id} type="button" className="rv-ferr-btn" data-janela-id={id} aria-pressed={ativa === id}
            aria-label={`${rotulo} (${ATALHO_FERRAMENTA[id]})`} title={rotulo} data-testid={`e-ferr-${id}`}
            onClick={() => onEscolher(ativa === id && id !== "interagir" ? "interagir" : id)}>
            <span className="rv-ferr-icone-design" aria-hidden="true" style={{ maskImage: mascara, WebkitMaskImage: mascara }} />
            <span className="rv-ferr-tecla" aria-hidden="true">{ATALHO_FERRAMENTA[id]}</span>
          </button>
        );
      })}
    </aside>
  );
}

/* ── janela: a carta se monta ───────────────────────────────────────── */

/** Os dados que o personagem rola: o Normal e, se for magista, o de Sobrecarga. */
function DadosDoPersonagem({ magista }: { magista: boolean }) {
  return (
    <span className="re-opt-dados" aria-label={magista ? "Rola Dado Normal e Dado de Sobrecarga" : "Rola Dado Normal"}>
      <PolyDie sides={10} semValor active accent={CIANO} soft="rgba(0,212,255,.12)" size={18} />
      {magista && <PolyDie sides={10} semValor active accent={AMBAR} soft="rgba(255,138,31,.14)" size={18} />}
    </span>
  );
}

const VISIB: { id: Visibilidade; rotulo: string; texto: string; Icone: typeof Users }[] = [
  { id: "public", rotulo: "Mesa", texto: "A mesa toda vê", Icone: Users },
  { id: "private", rotulo: "Privada", texto: "Só você vê", Icone: Lock },
  { id: "gm", rotulo: "Narrador", texto: "Você e o narrador veem", Icone: Eye },
];

/** À direita do Rolar: quem vê a rolagem. Clique alterna Mesa → Privada → Narrador. */
function QuemVeBotao() {
  const { teste, setTeste, rolando } = useProto();
  const i = Math.max(0, VISIB.findIndex((v) => v.id === teste.visibilidade));
  const atual = VISIB[i];
  const prox = VISIB[(i + 1) % VISIB.length];
  const dica = useDicaFlutuante(`${atual.rotulo} · ${atual.texto}`, { lado: "direita" });
  const { Icone } = atual;
  return (
    <>
      <button type="button" className="re-visib re-visib-rolar" data-visib={atual.id} disabled={rolando} {...dica.alvo}
        aria-label={`Quem vê: ${atual.rotulo}. Trocar para ${prox.rotulo}`}
        onClick={() => setTeste({ visibilidade: prox.id })}>
        <Icone size={16} strokeWidth={1.9} />
      </button>
      {typeof document !== "undefined" && dica.dica ? createPortal(<div className="pe">{dica.dica}</div>, document.body) : null}
    </>
  );
}

/** No cabeçalho da janela, ao lado do fechar: quem rola e quem vê. */
function QuemRola() {
  const s = useProto();
  const { personagem, teste, setTeste, rolando } = s;
  return (
    <span className="re-cab re-cab-janela">
          <SeletorToken titulo="Rolando como" valor={personagem.id} desabilitado={rolando} classe="rv-rf-ident" direita
            testId="rolador-identidade" frente={<AvatarSigla sigla={personagem.sigla} />}
            depois={<DadosDoPersonagem magista={s.magista} />}
            opcoes={s.personagens.map((p) => ({
              id: p.id, rotulo: s.nomeLongo && p.id === personagem.id ? p.nomeLongo : p.nome, lado: "pj" as const,
              valor: "PJ",
              extra: <DadosDoPersonagem magista={p.id === personagem.id ? s.magista : p.magista} />,
              frente: <AvatarSigla sigla={p.sigla} />,
            }))}
            onEscolher={s.escolherPersonagem} />
    </span>
  );
}

/** Variante da linha de ajustes (`?linha=1` conta única, `?linha=2` compacta). */
function useLinha(): "1" | "2" | null {
  const [v, setV] = useState<"1" | "2" | null>("1");
  useEffect(() => { const q = new URLSearchParams(window.location.search).get("linha"); setV(q === "2" ? "2" : q === "antiga" ? null : "1"); }, []);
  return v;
}

function Composicao() {
  const s = useProto();
  const comp = useComposicao();
  const { personagem, teste, setTeste, rolando } = s;
  const contestado = teste.alvoTipo === "contestado";
  const linha = useLinha();
  const alternarAlvo = () => setTeste({ alvoTipo: contestado ? "cd" : "contestado" });
  const passoAlvo = (
    <Passo rotulo={contestado ? "Total do oponente" : "Classe de dificuldade"} min={1} max={99} vazioPermitido={!contestado}
      valor={contestado ? teste.oponente : teste.cd} testId="e-alvo"
      onChange={(v) => setTeste(contestado ? { oponente: v } : { cd: v })} />
  );
  const passoMod = <Passo rotulo="Modificador" min={-9} max={9} sinal valor={String(teste.modificador)} onChange={(v) => setTeste({ modificador: Number(v) || 0 })} />;
  const rotuloAlvo = (
    <button type="button" className="re-alvo-tipo" onClick={alternarAlvo}
      title={contestado ? "Contra o total do oponente. Clique para usar CD" : "Contra uma CD. Clique para teste contestado"}
      aria-label={contestado ? "Contra o oponente (VS). Trocar para CD" : "Contra CD. Trocar para teste contestado"}>
      {contestado ? "VS" : "CD"}
    </button>
  );

  return (
    <>
      <div className="re-vitrine">
        <div className="re-linha-teste" data-linha={linha ?? undefined}>
        <div className="rv-rf-frase re-frase">
          <SeletorToken titulo="Atributo" valor={comp.atributo.id} desabilitado={rolando} preferirCima
            opcoes={personagem.atributos.map((a) => ({ id: a.id, rotulo: a.nome, valor: `+${a.valor}` }))}
            onEscolher={(id) => setTeste({ atributoId: id })} tag={`+${comp.atributo.valor}`} />
          <span className="rv-rf-mais" aria-hidden="true">+</span>
          <SeletorToken titulo="Perícia" valor={comp.pericia?.id ?? ""} desabilitado={rolando} preferirCima direita
            opcoes={[{ id: "", rotulo: "Sem perícia" }, ...personagem.pericias.map((p) => ({ id: p.id, rotulo: p.nome, valor: `+${p.valor}` }))]}
            onEscolher={(id) => setTeste({ periciaId: id })} tag={comp.pericia ? `+${comp.pericia.valor}` : undefined} />
          {linha === "1" && (
            <>
              <span className="rv-rf-mais" aria-hidden="true">+</span>
              <span className="re-termo"><span className="re-termo-rot">Mod</span>{passoMod}</span>
            </>
          )}
        </div>

        <div className="re-formula" aria-label={`d10 mais ${comp.base}: de ${comp.base + 1} a ${comp.base + 10}`}>
          <span className="rv-rf-mais re-igual" aria-hidden="true">=</span>
          <span className="re-formula-d">d10</span>
          <span className="re-formula-op">{comp.base >= 0 ? "+" : "−"}</span>
          <span className="re-formula-n">{Math.abs(comp.base)}</span>
          <span className="re-formula-faixa">{comp.base + 1}–{comp.base + 10}</span>
        </div>
        {linha === "1" && <span className="re-termo re-alvo">{rotuloAlvo}{passoAlvo}</span>}
        </div>
      </div>

      {linha === "2" && (
        <div className="re-ajustes is-compacto">
          <span className="re-termo re-alvo">{rotuloAlvo}{passoAlvo}</span>
          <span className="re-termo"><span className="re-termo-rot">Mod</span>{passoMod}</span>
        </div>
      )}
      {linha === null && (
      <div className="re-ajustes">
          <div className="re-ajuste">
            <span className="re-seg" role="group" aria-label="Contra o quê">
              <button type="button" aria-pressed={!contestado} onClick={() => setTeste({ alvoTipo: "cd" })}>CD</button>
              <button type="button" aria-pressed={contestado} onClick={() => setTeste({ alvoTipo: "contestado" })} title="Teste contestado: total do oponente">VS</button>
            </span>
            <Passo rotulo={contestado ? "Total do oponente" : "Classe de dificuldade"} min={1} max={99} vazioPermitido={!contestado}
              valor={contestado ? teste.oponente : teste.cd} testId="e-alvo"
              onChange={(v) => setTeste(contestado ? { oponente: v } : { cd: v })} />
          </div>
          <div className="re-ajuste">
            <span className="re-rot">Mod</span>
            <Passo rotulo="Modificador" min={-9} max={9} sinal valor={String(teste.modificador)} onChange={(v) => setTeste({ modificador: Number(v) || 0 })} />
          </div>
          {contestado && (
            <div className="re-ajuste is-largo" role="group" aria-label="Quem iniciou a ação (empate vence quem iniciou)">
              <span className="re-rot">Iniciou</span>
              <span className="re-seg is-largo">
                <button type="button" aria-pressed={teste.iniciou === "eu"} onClick={() => setTeste({ iniciou: "eu" })}><span>{s.nomeVisivel}</span></button>
                <button type="button" aria-pressed={teste.iniciou === "oponente"} onClick={() => setTeste({ iniciou: "oponente" })}>Oponente</button>
              </span>
            </div>
          )}
        </div>
      )}
    </>
  );
}

function JanelaE() {
  const s = useProto();
  return (
    <JanelaFerramenta
      id="dados"
      icone={<Dices size={16} />}
      titulo="Rolar Dados"
      rotulo="Ferramenta Rolar Dados"
      rotuloFechar="Fechar ferramenta Rolar Dados"
      aoFechar={() => s.setJanelaAberta(false)}
      className="re-janela"
      testId="painel-dados"
      acoesCabecalho={<QuemRola />}
    >
      <div className="jf-corpo re-corpo">
        <Composicao />
        <div className="re-acoes">
          <RollButton variante="f" label={s.rolando ? "Rolando…" : "Rolar"} disabled={s.rolando}
            onRoll={s.rolar} onChargeChange={s.setCarga} />
          <QuemVeBotao />
        </div>
      </div>
    </JanelaFerramenta>
  );
}

/* ── a superfície: barra + janela ───────────────────────────────────── */

function SuperficieE() {
  const s = useProto();
  const { janelaAberta, setJanelaAberta } = s;
  const [outra, setOutra] = useState<FerramentaId>("interagir");
  const rola = s.papel === "rola";
  const ativa: FerramentaId = rola && janelaAberta ? "dados" : outra;

  const escolher = (id: FerramentaId) => {
    if (id === "dados") { setJanelaAberta(true); return; }
    setOutra(id);
    setJanelaAberta(false);
  };

  // R abre e fecha a janela, como na mesa.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== ATALHO_FERRAMENTA.dados.toLowerCase() || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if ((e.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable='true']")) return;
      setJanelaAberta(!janelaAberta);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [janelaAberta, setJanelaAberta]);

  return (
    <>
      <Barra ativa={ativa} onEscolher={escolher} />
      {rola && janelaAberta && <JanelaE />}
    </>
  );
}

/* ── régua (a da proposta D, no tamanho do chat) ────────────────────── */

interface Marca { normal: number; sobrecarga: number | null; usado: "normal" | "sobrecarga" }

/** Casa (0–9) onde a régua passa a dar sucesso; 10 = nenhuma passa. */
function portaoDe(faces: Resolucao[]): number {
  const i = faces.findIndex((f) => f.sucesso);
  return i < 0 ? 10 : i;
}

function Regua({ faces, alvo, marca, previa }: { faces: Resolucao[]; alvo: Alvo; marca: Marca; previa: boolean }) {
  const portao = portaoDe(faces);
  const comAlvo = alvo.tipo === "cd" || alvo.tipo === "contestado";
  const iUsado = marca.usado === "normal" ? marca.normal : marca.sobrecarga;
  const iOutro = marca.usado === "normal" ? marca.sobrecarga : marca.normal;
  return (
    <div className="re-regua" style={{ ["--portao" as string]: portao } as CSSProperties} data-testid="e-regua">
      <ol className="re-casas" aria-label="Total de cada face do d10">
        {faces.map((f, i) => {
          const face = i + 1;
          return (
            <li key={face} className="re-casa"
              data-acesa={iUsado === face || undefined} data-outra={iOutro === face && iUsado !== face || undefined}
              style={{ ["--cf" as string]: corDe(f) } as CSSProperties}
              aria-label={`Face ${face}: total ${f.total}${f.faixa || f.empate ? `, ${rotuloDaLeitura(f)}` : ""}`}>
              <span className="re-casa-total">{f.total}</span>
            </li>
          );
        })}
      </ol>
      {comAlvo && <span className="re-portao" aria-hidden="true" data-borda={portao === 0 ? "inicio" : portao === 10 ? "fim" : undefined} />}
      {iUsado != null && (
        <span className="re-foco" aria-hidden="true" style={{ ["--i" as string]: iUsado - 1, ["--c" as string]: corDe(faces[iUsado - 1]) } as CSSProperties} />
      )}
      {previa && marca.sobrecarga != null && marca.usado === "normal" && (
        <span className="re-foco is-previa" aria-hidden="true"
          style={{ ["--i" as string]: marca.sobrecarga - 1, ["--c" as string]: corDe(faces[marca.sobrecarga - 1]) } as CSSProperties} />
      )}
      {marca.sobrecarga != null && (
        <span className="re-losango" aria-hidden="true" data-usado={marca.usado === "sobrecarga" || undefined}
          style={{ ["--i" as string]: marca.sobrecarga - 1 } as CSSProperties} />
      )}
    </div>
  );
}

/* ── chat ───────────────────────────────────────────────────────────── */

function Mini({ r, natureza, previa = false }: { r: Rolagem; natureza: "normal" | "sobrecarga"; previa?: boolean }) {
  const res = resolucao(r, natureza);
  const vale = usado(r) === natureza;
  return (
    <span className="re-mini" data-vale={vale || undefined} data-previa={previa || undefined} data-natureza={natureza}
      style={{ ["--cor" as string]: corDe(res) } as CSSProperties}>
      <span className="re-mini-rot"><span>{natureza === "normal" ? "Normal" : "Sobrecarga"}</span><i>d10 {natureza === "normal" ? r.normal : r.sobrecarga}</i></span>
      <span className="re-mini-v"><b>{res?.total ?? "—"}</b>{res?.margem != null ? margemTexto(res.margem) : ""}</span>
    </span>
  );
}

function CartaoE({ r }: { r: Rolagem }) {
  const s = useProto();
  const [previa, setPrevia] = useState(false);
  const [decidido, setDecidido] = useState(false);
  const res = resolucao(r);
  // Contestado empatado: quem iniciou decide; pergunta aqui, não na janela.
  const empatado = r.teste.alvo.tipo === "contestado" && res?.margem === 0;
  const antes = resolucaoAntes(r);
  const faces = useMemo(
    () => Array.from({ length: 10 }, (_, i) => resolverTeste(parcelasDe(r.teste), r.teste.alvo, i + 1)),
    [r.teste],
  );
  const cons = r.troca ? consequenciaDaTroca(r.troca) : null;
  const preco = precoDaTroca(s.custo);
  const rola = s.papel === "rola";
  const pode = rola && r.teste.magista && !trocada(r) && r.sobrecarga != null;
  const sobre = r.sobrecarga != null ? resolucao(r, "sobrecarga") : null;

  // Saiu do alcance (trocou, desfez, outro papel): a prévia apaga.
  useEffect(() => { if (!pode) setPrevia(false); }, [pode]);

  return (
    <CartaoTeste r={r} paleta={PALETA} atributos={{ "data-trocado": trocada(r) ? "true" : "false" }}>
      <LinhaVeredito res={res} paleta={PALETA} r={r}
        antes={antes && (
          <span className="re-c-antes" data-testid="cartao-antes">antes {antes.total} · {rotuloDaLeitura(antes)}{antes.margem != null ? ` ${margemTexto(antes.margem)}` : ""}</span>
        )} />
      {r.normal != null && (
        <Regua faces={faces} alvo={r.teste.alvo} previa={previa}
          marca={{ normal: r.normal, sobrecarga: r.sobrecarga, usado: usado(r) }} />
      )}
      {r.teste.magista && (
        <div className="re-c-par">
          <Mini r={r} natureza="normal" />
          {pode ? (
            <button type="button" className="re-mini-botao" data-testid="e-usar"
              onPointerEnter={() => setPrevia(true)} onPointerLeave={() => setPrevia(false)}
              onFocus={() => setPrevia(true)} onBlur={() => setPrevia(false)}
              onClick={() => { setPrevia(false); void s.trocar(r.id); }}
              title={`Usar a Sobrecarga: ${preco.titulo} · ${preco.detalhe}`}
              aria-label={`Usar o Dado de Sobrecarga: ${sobre?.total} ${rotuloDaLeitura(sobre)}. Custo: ${preco.titulo}, ${preco.detalhe}`}>
              <Mini r={r} natureza="sobrecarga" previa={previa} />
            </button>
          ) : <Mini r={r} natureza="sobrecarga" />}
        </div>
      )}


      {empatado && (
        <div className="re-c-empate" role="group" aria-label="Empate: quem iniciou a ação vence">
          <span className="re-c-empate-txt"><b>Empate</b><span>quem iniciou?</span></span>
          <span className="re-seg">
            <button type="button" aria-pressed={decidido && r.teste.alvo.tipo === "contestado" && r.teste.alvo.iniciou === "eu"} disabled={!rola}
              onClick={() => { s.definirIniciou(r.id, "eu"); setDecidido(true); }}>{r.teste.nome}</button>
            <button type="button" aria-pressed={decidido && r.teste.alvo.tipo === "contestado" && r.teste.alvo.iniciou === "oponente"} disabled={!rola}
              onClick={() => { s.definirIniciou(r.id, "oponente"); setDecidido(true); }}>Oponente</button>
          </span>
        </div>
      )}

      {trocada(r) && (
        <div className="re-c-sobre" data-pendente={r.perdaPendente ? "true" : undefined}
          style={{ ["--tom" as string]: COR_TOM[cons?.tom ?? "integridade"] } as CSSProperties}>
          <span className="re-c-sobre-txt">
            <b>{r.perdaPendente ? `${r.perdaPendente.d4}d4 rolando` : cons?.titulo}</b>
            <span data-testid="e-consequencia">{r.perdaPendente ? "Integridade quando assentarem" : cons?.detalhe}</span>
          </span>
          {rola && (
            <button type="button" className="re-c-desfazer rp-acao" onClick={() => s.desfazer(r.id)} data-testid="e-desfazer">
              <Undo2 size={11} strokeWidth={2.2} aria-hidden="true" /> Desfazer
            </button>
          )}
        </div>
      )}
    </CartaoTeste>
  );
}

/* ── mesa 3D ────────────────────────────────────────────────────────── */

function reagir(r: Rolagem, mesa: MesaApi, trocou: boolean) {
  const c = mesa.controle.current;
  if (!c || !mesa.naMesa()) return;
  c.marcar(`${r.id}-sobrecarga`, trocou ? "usado" : "reserva");
  c.marcar(`${r.id}-normal`, trocou ? "apagado" : "neutro");
}

const Nada = () => null;

export const PROPOSTA_E: Proposta = {
  id: "e",
  letra: "E",
  nome: "Carta",
  classe: "pe",
  aparencias: {
    normal: { corpo: "metal", acento: CIANO },
    sobrecarga: () => ({
      corpo: "brasa", acento: AMBAR, numero: "#ffd9b8",
      luz: { cor: AMBAR, repouso: 0.5, lancamento: 1.15, respiracao: 0.5 },
      fisica: { giro: 1.2 },
    }),
    perda: { corpo: "metal", acento: "#ff5f74" },
  },
  estadoSobrecarga: "reserva",
  perdaNaMesa: true,
  aoTrocar: (r, mesa) => reagir(r, mesa, true),
  aoDesfazer: (r, mesa) => reagir(r, mesa, false),
  Pool: Nada,
  Resultado: Nada,
  Cartao: CartaoE,
  Superficie: SuperficieE,
};

export function PropostaE() {
  return <Prototipo proposta={PROPOSTA_E} />;
}
