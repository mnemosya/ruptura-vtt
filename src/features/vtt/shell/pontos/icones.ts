/**
 * Ícones que um Ponto de Interesse pode ter. Cada um leva as palavras pelas
 * quais o narrador o procuraria: o que a coisa é, para que serve e onde
 * aparece numa cena, e não só o nome do desenho.
 */

import {
  Archive, Armchair, Backpack, Banknote, Barrel, Battery, Bed, Biohazard, Bomb, Bone, Book, Box, Briefcase, Bug, Cable, Camera, Car, Cctv, Cigarette,
  CircleQuestionMark, Cog, Coins, Container, Cpu, CreditCard, Cross, Crosshair, Cylinder, Database, Disc, DoorClosed, DoorOpen, Droplet, Droplets, Eye, Fan,
  FileText, Files, Fingerprint, Flame, FlaskConical, Folder, Footprints, Gem, Ghost, Glasses, Hammer, HardDrive, IdCard, Image, KeyRound, Laptop, Leaf,
  Lightbulb, Lock, Mail, MapPin, Microscope, Monitor, Newspaper, NotebookPen, Package, Paperclip, Phone, Pickaxe, Pill, Plug, Power, QrCode, Radiation,
  Radio, Scan, ScanLine, Search, Server, Shield, Shirt, Shovel, Skull, Smartphone, Sparkles, Speaker, Stamp, Sword, Syringe, Tablet, Target, Terminal,
  TestTube, Trash2, Trees, TriangleAlert, Truck, Usb, Utensils, Vault, Wallet, Watch, Wifi, Wine, Wrench, Zap, type LucideIcon,
} from "lucide-react";

export interface IconeDoPonto { id: string; Icone: LucideIcon; termos: string }
const i = (id: string, Icone: LucideIcon, termos: string): IconeDoPonto => ({ id, Icone, termos });

export const ICONE_PADRAO = "MapPin";

export const ICONES_DO_PONTO: readonly IconeDoPonto[] = [
  // genérico
  i("MapPin", MapPin, "ponto pino lugar local marcador interesse padrao"),
  i("Search", Search, "lupa investigar procurar busca pista vestigio examinar detalhe"),
  i("Eye", Eye, "olho ver observar vigia testemunha percepcao visao"),
  i("CircleQuestionMark", CircleQuestionMark, "interrogacao duvida misterio desconhecido estranho pergunta"),
  i("Sparkles", Sparkles, "brilho magia arcano mana runico encantado residuo energia magica"),
  i("Target", Target, "alvo objetivo mira marca centro"),
  i("TriangleAlert", TriangleAlert, "alerta perigo aviso cuidado risco armadilha atencao"),
  // papel e registro
  i("FileText", FileText, "documento papel arquivo relatorio registro carta texto contrato laudo ficha prontuario"),
  i("Files", Files, "documentos papeis pilha copias dossie arquivos registros"),
  i("Folder", Folder, "pasta dossie arquivo processo caso fichario"),
  i("Book", Book, "livro diario tomo manual grimorio caderno biblioteca estante"),
  i("NotebookPen", NotebookPen, "caderno anotacao diario agenda bloco notas rascunho"),
  i("Newspaper", Newspaper, "jornal noticia manchete recorte reportagem imprensa"),
  i("Mail", Mail, "carta envelope correio mensagem correspondencia bilhete email"),
  i("Image", Image, "foto fotografia imagem retrato quadro pintura"),
  i("Stamp", Stamp, "carimbo selo oficial autenticacao burocracia cartorio"),
  i("Paperclip", Paperclip, "clipe anexo bilhete preso recado"),
  i("IdCard", IdCard, "cracha identidade credencial documento rg carteira funcionario acesso"),
  // recipiente e guarda
  i("Package", Package, "pacote caixa encomenda carga entrega embrulho volume"),
  i("Box", Box, "caixa caixote engradado carga deposito"),
  i("Archive", Archive, "arquivo gaveta gaveteiro caixa guardado armario fichario preservar"),
  i("Container", Container, "conteiner container carga porto doca navio deposito"),
  i("Barrel", Barrel, "barril tambor tonel galao combustivel quimico recipiente"),
  i("Cylinder", Cylinder, "cilindro tanque tambor recipiente botijao gas tubo reservatorio"),
  i("Briefcase", Briefcase, "maleta pasta mala executivo valise bagagem"),
  i("Backpack", Backpack, "mochila bolsa bagagem equipamento kit pertences"),
  i("Vault", Vault, "cofre caixa forte tesouro banco trancado seguranca"),
  i("Trash2", Trash2, "lixo lixeira descarte entulho resto sucata"),
  // tranca e acesso
  i("Lock", Lock, "cadeado tranca trancado fechadura bloqueado protegido seguranca"),
  i("KeyRound", KeyRound, "chave senha credencial acesso abrir codigo"),
  i("DoorClosed", DoorClosed, "porta entrada saida passagem fechada armario escotilha"),
  i("DoorOpen", DoorOpen, "porta aberta entrada saida passagem arrombada"),
  i("Fingerprint", Fingerprint, "digital impressao biometria identidade pista marca dedo"),
  i("Scan", Scan, "escaner leitor biometria sensor verificacao varredura"),
  i("ScanLine", ScanLine, "escaner leitor codigo barras sensor varredura laser"),
  i("QrCode", QrCode, "codigo qr etiqueta leitura rastreio marca"),
  // tecnologia e Trama
  i("Monitor", Monitor, "tela monitor computador terminal painel console estacao trama malha internet rede"),
  i("Laptop", Laptop, "notebook computador portatil laptop trama malha internet rede"),
  i("Tablet", Tablet, "tablet prancheta papel runico tela portatil trama malha internet rede"),
  i("Smartphone", Smartphone, "celular telefone aparelho comunicador movel trama malha internet rede"),
  i("Server", Server, "servidor rack central dados trama sistema mainframe datacenter malha internet rede"),
  i("HardDrive", HardDrive, "disco hd armazenamento dados memoria drive backup trama malha internet rede"),
  i("Database", Database, "banco dados registros arquivo digital armazenamento trama malha internet rede"),
  i("Cpu", Cpu, "chip processador circuito placa nucleo implante componente trama malha internet rede"),
  i("Terminal", Terminal, "terminal console computador acesso trama hackear invadir sistema comando ponto de acesso malha internet rede"),
  i("Cable", Cable, "cabo fio conexao conectar trama plugue ligacao rede malha internet"),
  i("Usb", Usb, "pendrive usb porta conexao dados dispositivo trama malha internet rede"),
  i("Disc", Disc, "disco gravacao midia cd dados musica registro"),
  i("Wifi", Wifi, "sinal rede sem fio antena transmissao conexao trama malha internet"),
  i("Radio", Radio, "radio transmissor antena comunicacao sinal frequencia escuta trama malha internet rede"),
  i("Phone", Phone, "telefone ligacao chamada fone interfone orelhao"),
  i("Speaker", Speaker, "alto falante som caixa audio alarme sirene"),
  // vigilância
  i("Camera", Camera, "camera foto fotografia registro filmagem"),
  i("Cctv", Cctv, "camera seguranca vigilancia monitoramento circuito gravacao trama malha internet rede"),
  // energia e máquina
  i("Zap", Zap, "raio energia eletricidade eletrico choque gerador curto forca"),
  i("Power", Power, "liga desliga botao interruptor energia chave geral"),
  i("Plug", Plug, "tomada plugue energia eletrica conexao"),
  i("Battery", Battery, "bateria pilha carga celula energia"),
  i("Lightbulb", Lightbulb, "lampada luz ideia iluminacao poste abajur"),
  i("Fan", Fan, "ventilador exaustor duto ventilacao turbina helice ar"),
  i("Cog", Cog, "engrenagem maquina mecanismo motor painel controle maquinario"),
  i("Wrench", Wrench, "chave ferramenta conserto reparo oficina manutencao mecanica"),
  i("Hammer", Hammer, "martelo ferramenta arrombar quebrar obra forcar"),
  // corpo e vestígio
  i("Skull", Skull, "caveira cranio corpo cadaver morto morte restos vitima"),
  i("Bone", Bone, "osso ossada restos esqueleto corpo"),
  i("Footprints", Footprints, "pegadas rastro trilha passos marcas pista seguir"),
  i("Droplet", Droplet, "gota sangue liquido mancha vazamento agua oleo"),
  i("Droplets", Droplets, "gotas respingo sangue poca vazamento liquido"),
  i("Cross", Cross, "cruz medico enfermaria hospital socorro tumulo altar"),
  // laboratório e química
  i("FlaskConical", FlaskConical, "frasco laboratorio quimica reagente pocao amostra experimento"),
  i("TestTube", TestTube, "tubo ensaio amostra laboratorio exame analise"),
  i("Microscope", Microscope, "microscopio laboratorio analise pesquisa ciencia exame"),
  i("Syringe", Syringe, "seringa injecao droga soro medicamento agulha"),
  i("Pill", Pill, "pilula remedio droga comprimido medicamento capsula"),
  i("Biohazard", Biohazard, "risco biologico contaminacao toxico virus infeccao praga esporos"),
  i("Radiation", Radiation, "radiacao radioativo nuclear contaminacao perigo reator"),
  // violência e perigo
  i("Crosshair", Crosshair, "mira tiro bala disparo capsula projetil atirador alvo"),
  i("Bomb", Bomb, "bomba explosivo mina detonador armadilha granada"),
  i("Flame", Flame, "fogo chama incendio queimado fogueira brasa cinzas"),
  i("Sword", Sword, "espada lamina arma faca corte luta"),
  i("Shield", Shield, "escudo protecao defesa guarda seguranca barreira"),
  // valor
  i("Gem", Gem, "joia gema cristal cobalto pedra diamante tesouro valioso"),
  i("Coins", Coins, "moedas dinheiro pagamento tesouro credito"),
  i("Banknote", Banknote, "dinheiro nota cedula pagamento suborno grana"),
  i("Wallet", Wallet, "carteira dinheiro pertences bolso documentos"),
  i("CreditCard", CreditCard, "cartao credito pagamento acesso chave magnetico"),
  // objeto pessoal
  i("Shirt", Shirt, "roupa camisa uniforme tecido vestimenta casaco pertences"),
  i("Glasses", Glasses, "oculos lente pertence disfarce"),
  i("Watch", Watch, "relogio pulso hora tempo pertence"),
  i("Cigarette", Cigarette, "cigarro bituca fumo cinzeiro vestigio"),
  i("Wine", Wine, "taca vinho bebida copo bar veneno"),
  i("Utensils", Utensils, "talheres comida refeicao cozinha prato mesa restaurante"),
  // mobília e veículo
  i("Bed", Bed, "cama quarto dormitorio leito maca beliche"),
  i("Armchair", Armchair, "poltrona sofa cadeira sala movel assento"),
  i("Car", Car, "carro veiculo automovel garagem estacionamento"),
  i("Truck", Truck, "caminhao veiculo carga transporte furgao van"),
  // natureza e estranho
  i("Leaf", Leaf, "folha planta erva vegetacao natureza jardim"),
  i("Trees", Trees, "arvores floresta mata bosque parque"),
  i("Bug", Bug, "inseto bicho praga escuta grampo erro cristalideo"),
  i("Ghost", Ghost, "fantasma assombracao espirito aparicao sobrenatural estranho"),
  // escavar
  i("Pickaxe", Pickaxe, "picareta mina escavacao mineracao tunel pedra"),
  i("Shovel", Shovel, "pa cova escavar enterrado buraco terra"),
];

const POR_ID = new Map(ICONES_DO_PONTO.map((x) => [x.id, x]));
export const iconeDoPonto = (id: string | null | undefined): LucideIcon => (id && POR_ID.get(id)?.Icone) || MapPin;
export const iconeDoPontoValido = (id: unknown): id is string => typeof id === "string" && POR_ID.has(id);

/** Os que vêm primeiro na grade. */
export const ICONES_SUGERIDOS: readonly IconeDoPonto[] = [
  "MapPin", "Search", "FileText", "Folder", "Book", "Package", "Archive", "Briefcase", "Vault", "Lock", "KeyRound", "DoorClosed", "Monitor", "Server",
  "Terminal", "Cable", "Cctv", "Zap", "Cog", "Skull", "Footprints", "Droplet", "FlaskConical", "Biohazard", "Crosshair", "Flame", "Gem", "Car",
].map((id) => POR_ID.get(id)!);

/** Sem busca: todos, com os sugeridos na frente. */
const TODOS: readonly IconeDoPonto[] = [...ICONES_SUGERIDOS, ...ICONES_DO_PONTO.filter((x) => !ICONES_SUGERIDOS.includes(x))];

const limpo = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * Cada palavra digitada precisa começar alguma palavra do ícone (nome em
 * inglês ou termos). Quem casa em mais palavras inteiras vem primeiro.
 */
export function buscarIcones(texto: string): readonly IconeDoPonto[] {
  const pedidas = limpo(texto).split(/\s+/).filter(Boolean);
  if (!pedidas.length) return TODOS;
  return ICONES_DO_PONTO.map((x, ordem) => {
    const palavras = `${limpo(x.id)} ${x.termos}`.split(" ");
    let pontos = 0;
    for (const p of pedidas) {
      if (palavras.includes(p)) pontos += 3;
      else if (palavras.some((w) => w.startsWith(p))) pontos += 2;
      else if (p.length >= 3 && palavras.some((w) => w.includes(p))) pontos += 1;
      else return null;
    }
    return { x, pontos, ordem };
  }).filter((r): r is NonNullable<typeof r> => r !== null).sort((a, b) => b.pontos - a.pontos || a.ordem - b.ordem).map((r) => r.x);
}
