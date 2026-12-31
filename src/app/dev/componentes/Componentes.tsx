"use client";

/**
 * As peças da skill `ruptura-componentes`, na mesma ordem e com o
 * componente de produção. Nada aqui grava: os valores vivem na página.
 */

import { type CSSProperties, type ReactNode, useRef, useState } from "react";
import { ChevronDown, Copy, Crosshair, Eye, Pencil, Ruler, Shield, Trash2, X } from "lucide-react";
import { SwitchVtt } from "@/features/campanhas/global/SwitchVtt";
import { Aviso, type TomDoAviso } from "@/components/ui/Aviso";
import { AvisosNoTopo } from "@/components/ui/AvisosNoTopo";
import { avisar } from "@/components/ui/avisos";
import { CamadaModal } from "@/components/ui/CamadaModal";
import { MarcaRuptura } from "@/components/ui/Marca";
import { TokenMoldurado } from "@/components/ui/MolduraToken";
import { SeletorCor } from "@/components/ui/SeletorCor";
import { ItemCategoryIcon } from "@/components/icons/itemIcons";
import { MOLDURAS_TOKEN } from "@/lib/vtt/moldurasToken";
import type { Arsenal } from "@/features/vtt/combate/arsenal";
import { BotaoDoDadoDeSobrecarga } from "@/features/vtt/combate/BotaoDeSurto";
import { Cabecalho, Caixa, Linha } from "@/features/vtt/combate/Cartao";
import { ListaDePericias } from "@/features/vtt/combate/ListaDePericias";
import { BotaoDeRolar } from "@/features/vtt/combate/mao";
import { EsqueletoLista, EstadoCarregando, EstadoErro, EstadoVazio } from "@/features/vtt/painel/Estados";
import { useDicaPortal } from "@/features/vtt/painel/ui/DicaPortal";
import { DialogoConfirmar, DialogoTexto } from "@/features/vtt/painel/ui/Dialogo";
import { MenuAncorado } from "@/features/vtt/painel/ui/MenuAncorado";
import { JanelaFerramenta, ProvedorJanelasFerramenta } from "@/features/vtt/shell/JanelaFerramenta";
import { MenuContextual } from "@/features/vtt/shell/MenuContextual";
import { JanelaFicha } from "@/features/ficha/console/panels/personagem/JanelaFicha";

const GRUPOS = [["botoes", "Botões"], ["controles", "Controles"], ["mensagens", "Dicas e avisos"], ["estados", "Estados"], ["menus", "Menus e diálogos"], ["janelas", "Janelas"], ["combate", "Combate"], ["identidade", "Ícones e identidade"], ["rolagem", "Rolagem"], ["comportamento", "Comportamento"]] as const;

function Grupo({ id, children }: { id: (typeof GRUPOS)[number][0]; children: ReactNode }) {
  return <section id={id} className="cmp-grupo"><h2>{GRUPOS.find(([g]) => g === id)![1]}</h2>{children}</section>;
}
function Peca({ nome, uso, onde, children }: { nome: string; uso: string; onde: string; children?: ReactNode }) {
  return (
    <article className="cmp-peca" data-peca={nome}>
      <div className="cmp-ficha"><h3>{nome}</h3><p>{uso}</p><code>{onde.split("/").flatMap((t, i) => (i ? ["/", <wbr key={i} />, t] : [t]))}</code></div>
      {children && <div className="cmp-amostra">{children}</div>}
    </article>
  );
}

const Abrir = ({ onClick, children = "Abrir" }: { onClick: () => void; children?: ReactNode }) =>
  <button type="button" className="botao botao--neutro botao--outline botao--m" onClick={onClick}>{children}</button>;

function ComDica({ rotulo, texto, frase }: { rotulo: string; texto: string; frase?: boolean }) {
  const { alvo, dica } = useDicaPortal(texto, { frase });
  return <><button type="button" className="botao botao--neutro botao--outline botao--m" {...alvo}>{rotulo}</button>{dica}</>;
}

const pericia = (id: string, nome: string, valor: number, atributo: "corpo" | "mente" | "animo") => ({ id, nome, valor, atributo });
const ARSENAL = {
  atributos: [{ id: "corpo", nome: "Corpo", valor: 2 }, { id: "mente", nome: "Mente", valor: 3 }, { id: "animo", nome: "Ânimo", valor: 1 }],
  pericias: [pericia("arcanismo", "Arcanismo", 2, "mente"), pericia("biologia", "Biologia", 0, "mente"), pericia("carisma", "Carisma", 1, "animo"), pericia("finesse", "Finesse", 0, "corpo"), pericia("furtividade", "Furtividade", 3, "corpo"), pericia("luta", "Luta", 1, "corpo"), pericia("medicina", "Medicina", 0, "mente"), pericia("percepcao", "Percepção", 2, "mente"), pericia("pontaria", "Pontaria", 2, "corpo"), pericia("vontade", "Vontade", 1, "animo")],
} as unknown as Arsenal;

const TONS: [TomDoAviso, string, string][] = [["info", "Mesa pausada", "O narrador pausou a mesa."], ["atencao", "Sem conexão", "Reconectando à mesa."], ["erro", "Não deu para mover", "Uma parede bloqueia a passagem."], ["ok", "Salvo", "Configurações da mesa salvas."]];
const VISIBILIDADE = [["mesa", "Toda a mesa"], ["narrador", "Só o narrador"], ["dono", "Só quem controla"]] as const;

export function Componentes() {
  const [ligado, setLigado] = useState(true), [quadrado, setQuadrado] = useState(false);
  const [faixa, setFaixa] = useState(70), [tile, setTile] = useState("linha"), [chip, setChip] = useState("todos"), [seg, setSeg] = useState("aliado");
  const [cor, setCor] = useState("#00d4ff"), [corAberta, setCorAberta] = useState(false), amostra = useRef<HTMLButtonElement>(null);
  const [visivel, setVisivel] = useState("mesa"), [menu, setMenu] = useState(false), ancora = useRef<HTMLButtonElement>(null);
  const [contexto, setContexto] = useState<{ x: number; y: number } | null>(null), [ver, setVer] = useState(true);
  const [aberta, setAberta] = useState<"texto" | "confirmar" | "og" | "ferramenta" | "ficha" | null>(null);
  const [per, setPer] = useState("furtividade"), [rolou, setRolou] = useState("");
  const fechar = () => setAberta(null);

  return (
    <div className="rm-root cmp-raiz" data-tema="forja">
      <div className="rv-mesa cmp">
        <header className="cmp-topo"><h1>Componentes</h1><p>As peças que o VTT usa hoje, com o nome e o arquivo de cada uma.</p></header>
        <nav className="cmp-nav" aria-label="Grupos">{GRUPOS.map(([id, nome]) => <a key={id} href={`#${id}`}>{nome}</a>)}</nav>
        <main className="cmp-corpo">
          <Grupo id="botoes">
            <Peca nome="Tipos" uso="Solid é a decisão da tela. Soft confirma. Outline e ghost são ações menores." onde="src/styles/botoes.css">
              <button type="button" className="botao botao--solid">Solid</button>
              <button type="button" className="botao">Soft</button>
              <button type="button" className="botao botao--tonal">Tonal</button>
              <button type="button" className="botao botao--outline">Outline</button>
              <button type="button" className="botao botao--ghost">Ghost</button>
            </Peca>
            <Peca nome="Cores" uso="Ciano é o padrão. Laranja é Surto, Ruptura ou escolhido. Vermelho é perigo." onde=".botao--laranja, --vermelho, --neutro">
              <button type="button" className="botao botao--m">Confirmar</button>
              <button type="button" className="botao botao--laranja botao--m">Aplicar</button>
              <button type="button" className="botao botao--vermelho botao--m">Remover</button>
              <button type="button" className="botao botao--neutro botao--m">Fechar</button>
              <button type="button" className="botao botao--neutro botao--outline botao--m">Cancelar</button>
            </Peca>
            <Peca nome="Tamanhos e estados" uso="42, 36 e 30px. Só ícone, carregando e desligado." onde=".botao--m, --p, --icone">
              <button type="button" className="botao">Normal</button>
              <button type="button" className="botao botao--m">Médio</button>
              <button type="button" className="botao botao--p">Pequeno</button>
              <button type="button" className="botao botao--neutro botao--outline botao--m botao--icone" aria-label="Editar"><Pencil size={16} /></button>
              <button type="button" className="botao botao--m" aria-busy="true">Carregando</button>
              <button type="button" className="botao botao--m" disabled>Desligado</button>
            </Peca>
            <Peca nome="BotaoDeRolar" uso="Segurar carrega a força. Soltar rola." onde="src/features/vtt/combate/mao.tsx">
              <BotaoDeRolar className="botao botao--solid cmp-rolar" onRolar={(f) => setRolou(`Força ${Math.round(f * 100)}%`)}>Rolar teste</BotaoDeRolar>
              {rolou && <span role="status">{rolou}</span>}
            </Peca>
          </Grupo>

          <Grupo id="controles">
            <Peca nome="SwitchVtt" uso="Liga e desliga. O quadrado é das ferramentas do mapa." onde="src/features/campanhas/global/SwitchVtt.tsx">
              <SwitchVtt checked={ligado} onChange={setLigado} rotulo="Mostrar nomes" sub="Aparecem embaixo dos tokens" />
              <SwitchVtt quadrado checked={quadrado} onChange={setQuadrado} rotulo="Encaixar na grade" />
              <SwitchVtt checked disabled onChange={() => {}} rotulo="Desligado" />
            </Peca>
            <Peca nome="Slider" uso="Valor contínuo, com o número ao lado." onde=".jf-faixa em vtt/tema/janelas-f.css">
              <div className="rv-fp rv-fp--f cmp-fp"><label className="jf-faixa" style={{ "--jf-p": `${faixa}%` } as CSSProperties}><span className="jf-l">Opacidade</span><input type="range" min={0} max={100} value={faixa} onChange={(e) => setFaixa(Number(e.target.value))} /><b>{faixa}%</b></label></div>
            </Peca>
            <Peca nome="Escolha: ferramenta do mapa" uso="Poucas opções, todas à vista." onde=".jf-tile">
              <div className="rv-fp rv-fp--f cmp-fp"><div className="jf-tiles" role="group" aria-label="Forma" style={{ "--jf-n": 3 } as CSSProperties}>{[["linha", "Linha"], ["cone", "Cone"], ["circulo", "Círculo"]].map(([id, n]) => <button key={id} type="button" className="jf-tile" aria-pressed={tile === id} onClick={() => setTile(id)}>{n}</button>)}</div></div>
            </Peca>
            <Peca nome="Escolha: Menu da mesa" uso="Filtros e opções das janelas da mesa." onde=".pt-chip em participantes.css">
              <div className="og cmp-og"><div className="pt-chips" role="group" aria-label="Filtro">{[["todos", "Todos"], ["online", "Na mesa"], ["convites", "Convites"]].map(([id, n]) => <button key={id} type="button" className="pt-chip" aria-pressed={chip === id} onClick={() => setChip(id)}>{n}</button>)}</div></div>
            </Peca>
            <Peca nome="Escolha: combate" uso="Opções coladas, dentro dos cartões." onde=".cbt .seg em combate.css">
              <div className="cbt"><div className="seg" role="group" aria-label="Lado">{[["aliado", "Aliado"], ["neutro", "Neutro"], ["inimigo", "Inimigo"]].map(([id, n]) => <button key={id} type="button" className="u" aria-pressed={seg === id} onClick={() => setSeg(id)}>{n}</button>)}</div></div>
            </Peca>
            <Peca nome="Campos de texto" uso="O primeiro é da ferramenta do mapa. O segundo, do Menu da mesa." onde=".jf-campo e .pt-campo">
              <div className="rv-fp rv-fp--f cmp-fp cmp-campo"><input className="jf-campo" aria-label="Campo da ferramenta" placeholder="Nome da marcação" /></div>
              <div className="og cmp-og cmp-campo"><input className="pt-campo" aria-label="Campo do Menu da mesa" placeholder="Nome da campanha" /></div>
            </Peca>
            <Peca nome="SeletorCor" uso="Escolher qualquer cor." onde="src/components/ui/SeletorCor.tsx">
              <button ref={amostra} type="button" className="cmp-cor" style={{ background: cor }} aria-label={`Cor ${cor}`} onClick={() => setCorAberta((v) => !v)} /><span>{cor}</span>
              {corAberta && <SeletorCor valor={cor} onMudar={setCor} ancora={amostra.current} raiz={document.body} fechar={() => setCorAberta(false)} />}
            </Peca>
          </Grupo>

          <Grupo id="mensagens">
            <Peca nome="useDicaPortal" uso="Pare o mouse em cima. Etiqueta para nome, frase para explicação." onde="src/features/vtt/painel/ui/DicaPortal.tsx">
              <ComDica rotulo="Etiqueta" texto="Medir distância" /><ComDica rotulo="Frase" texto="Mede a distância entre dois pontos do mapa." frase />
            </Peca>
            <Peca nome="avisar()" uso="Recusa ou falha. Sai no topo e some sozinho." onde="src/components/ui/avisos.ts">
              {TONS.map(([tom, , frase]) => <Abrir key={tom} onClick={() => avisar(frase, tom)}>{{ info: "Informa", atencao: "Atenção", erro: "Erro", ok: "Confirma" }[tom]}</Abrir>)}
            </Peca>
            <Peca nome="Aviso" uso="Estado que dura. Na mesa, fica dentro de AvisosNoTopo." onde="src/components/ui/Aviso.tsx">
              <div className="cmp-pilha">{TONS.map(([tom, rotulo, frase]) => <Aviso key={tom} tom={tom} rotulo={rotulo} encaixado>{frase}</Aviso>)}</div>
            </Peca>
          </Grupo>

          <Grupo id="estados">
            <Peca nome="Carregando" uso="Esqueleto para lista, linha para o resto." onde="src/features/vtt/painel/Estados.tsx"><div className="cmp-pilha"><EsqueletoLista /><EstadoCarregando /></div></Peca>
            <Peca nome="Vazio" uso="A lista carregou e não tem nada." onde="EstadoVazio"><div className="cmp-pilha"><EstadoVazio>Nenhum personagem na campanha.</EstadoVazio></div></Peca>
            <Peca nome="Erro de leitura" uso="Fica no lugar do conteúdo que não veio." onde="EstadoErro"><div className="cmp-pilha"><EstadoErro mensagem="Não deu para carregar os personagens." onTentarDeNovo={() => avisar("Personagens carregados.", "ok")} /></div></Peca>
          </Grupo>

          <Grupo id="menus">
            <Peca nome="MenuAncorado" uso="Preso a um botão, no lugar do select." onde="src/features/vtt/painel/ui/MenuAncorado.tsx">
              <button ref={ancora} type="button" className="botao botao--neutro botao--outline botao--m" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>{VISIBILIDADE.find(([id]) => id === visivel)![1]}<ChevronDown size={14} /></button>
              <MenuAncorado ancora={ancora.current} aberto={menu} onFechar={() => setMenu(false)} rotulo="Quem vê" itens={VISIBILIDADE.map(([id, rotulo]) => ({ id, rotulo, selecionado: id === visivel, onSelecionar: () => setVisivel(id) }))} />
            </Peca>
            <Peca nome="MenuContextual" uso="O menu do botão direito no mapa." onde="src/features/vtt/shell/MenuContextual.tsx">
              <button type="button" className="cmp-alvo" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setContexto({ x: e.clientX || r.left, y: e.clientY || r.bottom }); }} onContextMenu={(e) => { e.preventDefault(); setContexto({ x: e.clientX, y: e.clientY }); }}>Clique aqui</button>
              <MenuContextual posicao={contexto} onFechar={() => setContexto(null)} alvo="Token" itens={[
                { id: "atacar", rotulo: "Atacar", icone: <Crosshair size={16} />, pa: 2, onSelecionar: () => {} },
                { id: "ver", rotulo: "Visível para a mesa", icone: <Eye size={16} />, marcado: ver, onSelecionar: () => setVer((v) => !v) },
                { id: "duplicar", rotulo: "Duplicar", icone: <Copy size={16} />, onSelecionar: () => {} },
                { id: "remover", rotulo: "Remover do mapa", icone: <Trash2 size={16} />, perigoso: true, separadorAntes: true, onSelecionar: () => {} },
              ]} />
            </Peca>
            <Peca nome="DialogoTexto e DialogoConfirmar" uso="Pedir um texto ou confirmar algo sem volta." onde="src/features/vtt/painel/ui/Dialogo.tsx">
              <Abrir onClick={() => setAberta("texto")}>Pedir texto</Abrir><Abrir onClick={() => setAberta("confirmar")}>Confirmar</Abrir>
            </Peca>
          </Grupo>

          <Grupo id="janelas">
            <Peca nome="Menu da mesa" uso="Configurações, Participantes e Organizador." onde="painel/janelas/configuracoes/JanelaConfiguracoes.tsx"><Abrir onClick={() => setAberta("og")} /></Peca>
            <Peca nome="JanelaFerramenta" uso="Ferramentas do mapa. Arrasta pelo cabeçalho." onde="src/features/vtt/shell/JanelaFerramenta.tsx"><Abrir onClick={() => setAberta("ferramenta")} /></Peca>
            <Peca nome="JanelaFicha" uso="Janelas da ficha do personagem." onde="panels/personagem/JanelaFicha.tsx"><Abrir onClick={() => setAberta("ficha")} /></Peca>
          </Grupo>

          <Grupo id="combate">
            <Peca nome="Cartão" uso="Caixa, cabeçalho e linhas de ação." onde="src/features/vtt/combate/Cartao.tsx">
              <div className="cbt cmp-cartao"><Caixa className="mnu solto"><Cabecalho titulo="Ações" sub="3 PA" /><div className="ls">
                <Linha icone={<Crosshair size={18} />} nome="Atacar" sub="Com a arma na mão" pa={2} /><Linha icone={<Shield size={18} />} nome="Bloquear" reacao /><Linha icone={<Ruler size={18} />} nome="Mover" pa={4} falta />
              </div></Caixa></div>
            </Peca>
            <Peca nome="ListaDePericias" uso="Lista longa rola e abre na escolhida." onde="src/features/vtt/combate/ListaDePericias.tsx">
              <div className="cbt cmp-cartao cmp-lista"><Caixa className="mnu solto"><Cabecalho titulo="Perícia" /><ListaDePericias arsenal={ARSENAL} atual={per} onEscolher={(p) => setPer(p.pericia)} /></Caixa></div>
            </Peca>
            <Peca nome="Dado de Sobrecarga" uso="O magista escolhe com qual dado fica. Na mesa vem de useEscolhaDoDado." onde="src/features/vtt/combate/useEscolhaDoDado.tsx">
              <div className="cbt cmp-dado"><div className="inf"><button type="button" className="u opc">Ficar com 8</button><BotaoDoDadoDeSobrecarga de={8} para={14} ficha={null} ocupada={false} onUsar={() => {}} testid="cmp-dado" /></div></div>
            </Peca>
          </Grupo>

          <Grupo id="identidade">
            <Peca nome="Lucide" uso="Todo ícone de interface." onde="lucide-react"><Crosshair /><Shield /><Eye /><Ruler /><Pencil /><Trash2 /></Peca>
            <Peca nome="ItemCategoryIcon" uso="Ícone de item, arma e armadura." onde="src/components/icons/itemIcons.tsx">
              {["armas", "armaduras", "escudos", "municao", "drones_e_robos", "farmacia"].map((c) => <span key={c} className="cmp-icone"><ItemCategoryIcon category={c} size={30} /></span>)}
            </Peca>
            <Peca nome="TokenMoldurado" uso="O token na ficha e no mapa." onde="src/components/ui/MolduraToken.tsx">
              {MOLDURAS_TOKEN.slice(0, 5).map((m, i) => <span key={m.id} className="cmp-token"><TokenMoldurado moldura={m.id} cor={["#00d4ff", "#ff8a1f", "#ff5f74", "#a78bfa", "#3ddc9a"][i]} brilho={false} /><small>{m.nome}</small></span>)}
            </Peca>
            <Peca nome="MarcaRuptura" uso="O logotipo." onde="src/components/ui/Marca.tsx"><MarcaRuptura como="span" /></Peca>
          </Grupo>

          <Grupo id="rolagem">
            <Peca nome="Fio" uso="A barra de rolagem única, com 4px." onde="src/styles/rolagem.css"><div className="cmp-rola" tabIndex={0} role="region" aria-label="Exemplo de rolagem">{Array.from({ length: 12 }, (_, i) => <div key={i}>Linha {i + 1}</div>)}</div></Peca>
          </Grupo>

          <Grupo id="comportamento">
            <Peca nome="useCamada" uso="Esc, foco e Tab do que abre por cima. Em trecho condicional, CamadaModal." onde="src/hooks/camadas.ts" />
            <Peca nome="usePresence" uso="Mantém a peça na tela até a animação de saída acabar." onde="src/hooks/usePresence.ts" />
            <Peca nome="ehEnter" uso="Enter que confirma, sem atrapalhar quem está digitando acento." onde="src/components/ui/teclado.ts" />
          </Grupo>
        </main>

        <ProvedorJanelasFerramenta campaignId="dev-componentes" usuarioId="dev">
          {aberta === "ferramenta" && <div className="cmp-flutua"><JanelaFerramenta id="medir" icone={<Ruler size={16} />} titulo="Medir" modo="Régua" rotulo="Medir" rotuloFechar="Fechar" aoFechar={fechar}>
            <div className="jf-corpo"><div className="jf-tiles" role="group" aria-label="Forma" style={{ "--jf-n": 3 } as CSSProperties}>{[["linha", "Linha"], ["cone", "Cone"], ["circulo", "Círculo"]].map(([id, n]) => <button key={id} type="button" className="jf-tile" aria-pressed={tile === id} onClick={() => setTile(id)}>{n}</button>)}</div></div>
          </JanelaFerramenta></div>}
        </ProvedorJanelasFerramenta>
      </div>

      <DialogoTexto aberto={aberta === "texto"} titulo="Renomear cena" rotulo="Nome da cena" valorInicial="Estação" rotuloConfirmar="Renomear" onConfirmar={fechar} onCancelar={fechar} />
      <DialogoConfirmar aberto={aberta === "confirmar"} titulo="Excluir cena" mensagem="A cena e os tokens dela serão apagados." rotuloConfirmar="Excluir cena" onConfirmar={fechar} onCancelar={fechar} />
      {aberta === "og" && <JanelaDaMesa onFechar={fechar} />}
      {aberta === "ficha" && <JanelaFicha titulo="Furtividade" sub={["Perícia", "Corpo"]} naTela onFechar={fechar} rodapePar rodape={<><button type="button" className="botao botao--neutro botao--outline" onClick={fechar}>Cancelar</button><button type="button" className="botao" onClick={fechar}>Salvar</button></>}><p>O conteúdo da janela entra aqui.</p></JanelaFicha>}
      <AvisosNoTopo />
    </div>
  );
}

function JanelaDaMesa({ onFechar }: { onFechar: () => void }) {
  const [nome, setNome] = useState("Estação Vosek");
  return (
    <div className="og-fundo rc-cursor-scope" onClick={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <CamadaModal fechar={onFechar} className="og og-ch cmp-janela" role="dialog" aria-modal="true" aria-label="Janela do Menu da mesa" tabIndex={-1}><div className="og-casco og-ch">
        <div className="og-janela-cab"><div className="og-marca"><div className="og-tag">{"// Mesa da campanha"}</div><h2>Configurações<span>.</span></h2></div><button type="button" className="og-quad cmp-fechar" aria-label="Fechar" onClick={onFechar}><X size={16} /></button></div>
        <div className="cmp-janela-corpo"><label><span className="og-tag">Nome da campanha</span><input className="pt-campo" value={nome} onChange={(e) => setNome(e.target.value)} /></label></div>
      </div></CamadaModal>
    </div>
  );
}
