"use client";

/**
 * FERRAMENTAS DE MAPA — as que desenham SOBRE o palco.
 *
 * Terreno e Áreas usam faixas secundárias sobre a barra principal.
 * Objetos usa uma janela de ferramenta.
 *
 * O mesmo vale para o gerenciador de token (criar × editar) e para o
 * menu contextual (que só existe ancorado num ponto do mapa).
 */

import { useRef, useState } from "react";
import { Hexagon } from "lucide-react";
import { ProvedorJanelasFerramenta } from "../../mesas/[campaignId]/vtt/_shell/JanelaFerramenta";
import { BarraTerreno } from "../../mesas/[campaignId]/vtt/_shell/BarrasContextuais";
import { PainelObjetos } from "../../mesas/[campaignId]/vtt/_shell/PainelObjetos";
import { PainelAreas } from "../../mesas/[campaignId]/vtt/_shell/PainelAreas";
import { MenuContextual } from "../../mesas/[campaignId]/vtt/_shell/MenuContextual";
import { GerenciadorToken } from "../../mesas/[campaignId]/vtt/_shell/GerenciadorToken";
import {
  AREAS_OCIOSA, CONFIG_AREAS_PADRAO,
} from "../../mesas/[campaignId]/vtt/_ferramentas/areasEstado";

const SEM_EFEITO = () => {};
const SEM_EFEITO_ASYNC = async () => ({ ok: true });

function PalcoJanela({ chave, children }: { chave: string; children: React.ReactNode }) {
  return (
    <div className="gal-palco gal-palco--alto">
      <ProvedorJanelasFerramenta key={chave} campaignId="galeria" usuarioId="galeria">
        {children}
      </ProvedorJanelasFerramenta>
    </div>
  );
}

function Alternador<T extends string>({ valor, onMudar, opcoes, rotulo }: {
  valor: T; onMudar: (v: T) => void; opcoes: { v: T; rotulo: string }[]; rotulo: string;
}) {
  return (
    <div className="gal-abas" role="group" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button key={o.v} type="button" className="gal-aba" aria-selected={valor === o.v} onClick={() => onMudar(o.v)}>
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}

/* ── terreno ─────────────────────────────────────────────────────── */

export function VitrineTerreno() {
  const [modo, setModo] = useState<Parameters<typeof BarraTerreno>[0]["modo"]>("dificil");
  const [aberta, setAberta] = useState(true);
  const ancora = useRef<HTMLButtonElement>(null);

  return (
    <div className="gal-palco gal-palco--terreno">
      <div className="rv-ferramentas">
        <button ref={ancora} type="button" className="rv-ferr-btn" aria-label="Terreno (T)"
          aria-pressed={aberta} onClick={() => setAberta((anterior) => !anterior)}>
          <Hexagon size={17} aria-hidden="true" />
          <span className="rv-ferr-tecla" aria-hidden="true">T</span>
        </button>
      </div>
      {aberta && <BarraTerreno modo={modo} onModo={setModo} ancora={ancora} />}
    </div>
  );
}

/* ── objetos ─────────────────────────────────────────────────────── */

const OBJETO = {
  id: "obj-1",
  nome: "Barricada de contêineres",
  categoria: "resistente" as const,
  preset: "barricada" as const,
  celulas: [{ q: 3, r: 2 }, { q: 4, r: 2 }],
  cobertura: "maior" as const,
  bloqueiaMovimento: true,
  bloqueiaLinhaDeVisao: true,
  pd: 12,
  pdMax: 20,
  travado: false,
  entulho: false,
  revision: 3,
};

export function VitrineObjetos() {
  const [fase, setFase] = useState<"criar" | "selecionado" | "editando">("selecionado");
  const [preset, setPreset] = useState<Parameters<typeof PainelObjetos>[0]["presetObjeto"]>("barricada");
  const objeto = fase === "criar" ? null : (OBJETO as unknown as Parameters<typeof PainelObjetos>[0]["objetoSelecionado"]);

  return (
    <>
      <Alternador
        rotulo="Fase da ferramenta de objetos"
        valor={fase}
        onMudar={setFase}
        opcoes={[
          { v: "criar", rotulo: "Criando" },
          { v: "selecionado", rotulo: "Selecionado" },
          { v: "editando", rotulo: "Editando" },
        ]}
      />
      <PalcoJanela chave={`objetos-${fase}`}>
        <PainelObjetos
          presetObjeto={preset}
          onPresetObjeto={setPreset}
          objetoSelecionado={objeto}
          onDesmarcar={SEM_EFEITO}
          rascunho={fase === "editando" ? ({ nome: "Barricada de contêineres", cobertura: "maior", bloqueiaMovimento: true, bloqueiaLinhaDeVisao: true, pdMax: "20" } as unknown as Parameters<typeof PainelObjetos>[0]["rascunho"]) : null}
          onRascunho={SEM_EFEITO}
          salvandoEdicao={false}
          onIniciarEdicao={SEM_EFEITO}
          onSalvarEdicao={SEM_EFEITO}
          onCancelarEdicao={SEM_EFEITO}
          onAlternarTravamento={SEM_EFEITO}
          deltaPd="4"
          onDeltaPd={SEM_EFEITO}
          aplicandoDano={false}
          onAplicarDano={SEM_EFEITO}
          onVirarEntulho={SEM_EFEITO}
          excluindo={false}
          onExcluir={SEM_EFEITO}
          onFechar={SEM_EFEITO}
        />
      </PalcoJanela>
    </>
  );
}

/* ── áreas ───────────────────────────────────────────────────────── */

export function VitrineAreas() {
  const [fase, setFase] = useState<"ociosa" | "pontos" | "concluida" | "erro">("ociosa");
  const [config, setConfig] = useState(CONFIG_AREAS_PADRAO);

  const estado = fase === "ociosa"
    ? AREAS_OCIOSA
    : fase === "pontos"
      ? ({ fase: "pontos", tipo: "parede", pontos: [{ q: 0, r: 0 }, { q: 1, r: 0 }], cursor: null } as unknown as Parameters<typeof PainelAreas>[0]["estado"])
      : ({ fase: fase === "erro" ? "erro" : "concluida_local", params: { tipo: "cone", raioM: 6 }, mensagem: "O servidor recusou a área." } as unknown as Parameters<typeof PainelAreas>[0]["estado"]);

  return (
    <>
      <Alternador
        rotulo="Fase da ferramenta de áreas"
        valor={fase}
        onMudar={(novaFase) => {
          setFase(novaFase);
          if (novaFase === "pontos") setConfig((atual) => ({ ...atual, tipo: "parede" }));
        }}
        opcoes={[
          { v: "ociosa", rotulo: "Ociosa" },
          { v: "pontos", rotulo: "Desenho por pontos" },
          { v: "concluida", rotulo: "Área desenhada" },
          { v: "erro", rotulo: "Recusa do servidor" },
        ]}
      />
      <div className="gal-palco gal-palco--areas">
        <PainelAreas
          config={config}
          onConfig={(patch) => setConfig((c) => ({ ...c, ...patch }))}
          estado={estado}
          onDescartar={() => setFase("ociosa")}
          onConcluirPontos={() => setFase("concluida")}
          onDesfazerPonto={SEM_EFEITO}
          motivoNaoConclui={null}
          erro={fase === "erro" ? "O servidor recusou a área: fora dos limites da cena." : null}
        />
      </div>
    </>
  );
}

/* ── gerenciador de token ────────────────────────────────────────── */

const VALORES_TOKEN = {
  nome: "", sigla: "", lado: "pn" as const, vertente: "nenhuma" as const,
  tamanho: "medio" as const, orientacao: 0, direcao: 0, q: 0, r: 0,
  characterId: null, visivel: true, bloqueado: false, retratoUrl: null,
  pvAtual: null, pvMax: null, pe: null, peMax: null, mana: null, manaMax: null, condicoes: [],
};

const VALORES_EDICAO = {
  ...VALORES_TOKEN,
  nome: "Mara Venn", sigla: "MV", lado: "pj" as const, vertente: "energetica" as const,
  tamanho: "grande" as const, orientacao: 2, direcao: 0, q: 4, r: 3,
  characterId: "p1", pvAtual: 14, pvMax: 20,
};

export function VitrineGerenciadorToken() {
  const [modo, setModo] = useState<"criar" | "editar">("criar");
  return (
    <>
      <Alternador
        rotulo="Modo do gerenciador"
        valor={modo}
        onMudar={setModo}
        opcoes={[{ v: "criar", rotulo: "Criar" }, { v: "editar", rotulo: "Editar" }]}
      />
      <span className="gal-nota">
        Criando, o nome nasce vazio e o fluxo segue para posicionar no mapa. Editando, o token já
        tem âncora — e o tamanho grande abre a orientação, que só existe para quem ocupa mais de uma célula.
      </span>
      <div className="gal-palco gal-palco--alto">
        <GerenciadorToken
          key={modo}
          aberto
          modo={modo}
          valoresIniciais={(modo === "criar" ? VALORES_TOKEN : VALORES_EDICAO) as unknown as Parameters<typeof GerenciadorToken>[0]["valoresIniciais"]}
          personagens={[{ id: "p1", nome: "Mara Venn" }, { id: "p2", nome: "Corvo" }]}
          largura={24}
          altura={18}
          terrenoReal={new Map() as unknown as Parameters<typeof GerenciadorToken>[0]["terrenoReal"]}
          ocupadosPorOutros={new Set<string>()}
          onConfirmarEdicao={SEM_EFEITO_ASYNC}
          onContinuarParaPosicionar={SEM_EFEITO}
          onFechar={SEM_EFEITO}
        />
      </div>
    </>
  );
}

/* ── menu contextual ─────────────────────────────────────────────── */

export function VitrineMenuContextual() {
  /* Posição fixa dentro do palco: o menu é `position: fixed` e se
     ancora num ponto de clique do mapa, então aqui ele recebe um ponto
     inventado em vez de um evento. */
  return (
    <>
      <span className="gal-nota">
        Ancorado num ponto do mapa. Itens com acento, separador de grupo e item desabilitado.
      </span>
      <div className="gal-palco gal-palco--medio">
        <MenuContextual
          posicao={{ x: 320, y: 260 }}
          onFechar={SEM_EFEITO}
          codigo="Célula"
          alvo="12, -4"
          itens={[
            { id: "focar", rotulo: "Centralizar aqui", onSelecionar: SEM_EFEITO },
            { id: "token", rotulo: "Criar token", onSelecionar: SEM_EFEITO },
            { id: "marcar", rotulo: "Marcar ponto", onSelecionar: SEM_EFEITO, separadorAntes: true },
            { id: "remover", rotulo: "Remover da cena", onSelecionar: SEM_EFEITO, desabilitado: true, perigoso: true, separadorAntes: true },
          ] as unknown as Parameters<typeof MenuContextual>[0]["itens"]}
        />
      </div>
    </>
  );
}
