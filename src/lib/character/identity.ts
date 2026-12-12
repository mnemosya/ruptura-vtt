import type { CharacterV2 } from "../rulesetV12/contracts";
import type { Character } from "./types";

/** Dossiê narrativo. Não altera as escolhas mecânicas da criação/progressão. */
export interface IdentityDossier {
  /** Registros manuais por subclasse, serializados para o dossiê. */
  acompanhamento_classes?: string;
  codinome?: string;
  local_origem?: string;
  pronomes?: string;
  conceito?: string;
  aparencia?: string;
  historia?: string;
  objetivo?: string;
  conviccao?: string;
  temor?: string;
  vinculos?: string;
  pendencias?: string;
  credenciais?: string;
  registros_alternativos?: string;
  nome_registrado?: string;
  ocupacao?: string;
  origem?: string;
  id_sinaptico?: string;
  nivel_rpi?: string;
  situacao_rpi?: string;
  sinalizado_por?: string;
  alcance_registro?: string;
}

export function readIdentityDossier(value: unknown): IdentityDossier {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([, v]) => typeof v === "string"));
}

export const RPI_INICIAL_ID = "rpi-forjado";
export const SITUACOES_RPI = [
  { valor: "integro", rotulo: "Íntegro" },
  { valor: "sinalizado", rotulo: "Sinalizado" },
  { valor: "comprometido", rotulo: "Comprometido" },
] as const;
export type SituacaoRpi = (typeof SITUACOES_RPI)[number]["valor"];
export type NivelRpi = 1 | 2 | 3;
export const CAMPOS_RPI = [
  "nome_registrado", "ocupacao", "origem", "id_sinaptico", "situacao_rpi",
  "sinalizado_por", "alcance_registro", "credenciais",
] as const;
type CamposRpi = Pick<IdentityDossier, (typeof CAMPOS_RPI)[number]>;

export type RegistroRpi = {
  id: string;
  nivel: NivelRpi;
  origemRegistro: "inicial" | "adquirido";
  dados: CamposRpi;
  arquivado?: boolean;
  historico: { quando: string; evento: string }[];
};
export type CarteiraRpi = { ativoId: string | null; registros: RegistroRpi[] };
export type ComandoRpi =
  | { tipo: "ativar"; id: string | null }
  | { tipo: "editar"; id: string; dados: CamposRpi }
  | { tipo: "arquivar"; id: string; substitutoId?: string }
  | { tipo: "registrar"; id: string; nivel: NivelRpi };

const nivelValido = (v: unknown): NivelRpi | undefined => {
  const n = Number(v);
  return n === 1 || n === 2 || n === 3 ? n : undefined;
};
export const modeloDoRpi = (nivel: NivelRpi) => `escalpos_rpi_forjado_nivel_${nivel}`;
export const nivelDoModeloRpi = (slug?: string) => nivelValido(/^(?:escalpos_rpi_forjado_nivel_|rpi_forjado_)([123])$/.exec(slug ?? "")?.[1]);

function camposRpi(dados: IdentityDossier): CamposRpi {
  return Object.fromEntries(CAMPOS_RPI.flatMap(campo => {
    const valor = dados[campo];
    if (valor === undefined || (campo === "situacao_rpi" && !SITUACOES_RPI.some(s => s.valor === valor))) return [];
    return [[campo, valor]];
  }));
}

/** Lê também as fichas anteriores à carteira sem duplicar registros de catálogo. */
export function lerCarteiraRpi(character: Character): CarteiraRpi {
  const salva = character.metadados?.carteira_rpi as CarteiraRpi | undefined;
  const registros: RegistroRpi[] = Array.isArray(salva?.registros) ? [...salva.registros] : [];
  const ids = new Set(registros.map(r => r.id));
  if (!salva) {
    const antigo = readIdentityDossier(character.metadados?.identidade);
    const origem = (character as Partial<CharacterV2>).trajetoria?.rpi_forjado;
    const nivel = antigo.nivel_rpi === "" ? undefined : nivelValido(antigo.nivel_rpi ?? origem?.nivel);
    if (nivel) registros.push({
      id: RPI_INICIAL_ID, nivel, origemRegistro: "inicial",
      historico: origem && character.metadados?.criado_em ? [{ quando: character.metadados.criado_em, evento: "RPI inicial da Forja" }] : [],
      dados: camposRpi({
        nome_registrado: origem?.nome_registrado, ocupacao: origem?.ocupacao_declarada,
        origem: origem?.origem, situacao_rpi: "integro", ...antigo,
      }),
    });
  }
  for (const item of character.escalpos_instalados ?? []) {
    const nivel = nivelDoModeloRpi(item.contentId);
    if (!nivel || ids.has(item.id)) continue;
    ids.add(item.id);
    registros.push({
      id: item.id, nivel, origemRegistro: "adquirido",
      dados: { nome_registrado: item.nomeCustomizado, situacao_rpi: SITUACOES_RPI[item.desgaste ?? 0]?.valor ?? "integro" },
      historico: [
        ...(item.instaladoEm ? [{ quando: item.instaladoEm, evento: "RPI registrado" }] : []),
        ...(item.notas ? [{ quando: item.instaladoEm, evento: item.notas }] : []),
      ],
    });
  }
  const inicial = registros.find(r => r.id === RPI_INICIAL_ID);
  const candidato = salva ? salva.ativoId : inicial?.id ?? (registros.length === 1 ? registros[0].id : null);
  const ativoId = registros.some(r => r.id === candidato && !r.arquivado) ? candidato : null;
  return { ativoId, registros };
}

function gravarCarteiraRpi(character: Character, carteira: CarteiraRpi): Character {
  return {
    ...character,
    escalpos_instalados: character.escalpos_instalados?.filter(i => !nivelDoModeloRpi(i.contentId)),
    metadados: { schema_version: 1, ...character.metadados, carteira_rpi: carteira },
  };
}

export function aplicarComandoRpi(character: Character, comando: ComandoRpi, quando: string): Character {
  const carteira = lerCarteiraRpi(character);
  const disponivel = (id: string | null) => carteira.registros.find(r => r.id === id && !r.arquivado);
  const anotar = (id: string, evento: string, patch: Partial<RegistroRpi> = {}) => {
    carteira.registros = carteira.registros.map(r => r.id === id
      ? { ...r, ...patch, historico: [...r.historico, { quando, evento }] } : r);
  };
  const ativar = (id: string | null) => {
    if (carteira.ativoId === id) return;
    if (carteira.ativoId) anotar(carteira.ativoId, "Identidade desativada");
    carteira.ativoId = id;
    if (id) anotar(id, "Identidade ativada");
  };

  if (comando.tipo === "registrar") {
    if (carteira.registros.some(r => r.id === comando.id) || !nivelValido(comando.nivel)) return character;
    carteira.registros.push({ id: comando.id, nivel: comando.nivel, origemRegistro: "adquirido",
      dados: { situacao_rpi: "integro" }, historico: [{ quando, evento: "RPI registrado" }] });
  } else if (comando.tipo === "ativar") {
    if (comando.id !== null && !disponivel(comando.id)) return character;
    if (comando.id === carteira.ativoId) return character;
    ativar(comando.id);
  } else {
    const registro = disponivel(comando.id);
    if (!registro) return character;
    if (comando.tipo === "editar") {
      const dadosNovos = camposRpi(comando.dados);
      if (!Object.entries(dadosNovos).some(([k, v]) => registro.dados[k as keyof CamposRpi] !== v)) return character;
      const situacao = SITUACOES_RPI.find(s => s.valor === dadosNovos.situacao_rpi);
      anotar(registro.id, situacao && situacao.valor !== registro.dados.situacao_rpi ? `Situação: ${situacao.rotulo}` : "Dados do registro atualizados",
        { dados: { ...registro.dados, ...dadosNovos } });
    } else {
      if (comando.substitutoId !== undefined && (comando.substitutoId === registro.id || !disponivel(comando.substitutoId))) return character;
      if (carteira.ativoId === registro.id) ativar(comando.substitutoId ?? null);
      anotar(registro.id, "RPI arquivado", { arquivado: true });
    }
  }
  return gravarCarteiraRpi(character, carteira);
}

/** Reaplica só as mudanças locais de RPI sobre a carteira remota confirmada. */
export function reconciliarCarteiraRpi(base: Character, local: Character, servidor: Character): Character {
  if (JSON.stringify(base.metadados?.carteira_rpi) === JSON.stringify(servidor.metadados?.carteira_rpi)) return local;
  const anterior = lerCarteiraRpi(base);
  const minha = lerCarteiraRpi(local);
  const remota = lerCarteiraRpi(servidor);
  const porId = new Map(remota.registros.map(r => [r.id, r]));
  const basePorId = new Map(anterior.registros.map(r => [r.id, r]));
  for (const r of minha.registros) {
    const antes = basePorId.get(r.id);
    const outro = porId.get(r.id);
    if (!outro && !antes) {
      porId.set(r.id, r);
      continue;
    }
    if (!outro || JSON.stringify(r) === JSON.stringify(antes)) continue;
    const dados = { ...outro.dados };
    for (const campo of CAMPOS_RPI) {
      if (antes?.dados[campo] !== r.dados[campo] && r.dados[campo] !== undefined) dados[campo] = r.dados[campo];
    }
    const eventos = new Map([...outro.historico, ...r.historico].map(h => [JSON.stringify(h), h]));
    porId.set(r.id, {
      ...outro, dados, arquivado: outro.arquivado || r.arquivado,
      historico: [...eventos.values()].sort((a, b) => a.quando.localeCompare(b.quando)),
    });
  }
  const candidato = minha.ativoId !== anterior.ativoId ? minha.ativoId : remota.ativoId;
  const ativoId = candidato && porId.has(candidato) && !porId.get(candidato)?.arquivado ? candidato : null;
  return gravarCarteiraRpi(local, { ativoId, registros: [...porId.values()] });
}

export function editarDossiePersonagem(character: Character, dados: IdentityDossier, rpiId: string | null, quando: string): Character {
  const anterior = readIdentityDossier(character.metadados?.identidade);
  const rpi = camposRpi(dados);
  const prox = rpiId && Object.keys(rpi).length
    ? aplicarComandoRpi(character, { tipo: "editar", id: rpiId, dados: rpi }, quando)
    : character;
  const geral = { ...anterior, ...dados };
  // Os campos antigos precisam permanecer disponíveis até a primeira migração.
  for (const campo of [...CAMPOS_RPI, "nivel_rpi"] as const) {
    if (anterior[campo] === undefined) delete geral[campo];
    else geral[campo] = anterior[campo];
  }
  return { ...prox, metadados: { schema_version: 1, ...prox.metadados, identidade: geral } };
}

export function readCharacterIdentity(character: Character): IdentityDossier {
  const trajetoria = (character as Partial<CharacterV2>).trajetoria;
  const geral = readIdentityDossier(character.metadados?.identidade);
  for (const campo of [...CAMPOS_RPI, "nivel_rpi"] as const) delete geral[campo];
  const carteira = lerCarteiraRpi(character);
  const ativo = carteira.registros.find(r => r.id === carteira.ativoId);
  return {
    local_origem: trajetoria?.local_origem, codinome: trajetoria?.codinome,
    conceito: trajetoria?.conceito, aparencia: trajetoria?.aparencia, historia: trajetoria?.relato_refratario,
    ...geral,
    ...(ativo && { ...ativo.dados, nivel_rpi: String(ativo.nivel) }),
  };
}
