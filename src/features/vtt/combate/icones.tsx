"use client";

/** Os desenhos do combate: silhueta da arma, símbolo da magia ou do item. */

import {
  Activity, Anchor, ArrowDownToLine, ArrowUpFromDot, Ban, Crosshair, Dices, FoldHorizontal, MoveRight, Shuffle, Spline, Unlink, Bone, CircleHelp, Droplet, EarOff, EyeOff, Flame, FlaskConical, HandGrab, Lock, Moon, Snail, Sparkle, SunDim, Waves, ArrowBigDownDash, AudioLines, AudioWaveform, BatteryCharging, BicepsFlexed, Blend, Brain, BrickWall, ChevronsRight, CircleDot, CloudFog,
  Dna, Drama, Droplets, Ear, FastForward, Feather, FileSearch, FlameKindling, Focus, Gauge, Hammer, HandFist, IdCard, Layers, LocateFixed, Magnet, MapPin,
  OctagonPause, Orbit, Pointer, Puzzle, Radar, Radio, RadioTower, RedoDot, Rocket, Scale, Shapes, ShieldEllipsis, Shrink, SlidersVertical, Sprout, Stamp,
  Stethoscope, Syringe, Thermometer, ThermometerSun, TriangleAlert, TriangleDashed, VenetianMask, Weight, Zap, type LucideIcon,
} from "lucide-react";
import { IconeVertente } from "@/components/icons/IconeVertente";
import { ItemCategoryIcon } from "@/components/icons/itemIcons";
import type { Opcao } from "./arsenal";
import type { AcaoDaProva } from "./prova";

const MAGIA: Record<string, LucideIcon> = {
  agucar_sentidos: Ear, anamnese: Stethoscope, carga_muscular: BicepsFlexed, colonia_sentinela: Sprout, enxerto: Dna, febre: Thermometer, sobressalto: Activity,
  arranque: ChevronsRight, contravetor: Feather, esferas_de_impacto: CircleDot, estase: OctagonPause, mao_invisivel: Pointer, propulsao: Rocket, prumo: LocateFixed,
  telecinese: Orbit, enterrada: ArrowBigDownDash, pelicula: ShieldEllipsis, embalo: FastForward, defletir: RedoDot, estilhacar: TriangleDashed,
  ancorar: Anchor, fantasma_sensorial: Drama, impressao: IdCard, leitura_superficial: Brain, mascara_mental: VenetianMask, modular_emocao: Gauge,
  ruido_mental: AudioWaveform, tunel_atencional: Focus,
  carga: BatteryCharging, condensacao: Droplets, equalizacao: Scale, evocacao: FlameKindling, laco_magnetico: Magnet, modulacao: SlidersVertical,
  revestimento: Layers, termografia: ThermometerSun,
  acoplar: Puzzle, alterar_propriedades: Blend, armadilha: TriangleAlert, barreira: BrickWall, consertar: Hammer, imprimir: Stamp, lastro: Weight,
  miniatura: Shrink, modelar: Shapes,
  falso_positivo: Radio, gatilho: Zap, indice: FileSearch, marca: MapPin, ruido: AudioLines, sintonizar: RadioTower, sonda: Radar,
};

const CONDICAO: Record<string, LucideIcon> = {
  agarrado: HandGrab, atordoado: Sparkle, caido: ArrowDownToLine, cego: EyeOff, contundido: Bone, envenenado: FlaskConical, imobilizado: Lock, inconsciente: Moon, insaturado: Droplets, lento: Snail,
  ofuscado: SunDim, queimando: Flame, sangrando: Droplet, saturado: Orbit, sufocando: Waves, surdo: EarOff,
};
export function IconeDaCondicao({ slug, tam, traco = 2 }: { slug: string; tam: number; traco?: number }) {
  const Icone = CONDICAO[slug] ?? CircleHelp;
  return <Icone size={tam} strokeWidth={traco} aria-hidden="true" />;
}

/** O ícone de uma magia pelo slug. */
export function IconeDaMagia({ magia, tam, traco = 1.6 }: { magia: string; tam: number; traco?: number }) {
  const Icone = MAGIA[magia.replace(/^[a-z]+_/, "")] ?? MAGIA[magia];
  return Icone ? <Icone size={tam} strokeWidth={traco} aria-hidden="true" /> : <IconeVertente vertente={magia.split("_")[0]} tam={tam} cor="currentColor" />;
}
const ACAO: Record<AcaoDaProva, LucideIcon> = {
  agarrar: HandGrab, derrubar: ArrowDownToLine, desarmar: Ban, empurrar: MoveRight, escapar: Unlink, esconder: EyeOff, estrangular: FoldHorizontal, fintar: Shuffle, mirar: Crosshair, pericia: Dices, manobrar: Spline, saltar: ArrowUpFromDot,
};
export function IconeDaAcao({ acao, tam, traco = 1.6 }: { acao: AcaoDaProva; tam: number; traco?: number }) {
  const Icone = ACAO[acao];
  return <Icone size={tam} strokeWidth={traco} aria-hidden="true" />;
}
export function IconeDaOpcao({ o, tam, tamArma = tam, traco }: { o: Pick<Opcao, "icone">; tam: number; tamArma?: number; traco: number }) {
  const { arma, desarmado, magia, vertente, item } = o.icone;
  if (desarmado) return <HandFist size={tam} strokeWidth={traco} aria-hidden="true" />;
  if (arma) return <ItemCategoryIcon category="arma" weaponName={arma} width={tamArma} height={tamArma} />;
  if (magia) {
    const Icone = MAGIA[magia.replace(/^[a-z]+_/, "")] ?? MAGIA[magia];
    return Icone ? <Icone size={tam} strokeWidth={traco} aria-hidden="true" /> : <IconeVertente vertente={vertente ?? ""} tam={tam} cor="currentColor" />;
  }
  if (/fuma[cç]a/i.test(item?.nome ?? "")) return <CloudFog size={tam} strokeWidth={traco} aria-hidden="true" />;
  if (/injetor|vertina/i.test(`${item?.nome} ${item?.categoria}`)) return <Syringe size={tam} strokeWidth={traco} aria-hidden="true" />;
  return <ItemCategoryIcon category={item?.categoria ?? ""} width={tam} height={tam} strokeWidth={traco} />;
}
