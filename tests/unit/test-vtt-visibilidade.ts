/** Visibilidade no token: marcas que convivem e o que cada teste sugere. */
import { comMarca, lerVisibilidade, mesmasMarcas, visibilidadeNoTeste } from "../../src/lib/vtt/visibilidade";

let passou = 0, falhou = 0;
function ok(nome: string, cond: boolean) {
  if (cond) { passou++; console.log(`  ok   ${nome}`); } else { falhou++; console.log(`  FALHA ${nome}`); }
}
const soma = (l: ReturnType<typeof visibilidadeNoTeste>) => l.reduce((s, x) => s + (x.valor ?? 0), 0);
const olhos = (o: object = {}) => [{ contentId: "escalpos_olhos_de_vigilia", desgaste: 0, ...o }];

ok("coluna ausente é null, vazia é lista vazia", lerVisibilidade(undefined) === null && lerVisibilidade([])?.length === 0);
ok("valor desconhecido é ignorado e a ordem é fixa", lerVisibilidade(["nevoa", "x", "iluminacao_baixa"])?.join() === "iluminacao_baixa,nevoa");
ok("as duas luzes juntas: vale a escuridão", lerVisibilidade(["iluminacao_baixa", "escuridao"])?.join() === "escuridao");
ok("ligar escuridão tira iluminação baixa e mantém névoa", comMarca(["iluminacao_baixa", "nevoa"], "escuridao", true).join() === "escuridao,nevoa");
ok("ligar iluminação baixa tira escuridão", comMarca(["escuridao"], "iluminacao_baixa", true).join() === "iluminacao_baixa");
ok("desligar volta ao que era", comMarca(comMarca(["nevoa"], "escuridao", true), "escuridao", false).join() === "nevoa");
ok("ligar de novo não duplica", comMarca(["nevoa"], "nevoa", true).length === 1);
ok("comparação", mesmasMarcas(["nevoa"], ["nevoa"]) && !mesmasMarcas(["nevoa"], []) && !mesmasMarcas(["nevoa"], ["escuridao"]));

ok("Percepção em iluminação baixa: −1", soma(visibilidadeNoTeste(["iluminacao_baixa"], { periciaId: "percepcao" })) === -1);
ok("névoa não pesa em Percepção", visibilidadeNoTeste(["nevoa"], { periciaId: "percepcao" }).length === 0);
ok("disparo com as duas: −3", soma(visibilidadeNoTeste(["iluminacao_baixa", "nevoa"], { periciaId: "balistica", aDistancia: true })) === -3);
ok("Precisão solta conta como disparo", soma(visibilidadeNoTeste(["nevoa"], { periciaId: "precisao" })) === -2);
ok("golpe corpo a corpo não sugere nada, nem com Precisão", visibilidadeNoTeste(["iluminacao_baixa", "nevoa"], { periciaId: "precisao", aDistancia: false }).length === 0);
ok("outras perícias e atributo puro não sugerem", visibilidadeNoTeste(["iluminacao_baixa", "escuridao"], { periciaId: "vontade" }).length === 0
  && visibilidadeNoTeste(["iluminacao_baixa"], { periciaId: null }).length === 0);
const esc = (p: Parameters<typeof visibilidadeNoTeste>[1], e?: Parameters<typeof visibilidadeNoTeste>[2]) => visibilidadeNoTeste(["escuridao"], p, e)[0];
ok("escuridão avisa e não soma", esc({ periciaId: "percepcao" }).valor === undefined && esc({ periciaId: "percepcao" }).detalhe === "Se depende só da visão, falha"
  && esc({ periciaId: "balistica", aDistancia: true }).detalhe!.startsWith("Posição desconhecida"));
ok("Olhos de Vigília enxergam na escuridão", esc({ periciaId: "percepcao" }, olhos()).detalhe!.startsWith("Olhos de Vigília"));
ok("Olhos de Vigília danificados não valem", esc({ periciaId: "percepcao" }, olhos({ desgaste: 1 })).detalhe!.startsWith("Se depende"));
ok("Filtro Atmosférico tira o −2 da névoa; sem ele, não", soma(visibilidadeNoTeste(["nevoa"], { periciaId: "balistica" }, olhos({ modulos: [{ itemSlug: "escalpos_filtro_atmosferico" }] }))) === 0
  && soma(visibilidadeNoTeste(["nevoa"], { periciaId: "balistica" }, olhos())) === -2);

console.log(`\n${passou} ok, ${falhou} falha(s).`);
process.exit(falhou ? 1 : 0);
