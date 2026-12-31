# Visão no mapa: interface

16/12/2026. Terceiro estudo da visão, depois de [ESTUDO_ILUMINACAO_E_VISAO.md](ESTUDO_ILUMINACAO_E_VISAO.md) e [ESTUDO_VISAO_REFERENCIAS.md](ESTUDO_VISAO_REFERENCIAS.md). A primeira versão aprovada tem cinco diferenciais: preparo em minutos, nenhuma fresta, sem espiar, grupo nunca se perde e ruído no escuro. Este estudo trata de onde as ferramentas moram e de como cada pessoa usa a visão na mesa.

## 1. Como a interface está hoje

**A barra do narrador tem 16 botões**, em três grupos:

| Grupo | Botões |
| --- | --- |
| Mesa | Menu da mesa |
| De todos | Interagir, Rolar dados, Áreas, Medir, Marcar, Desenhar, Texto |
| Do narrador | Rodadas, Adicionar token, Camadas, Terreno, Objetos, Imagens, Marcadores, Camada do narrador |

Os botões têm três naturezas misturadas:
- ferramenta que muda o clique no mapa (Medir, Terreno);
- janela (Camadas);
- modo que liga e desliga (Camada do narrador).

**Montar o lugar está espalhado** por Terreno, Objetos, Imagens e Camadas. O próprio código chama a imagem de cena de "mesma categoria de terreno e objetos".

**O mesmo efeito mora em ferramentas diferentes**, e a visão traria uma terceira:

| Efeito | Terreno | Objetos | Traço de visão (novo) |
| --- | --- | --- | --- |
| Impede passagem | "Bloqueado" | "Bloqueia movimento" | "Impede passagem" |
| Terreno difícil | "Difícil" | "Terreno projetado" | — |
| Cobertura | — | Grau de cobertura | — |
| Bloqueia visão | — | atalho opcional | Parede, porta fechada |

**Os nomes já colidem.** Objetos tem os modelos muro, porta, janela e grade. Uma ferramenta de visão com parede, porta e janela criaria duas portas para o mesmo vão: uma para o combate (cobertura, PD, bloqueio) e outra para a visão.

**Os padrões de tela diferem.** Terreno é uma barra estreita com três opções (Difícil, Bloqueado, Apagar). Objetos é uma janela com vitrine de modelos, ficha do selecionado e formulário de edição.

**O que se vê na mesa rodando** (campanha de teste, narrador, tela de notebook):
- A barra fica embaixo, na horizontal, e não cabe inteira: os últimos botões ficam cortados e é preciso rolar. Mais um botão de visão pioraria isso.
- Objetos é uma vitrine de um modelo por vez (1 de 11), com barras de Movimento, Cobertura e Durabilidade, uma fileira de ícones e o interruptor "Encaixar na grade".
- **Os muros já são traços na prática.** Com o encaixe desligado, muros e grades aparecem no mapa como peças longas em qualquer ângulo, seguindo o desenho. Falta só a opção de bloquear a visão. Isso reforça a opção B: a parede de visão pode ser o mesmo muro, e não uma segunda coisa desenhada por cima.

## 2. Como os outros organizam

### VTTs
- **Foundry (v13 e v14).** Organiza tudo por camada: uma coluna à esquerda com tokens, tiles, desenhos, paredes, luzes, sons, regiões e notas. Cada camada tem suas ferramentas, e só se mexe no que é da camada ativa.
  - **Paleta (v14).** Com algo selecionado, mostra os atributos e permite editar; sem seleção, mostra o padrão do próximo item; com vários selecionados, edita em lote.
  - **Lista lateral (v14).** Mostra tudo o que existe na camada ativa, com filtro.
  - **Regiões.** A camada de gabaritos de área vai sumir, absorvida por regiões com comportamentos: uma forma, vários efeitos.
  - É o mais poderoso e o mais citado como intimidador para quem começa.
- **Roll20.** Também organiza por camadas (mapa, tokens, narrador, iluminação).
  - As barreiras são desenhadas na camada de iluminação, pelo submenu da ferramenta de desenho (mão única, transparente).
  - Portas, janelas e luzes entram por uma ferramenta de colocar. A porta fica **ao lado** da barreira, não sobre ela. Seleção múltipla abre várias portas de uma vez.
  - "Estar na camada errada" é queixa recorrente nos fóruns.
  - O narrador vê o que um token vê com Ctrl+L.
- **Owlbear Rodeo.** É o mais enxuto e o mais citado como fácil.
  - Não tem ferramenta de parede: as paredes saem das formas de neblina.
  - A luz entra pelo menu do token ("Add Light"), com alcance, ângulo e borda.
- **Shard.** Junta linha de visão e revelação manual; a visão só atualiza no fim do movimento.

### Fora dos VTTs
- **Dungeondraft** (editor de mapas):
  - a parede é feita clique a clique, e terminar no primeiro ponto fecha a sala;
  - Backspace tira o último ponto, Shift curva o trecho e Ctrl continua a partir de uma ponta;
  - há um modo de editar pontos;
  - portas e janelas ficam **presas à parede** por padrão;
  - **fraco:** não faz junção em T, e editar os pontos apaga as portas da parede.
- **Dungeon Alchemist.** Paredes, portas e luzes saem do próprio mapa montado e chegam prontas ao VTT.
- **The Sims.**
  - O modo de construir é separado do modo de viver.
  - Há três vistas de parede (abaixadas, recortadas, levantadas), trocadas por tecla.
  - A porta é encaixada na parede.
- **LDtk** (editor de fases). Pinta-se a intenção ("parede", "água") e regras geram o desenho. Uma tecla mostra só a intenção, sem a arte.

**O que se aprende:**
- Escolher a camada antes de agir é o atrito mais citado.
- A tendência é uma coisa ter vários efeitos (regiões do Foundry, paleta única).
- O mais simples (Owlbear) é o mais elogiado.
- Os editores de mapa resolvem portas e salas melhor que os VTTs.

## 3. Princípios para a nossa

1. **Pelo lugar, não pela camada.** Clicar numa coisa seleciona aquela coisa; nunca é preciso escolher a camada antes.
2. **Uma coisa, um desenho.** A parede é desenhada uma vez e carrega tudo o que faz: visão, passagem e, se for decidido, cobertura.
3. **Começa no mínimo.** Traçar já é parede. A porta nasce com um clique na parede. Propriedades só aparecem ao selecionar.
4. **Só no contexto.** Sombra, "ver como" e explorado só existem com a visão ligada. Paredes, frestas e o olho de teste só aparecem enquanto se monta.
5. **Estado à vista.** Se a cena está com a visão ligada, isso aparece sempre, junto do chip da cena.
6. **O mapa é a interface.** Portas, pontos e o olho de teste ficam no mapa, não em formulários.

## 4. Onde mora "montar o lugar"

| Opção | Como fica | A favor | Contra |
| --- | --- | --- | --- |
| **A. Ferramenta Paredes** | Botão novo na barra. Muro, porta, janela e grade saem de Objetos e passam para ela; deixar nos dois criaria a porta duplicada. | Rápida; não mexe em Terreno nem no resto de Objetos; "só bloqueia o que foi desenhado" fica literal. | A barra cresce; continuam três jeitos de impedir passagem; Terreno, Objetos e Paredes seguem com telas diferentes. |
| **B. Montar único** | Um botão abre o Montar: catálogo de tudo o que se põe no lugar e um inspetor só. Terreno, Objetos e Paredes viram grupos dele. | Um modelo só na cabeça do narrador; acaba a duplicata; a barra perde um botão; mesma direção do Foundry. | Redesenho maior; traço, peça e área convivem no mesmo inspetor; mexe em ferramentas que já funcionam. |
| **C. Montar × Conduzir** | A barra inteira troca, como construir e viver no The Sims. | Separação mais limpa entre preparar e conduzir; cada barra fica curta. | Ajustar no meio da sessão pede troca de modo; risco de esquecer em que modo se está. |

**Recomendação: B.**
- É a única opção que resolve a raiz. Hoje o narrador precisa saber se uma coisa é "terreno" ou "objeto"; com a visão, precisaria saber também se é "traço".
- O momento favorece: o banco ainda não tem usuários reais, então mudar agora custa muito menos que depois.
- C fica como evolução, se a barra continuar crescendo.
- Para ter em mente: Áreas (gabaritos de efeito) e terreno pintado também são áreas com efeito, e o Foundry está juntando os dois. Não entra agora.

**Como seria o Montar (B):**
- **Catálogo** por grupos. Cada item já sabe como se desenha:
  - Estrutura (traço): parede, porta, janela, grade.
  - Obstáculos (peça): caixa, mesa, veículo, coluna, barricada, entulho, personalizado.
  - Terreno (pincel): difícil, bloqueado.
- **Inspetor único.** As mesmas linhas para qualquer coisa selecionada, e só aparecem as que valem para ela:
  - Visão: bloqueia ou deixa ver.
  - Passagem: livre, difícil ou bloqueia.
  - Cobertura: nenhuma, parcial, maior ou total.
  - PD.
  - Visível para a mesa.
  - Só em portas: aberta, fechada, trancada ou secreta.
- **Lote.** Seleção múltipla edita em lote, como a paleta do Foundry.
- **Planta.** Uma tecla esmaece a imagem e mostra só a estrutura, como a vista de intenção do LDtk. Serve para conferir o desenho.
- **Atalhos.** T e O continuam funcionando e abrem o Montar já no grupo certo.
- **Imagens** fica como está, com o Acervo. Pode entrar no Montar depois.

**Ponto a decidir no B: visão por padrão.** A regra da autora é que nada bloqueia a visão só por existir. Proposta:
- a Parede desenhada vem com "bloqueia visão" marcado, porque desenhá-la já é a configuração;
- peças e os muros que já existem nas cenas vêm desmarcados.

**Cobertura na parede.** O capítulo *Combate* define a cobertura total como a que "impede ataques direcionais através do obstáculo". Uma parede traçada poderia dar cobertura a quem está atrás dela. Isso muda a automação de regra e fica para decidir à parte.

## 5. A visão na interface, momento a momento

### Preparar (narrador)
- **Ligar a visão.** Um chip "Visão" ao lado do chip da cena, no rodapé do palco: apagado com a visão desligada, aceso com ela ligada. Ele abre um menu com "ver como" e "esquecer o explorado".
- **Desenhar paredes** (preparo em minutos):
  - clique põe ponto; duplo clique ou Enter termina; clicar no primeiro ponto fecha a sala;
  - Backspace tira o último ponto, Esc cancela e Shift trava o ângulo, o mesmo vocabulário da régua;
  - arrastar sem soltar desenha à mão livre, simplificada ao soltar;
  - **ímã:** a ponta gruda nas pontas existentes e no meio de outra parede, o que permite junção em T (o Dungeondraft não faz). Um anel mostra onde vai grudar, e Alt desliga o ímã;
  - começar numa ponta existente continua a mesma parede;
  - sala num gesto: arrastar desenha um retângulo de quatro paredes.
- **Portas e janelas.** Com Porta escolhida, clicar sobre uma parede abre o vão e põe a porta presa a ela.
  - Arrastar as pontas muda a largura.
  - Mover os pontos da parede leva a porta junto, ao contrário do Dungeondraft, que apaga a porta.
- **Editar.** Passar o mouse sobre a parede mostra os pontos. Arrastar move, clicar no meio de um trecho cria ponto e Delete apaga.
- **Nenhuma fresta.**
  - Só marca o que parece engano: duas pontas quase encostadas, ou uma ponta quase tocando outra parede.
  - O cabeçalho conta as frestas ("2 frestas"), e cada clique leva a câmera até uma. A marca oferece "Unir".
  - **Olho de teste:** um olho que se arrasta do cabeçalho para o mapa. Onde ele estiver, a sombra mostra ao vivo o que se vê dali. Some ao sair do Montar.

### Conduzir (narrador)
- O narrador vê tudo. O que nenhum jogador vê fica sob uma sombra translúcida.
- As paredes saem de vista. A camada "Paredes" entra no painel de Camadas, só para o narrador, para quem quiser vê-las durante o jogo.
- **Portas no mapa.** Um ícone no meio de cada porta mostra se está fechada, aberta ou trancada. Clique abre e fecha; o botão direito tranca, destranca e marca como secreta.
- **Ver como.** Escolhido no chip Visão. O palco mostra exatamente o que aquele jogador vê, com uma faixa "Vendo como [personagem] · Esc volta".
- **Ruído no escuro.** O ping do narrador (segurar o botão) numa área que nenhum jogador vê aparece para eles como ondas, sem o ponto colorido. Não precisa de botão novo.

### Descobrir (jogador)
- **Fora da visão:** escuro, sem desenho do mapa nem tokens.
- **Explorado:** mapa esmaecido, sem tokens.
- **Sem espiar:**
  - durante o arrasto a visão não muda, e o caminho aparece;
  - se o caminho cruza uma parede que impede passagem, ele aparece bloqueado, como a régua já mostra para terreno bloqueado;
  - ao soltar, a área se abre conforme o token anda.
- **Grupo nunca se perde.** Os tokens dos outros jogadores aparecem sempre como um anel discreto. Quando estão fora da tela, uma seta na borda aponta para cada um, e clicar nela leva a câmera até lá.
- **Portas.** Só aparecem quando estão na visão do jogador. Ele abre clicando, se a porta estiver destrancada e ao alcance do token. Trancada, a porta balança e mostra "Trancada".
- **Ruído:** ondas no escuro, que somem como o ping.

## 6. Onde fica melhor que os outros

| Momento | Nos outros | No Ruptura |
| --- | --- | --- |
| Preparar | Escolher a camada; desenhar parede e porta como peças soltas; no Roll20 a porta fica ao lado da barreira; a fresta só aparece jogando | Traçar já é parede; porta num clique, presa à parede; ímã com junção em T; frestas marcadas e olho de teste antes da sessão |
| Conduzir | Estado da visão escondido em configurações; prévia de um token por vez | Chip de visão sempre à vista; ver como; portas no mapa; ruído com o ping de sempre |
| Descobrir | Espiar ao arrastar; ninguém vê a frente da fila | A visão só muda ao soltar e acompanha a animação; aliados sempre marcados, com seta na borda |

## 7. Para a autora decidir

| # | Pergunta | Proposta |
| --- | --- | --- |
| 1 | Onde mora "montar o lugar"? | B: Montar único |
| 2 | No B, a Parede desenhada já vem bloqueando a visão? | Sim, porque desenhá-la é a configuração; peças e muros já existentes vêm desmarcados |
| 3 | Ruído no escuro: automático no ping do narrador, ou com uma tecla? | Automático |

## 8. Próximo passo

Pranchetas da fase 0, com as opções lado a lado:
1. Montar (B) e ferramenta Paredes (A), desenhando a mesma sala.
2. Narrador conduzindo: chip Visão, sombra, ver como e portas.
3. Jogador: escuro, explorado, aliado fora da tela e ruído.

## Referências

- [Foundry 14.355: paleta e lista lateral](https://foundryvtt.com/releases/14.355), [Foundry 14.349: gabaritos viram regiões](https://foundryvtt.com/releases/14.349), [Foundry: Walls](https://foundryvtt.com/article/walls/)
- [Roll20: Creating Light, Windows, and Barriers](https://help.roll20.net/hc/articles/360051768974), [Roll20: Placing Doors & Windows](https://help.roll20.net/hc/articles/11462645998999), [Roll20: Advanced Fog of War (Ctrl+L)](https://help.roll20.net/hc/articles/360037774493), [fórum do Roll20 sobre camadas](https://app.roll20.net/forum/permalink/12340830/)
- [Owlbear Rodeo: Realtime Dynamic Fog](https://blog.owlbear.rodeo/owlbear-rodeo-2-3-release-week-day-3/), [PC Gamer sobre o Owlbear](https://www.pcgamer.com/owlbear-rodeo-is-a-more-lightweight-virtual-tabletop-for-your-dandd-needs), [EN World: VTTs para quem começa](https://www.enworld.org/threads/lets-talk-virtual-tabletops.699984/)
- [Shard: Line of Sight (beta)](https://www.shardtabletop.com/howto/line-of-sight-beta)
- [Dungeondraft: Wall Tool](https://dungeondraft-encyclopaedia.gitbook.io/guide/all-the-tools/design-tab/wall-tool), [Dungeondraft: Portal Tool](https://dungeondraft-encyclopaedia.gitbook.io/guide/all-the-tools/design-tab/portal-tool)
- [Dungeon Alchemist: importador de níveis para o Foundry](https://foundryvtt.com/packages/da-level-importer)
- [The Sims 3: modo construir (Prima)](https://primagames.com/eguides/the-sims-3-eguide/essentials/creating-a-house/build-mode), [fórum sobre vistas de parede](https://forums.ea.com/discussions/the-sims-4-general-discussion-en/sims-1-type-cutaway-walls/309286)
- [LDtk: Auto layers](https://ldtk.io/docs/general/auto-layers)
- Regras: capítulo publicado *Combate* (1.5), seção Cobertura.
