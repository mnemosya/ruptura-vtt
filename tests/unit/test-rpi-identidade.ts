import assert from "node:assert/strict";
import { createInitialCharacter, normalizeCharacter, purchaseItem } from "../../src/lib/character";
import {
  aplicarComandoRpi, editarDossiePersonagem, lerCarteiraRpi, modeloDoRpi,
  readCharacterIdentity, reconciliarCarteiraRpi, RPI_INICIAL_ID, type ComandoRpi,
} from "../../src/lib/character/identity";

const quando = "2026-12-11T15:00:00Z";
const legado = {
  ...createInitialCharacter(null, "Iara"),
  metadados: { schema_version: 1, identidade: {
    nivel_rpi: "1", nome_registrado: "Ana", situacao_rpi: "sinalizado", sinalizado_por: "Estação Norte",
    credenciais: "Trânsito local", codinome: "Iara",
  } },
  escalpos_instalados: [
    { id: "compra-antiga", contentId: modeloDoRpi(2), instaladoEm: quando, desgaste: 2 as const },
    { id: "implante", contentId: "escalpos_neuroprocessador", instaladoEm: quando },
  ],
};
const ler = lerCarteiraRpi;
const cmd = (c: typeof legado | ReturnType<typeof createInitialCharacter>, comando: ComandoRpi) =>
  aplicarComandoRpi(c, comando, quando);
assert.equal(ler(legado).ativoId, RPI_INICIAL_ID);
assert.equal(ler(legado).registros.find(r => r.id === "compra-antiga")?.dados.situacao_rpi, "comprometido");
const semInicial = { ...legado, metadados: { schema_version: 1 }, escalpos_instalados: [
  ...legado.escalpos_instalados, { id: "segunda-compra-antiga", contentId: modeloDoRpi(2), instaladoEm: quando },
] };
assert.equal(ler(semInicial).ativoId, null, "carteira legada ambígua exige escolha");

const compra = purchaseItem({
  character: { ...legado, carteira: { aretz_informal: 2500, cdi: 0, cdi_craqueada: 0 } },
  item: { slug: modeloDoRpi(2), nome: "RPI Forjado", categoria: "escalpo", preco: 1000 } as Parameters<typeof purchaseItem>[0]["item"],
  quantidade: 2, walletId: "aretz_informal", nowIso: quando,
});
assert.equal(compra.ok, true);
assert.equal(compra.character.carteira?.aretz_informal, 500);
assert.equal(ler(compra.character).ativoId, RPI_INICIAL_ID);
const novos = ler(compra.character).registros.filter(r => r.nivel === 2 && r.id !== "compra-antiga");
assert.equal(new Set(novos.map(r => r.id)).size, 2);
assert(!compra.character.inventario?.some(i => i.itemSlug === modeloDoRpi(2)));

const comCompras = cmd(cmd(legado, { tipo: "registrar", id: "compra-a", nivel: 2 }), { tipo: "registrar", id: "compra-b", nivel: 2 });
assert.equal(ler(comCompras).ativoId, RPI_INICIAL_ID);
assert.equal(ler(comCompras).registros.length, 4);
assert.deepEqual(comCompras.escalpos_instalados?.map(i => i.id), ["implante"]);
const selecionado = cmd(comCompras, { tipo: "ativar", id: "compra-a" });
const mudanca = editarDossiePersonagem(selecionado, { nome_registrado: "Nome editado", credenciais: "Nova permissão", historia: "História", nivel_rpi: "3" }, RPI_INICIAL_ID, quando);
assert.equal(readCharacterIdentity(mudanca).nivel_rpi, "2", "editar o dossiê não altera o modelo");
assert.equal(readCharacterIdentity(mudanca).nome_registrado, undefined, "dossiê aberto antes da troca continua vinculado ao original");
const reativado = cmd(mudanca, { tipo: "ativar", id: RPI_INICIAL_ID });
assert.equal(readCharacterIdentity(reativado).nome_registrado, "Nome editado");
assert.equal(readCharacterIdentity(reativado).sinalizado_por, "Estação Norte");
assert.equal(readCharacterIdentity(reativado).credenciais, "Nova permissão");
assert.equal(readCharacterIdentity(reativado).historia, "História");
const editadoNoCartao = cmd(reativado, { tipo: "editar", id: RPI_INICIAL_ID, dados: { situacao_rpi: "comprometido" } });
assert.equal(readCharacterIdentity(editadoNoCartao).situacao_rpi, "comprometido");
const removido = cmd(editadoNoCartao, { tipo: "arquivar", id: RPI_INICIAL_ID, substitutoId: "compra-b" });
assert.equal(ler(removido).ativoId, "compra-b");
assert.equal(ler(removido).registros.find(r => r.id === RPI_INICIAL_ID)?.arquivado, true);
assert.equal(cmd(removido, { tipo: "ativar", id: RPI_INICIAL_ID }), removido);
const vazio = cmd(removido, { tipo: "arquivar", id: "compra-b" });
assert.equal(ler(normalizeCharacter(JSON.parse(JSON.stringify(vazio)))).ativoId, null);
assert.equal(readCharacterIdentity(vazio).nivel_rpi, undefined);
assert.equal(readCharacterIdentity(vazio).credenciais, undefined);

const minhaAba = cmd(comCompras, { tipo: "ativar", id: "compra-a" });
const outraAba = cmd(cmd(comCompras, { tipo: "registrar", id: "compra-remota", nivel: 3 }), { tipo: "editar", id: "compra-a", dados: { situacao_rpi: "sinalizado" } });
const conciliado = reconciliarCarteiraRpi(comCompras, minhaAba, outraAba);
assert.equal(ler(conciliado).ativoId, "compra-a");
assert.equal(readCharacterIdentity(conciliado).situacao_rpi, "sinalizado");
assert(ler(conciliado).registros.some(r => r.id === "compra-remota"));
console.log("Carteira RPI: migração, seleção única, dossiê vinculado, compra duplicada, arquivo e concorrência passaram.");
