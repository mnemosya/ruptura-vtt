# PRD — ORGANIZADOR DA CAMPANHA

**Projeto:** Ruptura VTT
**Versão:** 0.1 (em construção, por partes)
**Data:** 05 de dezembro de 2026
**Status:** Rascunho. Substitui a interface de CONT-03 e revê a taxonomia de CONT-01.
**Escopo desta versão:** o narrador escreve no Organizador; o jogador lê na aba Arquivo (Parte 7).

Este PRD é escrito por partes. Cada parte fecha as próprias decisões antes da próxima começar. O design de verdade vem depois do PRD.

| Parte | Assunto | Estado |
|---|---|---|
| 1 | Visão geral e Sessões | **Decidida** (5/12) |
| 2 | Editor de blocos (`/`) e Markdown | **Decidida** (5/12) |
| 3 | Menções (`@`) entre páginas | **Decidida** (5/12) |
| 4 | PN/PJs e vínculo com ficha | **Decidida** (5/12) |
| 5 | Handouts (props) | **Decidida** (5/12) |
| 6 | Lugares, Anotações e regras das listas | **Decidida** (5/12) |
| 7 | O que o jogador vê (aba Arquivo) | **Decidida** (6/12) |

---

## 1. VISÃO GERAL

### 1.1 O problema

A versão de CONT-03 é um cadastro: cinco tipos, três estados, lista com filtros e um formulário com Salvar. O narrador não usa um cadastro. Ele precisa de um caderno da campanha, onde escreve rápido, acha rápido e liga uma coisa à outra sem preencher campos.

### 1.2 Princípio

**Escrever é o trabalho; organizar vem de graça.** Cada página é um documento livre, com um editor de blocos no estilo do Notion. A estrutura vem do menu onde a página está e das menções no texto, não de formulários.

Toda página tem uma **visibilidade**, que é configuração dela: **Privada** (só o narrador) ou **Pública** (a mesa toda ou só quem o narrador escolher). Para ter o segredo e a versão que a mesa conhece do mesmo assunto, o narrador **duplica** a página e deixa a cópia pública.

### 1.3 Os cinco menus

O Organizador tem cinco menus. Cada um é uma lista de páginas, e toda página usa o mesmo editor (Parte 2).

| Menu | O que guarda | Particularidade |
|---|---|---|
| **Sessões** | Uma página por sessão de jogo | Criada sozinha quando a sessão começa; também pode ser criada à mão (seção 2) |
| **PN/PJs** | Personagens do narrador e dos jogadores | Pode ser associada a uma ficha (Parte 4) |
| **Handouts** | O que vai ser entregue à mesa | Imagem ou texto feito para ser mostrado (Parte 5) |
| **Lugares** | Locais da campanha | — |
| **Anotações** | Tudo o que não é das outras quatro | — |

### 1.4 Decisões já tomadas

- **Visibilidade é da página inteira**, não de parágrafo: Privada ou Pública, e na Pública, para todos ou para jogadores escolhidos. Não existe "revelar parágrafo".
- **Duplicar página** existe em todos os menus. É como se faz uma versão para a mesa a partir das notas privadas.
- **A visibilidade aparece sempre**: na linha da lista e no cabeçalho da página, com quem pode ler ("Privada", "Pública · todos", "Pública · Iara, Maru").
- **Toda página aceita importar Markdown** (`.md`), convertido para os blocos do editor (Parte 2).
- Os jogadores leem as páginas públicas na aba **Arquivo** do painel lateral (Parte 7).
- **Preparar sessão é anotação.** Não existe sessão criada antes de acontecer. Quem quer preparar a próxima escreve em Anotações.
- **Toda página pode citar qualquer outra**, de qualquer menu, com `@` (Parte 3).
- **Sem etiquetas, estados ou campos por tipo** nesta versão. O menu já diz o que a página é.
- **Nada do que existe precisa ser preservado.** Não há usuários reais, então tabelas, telas e a taxonomia de CONT-01 podem ser refeitas.

---

## 2. PARTE 1 — SESSÕES

### 2.1 O que é

Cada sessão de jogo tem uma página no menu Sessões. O cabeçalho dela é preenchido pelo sistema: **número**, **data** e **quem estava presente**. O corpo é livre, escrito com o editor da Parte 2, e serve tanto para preparar quanto para anotar durante e depois.

### 2.2 Criação automática

- Quando o narrador **inicia a sessão online** na mesa, a página da sessão é criada.
- Nasce com:
  - **número**: o próximo da campanha (a 1ª, a 2ª, …);
  - **data**: o dia e a hora do início;
  - **presentes**: preenchidos ao longo da sessão (2.4);
  - **título**: "Sessão N", que o narrador pode trocar.
- Uma sessão online cria **uma** página, nunca duas, mesmo com reconexões ou dois cliques seguidos em Iniciar.
- Quando a sessão é **encerrada** (pelo narrador ou por inatividade), a página registra a hora de fim.
- **Retomar:** se o narrador iniciar de novo **até 2 horas** depois do encerramento, é a mesma sessão. A presença soma e a hora de fim passa a ser a do novo encerramento.
- **Por engano:** uma sessão iniciada e encerrada em poucos minutos também cria página. O narrador a exclui se quiser.

**O que já existe no banco** (0137 e 0146): a sessão online, o encerramento por inatividade, a criação idempotente da entrada narrativa e o acúmulo de participantes a cada batimento. Falta o **número da sessão** e a **hora de fim** na página.

### 2.3 Criação manual

- O menu Sessões tem **Nova sessão**.
- Serve **só** para registrar sessão que **já aconteceu** fora do VTT (presencial, outro programa). Não existe sessão criada antes para ser preenchida depois.
- O narrador escolhe a data e marca os presentes à mão.

### 2.4 Presentes

- **Quem conta:** quem esteve conectado em qualquer momento da sessão, com a hora em que foi visto pela primeira e pela última vez. Regra de CONT-04, mantida.
- **Quem está com "Aparecer offline" não entra.** Regra de PRES-01, mantida.
- **O narrador entra sempre**, como autor.
- **Correção manual:** o narrador pode tirar ou acrescentar alguém, e a correção fica marcada como manual. Regra de CONT-04, mantida.
- **O que aparece na página:** a pessoa e o personagem que ela usou ("Iara Souza · Teodoro Brandt"), porque o personagem é o que se lembra da história.

### 2.5 Numeração

- O número é **a ordem por data** e se ajusta sozinho. Registrar depois uma sessão presencial anterior renumera as seguintes; excluir uma sessão também.
- O narrador pode marcar uma sessão como **"não conta"** (sessão zero, teste). Ela continua na lista, sem número, e não empurra a contagem.

### 2.6 Lista do menu Sessões

- Ordem: da mais recente para a mais antiga.
- Cada linha mostra número, título e data.
- A sessão em andamento fica marcada como ao vivo.
- **Só o narrador vê o menu Sessões** nesta versão.

### 2.7 Decisões da Parte 1 (05/12/2026)

| Pergunta | Decisão |
|---|---|
| Sessão preparada antes de acontecer | Não existe. Preparação é Anotação. |
| Numeração | Ordem por data, ajusta sozinha; "não conta" para sessão zero ou teste. |
| Presença | Pessoa e personagem. |
| Iniciada por engano | Cria página; o narrador exclui. |
| Retomar depois de cair | Mesma sessão se reiniciar em até 2 horas; a presença soma. |
| Jogador vê o menu Sessões | Não, nesta versão. |

### 2.8 Critérios de aceite da Parte 1

- Iniciar a sessão online cria exatamente uma página em Sessões, com número, data e título padrão.
- A lista de presentes inclui quem passou pela sessão a qualquer momento, sem quem estava invisível, e com o narrador.
- O narrador cria uma sessão à mão, com data no passado, e marca presentes.
- O narrador corrige a presença, e a correção fica registrada como manual.
- Encerrar a sessão registra a hora de fim na página.
- Reiniciar até 2 horas depois do encerramento continua a mesma página; depois disso, cria outra.
- Registrar uma sessão com data anterior renumera as seguintes; excluir uma renumera as seguintes; "não conta" tira o número sem afetar as outras.
- Iniciar e encerrar em poucos minutos cria página, que pode ser excluída.

---

## 3. PARTE 2 — EDITOR DE BLOCOS

### 3.1 O que é

Um editor só, igual em todas as páginas dos cinco menus, nos documentos de Handout e nas duas pontas do Markdown. A página é uma sequência de **blocos**; cada bloco é um parágrafo, um título, um item de lista, uma tabela, uma imagem ou um divisor. O modelo é o do Notion: escrever primeiro, formatar sem tirar a mão do teclado.

### 3.2 Blocos

| Bloco | Atalho ao digitar no começo da linha | Observação |
|---|---|---|
| Texto | (padrão) | Bloco em que toda linha nova começa |
| Título 1, 2, 3 | `# `, `## `, `### ` | |
| Lista com marcadores | `- ` ou `* ` | Aninha com Tab, até 3 níveis |
| Lista numerada | `1. ` | A numeração se refaz sozinha; aninha até 3 níveis |
| Lista de tarefas | `[] ` ou `[ ] ` | A caixa marcada fica salva; item feito fica esmaecido; aninha até 3 níveis |
| Tabela | só pelo `/` | Ver 3.5 |
| Divisor | `---` | |
| Recolher | só pelo `/` | Uma linha que abre e fecha o conteúdo de dentro; nasce fechado |
| Destaque | só pelo `/` | Caixa com ícone, para regra da casa ou aviso |
| Citação | `> ` (como no Markdown) | Fala de NPC, trecho de documento |
| Código | ` ``` ` | Texto em fonte monoespaçada, sem destaque de sintaxe |
| Imagem | só pelo `/`, colar ou arrastar | Ver 3.6 |
| Menção | `@` em qualquer ponto do texto | Detalhada na Parte 3 |

### 3.3 O menu `/`

- Digitar `/` em qualquer ponto abre o menu de blocos junto do cursor.
- **Filtra enquanto se digita**, em português e com apelidos: `/tit`, `/h1`, `/lista`, `/tarefa`, `/todo`, `/img`, `/tab`.
- Setas escolhem, Enter aplica, Esc fecha e deixa o `/` como texto.
- Em linha vazia, o bloco escolhido substitui a linha. Em linha com texto, o bloco novo entra logo abaixo.

### 3.4 Teclado e mouse

- **Enter** cria um bloco novo do mesmo tipo em listas, e de texto nos demais. Enter numa linha de lista vazia sai da lista.
- **Shift+Enter** quebra a linha dentro do mesmo bloco.
- **Backspace** no começo de um bloco vazio apaga o bloco; no começo de um bloco com conteúdo, transforma-o em texto e depois o junta ao de cima.
- **Tab / Shift+Tab** aninha e desaninha itens de lista, até 3 níveis.
- **Alça ⋮⋮** à esquerda de cada bloco, ao passar o mouse: arrastar para reordenar; clicar abre o menu do bloco (Transformar em…, Duplicar, Excluir).
- **⌘Z / ⌘⇧Z** desfazem e refazem, inclusive mover e excluir bloco.
- **Formatação no texto:** negrito (⌘B), itálico (⌘I), tachado e link, por atalho ou pela barrinha que aparece ao selecionar texto. Sem cores.
- Selecionar vários blocos (arrastar ou Shift+clique na alça) permite mover, excluir ou copiar todos de uma vez.

### 3.5 Tabela

- Nasce com 3 colunas e 3 linhas, a primeira como cabeçalho.
- Botões nas bordas para acrescentar linha e coluna; menu da linha ou coluna para excluir e mover.
- Célula aceita texto, formatação de texto e menção. Não aceita outro bloco dentro.
- Tab anda de célula em célula; Tab na última célula cria uma linha.
- Sem mesclar células e sem fórmulas.

### 3.6 Imagem

- Entra por `/imagem`, colando uma imagem da área de transferência ou arrastando um arquivo para a página.
- Usa o pipeline de imagens que o VTT já tem: armazenamento privado por campanha, conversão para WebP, limite de 10 MB, SVG e GIF recusados (0099).
- Legenda opcional abaixo.
- **Três tamanhos**, escolhidos no menu do bloco: pequeno, médio e largura toda.
- Clicar abre a imagem grande.

### 3.7 Salvamento e conflito

- **Salva sozinho**, enquanto se escreve, sem botão Salvar. O cabeçalho da página mostra o estado: "Salvando…", "Salvo".
- Sem conexão, o texto continua editável e salva quando a conexão volta.
- **Só o narrador edita** nesta versão, então não há edição simultânea entre pessoas. Se a mesma página estiver aberta em duas abas e as duas mudarem, a segunda a salvar avisa que a página mudou e oferece recarregar.

### 3.8 Markdown

**Importar**
- Fica no menu de cada lista ("Importar .md") e dentro de uma página vazia.
- Dá para subir vários arquivos de uma vez; cada um vira uma página no menu escolhido, com o nome do arquivo como título.
- `#`, `##`, `###` viram títulos; `-` e `1.` viram listas (com os níveis de recuo); `- [ ]` e `- [x]` viram tarefas; `>` vira citação; blocos entre ` ``` ` viram código; tabelas, `---` e imagens com link entram como blocos. Negrito, itálico, tachado e link são preservados.
- `[[Nome]]` do Obsidian vira menção se existir página com esse nome; senão, fica como texto.
- Recolher e Destaque não existem em Markdown puro: na exportação, Recolher sai como título seguido do conteúdo, e Destaque sai como citação começando com o ícone.
- Imagens locais (`![](imagem.png)`) não vêm junto com o `.md`: entram como bloco de imagem vazio, para o narrador subir.
- O que não tem bloco (HTML, nota de rodapé) entra como texto puro, sem se perder.

**Exportar**
- De uma página ou de um menu inteiro (um `.zip` com um `.md` por página).
- As menções saem como `[[Nome]]`, para voltar a ser menção numa importação.
- Imagens saem como link.

**Ida e volta:** exportar uma página e importá-la de novo tem de dar a mesma página, bloco por bloco, em todos os blocos da tabela 3.2 menos Recolher e Destaque, que voltam como título e citação.

### 3.9 Fora desta versão

- Colunas lado a lado, cores de texto e de fundo, incorporar vídeo ou site, comentários e edição simultânea entre pessoas.
- Destaque de sintaxe no bloco de código.
- **Melhoria futura: histórico de versões** (voltar a página para como estava em outro dia). Nesta versão, o desfazer cobre os erros do momento.

### 3.10 Decisões da Parte 2 (05/12/2026)

| Pergunta | Decisão |
|---|---|
| Formatação no texto | Negrito, itálico, tachado e link, com barrinha ao selecionar. Sem cores. |
| Blocos extras | Entram Recolher, Destaque, Citação e Código. |
| Listas aninhadas | Sim, com Tab, até 3 níveis. |
| Histórico de versões | Melhoria futura, fora desta versão. |
| Tamanho da imagem | Pequeno, médio e largura toda. |

### 3.11 Critérios de aceite da Parte 2

- Todos os blocos de 3.2 são criados pelo `/` e pelos atalhos de começo de linha.
- Listas aninham até 3 níveis com Tab e voltam com Shift+Tab.
- Recolher nasce fechado e abre e fecha com um clique.
- Negrito, itálico, tachado e link funcionam por atalho e pela barrinha de seleção.
- O menu `/` filtra por nome e apelido, e funciona só com teclado.
- Enter, Shift+Enter, Backspace, Tab e desfazer se comportam como em 3.4.
- Blocos são reordenados arrastando a alça, e o menu do bloco transforma, duplica e exclui.
- Imagem entra por `/`, colar e arrastar, troca entre os três tamanhos e recusa SVG, GIF e arquivo acima de 10 MB.
- A página salva sozinha, mostra o estado do salvamento e não perde texto quando a conexão cai.
- Importar e exportar Markdown seguem 3.8, e a ida e volta preserva a página.

---

## 4. PARTE 3 — MENÇÕES

### 4.1 O que é

Menção é o link entre páginas. Qualquer página, de qualquer menu, pode citar qualquer outra. É o que substitui as "relações" da versão antiga: ninguém liga uma coisa à outra num formulário; a ligação nasce quando o narrador escreve o nome.

### 4.2 Como se cita

- `@` em qualquer ponto do texto (também em célula de tabela, item de lista, citação e documento de Handout) abre a busca junto do cursor. `/menção` faz o mesmo.
- A busca olha **todos os cinco menus e as cenas do mapa** (4.9) ao mesmo tempo, sem diferenciar acento nem maiúscula: `@vesna` acha "Vesna Okafor".
- Cada resultado mostra o ícone do menu e o nome; páginas de PN/PJ mostram também o retrato. Sessões aparecem como "Sessão 7 · 04/11/2026".
- Sem nada digitado, a lista mostra as páginas abertas por último.
- Setas escolhem, Enter insere, Esc fecha e deixa o `@` como texto.

### 4.3 Como a menção aparece

- Uma etiqueta dentro do texto, com o ícone do menu e o **nome atual** da página.
- **Passar o mouse** mostra uma prévia: nome, menu, visibilidade e as primeiras linhas (com retrato, se for PN/PJ).
- **Clicar** abre a página no Organizador, com um botão Voltar para a página de onde se veio.

### 4.4 "Mencionada em"

- No fim de toda página há a seção **Mencionada em**, montada sozinha: a lista das páginas que citam esta, cada uma com o trecho em volta da menção.
- Sessões aparecem primeiro, da mais recente para a mais antiga. É assim que se responde "em que sessões esse NPC apareceu?" sem ninguém ter anotado isso.
- A seção não é editável e não entra na exportação Markdown.

### 4.5 Quando a página citada muda

- **Renomeada:** todas as menções passam a mostrar o nome novo.
- **Duplicada:** as menções continuam apontando para a original. A cópia começa sem nenhuma "Mencionada em".
- **Excluída:** a menção fica no texto, apagada, com o último nome que a página teve, e a prévia diz que a página foi excluída. Desfazer a exclusão devolve o link.
- **Página de personagem trocada** (personagem morreu, Parte 4): as menções antigas continuam no personagem antigo.

### 4.6 Menção e visibilidade

A regra fica registrada aqui porque o narrador escreve hoje o que o jogador vai ler na Parte 7:

- O jogador só abre a página citada se puder lê-la. Se não puder, vê o nome como texto comum, sem link e sem prévia.
- Em "Mencionada em", o jogador só vê as páginas que pode ler.
- O nome em si não é escondido: se o narrador escreveu o nome numa página pública, esse nome já é público.

### 4.7 Markdown

- Exportar: a menção sai como `[[Nome]]`.
- Importar: `[[Nome]]` vira menção se houver **uma** página com esse nome. Se não houver nenhuma, ou houver mais de uma, fica como texto, e a importação termina com a lista dos nomes que não viraram menção.

### 4.8 Criar página pela menção

- Digitar `@Nome` quando não existe página com esse nome mostra, no fim da busca, **"Criar Nome em…"** com os menus PN/PJs, Lugares, Anotações e Handouts.
- A página nasce vazia e **Privada**, e a menção já fica no texto.
- Sessões ficam de fora: só nascem da sessão online ou do registro manual.

### 4.9 Cenas do mapa

As cenas do VTT (as do Gerenciador de Cenas) também podem ser citadas. Não viram um menu do Organizador: continuam vivendo no Gerenciador, e a menção só aponta para elas.

- **Na busca:** aparecem com o ícone de cena, a miniatura e a pasta onde estão. Cenas arquivadas aparecem no fim, marcadas.
- **A etiqueta** mostra o nome atual da cena; renomear a cena atualiza as menções.
- **Prévia:** miniatura, nome, pasta, e se é a cena que os jogadores estão vendo agora.
- **Clicar** abre a cena no mapa só para o narrador, sem levar os jogadores. Levar a mesa para lá continua sendo feito no Gerenciador.
- **"Mencionada em" da cena:** cena não tem página, então a lista das páginas que a citam fica no menu do cartão da cena, no Gerenciador.
- **Cena duplicada:** as menções continuam na original. **Arquivada:** a menção funciona normalmente e a prévia diz que está arquivada. **Excluída:** a menção fica apagada com o último nome, como em 4.5.
- **Jogador** vê o nome da cena como texto comum, sem link e sem prévia.
- **Markdown:** exporta como `[[Nome]]`; ao importar, `[[Nome]]` também procura entre as cenas, com a mesma regra de nome único de 4.7.
- **Criar pela menção** não cria cena: cena nasce no Gerenciador.

### 4.10 Decisões da Parte 3 (05/12/2026)

| Pergunta | Decisão |
|---|---|
| Criar página pela menção | Sim, como em 4.8. |
| Nomes repetidos | Permitidos. A busca mostra o menu e o começo do texto para diferenciar; duplicar gera "Nome (cópia)". |
| Citar um título dentro da página | Fora desta versão. |
| Cenas podem ser citadas? | Sim (4.9). Clicar abre a cena só para o narrador; levar a mesa continua no Gerenciador. |
| Grafo de ligações | Melhoria futura: uma tela que desenha as páginas como pontos e as menções como linhas, para ver a rede da campanha de uma vez. |

### 4.11 Critérios de aceite da Parte 3

- `@` e `/menção` abrem a busca em qualquer bloco que aceite texto, e a busca cobre os cinco menus e as cenas do mapa, sem diferenciar acento e maiúscula.
- Clicar numa menção de cena abre a cena no mapa só para o narrador; o cartão da cena no Gerenciador lista as páginas que a citam.
- A etiqueta mostra o nome atual da página; renomear atualiza todas as menções.
- Passar o mouse mostra a prévia; clicar abre a página com Voltar.
- "Mencionada em" lista toda página que cita esta, com trecho, e se atualiza ao incluir ou remover uma menção.
- Excluir a página deixa a menção apagada com o último nome; desfazer devolve o link.
- Importar Markdown com `[[Nome]]` sem página, ou com nome repetido, deixa texto e lista esses nomes ao terminar.
- `@` com um nome sem página oferece criar em PN/PJs, Lugares, Anotações ou Handouts; a página nasce vazia e Privada, com a menção já no texto.

---

## 5. PARTE 4 — PN/PJS

### 5.1 O que é

Uma página por personagem da campanha, de jogador (PJ) ou do narrador (PN). A página **nasce sozinha** da ficha e já traz o que o jogador escreveu na Forja. O narrador não preenche nada para ela existir; só escreve o que quiser acrescentar.

A página tem duas partes:
- **Cabeçalho**, ligado à ficha e sempre atual. Não é editável na página.
- **Corpo**, que é do narrador, com o editor da Parte 2.

### 5.2 Quando a página nasce

| Origem | Quando |
|---|---|
| PJ feito na Forja | Quando o personagem é selado e entra na campanha. Rascunho não gera página. |
| Personagem trazido de outra campanha ("Trazer existente") | Quando a cópia entra nesta campanha. A página é nova; a da outra campanha não é copiada. |
| PN criado com ficha pelo narrador | Quando a ficha é criada. |
| PN sem ficha | À mão, com "Nova página" no menu PN/PJs. Pode ganhar ficha depois (5.5). |
| Personagens que já estavam na campanha | Ganham página também: as que faltam são criadas de uma vez, sem passo do narrador. Todo personagem que existe aparece em PN/PJs. |

**Uma ficha, uma página.** A mesma ficha nunca gera duas páginas.

### 5.3 Cabeçalho (ao vivo)

- Retrato, nome e codinome.
- Marca **PJ** ou **PN**; para PJ, o nome do jogador.
- Classe · vertente · rank.
- Região e antecedente.
- Botão **Abrir ficha**.

Se a ficha muda (novo retrato, subiu de rank, trocou o codinome), o cabeçalho muda junto.

**Título da página = nome do personagem.** Renomear na ficha renomeia a página, e as menções acompanham (Parte 3). Numa página com ficha o título não é editável à parte. PN sem ficha tem título livre.

### 5.4 Corpo inicial

Copiado da ficha **uma vez**, quando a página nasce, já em blocos:

| Da Forja | Vira |
|---|---|
| Conceito | Título "Conceito" + texto |
| Aparência | Título "Aparência" + texto |
| Relato | Título "Relato" + texto |
| Qualidades | Título "Qualidades" + lista com o nome de cada uma |
| Complicações | Título "Complicações" + lista com o nome de cada uma |

- Campo vazio na Forja não gera bloco.
- Depois disso o corpo é do narrador: mudar a ficha não muda o corpo, e editar o corpo não muda a ficha.

### 5.5 Associar e desassociar ficha

- Uma página **sem ficha** tem o botão **Associar ficha**, que lista os personagens da campanha.
- Se a ficha escolhida já tem página (a que nasceu sozinha), essa página automática vai para a lixeira, e as menções a ela passam a apontar para esta. O corpo desta página fica como está.
- Ao associar, o título passa a ser o nome do personagem e o cabeçalho aparece.
- **Desassociar** tira o cabeçalho e devolve o título livre. A página e o corpo ficam.

### 5.6 Visibilidade inicial

- PJ nasce **Pública · todos**: a mesa já conhece os personagens dela.
- PN nasce **Privada**.
- Depois, o narrador muda como em qualquer página (Parte 1).

### 5.7 Quando a ficha deixa de existir

- **Ficha excluída ou personagem fora da campanha:** a página fica. O cabeçalho mostra o último nome e diz que a ficha não existe mais; o resto do cabeçalho some.
- **Personagem morreu e o jogador fez outro:** a ficha nova gera página nova. A antiga fica como estava, com as menções dela.

### 5.8 A lista de PN/PJs

- Cada item mostra retrato, nome e a marca PJ ou PN.
- Filtro no topo: **Todos · PJs · PNs**.
- Ordem, fixar, busca e lixeira seguem a Parte 6.
- Excluir a página manda só a página para a lixeira; a ficha não é tocada.

### 5.9 Jogador

O jogador dono **não edita** a página nesta versão. Se ela for pública, ele a lê na aba Arquivo (Parte 7).

### 5.10 Decisões da Parte 4

| Pergunta | Decisão |
|---|---|
| A página nasce sozinha? | Sim, de toda ficha que entra na campanha (05/12/2026). |
| O que vem da ficha | Cabeçalho ao vivo + corpo copiado uma vez (05/12/2026). |
| Visibilidade inicial | PJ Pública · todos; PN Privada (05/12/2026). |
| Personagem novo | Página nova (05/12/2026). |
| Jogador edita? | Não, nesta versão (05/12/2026). |
| Personagens que já estavam na campanha | Todo personagem que existe tem página: as que faltam são criadas de uma vez (05/12/2026). |
| Título | Acompanha o nome da ficha (05/12/2026). |
| Associar ficha que já tem página | A automática vai para a lixeira e as menções passam para esta (05/12/2026). |
| Rascunho da Forja | Só gera página quando selado (05/12/2026). |

### 5.11 Critérios de aceite da Parte 4

- Selar um personagem na Forja, trazer um de outra campanha ou criar um PN com ficha gera uma página em PN/PJs, sem nenhum passo do narrador.
- Abrir o Organizador numa campanha que já tem personagens cria uma página para cada um, uma única vez.
- O cabeçalho reflete na hora mudanças de retrato, nome, codinome, classe, vertente, rank, região e antecedente.
- O corpo inicial tem só os blocos dos campos preenchidos na Forja; editar a ficha depois não altera o corpo.
- Associar uma ficha a um PN manual leva a página automática para a lixeira e religa as menções.
- Excluir a ficha deixa a página com o último nome e o aviso no cabeçalho.

---

## 6. PARTE 5 — HANDOUTS

### 6.1 O que é

Handout é **prop**: um objeto da ficção que os personagens encontram, como uma carta, um log de terminal, um dossiê ou uma foto. Não é a versão pública de uma página: é uma coisa que o narrador **entrega**.

Por isso handout **não tem** o seletor Privada/Pública. Quem vê é quem recebeu.

### 6.2 Formatos e peles

Todo handout é um **documento** mostrado com uma **pele**, que diz o que ele é na ficção. Imagem também é uma pele. A pele é escolhida ao criar o handout.

**Como se edita** (regra do narrador que não preenche formulário):
- **Editar e Ver.** O cabeçalho do handout tem os modos **Editar** e **Ver**. No Ver, o documento aparece exatamente como o jogador recebe, sem nenhum controle.
- **Tudo é editável no próprio documento.** Todo texto visível se edita clicando e digitando ali mesmo, inclusive rótulos, cabeçalhos e textos que parecem fixos (ex.: "visto por último", "Total", "Anexo 1", "CAM 04"). Não existe texto de enfeite travado.
- **Partes repetidas.** Balões, falas, linhas, itens, campos e parágrafos mostram, ao passar o mouse, os botões arrastar, remover e as ações próprias da parte (ex.: trocar o lado do balão, marcar como apagada, inserir trecho inaudível). No fim do documento, a linha **Adicionar** traz as partes daquela pele.
- **Fotos.** Toda foto aceita imagem própria: Enviar, Do acervo, Enquadrar e Remover.
- **Calculado é sugestão.** O total do recibo soma os itens, mas aceita outro valor; aí aparece "Digitado · a soma dá …" com **Usar a soma**.
- **Barra de aparência.** No modo Editar, uma barra colada no topo do documento mostra a pele e os ajustes. Cada ajuste usa o controle do seu tipo: menu para várias opções, botões lado a lado para duas, amostras para cor, interruptor para ligar ou desligar. Os ajustes são atalhos: escolher o tipo do cartaz ou o carimbo preenche o texto, que continua editável.
- **Trocar de pele.** A troca só oferece peles da mesma família, para o conteúdo não virar outra coisa. **Texto livre:** Papel, Terminal, Dossiê, E-mail, Jornal, Édito, Cartaz. **Com estrutura própria:** Mensagem, Transcrição, Recibo, Credencial, Imagem. Para levar o texto a uma pele de outra família, **Novo handout a partir deste** cria outro handout com o texto como rascunho; o original fica como está.

| Pele | Família | Para quê | Partes que se adicionam | Ajustes da barra | Automático |
|---|---|---|---|---|---|
| **Papel** | texto livre | carta, bilhete, diário | parágrafo, rasura, assinatura | folha: carta, pautada, bilhete ou **rúnica** · tinta (cor) · letra: cursiva ou de forma · gasto | dobras pelo tamanho |
| Papel · **rúnico** | texto livre | tela tecnomágica descartável (item Papel rúnico) | parágrafo, rasura, assinatura | folha | — |
| **Terminal** | texto livre | tela, log de sistema | linha, tarja, prompt | cor: verde, âmbar ou branco · cursor | — |
| **Dossiê** | texto livre | ficha corporativa, relatório | campo, parágrafo, tarja, assinatura | carimbo (preenche o texto) · tinta do carimbo · foto | — |
| **E-mail** | texto livre | correspondência | parágrafo, assinatura | marca (preenche o texto) · anexo | — |
| **Jornal** | texto livre | notícia, manchete | parágrafo, intertítulo | foto · uma ou duas colunas | manchete começa com o nome do handout |
| **Édito** | texto livre | ordem oficial, decreto | título, parágrafo | brasão: Império, Consórcio ou nenhum · cor do selo | — |
| **Cartaz** | texto livre | procurado, recompensa, propaganda, aviso | nome, linha | tipo (preenche o título e as cores) · foto · desbotado | — |
| **Mensagem** | estrutura | conversa de celular, chat interceptado | balão do contato, balão seu, data | confirmação: visto, entregue ou nenhuma | confirmação no último balão seu |
| **Transcrição** | estrutura | áudio gravado, escuta, interrogatório | fala, ação | tempos | — |
| **Recibo** | estrutura | nota, manifesto, ingresso | item, observação | papel térmico ou nota | total somado dos itens (sugestão) |
| **Credencial** | estrutura | crachá, cartão de acesso, identidade | linha do verso | cor da faixa · foto | — |
| **Imagem** | estrutura | foto, planta, mapa | — | filtro: foto, câmera de segurança ou polaroide | — |

Valores em dinheiro nos exemplos usam **aretz**, a moeda do jogo.

### 6.3 O que vai para o jogador

- **O narrador pode editar o handout a qualquer momento**, inclusive depois de entregue. Quem recebeu sempre vê a versão atual.
- A pele também pode ser trocada a qualquer momento, dentro da mesma família (ver 6.2).
- Menções dentro do documento chegam ao jogador como texto comum, sem link (regra 4.6).

### 6.4 Como chega à mesa

O narrador escolhe, e pode usar mais de um com o mesmo handout. Os destinatários são sempre **personagens** (PJs da campanha).

**1. Mostrar ao grupo**
- Abre o handout na tela de quem está na mesa. É o momento da revelação, todo mundo vê junto.
- Pede confirmação antes: a janela diz em que telas vai abrir, quem está fora e vê ao entrar, e que todos os PJs passam a ter o handout. O botão é **Mostrar agora**.
- Cada jogador fecha quando quiser.
- Vale para **o grupo inteiro**, esteja online ou não: todos os PJs da campanha passam a ter o handout. Quem não estava na mesa vê um aviso quando entrar.

**2. Deixar no mapa**
- O narrador arrasta o handout da lista para a cena. Vira um **pino de handout**: um losango pequeno, sem ícone e igual para qualquer pele, por onde de tempos em tempos passa um reflexo. No hover ele cresce, acende e mostra o nome. ("Marcador" fica reservado para os relógios da mesa.)
- O pino pode ficar **escondido** até o narrador soltar: só o narrador vê, em contorno laranja e sem reflexo. Clicar abre o menu Mostrar aos jogadores / Abrir no Organizador / Tirar do mapa.
- Visível, o jogador clica e abre. O personagem de quem abriu guarda o handout.
- O pino fica no mapa até o narrador tirar. Tirar o pino não tira o handout de quem já abriu.

**3. Entregar a um personagem**
- O narrador escolhe um ou mais personagens. O handout fica guardado com eles, e o jogador recebe um aviso: "Você recebeu: Nome do handout".

**Liberar para mais gente**
- Handout que só alguns têm (entregue a um personagem, ou encontrado no mapa) pode ser **liberado** depois pelo narrador, quando ele quiser: para outros personagens escolhidos ou para o grupo inteiro.
- Liberar para o grupo funciona como "Mostrar ao grupo" sem abrir na tela: todos passam a ter, com aviso.

### 6.5 Registro das entregas

- Na página do handout, a seção **Entregas** lista, sozinha: para quem, como (mostrado ao grupo, no mapa, entregue, liberado), quando e em que sessão.
- A página da **sessão** ganha uma seção automática **Handouts**, com o que foi entregue naquela sessão e para quem. Como "Mencionada em", não é editável e não entra na exportação.

### 6.6 Entregue não volta

- Não existe retirar um handout de quem recebeu.
- Excluir o handout (Parte 6) manda a página do narrador para a lixeira; quem recebeu continua com a última versão.

### 6.7 Onde o jogador relê

Na aba **Arquivo** do painel lateral (Parte 7).

### 6.8 Fora desta versão

- Áudio, vídeo e PDF como handout.
- Handout com senha ou trancado até uma condição.
- Peles criadas pelo narrador.
- Efeitos de entrada (texto que "digita" no Terminal, papel que desdobra): melhoria futura.

### 6.9 Decisões da Parte 5

| Pergunta | Decisão |
|---|---|
| Handout é página pública? | Não, é prop (05/12/2026). |
| Formatos | Documento com pele; 12 peles, Imagem incluída, e Papel com folha rúnica (05/12/2026). |
| Edição das peles | Modos Editar e Ver; tudo editável no próprio documento; partes com adicionar, remover e arrastar; barra de aparência colada no documento; troca de pele só dentro da família, e "Novo handout a partir deste" entre famílias (06/12/2026). |
| Como chega | Mostrar ao grupo, Deixar no mapa, Entregar a um personagem (05/12/2026). |
| Quem recebeu mantém acesso | Sim (05/12/2026). |
| Retirar ou destruir | Não existe (05/12/2026). |
| Seletor Privada/Pública | Handout não tem; quem vê é quem recebeu, e Mostrar ao grupo, Entregar e Liberar abrem para mais gente (05/12/2026). |
| Editar depois de entregue | Sim; quem recebeu vê sempre a versão atual (05/12/2026). |
| Abrir pelo mapa | O personagem de quem abriu guarda (05/12/2026). |
| Mostrar ao grupo com gente fora da mesa | Vale para o grupo inteiro; quem não estava vê aviso ao entrar (05/12/2026). |
| Confirmação do Mostrar ao grupo | Sim: abre em tela de quem está na mesa e não volta, por isso pede confirmação (05/12/2026). |
| Handout que só alguns têm | O narrador libera para outros personagens ou para o grupo quando quiser (05/12/2026). |
| Registro na sessão | Seção automática "Handouts" na página da sessão (05/12/2026). |
| Handout no mapa | Pino de handout: losango pequeno com reflexo, sem ícone, igual para todas as peles; nome no hover. Escondido em laranja, só para o narrador (06/12/2026). |

### 6.10 Critérios de aceite da Parte 5

- Criar documento (com pele) ou imagem no menu Handouts; a pele aparece já ao escrever.
- "Mostrar ao grupo" abre o handout na tela de quem está na mesa e dá o handout a todos os PJs da campanha, inclusive os ausentes, que veem aviso ao entrar.
- "Liberar" dá a outros personagens, ou ao grupo, um handout que só alguns tinham.
- O pino no mapa respeita escondido e visível; abrir pelo mapa guarda o handout com o personagem de quem abriu.
- Editar um handout entregue muda o que quem recebeu vê.
- A seção Entregas e a seção Handouts da sessão se preenchem sozinhas.
- Excluir o handout não tira o acesso de quem recebeu.

---

## 7. PARTE 6 — LUGARES, ANOTAÇÕES E REGRAS DAS LISTAS

Lugares e Anotações usam o mesmo editor das outras páginas e não têm cabeçalho especial. O que esta parte decide é como as cinco listas se organizam: ordem, busca, páginas dentro de páginas, fixar, preparar a próxima sessão e excluir.

### 7.1 Lugares

- Uma página por lugar: cidade, distrito, nave, estação, prédio, sala.
- **Lugar dentro de lugar:** uma página pode ficar dentro de outra (a sala dentro do prédio, o prédio dentro do distrito). Basta arrastar uma página da lista para cima de outra, ou criar com "Nova página dentro".
- **Até 3 níveis.** A lista mostra a árvore recolhida; a seta abre e fecha cada nível.
- A página de dentro aparece no fim da página de fora, como uma lista de links ("Lugares aqui dentro"), gerada sozinha.
- Mover para fora: arrastar de volta para a raiz da lista.

### 7.2 Anotações

- Tudo que não é sessão, personagem, handout ou lugar: preparo, facções, linha do tempo, regras da casa, ideias soltas.
- **Página dentro de página**, igual a Lugares, até 3 níveis (ex.: "Facções" com uma página para cada facção).
- **Preparar a próxima sessão:** botão no topo de Anotações que cria a página **"Preparo — Sessão N"**, com N = número da próxima sessão. Nasce vazia e Privada. Se ela já existe, o botão abre a que existe. Quando a sessão N acontece, o preparo continua em Anotações; a página da sessão ganha um link para ele no topo.

### 7.3 Regras comuns às cinco listas

**Ordem**
- Padrão: **editada por último** primeiro. Opção de trocar para **A–Z**; a escolha vale por menu e fica salva.
- **Sessões** tem ordem própria (mais recente primeiro, como na Parte 1) e não muda.

**Fixar**
- Qualquer página de qualquer menu pode ser **fixada** no topo da lista. Fixadas ficam num grupo à parte, na ordem em que foram fixadas.

**Busca**
- Cada menu tem um campo de busca que procura no **título e no texto** das páginas daquele menu.
- Uma **busca geral** no topo do Organizador procura nos cinco menus ao mesmo tempo, com o menu de cada resultado ao lado. Sem diferenciar acento e maiúscula, como a busca do `@`.

**Páginas dentro de páginas**
- Só em **Lugares** e **Anotações**. PN/PJs, Sessões e Handouts são listas planas.

**Lixeira**
- Excluir manda a página para a **lixeira**, em qualquer menu. Ela fica lá **30 dias** e depois some de vez.
- Na lixeira: **Restaurar** (volta ao lugar de antes, inclusive dentro da página de fora, se ela ainda existir) ou **Excluir de vez**, com confirmação.
- Excluir uma página com páginas dentro leva as de dentro junto; restaurar traz todas de volta.
- **Sessão excluída** sai da numeração (as seguintes renumeram); restaurada volta e a numeração se ajusta de novo.
- **Handout excluído** que já foi entregue continua com quem recebeu (Parte 5: entregue não volta).
- **PN/PJ excluído:** só a página vai para a lixeira; a ficha não é tocada.
- Menções a uma página na lixeira ficam apagadas, como na Parte 3; restaurar devolve o link.

### 7.4 Fora desta versão

- **Modelos de página** (começar uma página a partir de um esqueleto pronto): melhoria futura.
- Etiquetas, filtros por campo, visão em quadro ou tabela das listas.
- Mover página entre menus (ex.: uma Anotação virar Lugar): melhoria futura.

### 7.5 Decisões da Parte 6 (05/12/2026)

| Pergunta | Decisão |
|---|---|
| Página dentro de página em Lugares e Anotações? | Sim, até 3 níveis, arrastando. |
| Fixar no topo? | Sim, em todos os menus. |
| Botão "Preparar próxima sessão"? | Sim, em Anotações, criando "Preparo — Sessão N". |
| Lixeira de 30 dias? | Sim, em todos os menus. |
| Ordem padrão das listas? | Editada por último, com opção A–Z. |

### 7.6 Critérios de aceite da Parte 6

- Arrastar uma página de Lugares ou Anotações para cima de outra a coloca dentro dela; um 4º nível é recusado.
- A página de fora lista as de dentro no fim, sozinha.
- O botão de preparo cria "Preparo — Sessão N" com o número certo, ou abre a que já existe.
- Fixar e desafixar funcionam em todos os menus; a ordem escolhida (recente ou A–Z) fica salva por menu.
- A busca do menu acha por título e texto; a busca geral acha nos cinco menus e diz de qual menu é cada resultado.
- Excluir manda à lixeira; restaurar devolve ao mesmo lugar, com as menções religadas e a numeração de sessões ajustada; após 30 dias a página some de vez.

---

## 8. PARTE 7 — O QUE O JOGADOR VÊ (ABA ARQUIVO)

### 8.1 Onde fica

- Uma aba **Arquivo** no painel lateral da mesa, ao lado do Chat. Só o jogador tem a aba; o narrador usa o Organizador.
- A aba é a lista. Clicar num item abre a **leitura por cima do mapa**, com o painel e o chat ainda à mão. Fecha com Esc, com o X ou clicando fora.
- A aba mostra quantos itens novos há.

### 8.2 A lista

- Quatro grupos, nesta ordem: **Handouts**, **PN/PJs**, **Lugares**, **Anotações**. Grupo vazio não aparece.
- **Handouts:** os que algum personagem do jogador tem, do mais recente ao mais antigo, com a pele e a sessão em que chegou.
- **Páginas:** só as Públicas que o jogador pode ler (para todos ou com ele entre os escolhidos). Lugares e Anotações mantêm a árvore: a página de dentro aparece recuada abaixo da de fora, se o jogador puder ler as duas.
- **Sessões não aparecem** para o jogador.
- Uma busca no topo procura no título e no texto, sem diferenciar acento e maiúscula.

### 8.3 A leitura

- **Handout:** o documento com a pele, exatamente como no "Ver" do narrador, e a linha de como chegou ("Mostrado ao grupo · Sessão 13", "Entregue a Maru · Sessão 12", "Encontrado no mapa").
- **Página:** título, tipo (Lugar, Anotação, PN, PJ) e o texto, sem nenhum controle de edição.
- **Menções:** a página que o jogador pode ler vira link e abre na mesma leitura. A que ele não pode ler, e a cena do mapa, aparecem como texto comum (regras 4.6 e 4.9).
- **"Lugares aqui dentro"** e **"Mencionada em"** aparecem no fim, só com o que o jogador pode ler.

### 8.4 Novo e Mudou

- **Novo:** item que o jogador ainda não abriu. Some ao abrir.
- **Mudou:** página que o narrador editou desde a última vez que o jogador leu. Ao abrir, uma faixa avisa, e os parágrafos novos ou alterados vêm marcados. A marca some quando o jogador fecha ou abre outra página.
- O que foi lido é guardado por conta, não por aparelho.

### 8.5 Decisões da Parte 7 (06/12/2026)

| Pergunta | Decisão |
|---|---|
| Onde o jogador lê? | Aba Arquivo no painel lateral, com leitura por cima do mapa (direção E8-B). |
| O jogador vê Sessões? | Não. |
| Menção a página que ele não lê | Texto comum, sem link. |
| Marcas | Novo (nunca aberto) e Mudou (editado desde a última leitura), com o trecho marcado. |
| O narrador tem a aba? | Não; ele usa o Organizador. |

### 8.6 Critérios de aceite da Parte 7

- O jogador vê na aba Arquivo os handouts dos seus personagens e só as páginas Públicas que pode ler, nos quatro grupos, sem Sessões.
- Tornar uma página Privada a tira da lista do jogador; torná-la Pública para ele a põe na lista com a marca Novo.
- Menção a página que o jogador não lê aparece como texto comum; "Mencionada em" só lista o que ele lê.
- Editar uma página já lida mostra Mudou na lista e marca os parágrafos alterados na leitura; ao reabrir, a marca não aparece mais.
- O narrador vê a aba Arquivo como espelho (13/12): os handouts que algum PJ tem, com quem está, e as páginas públicas, sem selos de Novo e Mudou.
