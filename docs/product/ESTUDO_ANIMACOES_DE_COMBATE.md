# Animações de combate: o que levar ao VTT

27/12/2026

Reúne o estudo das animações de ataque e o das animações de magia.

## Estado

O estudo está no canvas [Combate na mesa](https://claude.ai/artifact/8HPP2V9koMKnVRwhNay1KP). Nada foi levado ao VTT.

- **Ataque:** vinte pranchetas (`ATA` a `ATT`), com o ataque básico, as defesas, todas as armas do Arsenal 1.5 e o sucesso crítico.
- **Magia:** trinta e duas magias com animação escolhida, mais as Esferas de Impacto.

A regra para levar: a prancheta aprovada manda. Onde o VTT não consegue fazer igual, constrói-se a capacidade no VTT; o desenho não é simplificado.

As pranchetas de ataque foram conferidas renderizadas fora do canvas, paradas e em alguns instantes, e não foram vistas rodando dentro dele. As de magia foram conferidas em quadros parados. O código do VTT foi lido por busca, não executado; onde este documento diz que o VTT não tem algo, é porque a busca não achou.

Cada prancheta abre em `https://claude.ai/artifact/8HPP2V9koMKnVRwhNay1KP#artboard-<nome>`.

## O que o VTT precisa ganhar

Os números desta lista aparecem na coluna "Precisa de" das tabelas.

A base (1 a 3) vem primeiro e serve ao ataque e à magia. Depois dela, cada frente segue a sua ordem:

| Frente | Ordem | O que entra |
| --- | --- | --- |
| Ataque | 4 e 5 | `ATD`, `ATE`, `ATN` e `ATP`, que só dependem do que a troca já grava |
| Ataque | 6 e 7 | O sucesso crítico completo |
| Ataque | 8 a 12 | O resto das armas; pede regra nova no combate |
| Magia | 13 | A primeira leva, as Esferas e as magias de nível 1 e 2 que já têm regra |
| Magia | 14 e 18 | Pequenos |
| Magia | 15 a 17 | O resto das magias; mexe na regra do combate |

### Base, para ataque e magia

1. **Camada de animação.** Uma tela no mapa que reage ao que acontece no combate, para todos na mesa. Base pronta: `mapa/clima/useTelaNoMapa.ts`, que dá um canvas dentro do grupo da câmera. São duas telas: uma por baixo do token (poça, fogo de trás, brilho no chão) e uma por cima (traço, corte de luz, etiqueta).
   - **No ataque**, reage aos passos da troca: `attack_declared`, `attack_defended`, `attack_resolved`, `attack_damage_applied`. `attack_cancelled` e `attack_damage_undone` interrompem ou desfazem o que ficou na tela.
   - **Na magia**, reage à `Conjuracao` nova e ao `Efeito` ativo, e trata `cancelada` e `desfeita`. O Surto de Discrição (`discreta`) suprime a animação.
   - **A Rajada Elemental** é magia, mas é registrada pelo ataque (`attack_declared`, com `rajadaElemental.escolha`), não pela conjuração.
   - Ao abrir a tela, ataques e conjurações antigos não tocam.
2. **Efeitos no token, sem sair do lugar.** O token é SVG (`rv-token`), então filtro, máscara e cópia são possíveis. O `transform` do grupo raiz é reescrito a cada quadro no movimento, então recuo, tremor e escala vão num grupo interno. A posição gravada do token não muda em nenhum desses casos.
   - **No ataque:** recuo de quem atira, tranco de quem apanha, esquiva que sai e volta, encolher, amassar, tremer, duplicar, avançar no golpe corpo a corpo.
   - **Na magia:** cortar em fatias, duplicar, tirar a cor, tremer, deslocar o retrato na moldura, mudar a cor da borda e da seta.
3. **Etiqueta no momento do efeito.** O nome aparece junto do token quando o efeito cai e some depois de alguns segundos. No ataque, as palavras ("Atingido", "Bloqueado", "Esquivou" e as demais) vêm da faixa da troca. Duas etiquetas no mesmo alvo entram em sequência, nunca empilhadas.

### Só do ataque

4. **Momento certo de cada parte.** A cena é uma sequência só (disparo, voo, impacto, etiqueta), mas a troca chega em passos separados por decisões de gente. O VTT precisa definir o que toca em cada passo: o disparo sai na declaração ou só quando a defesa está decidida. A prancheta mostra tudo corrido; se o disparo sair antes, o projétil precisa de um estado de espera que as cenas não têm.
5. **Lado e ponto do impacto.** A cena precisa da direção do ataque no mapa (de quem ataca para o alvo) para pôr o traço, o corte de luz, o lado do tranco e o lado por onde o tiro passa quando erra. Esse lado tem que desviar da barra de vida, da etiqueta e do selo do alvo.
6. **Quadro parado no crítico.** O sinal escolhido congela a cena inteira por cerca de 0,1 s e solta. A camada precisa de um relógio próprio que pare e retome, sem parar o resto da mesa (câmera, outros tokens, clima).
7. **Propriedades de crítico da arma.** A busca não achou no combate a aplicação de Sangramento, Atordoamento, Contusão, Ofuscamento, Queimadura, Empurrão, Precisão e Desarme no sucesso crítico. Cada animação precisa do fato gravado: a condição causada (com o teste de Vigor CD 10 do Atordoamento e do Desarme já resolvido), o destino do Empurrão de 2 m (a conta de `destinoDoEmpurrao` e de `pararNaParede` em `combate/mira.ts` já existe para as magias), o dado a mais da Precisão e o item solto no Desarme.
8. **Ataque em área com arma.** Granadas, minas, carga remota, cones (Ressonador em onda ampla, Incinerador, Padrão Aberto da Blackbloom, Ofuscador em clarão) e linhas não existem como ataque de arma; a mira de área só existe para magia (`combate/mira.ts`, `combate/espalhar.ts`). A animação precisa do ponto ou do rumo escolhido, da área já cortada pelas paredes e da lista de quem foi pego, cada um com o próprio resultado.
9. **Habilidades de família e de arma.** Só o Controle Deadlock e a repartição da Rajada aparecem na regra (`lib/character/rajada.ts`). As demais não foram achadas: Sintonia e Ressonâncias (Flatline), Retorno Vetorial e a chamada de volta com a Reação (Revenant), as seis manobras Knockout, Sobretensão (Striker), Trajetória Serpentina (Sidewinder), Aceleração Terminal (Aftershock), Padrão Adaptativo (Blackbloom), e os efeitos das armas de energia, flechas especiais e cristalídeo. Cada cena precisa saber que a habilidade foi usada e com que escolha.
10. **Segundo alvo e trajeto do projétil.** Trajetória Serpentina, Varredura Voltaica, Condução Contínua e a Rajada repartida ligam um alvo ao outro. A troca já agrupa os alvos de uma Rajada por `grupoId`; falta gravar a ordem dos saltos e o trajeto, para a curva desenhada contornar a cobertura que a regra manda ignorar.
11. **Coisas que ficam no mapa.** Arma solta no chão (o cartão já lista as armas que caíram; falta o marcador no mapa, onde ela caiu), arma arremessada que fica longe e volta (Revenant, machadinha, faca), mina armada, carga remota, área de fogo, gelo, fumaça e ácido que dura. Fumaça e névoa já têm código nas Áreas do Ambiente; o resto não foi achado.
12. **Cobertura que quebra.** A troca grava quando o tiro pega na cobertura (`naCobertura`) e a cobertura tem PD. A cena da Wrecker parte o objeto ao meio: o VTT precisa de um estado visual de objeto destruído no mapa.

### Só da magia

13. **Distorção da imagem do mapa.** Hoje nenhuma camada lê o que já está pintado. Falta uma que copie mapa, grade e tokens e redesenhe dobrado ou quebrado. Serve às Esferas de Impacto, à Cúpula, à Bolha do Isolar, ao Chuvisco do Ruído e à beira do Blackout.
14. **Posição dos olhos no retrato.** Um ponto marcado por retrato, com padrão no terço de cima, para o olhar aceso cair no lugar.
15. **Regra das magias de nível 3 ou mais.** Treze das escolhidas não têm regra no combate: Grito Psíquico, Assombrar, Gaiola de Pesadelos, Marionete, Comando, Manada, Véu, Nublar, Blackout, Usurpação, Laplace, Redline e Canal (Canal saiu do plano: não existe no livro 1.5). Ler o texto de cada uma no Notion antes de escrever a regra.
16. **Reação ligada à ação em curso.** Sem etapa nova. Hesitação, Pacote, Usurpação e a Antecipação do Laplace são conjuradas enquanto a faixa do ataque ou do teste está aberta, e o VTT liga a magia à ação que está ali.
17. **Máquinas e aparelhos no mapa.** Um tipo de token de máquina (hoje `lado` é só pj, pn ou neutro). Câmeras e terminais visíveis para os jogadores: hoje só o cliente do narrador tem a lista, pela Trama.
18. **Consequências que hoje só viram texto.** O −2 da Hesitação, o +1 PA do Pacote, a ação extra do Último Ciclo, o bloqueio do Isolar, o −2 do Ruído.

## Ataque

### Decisões da autora

- **Linguagem:** as três juntas. O ataque mostra o Traço (o projétil ou o golpe no ar), o Corpo (quem ataca recua, quem apanha leva o tranco) e a Marca (a etiqueta com o resultado). A referência é a `ATD-Juntos`; `ATA`, `ATB` e `ATC` mostram cada linguagem sozinha e ficam como estudo.
- **Quem escapa gastando a Reação mostra a esquiva:** o token sai da frente e volta.
- **Quem se defende sem Reação mostra o tiro passando ao lado:** o alvo só se encolhe.
- **Punho Projetado:** vale a opção B da `ATI-Knockout`. A `ATH-Familias` já usa essa.
- **Soco desarmado e soco-inglês:** só traço e baque, sem o quadrado.
- **Sucesso crítico:** escolhas na tabela "Sucesso crítico". A `ATQ-Criticos` inteira foi recusada.
- **Fora do estudo:** ataques de Ameaças e a Disrupção do Disruptor.

Regra de leitura: o que a autora viu e não recusou está aceito.

### Pranchetas e cenas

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

### Sucesso crítico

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

### O que as cenas tomam do VTT

- **Etiqueta do resultado:** usa as palavras da faixa da troca (`combate/troca.ts`).
- **Selo de condição:** o círculo de 20 px da fileira `.efs` (`combate/MagiasNoMapa.tsx` e `combate/combate.css`), com os ícones de `combate/icones.tsx`.
- **Cone:** abertura fixa de 45° (`ABERTURA_CONE_GRAUS` em `dominio/areaEfeito.ts`).
- **Escala:** 1 m por hexágono.

### Escolhas do desenho que o VTT ainda não tem

- **"Caído":** etiqueta com o ícone ArrowDownToLine e o token escurecido.
- **Marcador de item no chão:** a ficha redonda com a arma dentro, usada no Desarme. O ícone é a espada do Lucide para qualquer arma.
- **Cobertura da Wrecker:** um bloco genérico partido ao meio; a distância desenhada é 10 m, não os 30 m da regra.

### Cuidados por prancheta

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

## Magia

### Primeira leva e Esferas de Impacto

As onze têm regra no combate do VTT (nível 1 e 2). Fora a Rajada Elemental, todas vêm do registro `Conjuracao`.

| Magia | Escolhida | Prancheta | Precisa de |
| --- | --- | --- | --- |
| Esferas de Impacto | Distorção, em órbita | `ESA-Distorcao` | 1, 13 |
| Rajada Elemental | A · Feixe | `MG1A-Rajada-Elemental` | 1 |
| Barreira Giratória | A · Poeira arrastada | `MG2A-Barreira-Giratoria` | 1 |
| Estilhaçar | A · Cacos | `MG3A-Estilhacar` | 1 |
| Esporos | E · Pó fino | `MG4E-Esporos` | 1 |
| Estase | A · Suspenso | `MG5A-Estase` | 1, 2 |
| Troca | A · Borrão | `MG6A-Troca` | 1, 2 |
| Enterrada | C · Garra com rachadura | `MG7C-Enterrada` | 1, 2 |
| Barreira | A · Planta | `MG8A-Barreira` | 1 |
| Crioforma | C · Glacial | `MG9C-Crioforma` | 1 |
| Campo de Saturação | D · Cúpula | `MG10D-Campo-de-Saturacao` | 1, 13 |

### Sináptica

A Sináptica mexe na imagem: mapa e retrato falham como sinal ruim, em turquesa e azul-céu.

| Linha | Escolhida | Prancheta | Regra no combate hoje | Precisa de |
| --- | --- | --- | --- | --- |
| Ruído | A · Chuvisco | `MS1A-Ruido` | sim, sem aplicar o −2 | 1, 2, 13, 17, 18 |
| Blackout | C · Bolha e estática | `MS2C-Blackout` | não | 1, 13, 15, 17 |
| Isolar | C · Bolha | `MS3C-Isolar` | sim, sem aplicar o bloqueio | 1, 13, 17, 18 |
| Pacote e Usurpação | A · Engasgo | `MS4A-Pacote-e-Usurpacao` | Pacote sim, sem o +1 PA; Usurpação não | 1, 2, 15, 16, 17, 18 |
| Laplace | C · Um instante à frente | `MS5C-Laplace` | não | 1, 2, 14, 15, 16 |
| Redline e Último Ciclo | B · Quadros a mais | `MS6B-Redline-e-Ultimo-Ciclo` | Último Ciclo sim, sem a ação extra; Redline não | 1, 2, 15, 17, 18 |
| Canal e Enlace | C · Fio e marcador | `MS7C-Canal-e-Enlace` | Enlace sim; Canal saiu do plano | 1, 2, 15 |

O Laplace fica só em quem conjura: o VTT não sabe o futuro, então não há silhuetas do que vai acontecer.

O marcador "onde o token foi visto" do Enlace pode partir da silhueta de última posição que o VTT já desenha (`mapa/CamadaUltimaPosicao.tsx`).

### Cognitiva

A Cognitiva mexe no retrato do alvo, em violeta e roxo. Nada voa no ar.

| Linha | Escolhida | Prancheta | Regra no combate hoje | Precisa de |
| --- | --- | --- | --- | --- |
| Grito Psíquico | A · Tranco | `MC1A-Grito-Psiquico` | não | 1, 2, 15 |
| Ataque Fantasma | A · Talho | `MC2A-Ataque-Fantasma` | sim | 1, 2 |
| Assombrar | B · Sombra errada | `MC3B-Assombrar` | não | 1, 2, 15 |
| Gaiola de Pesadelos | B · A cena some | `MC4B-Gaiola-de-Pesadelos` | não | 1, 2, 15 |
| Marionete e Comando | A · Olhos de quem manda | `MC5A-Marionete-e-Comando` | não | 1, 2, 14, 15 |
| Hesitação | B · Mira que treme | `MC6B-Hesitacao` | sim, sem aplicar o −2 | 1, 2, 16, 18 |
| Túnel Atencional | C · Só o foco | `MC7C-Tunel-Atencional` | sim | 1, 2 |
| Manada | A · Sombra da fonte | `MC7E-Manada` | não | 1, 2, 15 |
| Nublar | A · Esmaece | `MC8A-Nublar` | não | 1, 2, 15 |
| Véu e Muralha Mental | A · Halo fino | `MC9A-Veu-e-Muralha-Mental` | Muralha sim; Véu não | 1, 2, 15 |

No Assombrar, a direção da ameaça muda a cada rodada: precisa de uma escolha nova na interface.

No Nublar e no Túnel, o token esmaecido aparece igual para todos. O VTT não esconde um token só de alguns observadores, e o desenho não pede isso.

Na Atração da Manada, o deslocamento forçado é feito pelo cliente do narrador, como nas outras magias que empurram.

### Reações na faixa já aberta

O ataque e o teste ficam abertos numa faixa até o Liberar. A Reação é conjurada nesse intervalo e a animação toca sobre o alvo. O dado continua à vista de todos: quem reage vê o resultado antes de decidir, e isso foi aceito.

| Magia | O que acontece na faixa aberta |
| --- | --- |
| Hesitação | o alvo testa Vontade; em falha, o −2 entra na conta do teste que está na faixa |
| Pacote | a ação custa 1 PA a mais; se não der para pagar, a faixa fecha como falha |
| Usurpação | Redirecionar troca o alvo da ação que está na faixa; Substituir cancela e abre outra |
| Antecipação (Laplace) | quem foi escolhido ganha uma ação de até 1 PA sem custo, resolvida antes do Liberar |

### Pendências de desenho, nas pranchetas

- O token Caído é igual ao em pé; só a etiqueta muda. Nas cenas de ataque ele escurece.
- Os disparos das cenas de magia são traços genéricos, não a animação de ataque deste estudo.
- Na Usurpação só o Redirecionar está desenhado.
- No Assombrar, Fugir, Confrontar e Ignorar aparecem só na legenda.
- No Véu, quem conjura está entre os três protegidos; o texto não diz se pode.
- No Ruído, os tokens falham junto com o mapa; o livro diz que a magia não afeta percepção direta.

### Fora do estudo

- Magias de Sináptica na Trama, as de dados e as de conversa e memória da Cognitiva ficaram sem animação de propósito.
- Biótica, Cinética, Energética e Material só têm as magias da primeira leva.

## Condições e efeitos no token

**Condições.** A bolinha com ícone por cima do token fica como é hoje. O nome da condição aparece junto no momento em que ela é causada, some depois de alguns segundos e volta com o mouse em cima. As dezesseis condições do combate já existem; "Inativa" (Último Ciclo) não existe, é estado de máquina.

**Efeitos que não são condição.** Mesma regra. Efeito que dura (o −2 da Hesitação, o Túnel, a Estase): o nome aparece na hora e fica a bolinha com o ícone da magia. Efeito de um instante (atingido, dano, empurrado): o nome aparece e some, sem bolinha.

**Prazo das condições.** As condições não acabam sozinhas no VTT: o selo só sai quando alguém tira. Só a Estase e o Campo de Saturação encerram por conta própria. "Até o fim do próximo turno" do Ofuscado é tirado à mão.

**Comparação da etiqueta.** [condicao-prancheta-x-vtt.png](condicao-prancheta-x-vtt.png) mostra a condição na prancheta e no VTT de hoje. Os dois quadros do VTT são montagem com o estilo real do código, não captura da mesa.

## Cuidados gerais

- **Todos veem.** A animação toca para todos na mesa, não só para quem atacou ou conjurou.
- **Desfazer.** Dano desfeito, ataque cancelado, magia desfeita e defesa corrigida pelo narrador mudam o desfecho depois que a cena tocou. O que ficou no mapa (poça, selo, marcador, token empurrado) tem que voltar junto.
- **Rajada em vários alvos.** É um teste só com várias trocas; os disparos de todos os alvos saem na mesma rajada, não uma cena por alvo.
- **Escala.** As cenas contam em metros: as de ataque a 64 px por metro (algumas a menos, para caber), as de magia a 44 px. Ao portar, converter para as unidades do mapa e manter o tamanho relativo ao token.
- **Camadas.** Poça, brilho e fogo de trás ficam abaixo do token; traço, corte de luz e chamas da frente ficam acima; etiqueta e selo ficam acima de tudo e nunca são cobertos.
- **Barra de vida e etiqueta.** Nenhum efeito atravessa a barra de vida, a etiqueta ou o selo. No cone de 3 m, a etiqueta de um alvo encosta na barra de PV do outro quando os dois ficam a menos de 2 m.
- **Reduzir movimento.** Canvas novo não herda a regra do CSS: com `prefers-reduced-motion`, cada cena mostra um quadro parado com o resultado.
- **Ataques seguidos.** Dois ataques no mesmo alvo em sequência não podem somar tranco nem empilhar etiqueta; o segundo espera ou substitui.

## A decidir ao levar

- Com visão ligada, o que aparece quando o jogador não vê quem ataca, não vê o alvo ou está no escuro. Na magia, decidir por magia.
- Se o VTT já mostra algo no token quando ele leva dano. Não foi conferido.
- Quanto tempo a etiqueta fica na tela antes de sumir.

## Onde está cada coisa

**Pranchetas.** Cada prancheta do canvas é um arquivo `project/<nome>.dc.html` autônomo, com o motor do palco e o código do efeito embutidos. O código de cada animação se lê direto da prancheta escolhida. As de ataque usam um motor Canvas 2D em que cada cena é função pura do tempo; as de magia têm 1440×900.

**No código do VTT** (caminhos a partir de `src/features/vtt/`, também nas listas acima; `lib/` é `src/lib/`):

| Assunto | Arquivo |
| --- | --- |
| Mapa, câmera e ordem das camadas | `mapa/MapaHex.tsx` |
| Tela de canvas dentro do mapa | `mapa/clima/useTelaNoMapa.ts` |
| Posição do token em movimento | `mapa/clima/pintorDoClima.ts` (mede `[data-token-disco]`) |
| Silhueta de última posição | `mapa/CamadaUltimaPosicao.tsx` |
| Passos e palavras da troca | `combate/troca.ts` |
| Regra da Rajada | `lib/character/rajada.ts` |
| Mira de área e empurrão | `combate/mira.ts`, `combate/espalhar.ts` |
| Abertura do cone | `dominio/areaEfeito.ts` |
| Registro da conjuração | `combate/conjuracao.ts` |
| Efeitos ativos e duração | `combate/efeitos.ts` |
| Magias de nível 1 e 2 | `combate/magias.ts`, `combate/magias2.ts` |
| Marcação das magias e bolinhas no token | `combate/MagiasNoMapa.tsx`, `combate/combate.css` (`.ef`, `.bal`) |
| Ícones das condições | `combate/icones.tsx` |
| Condições do combate | `combate/estado.ts` |
| Faixas do ataque e do teste | `combate/FaixaDaTroca.tsx`, `combate/FaixaDaProva.tsx`, `combate/MesaDeCombate.tsx` |
