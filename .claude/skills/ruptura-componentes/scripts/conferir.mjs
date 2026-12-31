#!/usr/bin/env node
/**
 * Procura, nas linhas ACRESCENTADAS, sinais de controle desenhado à mão
 * onde o Ruptura já tem peça. Só lê; nunca altera arquivo.
 *
 *   node conferir.mjs                  mudanças sem commit, inclusive arquivos novos
 *   node conferir.mjs --commit <hash>  as linhas que um commit acrescentou
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
process.chdir(git("rev-parse", "--show-toplevel").trim());

const TSX = /\.tsx$/, CSS = /\.css$/, QUALQUER = /\.(tsx?|css)$/;
const REGRAS = [
  [QUALQUER, /\bwindow\.(confirm|prompt|alert)\(/, "diálogo do navegador: use DialogoConfirmar, DialogoTexto ou avisar()"],
  [TSX, /<select[\s>]/, "<select> nativo: use MenuAncorado, ou as opções à vista"],
  [TSX, /type="color"/, "seletor de cor nativo: use SeletorCor"],
  [TSX, /type="range"/, "slider: confira se está dentro de label.jf-faixa"],
  [TSX, /role="switch"/, "switch próprio: use SwitchVtt"],
  [TSX, /key === "Escape"/, "Esc na mão: use useCamada ou CamadaModal, salvo em campo de texto"],
  [CSS, /::-webkit-scrollbar|scrollbar-color|scrollbar-width:\s*thin/, "barra de rolagem própria: mude só --rolagem-*"],
  [CSS, /\bease-in\b(?!-)/, "ease-in: use uma curva de saída (--mo-ease-out)"],
  [CSS, /transition:\s*all\b/, "transition: all: liste as propriedades"],
  [CSS, /\bfont(?:-size)?:[^;]*?(?<![\d.])[1-8](?:\.\d+)?px/, "letra menor que 9px: difícil de ler na mesa"],
  [CSS, /font-family:\s*["']?(Oxanium|Exo|JetBrains|Teko)/i, "fonte pelo nome: use var(--font-…)"],
];
// Quem implementa a peça pode usar o que a regra proíbe; /dev e admin não são telas da mesa.
const ISENTOS = /^src\/(styles\/(rolagem|motion)\.css|components\/ui\/|hooks\/|app\/dev\/|features\/admin\/|features\/campanhas\/global\/SwitchVtt)/;

function linhasDoDiff(texto) {
  const saida = []; let arquivo = null, n = 0;
  for (const l of texto.split("\n")) {
    if (l.startsWith("+++ ")) arquivo = l.startsWith("+++ b/") ? l.slice(6) : null;
    else if (l.startsWith("@@")) n = Number(/\+(\d+)/.exec(l)[1]);
    else if (l.startsWith("+") && arquivo) saida.push([arquivo, n++, l.slice(1)]);
  }
  return saida;
}

const i = process.argv.indexOf("--commit");
const commit = i > 0 ? process.argv[i + 1] : null;
if (i > 0 && !/^[\w./~^-]+$/.test(commit ?? "")) { console.error("Uso: conferir.mjs [--commit <hash>]"); process.exit(2); }

const base = ["--no-color", "--no-ext-diff", "--unified=0", "--src-prefix=a/", "--dst-prefix=b/"];
const linhas = linhasDoDiff(commit
  ? git("show", "--format=", ...base, commit, "--", "src")
  : git("diff", "HEAD", ...base, "--", "src"));
if (!commit) {
  for (const f of git("ls-files", "-o", "--exclude-standard", "-z", "--", "src").split("\0").filter((f) => QUALQUER.test(f))) {
    readFileSync(f, "utf8").split("\n").forEach((l, k) => linhas.push([f, k + 1, l]));
  }
}

let achados = 0;
for (const [arquivo, n, linha] of linhas) {
  if (ISENTOS.test(arquivo) || /^\s*(\/\/|\/?\*)/.test(linha)) continue;
  for (const [tipo, padrao, recado] of REGRAS) {
    if (!tipo.test(arquivo) || !padrao.test(linha)) continue;
    achados++;
    console.log(`${arquivo}:${n}  ${recado}\n    ${linha.trim().slice(0, 140)}`);
  }
}
console.log(achados ? `\n${achados} ponto(s) para olhar em ${linhas.length} linhas novas.` : `Nada a apontar em ${linhas.length} linhas novas.`);
