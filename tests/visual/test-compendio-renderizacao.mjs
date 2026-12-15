// node --import tsx tests/visual/test-compendio-renderizacao.mjs
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { build } from "esbuild";
import { chromium } from "playwright";
import { pilotosDoLivro } from "../fixtures/compendio-renderizacao.ts";

const pilotos = pilotosDoLivro();
const pasta = ".cache/compendio-v15/pilotos";
mkdirSync(pasta, {recursive:true});
const features = "src/features";
const ler = arquivo => readFileSync(arquivo,"utf8");
const css = ["src/styles/tokens.css","src/styles/console.css",features+"/forja/forja.css",
  features+"/compendio/compendio.css","src/features/ficha/console/textoComRegras.css"].map(ler).join("\n");
const fontes = [];
if (existsSync(".next/static/css")) {
  for (const f of readdirSync(".next/static/css",{recursive:true}).filter(f => f.endsWith(".css"))) {
    for (const [regra] of ler(".next/static/css/"+f).matchAll(/@font-face\{font-family:(?:Oxanium|JetBrains Mono|Exo 2);[^}]+\}/g)) {
      const local = regra.match(/url\(\/_next\/static\/media\/([\w.-]+)\)/);
      if (local && regra.includes("u+00??")) fontes.push(regra.replace(local[0],"url(data:font/woff2;base64,"+readFileSync(".next/static/media/"+local[1]).toString("base64")+")"));
    }
  }
}
const bundle = await build({
  stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`
    import { useState } from "react";
    import { createRoot } from "react-dom/client";
    import { Blocos } from "./${features}/compendio/Blocos";
    import { indiceDeReferencias } from "./${features}/compendio/modelo";
    import { TextoComRegras } from "./src/features/ficha/console/TextoComRegras";
    const pilotos = window.pilotos;
    const termos = indiceDeReferencias(pilotos);
    const raiz = createRoot(document.querySelector("main"));
    function Piloto({doc}) {
      const [abertos, definir] = useState(new Set(doc.referencias.map(r => r.ancora)));
      const ctx = {abertos, termos, versaoLivro:"1.5", pageId:doc.pageId, paginas:new Map(),
        alternar(id) {
          const proximos = new Set(abertos);
          if (!proximos.delete(id)) proximos.add(id);
          definir(proximos);
        }, ir(destino) { window.destino = destino; }};
      return <article className="fj-codex__coluna fj-livro-texto">
        <h1 className="fj-mono fj-mono--am">{doc.titulo}</h1>
        <Blocos blocos={doc.blocos} ctx={ctx}/>
        {doc.titulo === "Condições" && <TextoComRegras texto={window.markdown}
          glossario={[{tipo:"condicao",nome:"Queimando",slug:"queimando",descricao:"Descrição de teste."}]}/>}
      </article>
    }
    window.exibir = i => raiz.render(<Piloto key={i} doc={pilotos[i]}/>);
  `},
  jsx:"automatic", write:false, bundle:true, loader:{".css":"empty"},
  plugins:[{name:"offline", setup(api) {
    api.onResolve({filter:/next\/dynamic|_compendio\/(acoes|LivroCodex)$/}, args => ({path:args.path,namespace:"mock"}));
    api.onLoad({filter:/.*/,namespace:"mock"}, () => ({contents:`
      export default () => () => null;
      export function listarCapitulosAction(){throw Error("Leitura externa bloqueada")}
    `}));
  }}],
});
const browser = await chromium.launch();
try {
  for (const width of [1280,390]) {
    const page = await browser.newPage({viewport:{width,height:850},offline:true,reducedMotion:"reduce"});
    const erros = [];
    page.on("pageerror", e => erros.push(e.message));
    await page.route("**/*", r => { erros.push(r.request().url()); return r.abort(); });
    await page.setContent('<!doctype html><meta charset="utf-8"><main class="fj-root fj-livro"></main>');
    await page.addStyleTag({content:fontes.join("")+css+`
      body {margin:0;background:#07151e;--font-oxanium:Oxanium;--font-mono:JetBrains Mono;--font-corpo:"Exo 2",system-ui;--font-orbitron:system-ui;}
      main.fj-livro {display:block;width:100%;height:auto;}
    `});
    const imagem = "data:image/webp;base64,"+readFileSync("public/forja/regioes/talesh.webp").toString("base64");
    await page.evaluate(({pilotos,imagem}) => {
      for (const doc of pilotos) for (const b of doc.blocos) if (b.tipo==="imagem") b.url=imagem;
      window.pilotos=pilotos;
      window.markdown="**Queimando 2** · **`2 PA`** · [Livro](https://notion.so/"+pilotos[1].pageId+")\n\n1. Primeiro\n  - Interno\n2. Segundo\n\n| A | B |\n| --- | --- |\n| X\\|Y | **`Corpo + 2`** |";
    },{pilotos,imagem});
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    for (const [i,doc] of pilotos.entries()) {
      await page.evaluate(i => window.exibir(i),i);
      await page.getByRole("heading",{level:1,name:doc.titulo,exact:true}).waitFor({timeout:2500});
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(() => scrollTo(0,0));
      assert.equal(await page.locator(":is(button,a,[role=button]) :is(button,a,[role=button])").count(),0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),doc.titulo);
      const botao=page.locator("h2 button").first();
      if (await botao.count()) {
        await botao.focus();
        await page.keyboard.press("Space");
        assert.equal(await botao.getAttribute("aria-expanded"),"false");
        assert.ok(await botao.evaluate(el => getComputedStyle(el).outlineStyle !== "none"));
        await page.keyboard.press("Enter");
        assert.equal(await botao.getAttribute("aria-expanded"),"true");
        await botao.blur();
      }
      if (i===0) {
        assert.ok((await page.locator(".fj-livro-nota").innerText()).includes("Esta frase começa em negrito"));
        assert.equal(await page.locator(".fj-livro-exemplo").count(),1);
        const contraste = await page.locator("article").evaluate(el => {
          const luz = rgb => rgb.match(/\d+/g).map(Number).map(n => n / 255)
            .map(n => n <= .04045 ? n / 12.92 : ((n+.055)/1.055)**2.4)
            .reduce((s,n,i) => s + n * [.2126,.7152,.0722][i], 0);
          return (luz(getComputedStyle(el).color)+.05)/(luz(getComputedStyle(document.body).backgroundColor)+.05);
        });
        assert.ok(contraste >= 4.5);
        console.log("Contraste do corpo", contraste.toFixed(2));
        await page.getByRole("button",{name:"Queimando 2"}).click();
        assert.equal(await page.evaluate(() => window.destino.pageId),pilotos[1].pageId);
        assert.equal(await page.locator(".fj-livro-marca").count(),2);
      }
      if (i===1) {
        assert.equal(await page.locator("ol > li > ul").count(),1);
        assert.equal(await page.locator(".rc-regra-tabela td").count(),2);
        assert.equal(await page.locator(".rc-marca-mecanica").count(),2);
        await page.locator(".rc-termo").focus();
        const dica=await page.locator("[role=tooltip]").boundingBox();
        assert.ok(dica && dica.x>=0 && dica.x+dica.width<=width && dica.y>=0);
      }
      if (i===4) {
        const texto=await page.locator("article").innerText();
        for (const t of ["[Gatilho]","[Resposta]","Corpo + 2","Mente + 2","Corpo + 1d8"]) assert.ok(texto.includes(t),t);
      }
      if (i===6) await page.locator("img").evaluate(el=>el.decode());
      if (i===7) {
        assert.equal(await page.locator("th").count(),11);
        assert.equal(await page.locator("td").count(),11);
        const tabela=page.locator(".fj-livro-tabela-rolagem");
        await tabela.focus();
        await page.keyboard.press("ArrowRight");
        await page.waitForFunction(()=>document.querySelector(".fj-livro-tabela-rolagem").scrollLeft>0,null,{timeout:1500});
        await tabela.evaluate(el=>{el.scrollLeft=0;});
      }
      await page.screenshot({path:pasta+"/"+i+"-"+width+".png",fullPage:true,animations:"disabled"});
      console.log(width,doc.titulo);
    }
    assert.deepEqual(erros,[]);
    await page.close();
  }
} finally {
  await browser.close();
}
