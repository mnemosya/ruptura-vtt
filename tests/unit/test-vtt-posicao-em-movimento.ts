/** Posição ao vivo de um token andando. Uso: npx tsx tests/unit/test-vtt-posicao-em-movimento.ts */
import { hexParaPixel } from "../../src/lib/vtt/hex";
import { interpolarMovimento, type MovimentoVisualToken } from "../../src/features/vtt/dominio/animacaoToken";
import { criarRastreadorDeMovimento } from "../../src/features/vtt/dominio/posicaoEmMovimento";

let passou = 0, falhou = 0;
const ok = (nome: string, cond: boolean, det = "") => { if (cond) { passou++; console.log(`ok - ${nome}`); } else { falhou++; console.error(`FALHA - ${nome} ${det}`); } };
const mov = (movementId: string, rota: { q: number; r: number }[], inicio: number): MovimentoVisualToken => ({
  movementId, tokenId: "t", rota, pesos: rota.slice(1).map(() => 1), inicio, duracao: (rota.length - 1) * 110,
  origem: rota[0], destino: rota[rota.length - 1],
});
const reta = [0, 1, 2, 3, 4].map((q) => ({ q, r: 0 }));

{
  const r = criarRastreadorDeMovimento(), m = mov("a", reta, 1000);
  const p0 = r.posicao(m, 1000), meio = r.posicao(m, 1220), fim = r.posicao(m, 1440);
  ok("no início está na origem, não no destino", Math.abs(p0.q) < 1e-6 && !p0.concluido);
  ok("no meio do tempo está no meio da rota", Math.abs(meio.q - 2) < 1e-6 && !meio.concluido, JSON.stringify(meio));
  ok("no fim está exatamente no destino", fim.q === 4 && fim.r === 0 && fim.concluido);
}
{
  const r = criarRastreadorDeMovimento(), m = mov("a", [...reta, { q: 4, r: 1 }, { q: 4, r: 2 }], 0);
  const iguais = [0, 90, 200, 333, 470, 600].every((t) => {
    const p = r.posicao(m, t), a = hexParaPixel({ q: p.q, r: p.r }, 26), b = interpolarMovimento(m, t, 26);
    return Math.hypot(a.x - b.x, a.y - b.y) < 1e-6;
  });
  ok("acompanha a animação do token, curva inclusive", iguais);
}
{
  const r = criarRastreadorDeMovimento();
  const antes = r.posicao(mov("a", reta, 0), 110);
  const novo = mov("b", [{ q: 4, r: 0 }, { q: 4, r: 1 }, { q: 4, r: 2 }], 110);
  const logo = r.posicao(novo, 110);
  ok("movimento novo em pleno voo parte de onde o token está, sem pular", Math.abs(logo.q - antes.q) < 1e-6 && Math.abs(logo.r) < 1e-6, JSON.stringify(logo));
  const fim = r.posicao(novo, 330);
  ok("e termina no destino novo", fim.q === 4 && fim.r === 2 && fim.concluido);
}
{
  const r = criarRastreadorDeMovimento();
  r.posicao(mov("a", reta, 0), 440);
  r.manterSo(new Map());
  const p = r.posicao(mov("b", [{ q: 9, r: 0 }, { q: 10, r: 0 }], 5000), 5000);
  ok("token parado é esquecido: o próximo movimento segue a própria rota", Math.abs(p.q - 9) < 1e-6);
}
{
  // MOLA ao vivo: segue o alvo sem pular e nunca conclui sozinha.
  const viva: MovimentoVisualToken = { ...mov("vivo:a:t", [{ q: 0, r: 0 }, { q: 3, r: 0 }], 0), duracao: 0, mola: { resposta: 0.3, aoVivo: true } };
  const r = criarRastreadorDeMovimento();
  let p = r.posicao(viva, 0);
  const primeiro = r.posicao(viva, 16).q;
  for (let t = 32; t <= 3000; t += 16) p = r.posicao(viva, t);
  ok("mola ao vivo: sai devagar (sem pular pro alvo)", primeiro > 0 && primeiro < 0.6, `primeiro quadro q=${primeiro.toFixed(3)}`);
  ok("mola ao vivo: chega ao alvo e espera, sem concluir", p.q === 3 && !p.concluido, JSON.stringify(p));
  const assenta: MovimentoVisualToken = { ...viva, movementId: "final", mola: { resposta: 0.24 } };
  let f = r.posicao(assenta, 3016);
  for (let t = 3032; t <= 5000 && !f.concluido; t += 16) f = r.posicao(assenta, t);
  ok("mola de assentar: conclui", f.concluido && f.q === 3);
}
console.log(`\n${passou} ok, ${falhou} falha(s).`);
process.exit(falhou ? 1 : 0);
