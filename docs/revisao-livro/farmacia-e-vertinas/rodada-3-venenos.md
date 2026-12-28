# FARMÁCIA E VERTINAS · Rodada 3 · Venenos

Página no Notion: 28. FARMÁCIA E VERTINAS (https://app.notion.com/p/4310a136355281378b4acdc4c701bdf5)
Texto atual conferido com o Notion em 27/12/2026.
Situação: aprovada pela autora em 27/12/2026.

## Como aplicar

- Cada item traz o bloco ATUAL, copiado literalmente da página, e o bloco NOVO.
- Localize o bloco ATUAL e substitua pelo NOVO. Não reescreva nem "melhore" o texto.
- No item 3, a lista com marcadores vira quatro toggles, no formato das fichas da Farmácia.
- Preserve o que não aparece aqui: títulos, divisores e imagens.
- Se um bloco ATUAL não for encontrado exatamente, pare e avise; não adapte por conta própria.

### 1. Abertura da seção VENENOS

ATUAL

```
Os venenos podem ser aplicados por equipamentos compatíveis, como o Escalpo Beijo da Morte. O procedimento de aplicação e a CD do teste são determinados pelo equipamento ou efeito que o aplicar. Em uma falha, o alvo sofre o efeito indicado. Em sucesso, sofre metade do dano, arredondada para baixo, quando houver, e não recebe as Condições provocadas pelo veneno.
```

NOVO

```
Estes venenos só agem quando entram no organismo. Cada dose afeta uma criatura e pode ser aplicada de três formas:

- <b>Arma:</b> gaste <b><code>1 PA</code></b> para passar a dose em uma arma cortante ou perfurante de corpo a corpo, uma flecha ou um virote. O veneno afeta a primeira criatura que sofrer dano aos PV por essa arma ou munição. Se isso não acontecer até o fim da cena, a dose se perde.
- <b>Comida ou bebida:</b> gaste <b><code>1 PA</code></b> para misturar a dose a uma porção. O veneno afeta quem a consumir.
- <b>Equipamento:</b> siga a ficha dele. O Beijo da Morte, por exemplo, é um Escalpo que aplica o veneno ao beijar ou morder.

Cada arma, munição ou porção comporta uma dose por vez. Se o equipamento tiver uma CD própria, use a dele no lugar da CD da ficha do veneno.
```

### 2. Tabela de venenos

ATUAL

```
| Veneno | Efeito em falha | Raridade | Espaços | Preço (Ⱥ) |
| --- | --- | --- | --- | --- |
| Tóxico | 2d8 de dano tóxico e <b><code>Envenenado 1</code></b>. | Incomum | 1 (dose) | 100 |
| Paralisante | <b><code>Atordoado</code></b> até o final do próximo turno do alvo. | Incomum | 1 (dose) | 100 |
| Sonífero | <b><code>Inconsciente</code></b> por 1d4 rodadas. | Incomum | 1 (dose) | 150 |
| Letal | 3d10 de dano tóxico. | Incomum | 1 (dose) | 250 |
```

NOVO

```
| Veneno | Efeito em falha | Raridade | Espaços | Preço (Ⱥ) |
| --- | --- | --- | --- | --- |
| Letal | <b>1d10 de dano tóxico</b> e <b><code>Envenenado 3</code></b>. | Raro | 1 (até 3 doses) | 250 |
| Paralisante | <b><code>Atordoado</code></b> até o fim do próximo turno do alvo. | Incomum | 1 (até 3 doses) | 150 |
| Sonífero | <b><code>Inconsciente</code></b> por 10 minutos, até sofrer novo dano ou ser despertado. | Incomum | 1 (até 3 doses) | 150 |
| Tóxico | <b>1d8 de dano tóxico</b> e <b><code>Envenenado 1</code></b>. | Incomum | 1 (até 3 doses) | 100 |
```

### 3. LISTA DE VENENOS

ATUAL

```
- <b>TÓXICO</b>
  <p>
  <i>Incomum</i>
  </p>

  <p>
  <b>Efeito em falha:</b> 2d8 de dano tóxico e <b><code>Envenenado 1</code></b>.
  </p>

  <p>
  <b>Espaços:</b> 1 (dose)<br /><b>Preço:</b> 100 Ⱥ
  </p>
- <b>PARALISANTE</b>
  <p>
  <i>Incomum</i>
  </p>

  <p>
  <b>Efeito em falha:</b> o alvo fica <b><code>Atordoado</code></b> até o final de seu próximo turno.
  </p>

  <p>
  <b>Espaços:</b> 1 (dose)<br /><b>Preço:</b> 100 Ⱥ
  </p>
- <b>SONÍFERO</b>
  <p>
  <i>Incomum</i>
  </p>

  <p>
  <b>Efeito em falha:</b> o alvo fica <b><code>Inconsciente</code></b> por 1d4 rodadas.
  </p>

  <p>
  <b>Espaços:</b> 1 (dose)<br /><b>Preço:</b> 150 Ⱥ
  </p>
- <b>LETAL</b>
  <p>
  <i>Incomum</i>
  </p>

  <p>
  <b>Efeito em falha:</b> 3d10 de dano tóxico.
  </p>

  <p>
  <b>Espaços:</b> 1 (dose)<br /><b>Preço:</b> 250 Ⱥ
  </p>
```

NOVO

```
<toggle>
<b>LETAL</b>

<i>Raro</i>

Toxina sintética que interrompe a respiração celular e compromete um órgão vital após o outro. O organismo não a elimina sem tratamento. É produzida sob encomenda em laboratórios clandestinos, quase sempre para assassinatos.

<b>Efeito:</b> o alvo faz um teste de <b><code>Vigor</code></b> contra CD 10. Em caso de falha, sofre <b>1d10 de dano tóxico</b> e recebe <b><code>Envenenado 3</code></b>. Em sucesso, sofre só metade do dano, arredondada para baixo.

<b>Uso:</b> <b><code>1 PA</code></b>, em arma, flecha, virote, comida ou bebida

<b>Usos:</b> 1

<b>Espaços:</b> 1 (até 3 doses)

<b>Preço:</b> 250 Ⱥ
</toggle>

<toggle>
<b>PARALISANTE</b>

<i>Incomum</i>

Neurotoxina de ação rápida que bloqueia a transmissão de impulsos entre o cérebro e a musculatura. O corpo trava por alguns segundos, embora a vítima permaneça consciente. É empregada em capturas e sequestros, quando o alvo precisa ser levado com vida.

<b>Efeito:</b> o alvo faz um teste de <b><code>Vigor</code></b> contra CD 10. Em caso de falha, fica <b><code>Atordoado</code></b> até o fim de seu próximo turno.

<b>Uso:</b> <b><code>1 PA</code></b>, em arma, flecha, virote, comida ou bebida

<b>Usos:</b> 1

<b>Espaços:</b> 1 (até 3 doses)

<b>Preço:</b> 150 Ⱥ
</toggle>

<toggle>
<b>SONÍFERO</b>

<i>Incomum</i>

Sedativo concentrado, derivado de anestésicos hospitalares, que reduz a atividade cerebral até a perda de consciência. Costuma ser desviado de clínicas e vendido a quem precisa passar por um guarda ou retirar alguém de um lugar sem alarde.

<b>Efeito:</b> o alvo faz um teste de <b><code>Vigor</code></b> contra CD 10. Em caso de falha, fica <b><code>Inconsciente</code></b> por 10 minutos, até sofrer novo dano ou até alguém despertá-lo com <b><code>Interagir 1 PA</code></b>.

<b>Uso:</b> <b><code>1 PA</code></b>, em arma, flecha, virote, comida ou bebida

<b>Usos:</b> 1

<b>Espaços:</b> 1 (até 3 doses)

<b>Preço:</b> 150 Ⱥ
</toggle>

<toggle>
<b>TÓXICO</b>

<i>Incomum</i>

Mistura de resíduos industriais e peçonhas sintéticas que corrói os tecidos e contamina a corrente sanguínea. Barata e fácil de produzir, circula em ampolas sem rótulo nos mercados noturnos.

<b>Efeito:</b> o alvo faz um teste de <b><code>Vigor</code></b> contra CD 10. Em caso de falha, sofre <b>1d8 de dano tóxico</b> e recebe <b><code>Envenenado 1</code></b>. Em sucesso, sofre só metade do dano, arredondada para baixo.

<b>Uso:</b> <b><code>1 PA</code></b>, em arma, flecha, virote, comida ou bebida

<b>Usos:</b> 1

<b>Espaços:</b> 1 (até 3 doses)

<b>Preço:</b> 100 Ⱥ
</toggle>
```

## Mudanças de regra aprovadas

Já estão nos blocos NOVO.

- **Itens 1 e 3, aplicação:** veneno em arma cortante ou perfurante de corpo a corpo, flecha, virote, comida ou bebida, por `1 PA`, com `Vigor` contra CD 10. Equipamento com CD própria usa a dele.
- **Itens 2 e 3, Letal:** de 3d10 para 1d10 e `Envenenado 3`; de Incomum para Raro.
- **Itens 2 e 3, Paralisante:** de 100 para 150 Ⱥ.
- **Itens 2 e 3, Sonífero:** de 1d4 rodadas para 10 minutos, até o alvo sofrer novo dano ou ser despertado com `Interagir 1 PA`.
- **Itens 2 e 3, Tóxico:** de 2d8 para 1d8, com `Envenenado 1`.
- **Itens 2 e 3, doses:** os quatro ocupam 1 Espaço a cada 3 doses do mesmo veneno, como aprovado na rodada 1.

## Para outros capítulos

- **16. PERIGOS E AMBIENTES, INTOXICAÇÃO:** a tabela dá `Lento` ou `Imobilizado` às substâncias paralisantes, e o veneno Paralisante causa `Atordoado`. Incluir `Atordoado` nessa linha.
- **26. ESCALPOS, Beijo da Morte:** nada a mudar. Ele mantém a CD 11 própria.
- **VTT:** aplicar uma dose em arma ou munição ainda não existe como ação. As doses entram no ajuste de carga anotado na rodada 1.
