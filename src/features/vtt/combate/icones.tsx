"use client";

/** Os desenhos do combate: silhueta da arma, símbolo da magia ou do item. */

import {
  Activity, AlarmClock, Anchor, Antenna, Anvil, ArrowBigDownDash, ArrowDownToLine, ArrowLeftRight, ArrowUpFromDot, AudioLines, AudioWaveform, Ban, Beaker, BatteryCharging, BatteryLow,
  BatteryPlus, BicepsFlexed, Blend, Bomb, Bone, BookOpenCheck, Brain, BrickWall, BrickWallShield, Bug, ChartNetwork, ChevronsRight, ChevronsUp, CircleDashed, CircleDot, CircleHelp,
  CircleQuestionMark, CloudFog, CloudHail, CornerUpRight, Crosshair, Dices, Dna, Drama, Droplet, Droplets, Dumbbell, Ear, EarOff, Eraser, EyeOff, FastForward, Feather,
  FileSearch, Flame, FlameKindling, FlaskConical, Flower, Flower2, Focus, FoldHorizontal, Footprints, Gauge, Hammer, HandGrab, HeartHandshake, IdCard, Layers, Leaf,
  Grab, LeafyGreen, Lightbulb, LocateFixed, Lock, Magnet, MapPin, MessageCircleDashed, Mic, MicSignal, Moon, MoveDiagonal, MoveRight, Network, OctagonPause, Orbit,
  PackagePlus, Pin, Pointer, Puzzle, Radar, Radio, RadioTower, Rainbow, Recycle, RedoDot, RefreshCw, Repeat, Rocket, RotateCcw, RotateCcwClock, Scale, ScanEye, ScanFace,
  Shapes, ShieldAlert, ShieldCheck, ShieldEllipsis, ShieldMinus, ShieldPlus, Shrink, Shuffle, Skull, Slice, SlidersVertical, Snail, Snowflake, Sparkle, Spline,
  Sprout, Stamp, Sun, Stethoscope, SunDim, Syringe, TestTube, Thermometer, ThermometerSun, Tornado, TriangleAlert, TriangleDashed, Unlink, VenetianMask, Volume2,
  WandSparkles, Waves, WavesHorizontal, Weight, WifiOff, Worm, Zap, ZapOff, CircleGauge, Cloudy, Fence, Ghost, Hourglass, Joystick, Megaphone, MessageSquareQuote, PawPrint, PersonStanding, PowerOff, Umbrella, HeartCrack, type LucideIcon, Wrench } from "lucide-react";
import { FilledIcon } from "@/components/icons/FilledIcon";
import { IconeVertente } from "@/components/icons/IconeVertente";
import { ItemCategoryIcon } from "@/components/icons/itemIcons";
import type { Opcao } from "./arsenal";
import { ESPECTRO } from "./familias";
import type { AcaoDaProva } from "./prova";

const MAGIA: Record<string, LucideIcon> = {
  agucar_sentidos: Ear, anamnese: Stethoscope, carga_muscular: BicepsFlexed, colonia_sentinela: Sprout, enxerto: Dna, febre: Thermometer, sobressalto: Activity,
  arranque: ChevronsRight, contravetor: Feather, esferas_de_impacto: CircleDot, estase: OctagonPause, mao_invisivel: Pointer, propulsao: Rocket, prumo: LocateFixed,
  telecinese: Orbit, enterrada: ArrowBigDownDash, pelicula: ShieldEllipsis, embalo: FastForward, estilhacar: TriangleDashed,
  ancorar: Anchor, fantasma_sensorial: Drama, impressao: IdCard, leitura_superficial: Brain, mascara_mental: VenetianMask, modular_emocao: Gauge,
  ruido_mental: AudioWaveform, tunel_atencional: Focus,
  carga: BatteryCharging, condensacao: Droplets, equalizacao: Scale, evocacao: FlameKindling, laco_magnetico: Magnet, modulacao: SlidersVertical,
  revestimento: Layers, termografia: ThermometerSun,
  acoplar: Puzzle, alterar_propriedades: Blend, armadilha: TriangleAlert, barreira: BrickWall, consertar: Hammer, imprimir: Stamp, lastro: Weight,
  miniatura: Shrink, modelar: Shapes,
  falso_positivo: Radio, gatilho: Zap, indice: FileSearch, marca: MapPin, ruido: AudioLines, sintonizar: RadioTower, sonda: Radar,
  // Nível 2
  biorreator: Recycle, corpo_estranho: Bug, esporos: Flower2, germinar: LeafyGreen, hiperforca: Dumbbell, mimetismo: Leaf, musculo_elastico: MoveDiagonal,
  plasticidade: RefreshCw, nervo_morto: ZapOff, parasita: Worm, peconha: TestTube, transfusao: HeartHandshake, barreira_giratoria: Tornado, defletir_projetil: RedoDot,
  passos_sem_chao: Footprints, ricochete: CornerUpRight, troca: ArrowLeftRight, ataque_fantasma: Skull, ataraxia: Flower, eco_mnemonico: RotateCcwClock,
  esvanecer_memoria: Eraser, hesitacao: CircleQuestionMark, muralha_mental: BrickWallShield, ponto_cego: EyeOff, sugestao: Lightbulb, sussurro: MessageCircleDashed,
  absorver_energia: BatteryPlus, campo_de_saturacao: WavesHorizontal, captura_sonora: Mic, crioforma: Snowflake, desvio_espectral: Rainbow, ecolocalizacao: Ear,
  leitura_arcana: ScanEye, pulso_eletromagnetico: ZapOff, rajada_elemental: WandSparkles, ressonancia: Volume2, transfusao_de_mana: Droplets, transposicao_sonora: MicSignal,
  arsenal: Anvil, blindagem: ShieldPlus, enfraquecer: ShieldMinus, escudo_instintivo: ShieldAlert, memoria_de_forma: RotateCcw, plano_de_corte: Slice,
  reforcar: ShieldCheck, cama_elastica: ChevronsUp, assistente: BookOpenCheck, compilacao: ChartNetwork, enlace: Network, extracao: ScanFace, interceptar: Antenna,
  isolar: WifiOff, pacote: PackagePlus, replay: Repeat, ultimo_ciclo: BatteryLow, marcador: MapPin,
  // Nível 3 ou mais
  grito_psiquico: Megaphone, assombrar: Ghost, gaiola_de_pesadelos: Fence, manada: PawPrint, veu: Umbrella, nublar: Cloudy, comando: MessageSquareQuote, marionete: PersonStanding,
  blackout: PowerOff, redline: CircleGauge, usurpacao: Joystick, laplace: Hourglass,
  // Os testes do sucesso crítico
  atordoamento: Sparkle, desarme: Ban,
  // O Arsenal no mapa
  granada_explosiva: Bomb, granada_criogenica: Snowflake, granada_de_acido: Beaker, granada_de_choque: Zap, granada_de_fumaca: CloudFog, granada_de_luz: Sun, granada_irritante: CloudHail, granada_pem: ZapOff,
  carga_explosiva_remota: AlarmClock, mina_de_proximidade: CircleDashed, explosao_carga: Bomb, explosao_mina: Bomb, clarao_difuso: SunDim, onda_ampla: Volume2,
  campo_congelado: Snowflake, mar_de_fogo: Flame, expansao_termica: Flame, explosiva: Bomb, toxica: FlaskConical, arpao: Anchor, arpao_no_ponto: Anchor, fixacao: Pin, arpao_ancorar: ChevronsRight, arpao_puxar: Grab,
  // As habilidades de arma
  sintonia: AudioWaveform, cadencia: FastForward, fio_flamejante: Flame, colheita: HeartHandshake, impulso: ChevronsRight, rastreadora: MapPin, ferida: Droplets, neurochoque: Zap, secrecao: FlaskConical, conducao: Zap, sorver: HeartHandshake, uppercut: ChevronsUp, chamada: RotateCcw,
};

const CONDICAO: Record<string, LucideIcon> = {
  agarrado: HandGrab, atordoado: Sparkle, caido: ArrowDownToLine, cego: EyeOff, contundido: Bone, delirando: Tornado, envenenado: FlaskConical, imobilizado: Lock, inconsciente: Moon, insaturado: Droplets, lento: Snail, morrendo: HeartCrack,
  ofuscado: SunDim, queimando: Flame, sangrando: Droplet, saturado: Orbit, sufocando: Waves, surdo: EarOff,
};
export function IconeDaCondicao({ slug, tam, traco = 2 }: { slug: string; tam: number; traco?: number }) {
  const Icone = CONDICAO[slug] ?? CircleHelp;
  return <Icone size={tam} strokeWidth={traco} aria-hidden="true" />;
}

/** O ícone de uma magia pelo slug. */
export function IconeDaMagia({ magia, tam, traco = 1.6 }: { magia: string; tam: number; traco?: number }) {
  const Icone = MAGIA[magia] ?? MAGIA[magia.replace(/^[a-z]+_/, "")];
  return Icone ? <Icone size={tam} strokeWidth={traco} aria-hidden="true" /> : <IconeVertente vertente={magia.split("_")[0]} tam={tam} cor="currentColor" />;
}
const ACAO: Record<AcaoDaProva, LucideIcon> = {
  agarrar: HandGrab, derrubar: ArrowDownToLine, desarmar: Ban, empurrar: MoveRight, escapar: Unlink, esconder: EyeOff, fingir: VenetianMask, estrangular: FoldHorizontal, fintar: Shuffle, mirar: Crosshair, pericia: Dices, manobrar: Spline, saltar: ArrowUpFromDot, reparar: Wrench,
};
export function IconeDaAcao({ acao, tam, traco = 1.6 }: { acao: AcaoDaProva; tam: number; traco?: number }) {
  const Icone = ACAO[acao];
  return <Icone size={tam} strokeWidth={traco} aria-hidden="true" />;
}
/** O que a arma gasta, com o mesmo desenho do inventário: balas, flechas e virotes ou célula de energia. */
export function IconeDaMunicao({ o, tam }: { o: Pick<Opcao, "golpe">; tam: number }) {
  const { usesAmmunition, municaoCompativelSlug: de, slug } = o.golpe?.modelo ?? {};
  return <FilledIcon className="mui" size={tam} icon={/flecha|virote/.test(de ?? "") ? "arrows" : de?.startsWith("celula") || (!usesAmmunition && slug !== ESPECTRO) ? "energy cell" : "bullets"} />;
}
export function IconeDaOpcao({ o, tam, tamArma = tam, traco }: { o: Pick<Opcao, "icone">; tam: number; tamArma?: number; traco: number }) {
  const { arma, desarmado, magia, vertente, item } = o.icone;
  if (desarmado) return <FilledIcon icon="noun_punch_1240119" size={tam} />;
  if (arma) return <ItemCategoryIcon category="arma" weaponName={arma} width={tamArma} height={tamArma} />;
  if (magia) {
    const Icone = MAGIA[magia] ?? MAGIA[magia.replace(/^[a-z]+_/, "")];
    return Icone ? <Icone size={tam} strokeWidth={traco} aria-hidden="true" /> : <IconeVertente vertente={vertente ?? ""} tam={tam} cor="currentColor" />;
  }
  if (/fuma[cç]a/i.test(item?.nome ?? "")) return <CloudFog size={tam} strokeWidth={traco} aria-hidden="true" />;
  if (/injetor|vertina/i.test(`${item?.nome} ${item?.categoria}`)) return <Syringe size={tam} strokeWidth={traco} aria-hidden="true" />;
  return <ItemCategoryIcon category={item?.categoria ?? ""} width={tam} height={tam} strokeWidth={traco} />;
}
