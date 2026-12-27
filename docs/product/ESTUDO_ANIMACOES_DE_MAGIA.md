# Animações de magia: o que levar ao VTT

27/12/2026

## Estado

Trinta e duas magias têm animação escolhida no canvas [Combate na mesa](https://claude.ai/artifact/8HPP2V9koMKnVRwhNay1KP), mais as Esferas de Impacto. Nada foi levado ao VTT.

A regra para levar: a prancheta aprovada manda. Onde o VTT não consegue fazer igual, constrói-se a capacidade no VTT; o desenho não é simplificado.

As pranchetas foram conferidas em quadros parados. O código do VTT foi lido, não executado.

Cada prancheta abre em `https://claude.ai/artifact/8HPP2V9koMKnVRwhNay1KP#artboard-<nome>`.

## Primeira leva e Esferas de Impacto

As onze têm regra no combate do VTT (nível 1 e 2). Os números da última coluna apontam para a lista "O que o VTT precisa ganhar".

| Magia | Escolhida | Prancheta | Precisa de |
| --- | --- | --- | --- |
| Esferas de Impacto | Distorção, em órbita | `ESA-Distorcao` | 1, 2 |
| Rajada Elemental | A · Feixe | `MG1A-Rajada-Elemental` | 1 |
| Barreira Giratória | A · Poeira arrastada | `MG2A-Barreira-Giratoria` | 1 |
| Estilhaçar | A · Cacos | `MG3A-Estilhacar` | 1 |
| Esporos | E · Pó fino | `MG4E-Esporos` | 1 |
| Estase | A · Suspenso | `MG5A-Estase` | 1, 3 |
| Troca | A · Borrão | `MG6A-Troca` | 1, 3 |
| Enterrada | C · Garra com rachadura | `MG7C-Enterrada` | 1, 3 |
| Barreira | A · Planta | `MG8A-Barreira` | 1 |
| Crioforma | C · Glacial | `MG9C-Crioforma` | 1 |
| Campo de Saturação | D · Cúpula | `MG10D-Campo-de-Saturacao` | 1, 2 |

A Rajada Elemental é registrada pelo ataque (`attack_declared`, com `rajadaElemental.escolha`), não pela conjuração. As demais vêm do registro `Conjuracao`.

## Sináptica

A Sináptica mexe na imagem: mapa e retrato falham como sinal ruim, em turquesa e azul-céu.

| Linha | Escolhida | Prancheta | Regra no combate hoje | Precisa de |
| --- | --- | --- | --- | --- |
| Ruído | A · Chuvisco | `MS1A-Ruido` | sim, sem aplicar o −2 | 1, 2, 3, 7, 8 |
| Blackout | C · Bolha e estática | `MS2C-Blackout` | não | 1, 2, 5, 7 |
| Isolar | C · Bolha | `MS3C-Isolar` | sim, sem aplicar o bloqueio | 1, 2, 7, 8 |
| Pacote e Usurpação | A · Engasgo | `MS4A-Pacote-e-Usurpacao` | Pacote sim, sem o +1 PA; Usurpação não | 1, 3, 5, 6, 7, 8 |
| Laplace | C · Um instante à frente | `MS5C-Laplace` | não | 1, 3, 4, 5, 6 |
| Redline e Último Ciclo | B · Quadros a mais | `MS6B-Redline-e-Ultimo-Ciclo` | Último Ciclo sim, sem a ação extra; Redline não | 1, 3, 5, 7, 8 |
| Canal e Enlace | C · Fio e marcador | `MS7C-Canal-e-Enlace` | Enlace sim; Canal não | 1, 3, 5 |

O Laplace fica só em quem conjura: o VTT não sabe o futuro, então não há silhuetas do que vai acontecer.

O marcador "onde o token foi visto" do Enlace pode partir da silhueta de última posição que o VTT já desenha (`mapa/CamadaUltimaPosicao.tsx`).

## Cognitiva

A Cognitiva mexe no retrato do alvo, em violeta e roxo. Nada voa no ar.

| Linha | Escolhida | Prancheta | Regra no combate hoje | Precisa de |
| --- | --- | --- | --- | --- |
| Grito Psíquico | A · Tranco | `MC1A-Grito-Psiquico` | não | 1, 3, 5 |
| Ataque Fantasma | A · Talho | `MC2A-Ataque-Fantasma` | sim | 1, 3 |
| Assombrar | B · Sombra errada | `MC3B-Assombrar` | não | 1, 3, 5 |
| Gaiola de Pesadelos | B · A cena some | `MC4B-Gaiola-de-Pesadelos` | não | 1, 3, 5 |
| Marionete e Comando | A · Olhos de quem manda | `MC5A-Marionete-e-Comando` | não | 1, 3, 4, 5 |
| Hesitação | B · Mira que treme | `MC6B-Hesitacao` | sim, sem aplicar o −2 | 1, 3, 6, 8 |
| Túnel Atencional | C · Só o foco | `MC7C-Tunel-Atencional` | sim | 1, 3 |
| Manada | A · Sombra da fonte | `MC7E-Manada` | não | 1, 3, 5 |
| Nublar | A · Esmaece | `MC8A-Nublar` | não | 1, 3, 5 |
| Véu e Muralha Mental | A · Halo fino | `MC9A-Veu-e-Muralha-Mental` | Muralha sim; Véu não | 1, 3, 5 |

No Assombrar, a direção da ameaça muda a cada rodada: precisa de uma escolha nova na interface.

No Nublar e no Túnel, o token esmaecido aparece igual para todos. O VTT não esconde um token só de alguns observadores, e o desenho não pede isso.

Na Atração da Manada, o deslocamento forçado é feito pelo cliente do narrador, como nas outras magias que empurram.

## O que o VTT precisa ganhar

A ordem recomendada é 1, 2 e 3 primeiro: com eles entram a primeira leva, as Esferas e as magias de nível 1 e 2 que já têm regra. Depois 4, 8 e 9, que são pequenos. Por último 5, 6 e 7, que mexem na regra do combate.

1. **Camada de animação de magia.** Uma tela no mapa que reage à `Conjuracao` nova e ao `Efeito` ativo, para todos na mesa. Base pronta: `mapa/clima/useTelaNoMapa.ts`, que dá um canvas dentro do grupo da câmera. Usar duas telas quando o efeito passa por baixo e por cima do token. Ao abrir a tela, ignorar conjurações antigas e tratar `cancelada` e `desfeita`. O Surto de Discrição (`discreta`) suprime a animação.
2. **Distorção da imagem do mapa.** Hoje nenhuma camada lê o que já está pintado. Falta uma que copie mapa, grade e tokens e redesenhe dobrado ou quebrado. Serve às Esferas de Impacto, à Cúpula, à Bolha do Isolar, ao Chuvisco do Ruído e à beira do Blackout.
3. **Efeitos no token.** Cortar em fatias, duplicar, tirar a cor, tremer, deslocar o retrato na moldura, mudar a cor da borda e da seta. O token é SVG (`rv-token`), então filtro, máscara e cópia são possíveis. O `transform` do grupo raiz é escrito a cada quadro no movimento: tremor e escala vão num grupo interno.
4. **Posição dos olhos no retrato.** Um ponto marcado por retrato, com padrão no terço de cima, para o olhar aceso cair no lugar.
5. **Regra das magias de nível 3 ou mais.** Treze das escolhidas não têm regra no combate: Grito Psíquico, Assombrar, Gaiola de Pesadelos, Marionete, Comando, Manada, Véu, Nublar, Blackout, Usurpação, Laplace, Redline e Canal. Ler o texto de cada uma no Notion antes de escrever a regra.
6. **Reação ligada à ação em curso.** Sem etapa nova. Hesitação, Pacote, Usurpação e a Antecipação do Laplace são conjuradas enquanto a faixa do ataque ou do teste está aberta, e o VTT liga a magia à ação que está ali.
7. **Máquinas e aparelhos no mapa.** Um tipo de token de máquina (hoje `lado` é só pj, pn ou neutro). Câmeras e terminais visíveis para os jogadores: hoje só o cliente do narrador tem a lista, pela Trama.
8. **Consequências que hoje só viram texto.** O −2 da Hesitação, o +1 PA do Pacote, a ação extra do Último Ciclo, o bloqueio do Isolar, o −2 do Ruído.
9. **Etiqueta no momento do efeito.** O nome aparece junto do token quando o efeito cai e some depois de alguns segundos.

## Decisões de comportamento

**Reações na faixa já aberta.** O ataque e o teste ficam abertos numa faixa até o Liberar. A Reação é conjurada nesse intervalo e a animação toca sobre o alvo. O dado continua à vista de todos: quem reage vê o resultado antes de decidir, e isso foi aceito.

| Magia | O que acontece na faixa aberta |
| --- | --- |
| Hesitação | o alvo testa Vontade; em falha, o −2 entra na conta do teste que está na faixa |
| Pacote | a ação custa 1 PA a mais; se não der para pagar, a faixa fecha como falha |
| Usurpação | Redirecionar troca o alvo da ação que está na faixa; Substituir cancela e abre outra |
| Antecipação (Laplace) | quem foi escolhido ganha uma ação de até 1 PA sem custo, resolvida antes do Liberar |

**Condições.** A bolinha com ícone por cima do token fica como é hoje. O nome da condição aparece junto no momento em que ela é causada, some depois de alguns segundos e volta com o mouse em cima. As dezesseis condições do combate já existem; "Inativa" (Último Ciclo) não existe, é estado de máquina.

**Efeitos que não são condição.** Mesma regra. Efeito que dura (o −2 da Hesitação, o Túnel, a Estase): o nome aparece na hora e fica a bolinha com o ícone da magia. Efeito de um instante (atingido, dano, empurrado): o nome aparece e some, sem bolinha.

**Prazo das condições.** As condições não acabam sozinhas no VTT; só a Estase e o Campo de Saturação encerram por conta própria. "Até o fim do próximo turno" do Ofuscado é tirado à mão.

## Pendências

**De desenho, nas pranchetas**

- O token Caído é igual ao em pé; só a etiqueta muda.
- Os disparos das cenas são traços genéricos, não a animação de ataque da mesa, que está em estudo à parte (pranchetas ATA em diante).
- Na Usurpação só o Redirecionar está desenhado.
- No Assombrar, Fugir, Confrontar e Ignorar aparecem só na legenda.
- No Véu, quem conjura está entre os três protegidos; o texto não diz se pode.
- No Ruído, os tokens falham junto com o mapa; o livro diz que a magia não afeta percepção direta.

**A decidir ao levar**

- Por magia: se a animação aparece no escuro e para quem não vê o alvo.
- Se o VTT já mostra algo no token quando ele leva dano. Não foi conferido.
- Quanto tempo a etiqueta fica na tela antes de sumir.
- Respeitar `prefers-reduced-motion`: canvas novo não herda a regra do CSS e precisa desenhar um quadro parado.

**Fora do estudo**

- Magias de Sináptica na Trama, as de dados e as de conversa e memória da Cognitiva ficaram sem animação de propósito.
- Biótica, Cinética, Energética e Material só têm as magias da primeira leva.

## Onde está cada coisa

**Pranchetas.** Cada prancheta do canvas é um arquivo `project/<nome>.dc.html` autônomo, de 1440×900, com o motor do palco e o código do efeito embutidos. O código de cada animação se lê direto da prancheta escolhida. O palco conta em metros, a 44 px por metro; ao portar, converter para as unidades do mapa.

**No código do VTT** (caminhos a partir de `src/features/vtt/`):

| Assunto | Arquivo |
| --- | --- |
| Mapa, câmera e ordem das camadas | `mapa/MapaHex.tsx` |
| Tela de canvas dentro do mapa | `mapa/clima/useTelaNoMapa.ts` |
| Posição do token em movimento | `mapa/clima/pintorDoClima.ts` (mede `[data-token-disco]`) |
| Silhueta de última posição | `mapa/CamadaUltimaPosicao.tsx` |
| Registro da conjuração | `combate/conjuracao.ts` |
| Efeitos ativos e duração | `combate/efeitos.ts` |
| Magias de nível 1 e 2 | `combate/magias.ts`, `combate/magias2.ts` |
| Marcação das magias e bolinhas no token | `combate/MagiasNoMapa.tsx`, `combate/combate.css` (`.ef`, `.bal`) |
| Condições do combate | `combate/estado.ts` |
| Faixas do ataque e do teste | `combate/FaixaDaTroca.tsx`, `combate/FaixaDaProva.tsx`, `combate/MesaDeCombate.tsx` |

**Comparação da etiqueta.** [condicao-prancheta-x-vtt.png](../condicao-prancheta-x-vtt.png) mostra a condição na prancheta e no VTT de hoje. Os dois quadros do VTT são montagem com o estilo real do código, não captura da mesa.
