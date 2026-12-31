# Visão no mapa: como os outros fazem e como a nossa pode ser superior

16/12/2026. Complemento de [ESTUDO_ILUMINACAO_E_VISAO.md](ESTUDO_ILUMINACAO_E_VISAO.md). Fontes: documentação oficial, notas de versão e discussões de usuários citadas no fim, mais as regras publicadas e o código do VTT. O foco é a experiência, não a técnica.

## 1. A experiência tem três momentos

| Momento | Quem | O que importa |
| --- | --- | --- |
| **Preparar** | Narrador, antes da sessão | Quanto tempo leva para deixar o mapa pronto, e se fica sem falhas |
| **Conduzir** | Narrador, durante a sessão | Controlar portas, revelações e o modo sem perder o ritmo da mesa |
| **Descobrir** | Jogador | Não saber o que vem à frente, sem tropeços que quebrem a tensão |

## 2. Como cada um faz

### Roll20
- **Preparar.** As barreiras são desenhadas numa camada própria, com polígono ou linha. Os tipos são parede, transparente, mão única, porta e janela. Desde dezembro de 2024 (Jumpgate), a iluminação ficou separada da revelação manual de áreas.
- **Conduzir.** A porta secreta aparece ao jogador como parede. Uma opção impede arrastar o token através das barreiras.
- **Descobrir.** O *Explorer Mode* mostra em cinza o que já foi explorado. O *Daylight Mode* ilumina a página toda. A visão pode ser atualizada só quando o token é solto.
- **Fraco.** O traço à mão livre gera segmentos demais e ângulos estranhos, o que pesa no desempenho e bloqueia mal. Há relatos de frestas que revelam o que devia ficar escondido, de paredes invisíveis bloqueando sem querer e de mapas inteiros expostos por configuração errada.

### Foundry VTT (v14)
- **Preparar.** Clicar e arrastar desenha paredes, com encaixe opcional nos vértices da grade. Há tipos prontos: sólida, terreno, invisível, etérea, porta, porta secreta e janela.
- **Conduzir e descobrir.** Jogador e narrador veem os ícones de porta e abrem ou fecham com um clique. A porta trancada não abre e faz um som de chacoalhar. O ícone da porta secreta nunca aparece ao jogador. Jogadores não veem as paredes.
- **Módulos que a comunidade criou para preparar mais rápido:**
  - Monk's Wall Enhancement: desenho à mão livre convertido no menor número de segmentos, encaixe no ponto de parede mais próximo, juntar e dividir paredes, transformar desenhos em paredes.
  - Indy Walls: curva, círculo, retângulo e polilinha.
- **Fraco.** Há quem o considere o melhor VTT para preparar a visão, mas o traçado continua manual e os atalhos vêm de módulos de terceiros.

### Owlbear Rodeo
- **Dynamic Fog (2.3).**
  - As paredes nascem das formas de neblina desenhadas com as ferramentas do próprio Owlbear, e há portas.
  - A luz vai em qualquer token, e o cálculo roda na GPU.
- **Forecast (2.4, maio de 2026).** Um botão analisa a imagem do mapa por visão computacional e cria a neblina sozinho, sala por sala. O post fala em um mapa de caverna pronto "em segundos". Segundo a equipe, nem sempre acerta 100%: pode perder salas difíceis de ver ou exagerar no tamanho, e uma ferramenta de corte completa à mão. Lançou só para assinantes.
- **Fraco.** A equipe reconhece que traçar cada sala sempre leva muito tempo; foi por isso que criou o Forecast, que ainda erra e é pago.

### Shard Tabletop
- **Conduzir.** A revelação manual tem retângulo, polígono e pincel, e alguns mapas trazem salas clicáveis para revelar de uma vez.
- **Descobrir.**
  - Combina os dois modos: só aparece o que está na linha de visão e também foi revelado pelo narrador. Isso impede o jogador de passear com o token para descobrir o mapa.
  - A opção *Draw map while exploring* simula linhas desenhadas sobre as paredes das áreas que o grupo visitou.

### Fantasy Grounds Unity
- **Preparar.** Oclusores (as paredes de visão) são desenhados à mão. Ferramentas de terceiros os geram a partir de uma máscara preto e branco da imagem.
- **Conduzir.** O narrador tem uma prévia do que o jogador vê. Há relatos de prévia e visão real discordando.

### Ferramentas de preparo
- O formato **Universal VTT**, do Dungeondraft e outros editores, traz paredes e portas prontas para importar.
- A ferramenta de paredes da **Dungeon Channel** gera paredes para Foundry, Roll20 e Fantasy Grounds a partir de uma versão do mapa com piso ou paredes numa cor sólida. Ela promete reduzir "horas" de traçado a minutos.

### Jogos
- **Mansions of Madness (app da 2ª edição).** O app esconde o mapa e o grupo explora uma sala por vez. O que está atrás de uma porta só aparece quando alguém interage com ela.
- **Jogos de furtividade.** A "última posição conhecida" deixa uma silhueta onde o inimigo viu o personagem pela última vez; Splinter Cell: Conviction popularizou a ideia.

## 3. O que mais incomoda quem usa

- **Preparar demora.** Narradores chamam a visão dinâmica de "ralo de tempo" e muitos compram mapas já prontos para escapar disso. Traçar cada parede bem justa cansa e ainda deixa a exploração claustrofóbica.
- **Falhas quebram a tensão.** Frestas mostram o que não devia, paredes esquecidas bloqueiam sem motivo, e o traço à mão livre sai cheio de pontas.
- **Espiar e atravessar.** Arrastar o token revela mais do que o personagem andou. Uma configuração errada deixa atravessar paredes e joga o preparo fora.
- **Grupo em fila.** Com visão individual, ninguém vê a frente da fila, e os jogadores avançam devagar, com medo de errar.
- **Sala inteira.** Muitos narradores preferem revelar um cômodo de cada vez e misturam os dois jeitos conforme o mapa.

## 4. O que já é padrão e precisamos ter

- Paredes, portas (aberta, fechada, trancada, secreta) e janelas.
- Visão pelos tokens de cada jogador.
- Área explorada lembrada.
- Narrador vendo tudo e com prévia do jogador.
- Portas clicáveis para quem joga.
- Bloqueio de passagem opcional.
- Ligar e desligar o modo.

## 5. Onde podemos ser superiores

Cada item responde a uma dor da seção 3 ou aproveita algo que só o Ruptura tem.

| # | Diferencial | Dor que resolve | Como funcionaria |
| --- | --- | --- | --- |
| 1 | **Preparo em minutos** | Preparar demora | Traço com ímã: a ponta nova gruda nas pontas existentes. Sala num gesto (retângulo ou polígono). Porta com um clique num trecho de parede. Traço à mão livre simplificado no menor número de segmentos. |
| 2 | **Nenhuma fresta** | Falhas quebram a tensão | Enquanto desenha, o narrador vê pontas soltas e frestas marcadas. Um "olho de teste" arrastável mostra o que se vê de qualquer ponto antes da sessão. |
| 3 | **Sem espiar** | Espiar e atravessar | Durante o arrasto a visão não muda. Ao soltar, a revelação acompanha o token pelo caminho, junto com a animação de movimento que já existe e que todos veem ao mesmo tempo. Traço que impede passagem barra o arrasto. |
| 4 | **Grupo nunca se perde** | Grupo em fila | Os tokens dos outros jogadores aparecem sempre como um sinal discreto de posição, sem o que eles enxergam. Cada um sabe onde o grupo está sem ganhar o mapa de graça. |
| 5 | **Última posição conhecida** | Inimigo que some vira nada | O inverso dos jogos de furtividade: quando um inimigo sai de vista, fica um fantasma onde o grupo o viu por último. Some quando o lugar é revisto ou quando o narrador limpa. Conversa com a condição Oculto, em que a posição exata deixa de ser conhecida. |
| 6 | **Ruído no escuro** | Não saber nada é diferente de não ver | O narrador solta um ping de ruído numa área que ninguém vê. O jogador sabe que tem algo ali, não o quê. Reaproveita os pings da mesa. |
| 7 | **Cômodos** | Sala inteira | Paredes que fecham um espaço viram um cômodo. O narrador revela ou esconde um cômodo com um clique, e pode misturar isso com a visão dos personagens. |
| 8 | **Explorado com cara de planta** | Área explorada é só cinza | Nas áreas visitadas, as paredes desenhadas aparecem como traço por cima do mapa esmaecido, como um mapa que o grupo foi fazendo. A escolha visual sai das pranchetas. |
| 9 | **Visão pela Malha** | Visão desligada das regras do jogo | Drones e companheiros que o jogador controla já enxergam pelo modelo de visão. O capítulo *Tecendo a Malha* tem as ordens "Observar/controlar câmeras" (1 PA) e "Abrir/fechar portas, grades ou travas". O narrador marca câmeras no mapa; quando o grupo controla o Nó, a visão da câmera aparece para ele, e a porta aberta pela Malha muda a visão de todos. |
| 10 | **Paredes sugeridas e importação** | Preparar demora | Sugestões de parede a partir da imagem, como o Forecast do Owlbear, mas como proposta que o narrador aceita ou recusa. Importação de Universal VTT com paredes e portas. |
| 11 | **Narrador sabe o que cada um sabe** | Prévia que mente | O contorno ao vivo da visão de cada jogador, cada um numa cor, mais "quem vê quem" para julgar Esconder-se: estar fora da linha de visão dos observadores é um dos requisitos da ação. |

## 6. Proposta de primeira versão

| Quando | Itens | Por quê |
| --- | --- | --- |
| **Primeira versão** | 1, 2, 3, 4, 6 | Resolvem as dores mais citadas (preparo, frestas, espiar, grupo em fila). Custam pouco porque reaproveitam a régua, o traço à mão livre das anotações, a animação de movimento e os pings. |
| **Logo depois** | 5, 7, 8, 11 | Aprofundam a tensão e o controle do narrador. O 8 depende das pranchetas. |
| **Mais tarde** | 9, 10 | Pedem peças novas: câmera como fonte de visão, análise de imagem, importação. |

## 7. Riscos

- **Visão individual isola e deixa a mesa lenta**, como dizem os fóruns. Os itens 4 e 7 atenuam isso, e o narrador desliga o modo quando a cena não pede.
- **Preparo ainda pode cansar** em mapas grandes. Os itens 1, 2 e 10 atacam isso, e paredes aproximadas bastam: não precisa contornar cada pedra.
- **Desempenho.** Menos segmentos e protótipo de medição antes de construir (estudo principal, seção 7).

## Referências

- [Roll20: Creating Light, Windows, and Barriers](https://help.roll20.net/hc/articles/360051768974), [Page Settings for Dynamic Lighting](https://help.roll20.net/hc/articles/360052521913), [Jumpgate: atualizações de iluminação](https://blog.roll20.net/posts/jumpgate-update-lighting-updates/), [2024 Change Log](https://help.roll20.net/hc/en-us/articles/34086640235927-2024-Change-Log)
- [Foundry VTT: Walls](https://foundryvtt.com/article/walls/), [Monk's Wall Enhancement](https://foundryvtt.com/packages/monks-wall-enhancement), [Indy Walls](https://foundryvtt.com/packages/indy-walls)
- [Owlbear Rodeo: Realtime Dynamic Fog (2.3)](https://blog.owlbear.rodeo/owlbear-rodeo-2-3-release-week-day-3/), [Owlbear Rodeo 2.4: Forecast](https://blog.owlbear.rodeo/owlbear-rodeo-2-4-release-notes/)
- [Shard Tabletop: Vision Options](https://www.shardtabletop.com/howto/vision-options)
- [Fantasy Grounds: prévia de visão do mestre](https://www.fantasygrounds.com/forums/archive/index.php/t-77428.html)
- [Automatic Walls Tool (Dungeon Channel)](https://www.foundryvtt-hub.com/flash/automatic-walls-tool-for-foundry-vtt/), [Universal VTT no Dungeondraft](https://dungeondraft-encyclopaedia.gitbook.io/guide/final-steps/exporting-your-map/universal-vtt)
- [Mansions of Madness: entrevista sobre o app (Gamesradar)](https://www.gamesradar.com/mansions-of-madness-the-worlds-scariest-board-game), [Last Known Position (Giant Bomb)](https://giantbomb.com/wiki/Concepts/Last_Known_Position)
- Discussões de usuários: [EN World: LoS e Dynamic Lighting em VTTs](https://www.enworld.org/goto/post?id=8174375), [fórum do Roll20](https://app.roll20.net/forum/permalink/10453371/)
- Regras: capítulo publicado *24. Tecendo a Malha* (1.2) e ação *Esconder-se* (`content/v12/db_acoes_v1_2.json`)
