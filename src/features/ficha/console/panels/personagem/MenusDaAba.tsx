"use client";

/**
 * Menus do botão direito da aba Personagem: teste (perícia ou atributo),
 * vitais, defesa, condição e retrato. A caixa e as linhas são as dos
 * itens e magias (`hud/MenuContextoHud`). O clique esquerdo continua
 * sendo a ação de sempre; aqui fica o que pedia passos a mais.
 */

import { useEffect, useState, type ComponentType } from "react";
import { BookOpen, Camera, Dices, Eye, HeartPulse, Lock, Maximize2, RotateCcw, ShieldCheck, SlidersHorizontal, Trash2, TrendingDown, X } from "lucide-react";
import { descontarRecurso, type CharacterAttributes } from "@/lib/character";
import { visibilidadeNoTeste } from "@/lib/vtt/visibilidade";
import type { TableLogVisibility } from "@/lib/table";
import { lerImagemInteiraAction } from "@/lib/vtt/imageActions";
import { lerDaMesa } from "@/features/vtt/leituras/lerDaMesa";
import { VisualizadorImagem } from "@/features/vtt/painel/VisualizadorImagem";
import { useCamada } from "@/hooks/camadas";
import type { ConsoleApi } from "@/features/ficha/console/types";
import { DEFESAS, requisitoDaDefesa, TIPOS_DEFESA, type TipoDefesa } from "../AuxModals";
import { visualDaCondicao } from "../condicoesVisual";
import { EscolhaMenuHud, LinhaConfirmarHud, LinhaMenuHud, MenuHud, QuantidadeMenuHud, type AncoraMenuHud } from "../hud/MenuContextoHud";
import type { CanalVital } from "./MonitorVitais";

type AtributoId = keyof CharacterAttributes;
type Base = { api: ConsoleApi; ancora: AncoraMenuHud; onFechar: () => void };

const comSinal = (n: number) => (n < 0 ? `−${Math.abs(n)}` : `+${n}`);
const Fim = ({ children }: { children: string }) => <span className="fmn">{children}</span>;

/** Descrição publicada de uma perícia ou de um atributo. */
export function descricaoDoTeste(def: unknown): string | null {
  const d = def as { descricao_longa?: string; descricao_curta?: string } | null | undefined;
  return d?.descricao_longa || d?.descricao_curta || null;
}

/** Perícia (com os atributos que valem para ela) ou atributo puro. */
export function MenuDoTeste({ api, ancora, onFechar, nome, periciaId, atributos, inicial, icone: Icone, podeRolar, onRolar, onAjustar, onDescricao }: Base & {
  nome: string; periciaId: string | null;
  atributos: { id: AtributoId; nome: string }[];
  /** Clicado em cima de um dos atributos da linha: já vem marcado. */
  inicial?: AtributoId;
  icone: ComponentType<{ size?: number; strokeWidth?: number }>;
  podeRolar: boolean;
  onRolar: (atributoId: AtributoId, visibilidade: TableLogVisibility) => void;
  onAjustar: (atributoId: AtributoId) => void;
  onDescricao?: () => void;
}) {
  const [atributoId, setAtributoId] = useState<AtributoId>(inicial ?? atributos[0].id);
  const fazer = (f: () => void) => () => { onFechar(); f(); };
  const valor = (id: AtributoId) => api.character.atributos[id] ?? 0;
  const pericia = periciaId ? api.character.pericias[periciaId] ?? 0 : 0;
  // O mesmo desconto que a rolagem aplica sozinha pela marca do token.
  const visibilidade = visibilidadeNoTeste(api.visibilidadeDoToken ?? [], { periciaId }, api.character.escalpos_instalados);
  const desconto = visibilidade.reduce((s, l) => s + (l.valor ?? 0), 0);
  const conta = `1d10${comSinal(valor(atributoId) + pericia + desconto)}`;
  return (
    <MenuHud ancora={ancora} titulo={nome} sub={periciaId ? atributos.map((a) => a.nome).join(" ou ") : "Atributo"} icone={<Icone size={20} strokeWidth={1.7} />} onFechar={onFechar}>
      {podeRolar && atributos.length > 1 && (
        <div className="hx-menu-escolhas">
          <EscolhaMenuHud nome="Atributo" itens={atributos.map((a) => ({ id: a.id, nome: `${a.nome} ${comSinal(valor(a.id))}`, on: a.id === atributoId, escolher: () => setAtributoId(a.id) }))} />
        </div>
      )}
      <div className="ls">
        {podeRolar && <>
          <LinhaMenuHud icone={<Dices aria-hidden="true" />} nome="Rolar agora" sub={desconto ? visibilidade.filter((l) => l.valor).map((l) => `${l.nome} ${comSinal(l.valor!)}`).join(" · ") : null} fim={<Fim>{conta}</Fim>} onClick={fazer(() => onRolar(atributoId, "public"))} />
          {api.mesa && <LinhaMenuHud icone={<Lock aria-hidden="true" />} nome="Rolar privada" fim={<Fim>{conta}</Fim>} onClick={fazer(() => onRolar(atributoId, "private"))} />}
          <LinhaMenuHud icone={<SlidersHorizontal aria-hidden="true" />} nome="Ajustar antes de rolar" onClick={fazer(() => onAjustar(atributoId))} />
        </>}
        {onDescricao && <LinhaMenuHud icone={<BookOpen aria-hidden="true" />} nome="Ver descrição" onClick={fazer(onDescricao)} />}
      </div>
    </MenuHud>
  );
}

/** PV, PE ou Mana: digite quanto e escolha para que lado vai. Enter faz a primeira linha. */
export function MenuDoVital({ canal: c, ancora, onFechar, onDefinir }: Omit<Base, "api"> & { canal: CanalVital; onDefinir: (valor: number, temporario?: number) => void }) {
  const [n, setN] = useState(1);
  const pv = c.id === "pv", temporario = c.temporario ?? 0;
  const perde = descontarRecurso({ atual: c.atual, temporario, piso: c.piso }, n);
  const ganha = Math.max(c.atual, Math.min(c.max, c.atual + n));
  const nadaAPerder = perde.atual === c.atual && perde.temporario === temporario;
  const fazer = (f: () => void) => () => { onFechar(); f(); };
  const perder = fazer(() => onDefinir(perde.atual, temporario ? perde.temporario : undefined));
  const muda = (para: number) => <Fim>{`${c.atual} → ${para}`}</Fim>;
  return (
    <MenuHud ancora={ancora} titulo={c.sigla} sub={`${c.atual}/${c.max}${temporario ? ` · ${temporario} temporário${temporario > 1 ? "s" : ""}` : ""}`} icone={<HeartPulse size={20} strokeWidth={1.7} style={{ color: c.cor }} />} onFechar={onFechar}>
      <div className="hx-menu-escolhas"><QuantidadeMenuHud valor={n} onMudar={setN} onEnter={() => { if (!nadaAPerder) perder(); }} /></div>
      <div className="ls">
        <LinhaMenuHud icone={<TrendingDown aria-hidden="true" />} nome={pv ? "Dano" : "Gastar"} sub={temporario ? `Temporário ${temporario} → ${perde.temporario}` : null} fim={muda(perde.atual)} desligada={nadaAPerder} onClick={perder} />
        <LinhaMenuHud icone={<HeartPulse aria-hidden="true" />} nome={pv ? "Curar" : "Recuperar"} fim={muda(ganha)} desligada={ganha === c.atual} onClick={fazer(() => onDefinir(ganha))} />
        <LinhaMenuHud icone={<RotateCcw aria-hidden="true" />} nome="Encher" fim={muda(Math.max(c.atual, c.max))} desligada={c.atual >= c.max} onClick={fazer(() => onDefinir(c.max))} />
      </div>
    </MenuHud>
  );
}

/** As quatro defesas: abre a rolagem já na escolhida. O que falta para usá-la aparece na linha. */
export function MenuDaDefesa({ api, ancora, onFechar, onEscolher }: Base & { onEscolher: (tipo: TipoDefesa) => void }) {
  const max = api.derivados.reacoes_por_rodada ?? 0;
  const restam = Math.max(0, max - (api.character.estado_jogo?.reacoes_usadas ?? 0));
  const bonus = (id: string) => {
    const nome = api.regras?.pericias.find((p) => p.id === id)?.nome ?? id;
    return `${nome} ${comSinal((api.character.pericias[id] ?? 0) + (api.character.atributos[api.atributoDaPericia(id)] ?? 0))}`;
  };
  return (
    <MenuHud ancora={ancora} titulo="Rolar defesa" sub={restam ? `${restam}/${max} Reações` : "Sem Reação"} icone={<ShieldCheck size={20} strokeWidth={1.7} />} onFechar={onFechar}>
      <div className="ls">
        {TIPOS_DEFESA.map((t) => {
          const d = DEFESAS[t];
          return <LinhaMenuHud key={t} icone={<d.Icone aria-hidden="true" />} nome={d.nome} sub={requisitoDaDefesa(t, api) ?? d.pericias.map(bonus).join(" ou ")} onClick={() => { onFechar(); onEscolher(t); }} />;
        })}
      </div>
    </MenuHud>
  );
}

/** Condição ativa: o nível à vista e as duas ações. */
export function MenuDaCondicao({ api, ancora, onFechar, id, onVer }: Base & { id: string; onVer: () => void }) {
  const c = (api.character.condicoes_ativas ?? []).find((x) => x.id === id && x.ativa);
  // A cura pode tirar a condição com o menu aberto.
  useEffect(() => { if (!c) onFechar(); }, [c, onFechar]);
  if (!c) return null;
  const v = visualDaCondicao(c.conditionId);
  const max = c.nivelMaximo ?? api.condicoesDisponiveis.find((x) => x.slug === c.conditionId)?.nivel_maximo ?? 1;
  const nivel = c.nivel ?? 1;
  const fazer = (f: () => void) => () => { onFechar(); f(); };
  return (
    <MenuHud ancora={ancora} titulo={c.nome} sub={max > 1 ? `Nível ${nivel} de ${max}` : "Condição"} icone={<v.Icone size={20} strokeWidth={1.7} style={{ color: v.cor }} />} onFechar={onFechar}>
      {max > 1 && (
        <div className="hx-menu-escolhas">
          <EscolhaMenuHud nome="Nível" itens={Array.from({ length: max }, (_, i) => ({ id: String(i + 1), nome: String(i + 1), on: nivel === i + 1, escolher: () => api.definirNivelCondicao(c.id, i + 1) }))} />
        </div>
      )}
      <div className="ls">
        <LinhaMenuHud icone={<Eye aria-hidden="true" />} nome="Ver condição" onClick={fazer(onVer)} />
        <LinhaMenuHud perigo icone={<X aria-hidden="true" />} nome="Remover" onClick={fazer(() => api.removerCondicao(c.id))} />
      </div>
    </MenuHud>
  );
}

export function MenuDoRetrato({ ancora, onFechar, nome, ocupado, onVer, onTrocar, onRemover }: Omit<Base, "api"> & {
  nome: string; ocupado?: boolean; onVer: () => void; onTrocar?: () => void; onRemover?: () => void;
}) {
  const fazer = (f: () => void) => () => { onFechar(); f(); };
  return (
    <MenuHud ancora={ancora} titulo={nome} sub="Retrato" icone={<Camera size={20} strokeWidth={1.7} />} onFechar={onFechar}>
      <div className="ls">
        <LinhaMenuHud icone={<Maximize2 aria-hidden="true" />} nome="Ver a arte inteira" onClick={fazer(onVer)} />
        {onTrocar && <LinhaMenuHud icone={<Camera aria-hidden="true" />} nome="Trocar retrato" desligada={ocupado} onClick={fazer(onTrocar)} />}
        {onRemover && !ocupado && <LinhaConfirmarHud icone={<Trash2 aria-hidden="true" />} nome="Remover retrato" confirmar="Clique de novo para remover" onConfirmar={fazer(onRemover)} />}
      </div>
    </MenuHud>
  );
}

/** A imagem sem o recorte do token, no visor da mesa. Sem ela guardada, mostra o recorte. */
export function RetratoInteiro({ api, nome, avatarUrl, onFechar }: { api: ConsoleApi; nome: string; avatarUrl: string; onFechar: () => void }) {
  const campaignId = api.mesa?.campaignId, characterId = api.mesa?.characterId;
  const pessoal = !campaignId && avatarUrl.startsWith("/api/personagens/") ? `${avatarUrl}&inteira=1` : null;
  const [src, setSrc] = useState<string | null>(campaignId ? null : pessoal ?? avatarUrl);
  useCamada({ aberta: true, fechar: onFechar });
  useEffect(() => {
    if (!campaignId || !characterId) return;
    let vivo = true;
    void (async () => {
      const imageId = (await lerDaMesa(campaignId, "avatar", characterId)).dados?.imageId;
      return imageId ? (await lerImagemInteiraAction(campaignId, imageId)).dados?.url ?? null : null;
    })().catch(() => null).then((url) => { if (vivo) setSrc(url ?? avatarUrl); });
    return () => { vivo = false; };
  }, [campaignId, characterId, avatarUrl]);
  return <VisualizadorImagem naFicha itens={[{ chave: "retrato", nome, det: "", src, selo: "Retrato", cor: "#00d4ff" }]} chave="retrato" onTrocar={() => {}} onFechar={onFechar} acoes={null} />;
}
