# Animações de combate: plano para levar ao VTT

27/12/2026. As fases 1 a 7 estão no VTT, em 28/12/2026. Faltam a 8 e a 9.

Aplica o [estudo das animações de combate](ESTUDO_ANIMACOES_DE_COMBATE.md). Os números entre parênteses, como (7), são as capacidades da lista "O que o VTT precisa ganhar" do estudo. A prancheta aprovada manda: onde o VTT não consegue fazer igual, constrói-se a capacidade.

O plano saiu da leitura do código, das pranchetas, do catálogo no banco e do capítulo Arsenal 1.5 no Notion.

## Resumo

| Fase | O que aparece na mesa | Pranchetas | Depende de |
| --- | --- | --- | --- |
| 1. Base e ataque comum | Todo ataque tem traço, tranco, etiqueta e defesa | `ATD`, `ATE` | nada |
| 2. Cada arma com a sua cena | Pistola, fuzil, faca e arco ficam diferentes entre si | `ATP`, `ATN`, parte de `ATF` | 1 |
| 3. Sucesso crítico | As oito propriedades de crítico valem na regra e têm desenho | `ATR`, `ATS` | 2 |
| 4. Magias, primeira leva | Dez magias e as Esferas de Impacto | `ESA`, `MG1A` a `MG10D` | 1 |
| 5. Magias de nível 1 e 2 que faltam | Nove magias, com as consequências que hoje só viram texto | parte de `MS` e `MC` | 4 |
| 6. Catálogo do Arsenal 1.5 | As armas do livro novo existem no VTT | nenhuma | nada |
| 7. Áreas e coisas no mapa | Granadas, minas, cones, flechas especiais, arma no chão | `ATM`, `ATK`, `ATG`, parte de `ATJ` e `ATF` | 3 e 6 |
| 8. Famílias e cristalídeo | As habilidades de cada fabricante e de cada arma | `ATH`, `ATI`, `ATO`, `ATT`, `ATL`, resto de `ATJ` | 7 |
| 9. Magias de nível 3 ou mais | Treze magias com regra nova, reações e máquinas | resto de `MS` e `MC` | 5 |

Depois da fase 1, o ataque (2 e 3), a magia (4 e 5) e o catálogo (6) não dependem um do outro.

## O que a leitura mostrou

- **O catálogo está atrás do livro.** O banco tem 78 armas de uma versão anterior ao Arsenal 1.5. Não achei nele nenhuma arma de cristalídeo, nem Motosserra, Katana, Naginata, Marreta, FL-1 Scizzors ou FL-3 Edgelord. BB-14, BB-30, DL-66, SW-80, RV-12 e Shuriken estão sem propriedades, então o crítico delas não faria nada. Por isso a fase 6 existe.
- **A troca não grava tudo o que o estudo supõe.** Ela guarda o nome da arma, mas não o item do catálogo nem o modo de ataque. As outras telas não conseguem saber qual cena tocar. É um acréscimo ao registro, sem migração.
- **O VTT não mostra nada no token quando ele leva dano.** Isso responde a uma dúvida do estudo: não há efeito antigo para conviver ou retirar.
- **Já existe um crítico que causa condição.** A Rajada Elemental ígnea aplica Queimando, e o Desfazer do dano retira junto. As propriedades de arma seguem o mesmo caminho.
- **As cenas de ataque usam um motor só.** O da `ATT` é o mais completo dos que comparei. Porta-se uma vez, e cada fase acrescenta cenas.
- **O motor desenha os tokens dentro do canvas.** No VTT o token é outro elemento. O porte separa as duas coisas: o movimento do corpo vai para o token de verdade, e o resto vai para a tela.

## Como vai funcionar

Vale para todas as fases. Se algo aqui não for o que você quer, é mais barato mudar antes da fase 1.

- **Quando toca.** A cena toca inteira 1 segundo depois que o ataque acaba: dano aplicado e, se houver, Ferimento escolhido. Sem acerto, conta do fim da defesa. É quando ninguém tem mais nada a fazer na faixa. Quem aplica o dano é a tela do narrador: sem ela aberta, conta do dano rolado; aberta e sem resposta, a cena não espera mais que 6 segundos. O golpe, a condição e o efeito do crítico saem juntos.
- **Barra de vida.** A do token desce no impacto, e não antes. Vale também para o token de quem cai.
- **A faixa fecha no dano.** Assim que o dado de dano sai da mão, ela some da frente do mapa em todas as telas; só volta se houver Ferimento para escolher, ou se o resultado não vier em 20 segundos. A conta completa está no card do chat. Quando o ataque erra, ela continua com o resultado, para o narrador ainda corrigir a defesa.
- **Número do dano.** Entra na etiqueta junto com a palavra ("Atingido (Cabeça) –6"; sem região, só "Atingido –6"). O jogador lê o que foi rolado; o narrador, o que saiu da vida do PN. No personagem de quem joga, todos leem o que saiu da vida.
- **Dado de Sobrecarga.** Se o ataque errou e quem atacou ainda pode trocar o dado, a cena espera essa decisão.
- **Rajada em vários alvos.** É uma cena só, que toca depois do dano de todos.
- **A mesa não espera.** A animação nunca segura a faixa, o dado nem os botões.
- **Etiqueta.** Fica 3,5 s. Na prancheta fica 1,3 s, mas na mesa a pessoa ainda precisa achar o token.
- **Ataques seguidos no mesmo alvo.** Entram em fila. Se a fila crescer, as cenas antigas vão direto para o resultado.
- **Escuro.** O jogador vê só a parte do traço que passa por onde ele enxerga. Etiqueta e tranco não aparecem em alvo que ele não vê.
- **Atacante oculto.** Quem não recebe o token do atacante vê o impacto e a etiqueta, sem o traço e sem a direção.
- **Ataque só do narrador.** Se o registro é só dele, a cena toca só para ele.
- **Desfazer.** Um botão ao lado do token atingido, só para o narrador, por 9 segundos. Devolve a vida e leva o ataque de volta para antes do dano, com a defesa aberta para corrigir; o dano novo toca a cena de novo. Volta tudo o que a cena deixou: condição, token empurrado, marcador no chão. A cena não toca de trás para a frente.
- **Defesa corrigida pelo narrador.** Antes do dano, só toca o resultado que ficar. Se um erro já tocou e virou acerto, toca de novo com o dano.
- **Entrar na mesa ou recarregar.** Nada antigo toca.
- **Movimento reduzido.** Cada cena mostra o quadro parado que a prancheta já define.

## Fase 1. Base e ataque comum

Capacidades 1 a 5. É a maior fase da base, porque tudo depois se apoia nela.

- [x] Portar o motor de ataque para `combate/animacao/motor.ts`: funções puras do tempo, em metros, sem desenhar token.
- [x] Duas telas no mapa com `useTelaNoMapa` (1): uma antes dos tokens e outra depois deles. Só consomem quadro enquanto há cena.
- [x] Recortar da tela de cima a barra de vida, o nome e os selos de cada token.
- [x] Pose do corpo (2) em `.rv-token-avatar`, que hoje não tem `transform`. A posição gravada não muda.
- [x] Etiqueta (3) com as palavras da faixa da troca, em fila por alvo.
- [x] Roteiro (4): função pura que recebe a troca e devolve a cena, o momento e o que desfazer. Segue o padrão de `useTroca.ts` para não tocar o que é antigo.
- [x] Lado do impacto (5): direção do ataque, lado do tranco e lado por onde o tiro passa, desviando da barra e da etiqueta.
- [x] Relógio próprio, já com a parada que o crítico vai usar (6).
- [x] Cenas da `ATD` e da `ATE`. No Aparar, a arma de quem defende é genérica até a fase 2.
- [x] Ataques sem prancheta usam o traço comum: ricochete e Cama Elástica (em dois trechos), Defletir Projétil, Sobressalto, Cobertura Total, Ataque Secundário e armas do Arsenal Improvisado.

**Pronto quando:** um ataque, uma Rajada de 3 e cada defesa tocam iguais à prancheta para narrador e jogador ao mesmo tempo, e desfazer limpa tudo.

O que ficou decidido no caminho, e vale para as próximas fases:

- **Tela de cima acima da visão.** Os personagens de quem joga são desenhados por cima do escuro, e o traço precisa passar por cima deles. A tela tem um recorte próprio com o que cada jogador enxerga.
- **Tela de baixo.** Hoje só guarda os anéis da faixa enquanto a cena corre, para não tingirem o escudo. As marcas no chão das próximas fases entram nela.
- **Corpo a corpo.** Quem ataca passa para cima do alvo durante o golpe e volta ao lugar. Vale entre tokens da mesma camada: na tela do jogador, o inimigo que o ataca continua por baixo do personagem dele.
- **Token com moldura.** A própria moldura acende no impacto, no lugar do aro redondo da prancheta.
- **Dados 3D.** A cena não espera os dados pararem.
- **Ataque atrasado.** O que chega com mais de 15 segundos de atraso aparece só no card do chat.
- **Esferas de Impacto.** Não tocam nada até a fase 4.

Para rever: `/dev/animacoes` mostra cada cena em qualquer instante, e `npm run check:combate-animacoes` joga um ataque de verdade e cada desfecho com narrador e jogador.

## Fase 2. Cada arma com a sua cena

- [x] Gravar no ataque o item do catálogo, o modo escolhido e as propriedades. Gravar na defesa a arma de quem apara.
- [x] Tabela que liga cada item à cena, com uma cena padrão por categoria. Usa o identificador do catálogo, que nem sempre acompanha o nome (`armas_bastao` é o Taco de beisebol).
- [x] Cenas da `ATP` e da `ATN`, mais a Carabina de feixe, a Pistola voltaica e o Arco recurvo da `ATF`.
- [x] Armas arremessadas saem da mão e acertam. Ficar longe e voltar é da fase 7.
- [x] Teste que falha se uma arma do catálogo não tiver cena nem categoria.

**Pronto quando:** toda arma do catálogo atual toca a própria cena ou a da categoria.

O que ficou decidido no caminho, e vale para as próximas fases:

- **Onde fica cada coisa.** Os números de cada arma estão em `cenas.ts`, a tabela que liga o item à cena em `armas.ts`, e o desenho em `tracoDasArmas.ts` e `figuras.ts`. Arma nova no catálogo entra na tabela ou cai na cena da categoria.
- **Quando não acerta.** As pranchetas das armas só mostram o acerto. No escudo, a bala desvia e o que foi arremessado bate e cai de lado. Na cobertura, a arma arremessada fica cravada nela. No erro e na esquiva, o que voa passa do alvo e some; a arma da mão para antes e volta com quem ataca.
- **Aparar.** Quem defende mostra a arma que o registro guardou. Ataques antigos, sem ela, mostram a barra azul da fase 1.
- **Rajada com arma de um tiro só na prancheta.** O coice e o empurrão de cada disparo ficam menores, na proporção que a `ATD` usa.
- **Dois alvos.** A etiqueta vai para baixo do token quando, em cima, cobriria o outro alvo ou a etiqueta dele.
- **Machadinha cravada.** Acompanha o alvo se ele andar e sai com o Desfazer.
- **Energia sem cena própria.** Fundidora, Crioagulha, Ofuscador, Criojetor, Ressonador, Incinerador, Canhão de plasma, Lança-crio e Ressonador de cerco tocam o feixe da categoria. O Disruptor toca o arco elétrico até a fase 8.
- **Arremessar arma branca.** A cena da faca, da machadinha e da lança existe, mas o catálogo atual só deixa arremessar as Facas de arremesso e as Shurikens. As outras dependem dos modos da fase 6.

Para rever: `/dev/animacoes` tem uma cena por arma, com cada desfecho e cada arma de aparar.

## Fase 3. Sucesso crítico

Capacidades 6 e 7. Tem regra e desenho; a regra vem primeiro.

- [x] Aplicar no servidor, junto do dano, e guardar no registro o que aconteceu:

| Propriedade | O que a regra do 1.5 faz |
| --- | --- |
| Sangramento, Contusão, Queimadura | Causa Sangrando, Contundido ou Queimando |
| Ofuscamento | Causa Ofuscado até o fim do próximo turno do alvo |
| Atordoamento | Vigor CD 10; em falha, Atordoado até o fim do próximo turno |
| Desarme | Vigor CD 10; em falha, solta um item empunhado, escolhido por quem atacou |
| Empurrão | 2 m na direção oposta, parando na parede |
| Precisão | Mais um dado de dano da arma |

- [x] Teste de Vigor na faixa que já existe para testes, sem gastar Reação.
- [x] Escolha do item no Desarme e marcador dele no chão, no ponto onde caiu.
- [x] Empurrão pelo cliente do narrador, como já é nas magias.
- [x] Alvo sem ficha recebe a condição no próprio token.
- [x] Gravar quem causou a condição (comando `ferir` com `condicao`), para a Caça Persistente do Assassino não depender do último golpe da rodada.
- [x] Sinal comum (`ATR`, opção B) e as oito cenas: `ATR` opção B e `ATS` opção E.
- [x] O Desfazer do dano retira condição, empurrão, item solto e dado a mais.

**Pronto quando:** cada propriedade foi provocada na campanha de teste, tocou igual à prancheta e foi desfeita.

O que ficou decidido no caminho, e vale para as próximas fases:

- **Onde fica cada coisa.** A regra está em `combate/criticos.ts` e `combate/prazos.ts`, o servidor em `acoes/criticoServidor.ts`, os números das cenas em `animacao/criticos.ts` e o desenho em `animacao/tracoDosCriticos.ts`.
- **A cena espera o crítico acabar.** Com Atordoamento ou Desarme, ela só toca depois do Vigor e da escolha do item. Com Empurrão, depois de o narrador levar o alvo. Sem a tela do narrador aberta, toca logo, já com Sangrando, Queimando, Contundido ou Ofuscado; o que depende de teste ou do Empurrão não aparece.
- **Alvo que resiste.** Toca o golpe sem a condição.
- **Alvo a 0 PV.** Quem cai com o golpe não testa Vigor.
- **Etiqueta.** "Atingido (Tronco) –12" fica os 3,5 s combinados, e a da condição aparece logo acima. Na prancheta, uma troca pela outra.
- **Prazo.** Ofuscado e Atordoado acabam no fim do próximo turno do alvo, na mesa e na ficha.
- **Item no chão.** O marcador fica até quem perdeu o item pegar de volta, por 1 PA. Enquanto está lá, a arma não serve para Aparar.
- **Desfazer.** Só mexe no que continua como o golpe deixou: uma condição que alguém mudou depois fica como está.
- **Ofuscador e Incinerador.** O crítico toca por cima do feixe da categoria; a cena própria deles vem com as outras armas de energia.

Fora desta fase: golpe de arma em token sem ficha mostra o número, mas não desconta da vida do token. Já era assim.

Para rever: `/dev/animacoes` tem as nove cenas `critico-…`, e `SO=criticos npm run check:combate-animacoes` provoca, confere e desfaz cada propriedade. `CASO=desarme` roda uma só.

## Fase 4. Magias, primeira leva e Esferas de Impacto

Capacidades 1, 2 e 13.

- [x] Portar o motor das magias, com as paredes vindas do mapa.
- [x] Ligar à conjuração e ao efeito ativo, com início, permanência e fim. Cancelada e desfeita limpam a tela. O Surto de Discrição não toca nada.
- [x] Rajada Elemental, que chega pelo ataque e não pela conjuração.
- [x] Barreira Giratória, Estilhaçar, Esporos, Estase, Troca, Enterrada, Barreira e Crioforma.
- [x] Distorção (13), começando por um teste isolado: redesenhar num canvas o pedaço do mapa em volta do efeito, com imagem, grade, terreno, objetos e tokens. O teste passou: a diferença média para o mapa ficou abaixo de 0,4 em 255.
- [x] Esferas de Impacto e Campo de Saturação, que dependem da distorção.
- [x] Retirar a marcação provisória que cada animação substituir. O contorno some quando a cena começa; o pino com nome e duração continua.

**Quando toca**
- **Sem teste do alvo** (Barreira, Crioforma, Campo de Saturação): na hora em que a magia vale.
- **Com teste** (Estase, Enterrada, Troca, Giratória, Estilhaçar, Esporos): um segundo depois do último teste, quando ninguém tem mais nada a escolher. O Desequilíbrio não segura a cena; se mudar o resultado, Estase, Enterrada e Troca tocam de novo, e nas áreas só a etiqueta de quem mudou aparece outra vez.
- **Rajada Elemental e Esferas:** como qualquer ataque, depois do dano.
- **Quem dura** (Barreira, Crioforma, Campo, Esporos, Giratória, Estase, Esferas): fica até o efeito sair da trilha e aí sai como na prancheta. Quem abre a mesa no meio já vê a magia pronta.
- **Barra de vida, condição e lugar do token** esperam a cena.

**Quem não enxerga**
- Conjurador oculto: a magia aparece sem o gesto e sem a direção. Na Barreira Giratória, que gira em volta dele, só aparece o que cada alvo sofreu.
- Alvo oculto: Estase, Enterrada e Troca não tocam para quem não vê o alvo.
- Escuro e parede: o jogador só vê a parte do desenho, no chão ou no ar, por onde enxerga. Quem está no escuro fica sem etiqueta. O pino da magia continua aparecendo.

**Decisões do caminho**
- **Sem a tela do narrador aberta**, os tokens não saem do lugar: a Troca não toca, a Enterrada bate no chão ali mesmo e a Giratória só derruba.
- **Discrição.** Nada toca; a magia que dura fica com o contorno simples, para a mesa saber que ela está lá.
- **Resistiu.** Só a prancheta da Troca mostra o alvo resistindo. Na Estase e na Enterrada, a força se fecha e se quebra em volta dele, com a etiqueta "Resistiu".
- **Rajada Ígnea no crítico** usa o desenho da Queimadura. O gelo da Gélida se rompe 3,4 s depois. O salto da Elétrica para um segundo alvo não está no registro, então não toca.

**Sobra da fase 3.** Com a conexão lenta, o dano entrava atrasado e a cena tocava antes do teste de Vigor. Corrigido: quando a arma pede teste, a cena espera por ele até 12 s. O Martelo pesado inteiro e o alvo sem ficha foram repetidos na mesa, com o Desfazer, e estão certos.

**Fluidez.** Com chuva, tempestade, luz e visão ligadas, o Campo de Saturação e seis Esferas juntos mantêm 60 quadros por segundo, com cerca de 3 ms de desenho em cada um.

Para rever: `/dev/animacoes/magias` tem todas as cenas, e `SO=magias npm run check:combate-animacoes` toca cada uma nas duas telas (`CASO=barreira,troca` só estas; `CASO=resto` para desfazer, Discrição, Rajada, Esferas e recarregar).

## Fase 5. Magias de nível 1 e 2 que faltam

Capacidades 18 e parte da 16. O estudo punha a 14 aqui, mas só o Laplace e a linha Marionete e Comando usam a posição dos olhos; ela foi para a fase 9.

- [x] Ataque Fantasma, Túnel Atencional, Enlace e Muralha Mental: só desenho.
- [x] Hesitação e Pacote ligados à ação que está na faixa aberta, com o −2 e o +1 PA entrando na conta.
- [x] Ruído com o −2 e Isolar com o bloqueio.
- [x] Último Ciclo com a ação extra.
- [x] O que essas magias fazem em máquinas: feito na fase 9.

**Pronto quando:** as nove tocam, e as cinco consequências mudam a conta sem ninguém digitar.

### O que ficou decidido no caminho

**A regra das cinco**, pelo texto do Notion de 28/12/2026. O texto em azul, que é proposta, não entrou.
- **Hesitação** (3 Mana, Reação, 12 m). Um botão na faixa do ataque ou do teste de quem está do outro lado. Quem age testa Vontade na mesma hora; em falha, −2 na conta. O livro diz "antes do teste"; na mesa o dado já está à vista, como a autora aceitou em 27/12/2026.
- **Pacote** (3 Mana, Reação, 20 m). Só em ação ligada a um sistema: arma de fogo ou de energia e Usar Perícia. Teste de Tecnomagia; em sucesso, a ação custa 1 PA a mais. Sem esse PA, ela falha e gasta o que já custava, com a munição. Empate é de quem reage.
- **Ruído** (raio de 5 m). −2 em Percepção e Lógica para quem observa a área por sensores. A mesa não sabe quem usa sensor: enquanto há Ruído na cena, esses testes mostram a chave "Depende de sensor na área do Ruído", que quem testa liga.
- **Isolar** (3 rodadas). O alvo não manda nem recebe sinais: as ações dele na Trama, e nele pela Trama, são recusadas, e o +1 do Assistente e do Enlace não chega a ele. A sessão que já estava aberta continua, porque nada corta a conexão sozinho.
- **Último Ciclo** (Reação). Uma última ação de até 2 PA, sem gastar PA. Depois dela, o mapa mostra a etiqueta "Inativa"; quem tira a máquina do combate é o narrador.

**Reações na faixa**
- Valem até o dano sair e só contra o outro lado. Não entram contra uma magia de outra pessoa.
- O teste sai junto com o clique, à vista de todos. Cada Reação tem o próprio Desfazer; cancelar a ação desfaz todas.
- Não dependem da tela do narrador.

**Escolhas novas**
- **Túnel Atencional:** o foco se escolhe ao conjurar, "Outra coisa" ou alguém à vista. Ficam inteiros o alvo, o foco, quem conjurou e quem atacar o alvo; os outros esmaecem.
- **Enlace:** quem participa põe o próprio marcador com um clique no mapa, em alguém ou num ponto. Ele não acompanha o alvo. O marcador de um PN só aparece para o narrador.

**Fica para a fase 9,** com o token de máquina: 0 PD e Inativa como estado, uma vez por cena no Último Ciclo, CD de um sistema sem operador no Pacote, e sinais no mapa para aparelhos que a Sonda não achou no Isolar.

Para rever: a bancada `/dev/animacoes/magias` tem as nove. Na mesa de teste, `SO=magias` toca as cenas, `SO=reacoes` usa Hesitação e Pacote num ataque, `SO=consequencias` joga o Ruído, o Isolar, o Pacote sem PA e o Último Ciclo, `SO=escolhas` confere o foco e o marcador, e `SO=fluidez CASO=ruido,tunel` mede os quadros.

**Arquivos desta fase.** Em `src/features/vtt`:
- Novos: `acoes/reacaoServidor.ts`, `combate/ReacoesNaAcao.tsx` e `combate/animacao/magias/{vertentes,cognitiva,sinaptica}.ts`.
- Servidor: `acoes/{conjuracaoActions,magiaServidor,provaActions,tramaActions,trocaActions}.ts` e, só o marcador do Enlace, `acoes/combateActions.ts`.
- Regra e estado: `combate/{conjuracao,efeitos,magias,magias2,noAtaque,prova,troca,useConjuracao,useProva,useTroca}.ts` e, só o Último Ciclo, `combate/modelo.ts`.
- Tela: `combate/{EscolhasDaMagia,FaixaDaMagia,FaixaDaProva,FaixaDaTroca,Teste}.tsx` e trechos de `combate/{BarraDoTurno,CartaoDeAcao,MesaDeCombate}.tsx`, `combate/combate.css` e `VttClient.tsx`.
- Desenho: `combate/animacao/{AnimacoesDeCombate.tsx,fotoDoMapa.ts,motor.ts,pintorDoCombate.ts,roteiro.ts}` e `combate/animacao/magias/{base,cinetica,pintorDasMagias,roteiroDasMagias}.ts`.

Fora dali: `src/app/dev/animacoes/magias/BancadaMagias.tsx`, `tests/e2e/check-vtt-animacoes.ts`, `tests/unit/test-vtt-combate-{sinaptica-cognitiva,magias-no-mapa}.ts` e `test:combate` no `package.json`.

## Fase 6. Catálogo do Arsenal 1.5

Não é animação, mas as fases 7 e 8 dependem dela. Pode correr em sessão própria desde já.

- [x] Comparar arma por arma o capítulo do Notion com o banco: novas, renomeadas, mudadas e retiradas.
- [x] Mostrar a lista antes de publicar.
- [x] Manter o identificador das armas que só mudaram de nome, para não quebrar inventários.
- [x] Decidir com a lista na mão o que acontece com armas retiradas que estão no inventário de alguém.
- [x] Publicar e completar a tabela de cenas da fase 2.

Publicado em 28/12/2026: 78 armas e a munição Automática. As 12 retiradas foram arquivadas; ninguém as tinha. Lista e decisões em [ARSENAL_1_5_LISTA_DE_ARMAS.md](ARSENAL_1_5_LISTA_DE_ARMAS.md). A fonte é `content/v15/db_arsenal_v1_5.json`, e quem publica é `scripts/content/publicar-arsenal.ts`.

Ficou de fora, só no texto da ficha:

- As habilidades próprias das armas (Sintonia, Retorno Vetorial, Serpentina, cones, cristalídeo): fases 7 e 8.
- As cargas da Motosserra e os 3 projéteis da Espectro: o VTT deixa atacar sem contar.

Desde 29/12/2026, Pontaria e Finesse substituem as Perícias Balística e Precisão no VTT, na ficha, na Forja e no banco (`scripts/content/publicar-pontaria-finesse.ts`). Precisão continua como propriedade de arma.

As propriedades também seguem o livro desde 28/12/2026 (`content/v15/db_propriedades_arma_v1_5.json`). A Rajada custa –1 por disparo além do primeiro. A Dispersão ignora a cobertura parcial colada no alvo e, além do alcance eficaz, causa metade do dano. Congelamento e Disrupção foram arquivadas. Numa Rajada dividida, o dado é um só e cada alvo usa a própria distância: a dispensa à queima-roupa e a desvantagem além do alcance eficaz são de cada um. Arma que também se arremessa é uma linha só no cartão de ataque, e quem ataca escolhe Corpo a corpo ou Arremesso ali; a ficha só mostra os dois danos.

Testado na mesa com `npm run check:vtt-arsenal` (Rajada, Dispersão, armas novas e renomeadas, compra no Mercado), `check-vtt-rajada`, `check-vtt-animacoes` e as partes de manobra e bolsa de `check-vtt-corpo`.

**Pronto quando:** toda arma do capítulo existe no VTT com dano, propriedades, alcance e modos iguais aos do livro.

## Fase 7. Áreas e coisas que ficam no mapa

Capacidades 8 e 11.

- [x] Ataque em área com arma, na mesma mira das magias: ponto ou cone de 45°, cortados pelas paredes, com um resultado por criatura.
- [x] Objetos que ficam: arma arremessada, mina, carga remota, filamento de arpão e de fixação, chão gelado e em chamas. A fumaça usa a Área do Ambiente.
- [x] Mina e carga podem ficar escondidas. Quem não sabe não recebe a posição, nem pela rede.
- [x] Cenas de `ATM`, `ATK` e `ATG`, o Clarão Difuso, o Ofuscador e a faca arremessada, também em `/dev/animacoes`.

**Decisões que valem para as próximas fases:**

- **Um jeito só de mirar.** Granada, cone e arpão num ponto usam a faixa de aviso e o cartão do painel de conjurar. Cada um é descrito em `combate/arsenalNoMapa.ts` com os mesmos campos de uma magia (`vertente: "arsenal"`), e passa pelo mesmo teste por criatura e pelo mesmo Desfazer. Uma habilidade de família com área entra ali.
- **O que o tiro faz depois.** `doTiroDe` diz o que cada arma ou flecha deixa. `acoes/tiroServidor.ts` aplica quando o golpe termina, e `voltarDoTiro` acha tudo pelo ataque. A tela de quem atira manda a área e quem está perto, porque o servidor não conhece as paredes.
- **Desfazer de área.** Nas armas, o Desfazer da faixa vale para o ataque inteiro, e não só para o alvo que está nela.
- **Arma arremessada.** Fica no chão até alguém pegar, por 1 PA. Um kit perde uma peça por arremesso. As da Revenant ainda voltam sozinhas: deixá-las no chão é do Retorno Vetorial, na fase 8.
- **Escondida.** É um registro que só o narrador e quem instalou podem ler, sem mudança no banco. Quando é revelada ou explode, passa para o mapa de todos. Nasce escondida para PN e à vista para PJ.
- **O que dispara sozinho** (mina, chão gelado, chão em chamas, filamento que rompe com 20 m) é visto pela tela do narrador. Com ela fechada, nada dispara.
- **Chão gelado e em chamas** duram até o começo do próximo turno de quem atirou. O Mar de Fogo é redondo, com 1 m de raio, e não o quadrado da prancheta: mostra só as casas que a regra pega. A autora confirmou o formato, a mina escondida de PN e o disparo só com a tela do narrador aberta.
- **Arremesso de granada.** CD 10. A falha desvia 1, 2 ou 3 m, numa das seis direções.

**Fica com o narrador:** a imunidade à Granada Irritante, os drones e robôs na PEM e a Percepção para achar a mina.

**Ficou de fora:** o ácido só fere quando estoura, porque a regra não diz que ele fica no chão. A mira em linha de 1 m existe (`linha` na descrição, com teste), mas nenhuma arma desta fase a usa: as que atravessam são da fase 8.

Testado na mesa com `SO=<parte> npm run check:vtt-arsenal-no-mapa` (granada, mina, carga, cone, arpao e faca), uma parte por vez.

**Pronto quando:** uma granada, uma mina, um cone e uma flecha de arpão foram usados, duraram o tempo certo e foram desfeitos.

## Fase 8. Famílias, Knockout e cristalídeo

Capacidades 9, 10 e 12. É a fase com mais regra nova; anda uma família por vez, regra e cena juntas.

- [x] Uso da habilidade gravado no ataque, com a escolha feita e o contador quando houver.
- [x] Ordem dos saltos e trajeto do projétil (10).
- [x] Flatline, Revenant, Striker, Sidewinder, Aftershock, Deadlock e Blackbloom.
- [x] As seis manobras Knockout, com o deslocamento parando na parede.
- [x] Wrecker e o objeto destruído no mapa (12).
- [x] As armas de energia que faltam: Feixe Concentrado, Disruptor, Varredura Voltaica e Neurochoque.
- [x] As dez cenas de cristalídeo. Munição Fantasma e Disparo Velado escondem o traço de quem não deve ver.

**Decisões que valem para a próxima fase:**

- **Onde está a regra.** `combate/familias.ts` diz que escolhas cada arma tem, quanto custam e o que mudam na conta. O cartão mostra essas escolhas (`HabilidadesDaArma.tsx`), o servidor confere de novo (`trocaActions.ts`), e o que sobra depois do golpe é de `acoes/habilidadeServidor.ts`. O ataque grava em `habilidade` o que foi escolhido.
- **O que a arma deixa** é um efeito da trilha com id `${workflowId}:nome`, então o Desfazer acha tudo pelo ataque. Contador (projéteis da Espectro, cargas da Voragem) é o campo `esferas`.
- **Desfazer em dois passos.** Desfazer o dano volta o ataque para antes do dano. O que se gastou para atacar (PA, projétil, carga, lâmina acesa) volta ao cancelar o ataque pela aba.
- **Cena de família.** `animacao/familias/` tem uma cena por arma, na mesma base (`base.ts`), e `qual.ts` escolhe pela arma e pela habilidade. A etiqueta leva `data-familia`, e o teste de mesa confere por ela que a cena tocou nas duas telas.
- **Segredo.** O registro de todos leva só o que todos podem saber (`armaUsada.slug = "velada"`). A arma do Disparo Velado e os pontos do Pulso Batedor vão em registros `gm` com o personagem de quem atirou: só ele e o narrador recebem.
- **Teste só de resistência.** No Impacto Sísmico quem está no cone só pode Resistir, sem gastar Reação. Outra área que peça isso usa `soResiste`.
- **Serpentina.** O segundo impacto é um golpe próprio, com a própria rolagem de dano e metade do valor.

**Escolhas do VTT, onde o livro não diz:**

- A chamada da Revenant usa Precisão. Uma Bateria Rúnica tem 3 cargas, como no catálogo, e cada uma devolve as 6 da Motosserra.
- Projéteis da Espectro só são contados em combate. Fora dele, ela está sempre cheia.
- O –1 do Disparo Velado entra sozinho na defesa e se ajusta pelo modificador.
- Objeto com 0 PD aparece partido e não protege mais, mas continua barrando a passagem até o narrador usar "Virar entulho".

**Fica com o narrador:** se a criatura é "viva", para a Colheita da Voragem; o abate de um PN sem ficha, para o Impulso da Frenesi; e a Ferida da Ruína quando um item de cura é usado num aliado pela ficha.

**Ficou de fora:** invisibilidade da Espectro, que não está na regra.

Testado na mesa com `SO=<parte> npm run check:vtt-familias`, com narrador e jogador, duas partes por vez no máximo. As partes são os nomes em `MONTAGEM`. A regra e as cenas têm `tests/unit/test-vtt-combate-familias.ts`.

**Pronto quando:** cada família foi jogada na campanha de teste com a própria habilidade.

## Fase 9. Magias de nível 3 ou mais

Capacidades 14, 15, 17 e o resto da 16.

- [x] Ler o texto de cada magia no Notion antes de escrever a regra.
- [x] Só alvo e efeito: Grito Psíquico, Assombrar, Gaiola de Pesadelos, Manada, Véu e Nublar.
- [x] Posição dos olhos no retrato (14), depois Marionete e Comando.
- [x] Reações na faixa aberta: Usurpação (Redirecionar) e Laplace.
- [x] Máquinas e aparelhos no mapa (17), depois Blackout, Redline e a parte de máquinas da fase 5.
- [x] Desenhar uma proposta para o que não tem prancheta: `PROPOSTA_ASSOMBRAR_E_SUBSTITUIR.html`, nesta pasta.
- [x] Ligar na mesa o **Substituir** da Usurpação e as **escolhas do Assombrar**, com as telas aprovadas da proposta.
- **Canal saiu do plano** por decisão da autora: não existe no livro 1.5, só no conteúdo antigo (`content/v12`).

**Onde está cada coisa:**

- **Regra.** `combate/magias3.ts` tem custos, alcances e testes. `combate/mente.ts` tem o que as Cognitivas mudam na vez de quem as carrega (Assombrar, Manada, Nublar, Véu).
- **Cenas.** `animacao/magias/cognitiva3.ts` e `sinaptica3.ts`. Quem decide a hora é `roteiroDasMagias.ts`.
- **Reações.** `acoes/reacaoServidor.ts` trata Hesitação, Pacote, Usurpação e Laplace. A ação guarda cada uma em `reacoes`, e o Desfazer é da própria Reação, na faixa.
- **Máquina.** É uma marca do narrador no cartão do token: Não, Operada ou Autônoma, com a CD do sistema. Fica em `estado.maquina`, na trilha, sem mudança no banco.
- **Olhos no retrato.** Ficam junto da moldura do token, também sem mudança no banco. Sem ajuste, valem 0,16 do raio acima do centro.

**Como cada uma funciona na mesa:**

- **Assombrar.** O dano, a sombra e a perda das Reações estão prontos. A regra de Fugir, Confrontar e Ignorar e da direção da sombra também (`assustarAction`). As telas ficam em `combate/Assombrar.tsx`: quem conjurou clica o lado no mapa e pode mudá-lo até o alvo responder; o alvo responde no turno dele. Fugir anda o Andar inteiro para longe da sombra e só aparece ligado quando há caminho livre; Confrontar paga o PA e rola no mesmo clique. Cada resposta tem Desfazer; a de um teste já rolado é do narrador.
- **Substituir.** `combate/substituir.ts` diz o que a máquina pode fazer (armas na mão, Mirar e Andar, até o PA já gasto; sem ficha, só Andar) e `combate/SubstituirNaMesa.tsx` tem o cartão, a mira e a linha com o Desfazer. A tela do narrador conduz a máquina. O Desfazer vale até o dano da ação nova sair.
- **Manada, Atração.** Quem foi pego tem a linha "Aproximar-se de X" no próprio cartão. Ela gasta 1 PA, e a tela do narrador leva o token. O +1 PA e o dano de quem vai contra o impulso entram sozinhos, com Desfazer próprio.
- **Gaiola, Manada e Marionete.** O teste repetido é um botão no cartão de quem está preso. O +1 da Gaiola a cada rodada entra sozinho.
- **Marionete e Comando.** Quem controla o token segue a ordem dita em voz alta. "Ordem cumprida" encerra o Comando.
- **Nublar.** Os protegidos esmaecem igual para todos. Quem age para fora aparece, e desfazer a ação devolve a proteção.
- **Laplace.** A animação toca só em quem conjurou. A Antecipação dá uma ação de até 1 PA sem custo antes do Liberar. O Segundo Desfecho rola outro dado, e quem reagiu escolhe qual vale.
- **Usurpação.** Só contra ataque de máquina, com um alvo e ainda sem defesa. Depois que ela pega, quem usurpou escolhe o novo alvo na faixa; a cena espera essa escolha.
- **Redline.** +1 PA por rodada. Quando acaba, a tela do narrador rola 1d6 nos PD da máquina.
- **0 PD.** Máquina fica "Inativa". O Último Ciclo guarda que já foi usado naquela cena.
- **Sinais no mapa.** Isolar e Blackout apagam os aparelhos. Os que a Sonda ainda não achou aparecem só para o narrador.

**Escolhas do VTT, onde o livro ou a prancheta não dizem:**

- Empate com a CD do sistema passa. O operador usa a Tecnomagia da ficha do próprio token.
- "Já usado nesta rodada" e "ciclo usado na cena" são aviso, e não trava.
- O +1 do Comando e o +2 da Marionete entram pelo ajuste do teste.
- No Grito, quem resistiu leva um tranco mais fraco e não perde a cor. Assombrar, Gaiola, Marionete e Usurpação resistidas usam a cena comum de quem resiste.
- O Segundo Desfecho começa valendo o maior dado, e não muda mais depois de uma Sobrecarga usada no ataque.

**Ficou de fora:**

- A etiqueta de preço, ao arrastar o token, não mostra o +1 PA da Manada. O custo é cobrado certo.
- Usurpação em ação que não é ataque.

Testado na mesa com `SO=cognitiva3` e `SO=sinaptica3 npm run check:combate-animacoes`, com `CASO=<nome>` para uma magia só, e `SO=magias CASO=<nome>` para cada cena nas duas telas. A regra tem `tests/unit/test-vtt-combate-nivel-3.ts`.

**Pronto quando:** as doze do livro têm regra, animação e desfazer, e as duas telas da proposta foram aprovadas e ligadas.

## Como conferir cada fase

- Página `/dev/animacoes`, como a `/dev/clima`: toca qualquer cena em qualquer instante, ao lado da prancheta e na mesma escala.
- Comparar por imagem, no mesmo instante, em pelo menos quatro momentos: disparo, impacto, etiqueta e fim. O `compare-board.mjs` mede texto e não serve para canvas.
- Teste do roteiro sem tela: cada tipo de troca ou conjuração resulta na cena certa.
- `npm run test:combate`, `npm run verify:structure` e TypeScript no fim da fase.
- Uma passada com narrador e jogador em dois navegadores: visão ligada, desfazer e recarregar no meio.
- Medir a fluidez com clima e visão ligados, porque as telas novas se somam às que já existem.

## Onde entra no código

Caminhos a partir de `src/features/vtt/`.

| O quê | Onde |
| --- | --- |
| Motores, cenas, relógio, roteiro e tabela de armas | `combate/animacao/` |
| As duas telas e a pose do token | `mapa/MapaHex.tsx` |
| Ligação com a mesa | `combate/MesaDeCombate.tsx` |
| Item, modo e propriedades no registro do ataque | `acoes/trocaActions.ts` |
| Propriedades de crítico junto do dano | `painel/acoes/combatePainel.ts` |
| Condição, empurrão e item solto | `acoes/corpoServidor.ts`, `combate/mira.ts` |
| Mira de área | `combate/mira.ts`, `combate/espalhar.ts` |

## Fora deste plano

O que o estudo deixou de fora continua fora: ataques de Ameaças, a Disrupção do Disruptor, magias na Trama e as magias de dados, conversa e memória.
