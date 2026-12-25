"use client";

/** Os desenhos do combate: silhueta da arma, símbolo da magia ou do item. */

import {
  Activity, Anchor, ArrowBigDownDash, AudioLines, AudioWaveform, BatteryCharging, BicepsFlexed, Blend, Brain, BrickWall, ChevronsRight, CircleDot, CloudFog,
  Dna, Drama, Droplets, Ear, FastForward, Feather, FileSearch, FlameKindling, Focus, Gauge, Hammer, HandFist, IdCard, Layers, LocateFixed, Magnet, MapPin,
  OctagonPause, Orbit, Pointer, Puzzle, Radar, Radio, RadioTower, RedoDot, Rocket, Scale, Shapes, ShieldEllipsis, Shrink, SlidersVertical, Sprout, Stamp,
  Stethoscope, Syringe, Thermometer, ThermometerSun, TriangleAlert, TriangleDashed, VenetianMask, Weight, Zap, type LucideIcon,
} from "lucide-react";
import { IconeVertente } from "@/components/icons/IconeVertente";
import { ItemCategoryIcon } from "@/components/icons/itemIcons";
import type { Opcao } from "./arsenal";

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

export function IconeDaOpcao({ o, tam, tamArma = tam, traco }: { o: Opcao; tam: number; tamArma?: number; traco: number }) {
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
