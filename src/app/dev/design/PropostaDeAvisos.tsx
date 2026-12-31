"use client";

/**
 * PROPOSTA — os avisos da mesa num desenho só (/dev/design).
 *
 * Nada aqui está no VTT. As cenas são maquetes: o palco, a barra e o
 * painel são desenhados aqui; o aviso é o componente de verdade
 * (`@/components/ui/Aviso`), que é o que iria para a mesa.
 */

import type { ReactNode } from "react";
import { Dices, MapPin, Menu, MousePointer2, Pause, Pencil, RefreshCw, Ruler, Shapes, User, UserPlus } from "lucide-react";
import { Aviso } from "@/components/ui/Aviso";
import { AvisosNoTopo } from "@/components/ui/AvisosNoTopo";
import { avisar } from "@/components/ui/avisos";

const FERRAMENTAS = [
  { id: "mao", Icone: MousePointer2, tecla: "V", livre: true },
  { id: "dados", Icone: Dices, tecla: "R", livre: true },
  { id: "areas", Icone: Shapes, tecla: "A" },
  { id: "medir", Icone: Ruler, tecla: "M" },
  { id: "marcar", Icone: MapPin, tecla: "D" },
  { id: "desenhar", Icone: Pencil, tecla: "F" },
] as const;

/** A barra de ferramentas do VTT (as classes são as do combate). `travada`: só mão e dados respondem. */
function Barra({ travada }: { travada?: boolean }) {
  return (
    <div className="cbt dsg-barra">
      <span className="fb"><Menu size={20} /></span>
      <i className="fs" />
      {FERRAMENTAS.map(({ id, Icone, tecla, ...f }) => {
        const fora = travada && !("livre" in f);
        return <span key={id} className={`fb${id === "mao" ? " on" : ""}${fora ? " dsg-fora" : ""}`}><Icone size={20} /><kbd>{tecla}</kbd></span>;
      })}
    </div>
  );
}

function Palco({ children, travada, painel, veu }: { children?: ReactNode; travada?: boolean; painel?: ReactNode; veu?: ReactNode }) {
  return (
    <div className="dsg-palco" data-painel={painel ? "" : undefined}>
      <div className="dsg-mapa">
        <span className="dsg-modo">◆ Exploração</span>
        <div className="dsg-hex" />
        <span className="dsg-token" style={{ left: "38%", top: "44%" }}>HN</span>
        <span className="dsg-token dsg-token--pn" style={{ left: "58%", top: "36%" }}>VG</span>
        {veu}
        {children}
        <Barra travada={travada} />
      </div>
      {painel && <aside className="dsg-painel">{painel}</aside>}
    </div>
  );
}

function Cena({ titulo, troca, children }: { titulo: string; troca: string; children: ReactNode }) {
  return (
    <section className="dsg-cena">
      <h2>{titulo}</h2>
      <p>{troca}</p>
      {children}
    </section>
  );
}

export function PropostaDeAvisos() {
  return (
    <main className="dsg">
      <header>
        <h1>Avisos da mesa</h1>
        <p>Um aviso só, de cantos retos, para tudo o que a mesa diz ao jogador: pausa, recusa, falha, mudança de cena. É o irmão maior da dica que já existe (mesmo fundo, fio de 1px e espinha de cor à esquerda). Nada desta página está no VTT.</p>
      </header>

      <Cena titulo="1 · O componente" troca="Substitui as três pílulas redondas de hoje: o erro de ação (vermelha), o aviso de cena (ciano) e o de sincronização (âmbar).">
        <div className="dsg-galeria">
          <div><span className="dsg-legenda">Recusa ou falha</span><Aviso tom="erro">Só o narrador marca no mapa nesta campanha.</Aviso></div>
          <div><span className="dsg-legenda">Informa</span><Aviso>O narrador mudou a cena para Docas de Vosek.</Aviso></div>
          <div><span className="dsg-legenda">Estado que continua, com título</span><Aviso tom="atencao" rotulo="Mesa pausada" icone={<Pause aria-hidden="true" />}>O narrador saiu. A mesa volta quando ele entrar.</Aviso></div>
          <div><span className="dsg-legenda">Com o que fazer</span><Aviso tom="atencao" acao={{ rotulo: <><RefreshCw aria-hidden="true" /> Tentar novamente</> }}>A mesa parou de receber eventos.</Aviso></div>
          <div><span className="dsg-legenda">Exige sair e voltar</span><Aviso tom="erro" rotulo="Sessão expirada" acao={{ rotulo: "Entrar", href: "#" }}>Entre de novo para voltar a receber eventos.</Aviso></div>
          <div><span className="dsg-legenda">Confirma</span><Aviso tom="ok">Campanha restaurada.</Aviso></div>
        </div>
      </Cena>

      <Cena titulo="2 · Pausa, opção A: o aviso" troca="A pílula âmbar vira o aviso com título, no topo. As ferramentas ficam no lugar e se apagam, em vez de sumir e a barra encolher.">
        <Palco travada>
          <div className="dsg-topo"><Aviso tom="atencao" rotulo="Mesa pausada" icone={<Pause aria-hidden="true" />}>O narrador saiu. A mesa volta quando ele entrar.</Aviso></div>
        </Palco>
      </Cena>

      <Cena titulo="3 · Pausa, opção B: o mapa recua" troca="A pausa deixa de ser um recado e vira um estado do palco: o mapa escurece e o aviso vai para o centro. Não há como jogar sem ver.">
        <Palco travada veu={<div className="dsg-veu" />}>
          <div className="dsg-centro">
            <span className="dsg-pausa-icone"><Pause size={22} aria-hidden="true" /></span>
            <b>Mesa pausada</b>
            <span>O narrador saiu. A mesa volta quando ele entrar.</span>
          </div>
        </Palco>
      </Cena>

      <Cena titulo="4 · Recusa no mapa" troca="A pílula vermelha sobre a barra vira o aviso de recusa e sobe para o topo, como todo aviso. Vale para marcar, medir, porta e qualquer ação que a mesa recuse.">
        <Palco>
          <div className="dsg-topo"><Aviso tom="erro">Só o narrador marca no mapa nesta campanha.</Aviso></div>
        </Palco>
      </Cena>

      <Cena titulo="5 · Recusa no painel de Personagens" troca={'Sai a caixa com "Tentar de novo": numa recusa não há o que tentar. A lista fica como está e a frase sai no topo da tela, por cima de tudo. O botão abaixo dispara o aviso de verdade.'}>
        <Palco painel={<>
          <div className="dsg-painel-busca">Buscar personagem…</div>
          <div className="dsg-vazio">
            <span className="dsg-vazio-icone"><User size={20} aria-hidden="true" /></span>
            <b>Sem personagens</b>
            <span>Nesta campanha, o narrador cria os personagens.</span>
            <button type="button" className="botao botao--outline botao--p" data-testid="dsg-disparar"
              onClick={() => avisar("Só o narrador cria personagem nesta campanha.")}><UserPlus aria-hidden="true" /> Adicionar personagem</button>
          </div>
        </>} />
        <AvisosNoTopo />
      </Cena>

      <Cena titulo="6 · O mesmo painel, com a criação liberada" troca="Para comparar: com a campanha deixando, o vazio volta a oferecer o botão.">
        <Palco painel={<>
          <div className="dsg-painel-busca">Buscar personagem…</div>
          <div className="dsg-vazio">
            <span className="dsg-vazio-icone"><User size={20} aria-hidden="true" /></span>
            <b>Sem personagens</b>
            <span>Crie um personagem para entrar na mesa.</span>
            <span className="botao botao--outline botao--p"><UserPlus aria-hidden="true" /> Adicionar personagem</span>
          </div>
        </>} />
      </Cena>
    </main>
  );
}
