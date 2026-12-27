# Animações de ataque: o que levar ao VTT

27/12/2026

## Estado

O estudo de animação de ataque está no canvas [Combate na mesa](https://claude.ai/artifact/8HPP2V9koMKnVRwhNay1KP), em vinte pranchetas (`ATA` a `ATT`). Cobre o ataque básico, as defesas, todas as armas do Arsenal 1.5 e o sucesso crítico. Nada foi levado ao VTT.

A regra para levar: a prancheta aprovada manda. Onde o VTT não consegue fazer igual, constrói-se a capacidade no VTT; o desenho não é simplificado.

As pranchetas foram conferidas renderizadas fora do canvas, paradas e em alguns instantes. Não foram vistas rodando dentro do canvas. O código do VTT foi lido por busca, não executado; onde este documento diz que o VTT não tem algo, é porque a busca não achou.

Cada prancheta abre em `https://claude.ai/artifact/8HPP2V9koMKnVRwhNay1KP#artboard-<nome>`. O código de cada cena está dentro da própria prancheta (`project/<nome>.dc.html`), num motor Canvas 2D em que cada cena é função pura do tempo.

## Decisões da autora

- **Linguagem:** as três juntas. O ataque mostra o Traço (o projétil ou o golpe no ar), o Corpo (quem ataca recua, quem apanha leva o tranco) e a Marca (a etiqueta com o resultado). A referência é a `ATD-Juntos`; `ATA`, `ATB` e `ATC` mostram cada linguagem sozinha e ficam como estudo.
- **Quem escapa gastando a Reação mostra a esquiva:** o token sai da frente e volta.
- **Quem se defende sem Reação mostra o tiro passando ao lado:** o alvo só se encolhe.
- **Punho Projetado:** vale a opção B da `ATI-Knockout`. A `ATH-Familias` já usa essa.
- **Soco desarmado e soco-inglês:** só traço e baque, sem o quadrado.
- **Sucesso crítico:** escolhas na tabela abaixo. A `ATQ-Criticos` inteira foi recusada.
- **Fora do estudo:** ataques de Ameaças e a Disrupção do Disruptor.

Regra de leitura: o que a autora viu e não recusou está aceito.

## Pranchetas e cenas

Todas as pranchetas de `ATD` em diante usam as três linguagens juntas.

| Prancheta | Cenas |
| --- | --- |
| `ATD-Juntos` | Tiro que acerta · Tiro bloqueado · Golpe corpo a corpo · Rajada de 3 |
| `ATE-Defesas` | Tiro que erra · Esquivar · Aparar · Tiro na cobertura |
| `ATF-Armas` | Carabina de feixe · Pistola voltaica · Faca arremessada · Arco recurvo |
| `ATG-Frio` | Criojetor · Criojetor, Campo Congelado · Ressonador · Ressonador, Onda ampla · Canhão de plasma · Incinerador, Mar de Fogo |
| `ATH-Familias` | Flatline, Sintonia · Revenant, Retorno Vetorial · Knockout, Punho Projetado · Striker, Sobretensão · Sidewinder, Trajetória Serpentina · Aftershock, Aceleração Terminal · Deadlock, Controle Deadlock · Blackbloom, Padrão Aberto (cone de 5 m) |
| `ATI-Knockout` | KO-7 Overreach: Punho Projetado (opção B), Varredura Extensível · KO-18 Jawbreaker: Uppercut Propulsado, Punho-Aríete · KO-40 Sledge: Martelo Duplo, Impacto Sísmico |
| `ATJ-Energia` | Ofuscador · Ofuscador, Clarão Difuso · Carabina de feixe, Feixe Concentrado · Disruptor · Metralhadora de arco, Varredura Voltaica · Pistola voltaica, Neurochoque |
| `ATK-Flechas` | Arpão · Elétrica · Explosiva · Fixação · Flamejante · Tóxica |
| `ATL-Cristalideo` | Víbora, Secreção Tóxica · Espectro, Munição Fantasma · Frenesi, Impulso de Abate · Brasa, Fio Flamejante · Brasa, Corte de Labareda · Voragem, Colheita · Fulminante, Condução Contínua · Vigília, Pulso Batedor · Sombra, Disparo Velado · Ruína, Ferida Persistente |
| `ATM-Explosivos` | Granadas: explosiva (2 m), criogênica (3 m), de ácido (3 m), de choque (3 m), de fumaça (5 m), de luz (2 m), irritante (2 m), PEM (3 m) · Carga explosiva remota (2 m) · Mina de proximidade (2 m) |
| `ATN-CorpoACorpo` | Desarmado e soco-inglês · Faca e rapieira, estocada · Facão e katana, corte · Lança e naginata, Alcance a 2 m · Marreta, taco e tonfa · Nunchaku · Motosserra · Machadinha arremessada |
| `ATO-Variacoes` | FL-1 Scizzors, Ressonância Cruzada · FL-3 Edgelord, Cadência Ressonante · FL-5 Guillotine, Colapso Harmônico · Revenant, chamadas de volta com a Reação · Blackbloom, Padrão Concentrado · RV-20 Grudge, Retorno Vetorial |
| `ATP-ArmasDeFogo` | Pistola de bolso · Revólver · Pistola pesada · Submetralhadora, Rajada (3) · Carabina · Escopeta curta · Espingarda · Fuzil de assalto · Fuzil de precisão · Metralhadora, Rajada (4) |
| `ATT-FamiliasDetalhes` | SW-22 Spiral, Rajada em Trajetória Serpentina · AS-127 Wrecker, atravessa a cobertura · BB-6 Rotten, Padrão Aberto em cone de 3 m · BB-30 Blight, Padrão Aberto em cone de 6 m |

Sem cena, de propósito: a Kamori (é armadura) e as munições de fogo (kits sem efeito próprio).

## Sucesso crítico

O sinal comum vale para todo sucesso crítico. O efeito da propriedade entra junto, e a cena termina no selo de condição que o VTT já põe em cima do token.

| O quê | Escolhida | Prancheta | O que mostra |
| --- | --- | --- | --- |
| Sinal comum | B | `ATR-CriticosOpcoes` | O quadro para cerca de 0,1 s no impacto, um corte fino de luz atravessa o ponto do golpe e o tranco do alvo é maior |
| Sangramento | E | `ATS-SangueEFogo` | Um corte fica aberto no token e o sangue escorre dele em fios |
| Atordoamento | B | `ATR-CriticosOpcoes` | O token vira dois, que balançam e voltam a ser um |
| Contusão | B | `ATR-CriticosOpcoes` | O corpo amassa no sentido do golpe e a pancada sai pelo outro lado |
| Ofuscamento | B | `ATR-CriticosOpcoes` | Um risco de luz fica atravessado sobre o token |
| Queimadura | E | `ATS-SangueEFogo` | O alvo em chamas: o fogo sobe por trás do token e lambe a borda de baixo |
| Empurrão | B | `ATR-CriticosOpcoes` | O corpo deixa ecos pelo caminho dos 2 m |
| Precisão | B | `ATR-CriticosOpcoes` | O tiro passa pelo centro e segue como agulha |
| Desarme | B | `ATR-CriticosOpcoes` | O marcador redondo com a arma dentro salta, quica e fica no chão |

Na `ATR-CriticosOpcoes` a linha de cima é a opção B e a de baixo é a C, que foi recusada. Na `ATS-SangueEFogo` a linha de baixo é a opção E.

## O que as cenas tomam do VTT

- **Etiqueta do resultado:** usa as palavras da faixa da troca (`src/features/vtt/combate/troca.ts`).
- **Selo de condição:** o círculo de 20 px da fileira `.efs` (`MagiasNoMapa.tsx` e `combate.css`), com os ícones de `combate/icones.tsx`.
- **Cone:** abertura fixa de 45° (`ABERTURA_CONE_GRAUS` em `src/features/vtt/dominio/areaEfeito.ts`).
- **Escala:** 1 m por hexágono.

## Escolhas do desenho que o VTT ainda não tem

- **"Caído":** etiqueta com o ícone ArrowDownToLine e o token escurecido.
- **Marcador de item no chão:** a ficha redonda com a arma dentro, usada no Desarme. O ícone é a espada do Lucide para qualquer arma.
- **Cobertura da Wrecker:** um bloco genérico partido ao meio; a distância desenhada é 10 m, não os 30 m da regra.

## O que o VTT precisa ganhar

O ajuste é sempre no VTT. Se uma cena não sai igual, falta uma capacidade na mesa; a cena não muda. Os números desta lista aparecem na tabela "Cuidados por prancheta".

A ordem recomendada é 1 a 5 primeiro: com eles entram a `ATD`, a `ATE`, a `ATN`, a `ATP` e o sinal do crítico, que só dependem do que a troca já grava. Depois 6 e 7, que são o crítico completo. Por último 8 a 12, que pedem regra nova no combate.

1. **Camada de animação de ataque.** Uma tela no mapa que reage aos passos da troca (`attack_declared`, `attack_defended`, `attack_resolved`, `attack_damage_applied`) para todos na mesa. É a mesma base pedida pelo estudo de magia (`mapa/clima/useTelaNoMapa.ts`), com duas telas: uma por baixo do token (poça, fogo de trás, brilho no chão) e uma por cima (traço, corte de luz, etiqueta). Ao abrir a tela, ataques antigos não tocam; `attack_cancelled` e `attack_damage_undone` interrompem ou desfazem o que ficou na tela.
2. **O token se mexe sem sair do lugar.** Recuo de quem atira, tranco de quem apanha, esquiva que sai e volta, encolher, amassar, tremer, duplicar, avançar no golpe corpo a corpo. O token é SVG e o `transform` do grupo raiz é reescrito a cada quadro no movimento, então isso vai num grupo interno. A posição gravada do token não muda em nenhum desses casos.
3. **Momento certo de cada parte.** A cena é uma sequência só (disparo, voo, impacto, etiqueta), mas a troca chega em passos separados por decisões de gente. O VTT precisa definir o que toca em cada passo: o disparo sai na declaração ou só quando a defesa está decidida. A prancheta mostra tudo corrido; se o disparo sair antes, o projétil precisa de um estado de espera que as cenas não têm.
4. **Lado e ponto do impacto.** A cena precisa da direção do ataque no mapa (de quem ataca para o alvo) para pôr o traço, o corte de luz, o lado do tranco e o lado por onde o tiro passa quando erra. Esse lado tem que desviar da barra de vida, da etiqueta e do selo do alvo.
5. **Etiqueta do resultado junto do token.** "Atingido", "Bloqueado", "Esquivou" e as demais aparecem no momento do efeito e somem. É a mesma capacidade 9 do estudo de magia. As palavras vêm da faixa da troca. Duas etiquetas no mesmo alvo entram em sequência, nunca empilhadas.
6. **Quadro parado no crítico.** O sinal escolhido congela a cena inteira por cerca de 0,1 s e solta. A camada precisa de um relógio próprio que pare e retome, sem parar o resto da mesa (câmera, outros tokens, clima).
7. **Propriedades de crítico da arma.** A busca não achou no combate a aplicação de Sangramento, Atordoamento, Contusão, Ofuscamento, Queimadura, Empurrão, Precisão e Desarme no sucesso crítico. Cada animação precisa do fato gravado: a condição causada (com o teste de Vigor CD 10 do Atordoamento e do Desarme já resolvido), o destino do Empurrão de 2 m (a conta de `destinoDoEmpurrao` e de `pararNaParede` em `combate/mira.ts` já existe para as magias), o dado a mais da Precisão e o item solto no Desarme.
8. **Ataque em área com arma.** Granadas, minas, carga remota, cones (Ressonador em onda ampla, Incinerador, Padrão Aberto da Blackbloom, Ofuscador em clarão) e linhas não existem como ataque de arma; a mira de área só existe para magia (`combate/mira.ts`, `combate/espalhar.ts`). A animação precisa do ponto ou do rumo escolhido, da área já cortada pelas paredes e da lista de quem foi pego, cada um com o próprio resultado.
9. **Habilidades de família e de arma.** Só o Controle Deadlock e a repartição da Rajada aparecem na regra (`lib/character/rajada.ts`). As demais não foram achadas: Sintonia e Ressonâncias (Flatline), Retorno Vetorial e a chamada de volta com a Reação (Revenant), as seis manobras Knockout, Sobretensão (Striker), Trajetória Serpentina (Sidewinder), Aceleração Terminal (Aftershock), Padrão Adaptativo (Blackbloom), e os efeitos das armas de energia, flechas especiais e cristalídeo. Cada cena precisa saber que a habilidade foi usada e com que escolha.
10. **Segundo alvo e trajeto do projétil.** Trajetória Serpentina, Varredura Voltaica, Condução Contínua e a Rajada repartida ligam um alvo ao outro. A troca já agrupa os alvos de uma Rajada por `grupoId`; falta gravar a ordem dos saltos e o trajeto, para a curva desenhada contornar a cobertura que a regra manda ignorar.
11. **Coisas que ficam no mapa.** Arma solta no chão (o cartão já lista as armas que caíram; falta o marcador no mapa, onde ela caiu), arma arremessada que fica longe e volta (Revenant, machadinha, faca), mina armada, carga remota, área de fogo, gelo, fumaça e ácido que dura. Fumaça e névoa já têm código nas Áreas do Ambiente; o resto não foi achado.
12. **Cobertura que quebra.** A troca grava quando o tiro pega na cobertura (`naCobertura`) e a cobertura tem PD. A cena da Wrecker parte o objeto ao meio: o VTT precisa de um estado visual de objeto destruído no mapa.

## Cuidados por prancheta

"Já grava" quer dizer que a troca de hoje tem o dado; a animação ainda depende das capacidades 1 a 5.

| Prancheta | O que a cena precisa saber | Cuidado para sair 1 para 1 | Precisa de |
| --- | --- | --- | --- |
| `ATD-Juntos` | Acertou, bloqueou, corpo a corpo ou à distância, quantos disparos da Rajada. Já grava. | Na Rajada os disparos saem um atrás do outro e o alvo leva um tranco por disparo; a etiqueta é uma só. No bloqueio o impacto para no escudo, do lado de quem bloqueia (`bloqueadoPor` pode ser outra pessoa). | 1 a 5 |
| `ATE-Defesas` | Tipo de defesa, se gastou a Reação, se pegou na cobertura. Já grava (`defesaTipo`, `usouReacao`, `naCobertura`). | Esquiva só com Reação gasta; sem Reação o tiro passa ao lado e o alvo se encolhe. Na cobertura o traço para no objeto, não no alvo: precisa da posição do objeto. O Aparar mostra as duas armas se cruzando, então precisa saber a arma de quem apara. | 1 a 5 |
| `ATF-Armas`, `ATP-ArmasDeFogo`, `ATN-CorpoACorpo` | Qual arma. Já grava o item. | Cada arma tem traço, cadência, recuo e cápsula próprios; o VTT precisa de uma tabela que ligue cada item do Arsenal 1.5 à sua cena, e de uma cena padrão por categoria para o que não estiver na tabela. Lança e naginata golpeiam a 2 m. Arma arremessada sai da mão: ver 11. | 1 a 5, 11 |
| `ATG-Frio`, `ATJ-Energia` | Modo de disparo escolhido (cone, campo, feixe concentrado, clarão), quem foi pego, condição causada. | Cone sempre de 45°, cortado pelas paredes. Campo Congelado e Mar de Fogo deixam área no chão que dura. A cena do Disruptor mostra só o disparo comum; a Disrupção ficou fora do estudo. | 8, 9, 11 |
| `ATH-Familias`, `ATO-Variacoes`, `ATT-FamiliasDetalhes` | Que a habilidade da família foi usada e com que escolha. | Sintonia e Ressonâncias dependem de golpes anteriores: precisa do contador gravado. Retorno Vetorial traz a arma de volta pelo mesmo caminho. Aceleração Terminal só acende quando a distância passa do limite da arma. Padrão Aberto usa cone de 3, 5 ou 6 m conforme a arma; no Concentrado é um tiro comum. | 9, 10, 11, 12 |
| `ATI-Knockout` | Qual das seis manobras. | O braço estende até o alcance da manobra em metros do mapa. Varredura e Impacto Sísmico pegam área. Uppercut, Aríete e Martelo Duplo deslocam o alvo: o destino tem que vir gravado e parar na parede. | 8, 9 |
| `ATK-Flechas` | Qual flecha e o efeito que ela causou. | Arpão e fixação deixam o alvo preso por um fio que continua no mapa enquanto o efeito durar. Explosiva pega área. Elétrica, flamejante e tóxica causam condição. | 8, 9, 11 |
| `ATL-Cristalideo` | Qual arma e qual efeito ativou. | Munição Fantasma e Disparo Velado escondem o traço para quem não deve ver: a camada precisa respeitar o que cada jogador enxerga. Condução Contínua liga alvos. Ferida Persistente e Secreção Tóxica deixam condição. | 9, 10 |
| `ATM-Explosivos` | Ponto onde caiu, raio, quem foi pego. | A granada voa em arco até o ponto e a área aparece do tamanho da regra (2, 3 ou 5 m), cortada pelas paredes. Mina e carga remota ficam armadas no mapa até disparar e podem estar ocultas para um lado. Fumaça usa a Área que o Ambiente já tem. | 8, 11 |
| `ATR-CriticosOpcoes`, `ATS-SangueEFogo` | Que foi sucesso crítico (a faixa já diz), qual propriedade valeu e o que ela causou. | O quadro para e o corte de luz valem para todo crítico. O efeito do corpo (corte, chamas, visão dupla, amassar) dura alguns segundos e termina no selo; o selo é o que fica. Empurrão move o token de verdade, 2 m, e os ecos seguem esse caminho. No Desarme o marcador fica no mapa onde caiu. | 6, 7, 11 |

## Cuidados gerais

- **Todos veem.** A animação toca para todos na mesa, não só para quem atacou.
- **O que cada um enxerga.** Com visão ligada, a camada precisa decidir o que aparece quando o jogador não vê quem ataca, não vê o alvo ou está no escuro.
- **Desfazer.** Dano desfeito, ataque cancelado e defesa corrigida pelo narrador mudam o desfecho depois que a cena tocou. O que ficou no mapa (poça, selo, marcador, token empurrado) tem que voltar junto.
- **Prazo das condições.** As condições não acabam sozinhas no VTT. O selo que a cena deixa segue essa regra: só sai quando alguém tira.
- **Rajada em vários alvos.** É um teste só com várias trocas; os disparos de todos os alvos saem na mesma rajada, não uma cena por alvo.
- **Escala.** As cenas contam em metros, a 64 px por metro (algumas a menos, para caber). Ao portar, converter para as unidades do mapa e manter o tamanho relativo ao token.
- **Camadas.** Poça, brilho e fogo de trás ficam abaixo do token; traço, corte de luz e chamas da frente ficam acima; etiqueta e selo ficam acima de tudo e nunca são cobertos.
- **Barra de vida e etiqueta.** Nenhum efeito atravessa a barra de vida, a etiqueta ou o selo. No cone de 3 m, a etiqueta de um alvo encosta na barra de PV do outro quando os dois ficam a menos de 2 m.
- **Reduzir movimento.** Canvas novo não herda a regra do CSS: com `prefers-reduced-motion`, cada cena mostra um quadro parado com o resultado.
- **Ataques seguidos.** Dois ataques no mesmo alvo em sequência não podem somar tranco nem empilhar etiqueta; o segundo espera ou substitui.
