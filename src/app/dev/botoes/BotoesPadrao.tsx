/** O pack de botões (`src/styles/botoes.css`) com as classes reais, para passar o mouse e clicar. */

const TIPOS = [
  { nome: "Solid", classe: "botao--solid", uso: "Momento decisivo, como a Ruptura. Um por tela.", neutro: "Fechar" },
  { nome: "Soft", classe: "", uso: "O padrão. Confirma a ação de uma janela.", neutro: "Fechar" },
  { nome: "Tonal", classe: "botao--tonal", uso: "O soft com o texto na cor do botão.", neutro: "" },
  { nome: "Outline", classe: "botao--outline", uso: "Botões dentro da aba e o Cancelar.", neutro: "Cancelar" },
  { nome: "Ghost", classe: "botao--ghost", uso: "Ação discreta, que não disputa atenção.", neutro: "Cancelar" },
];
const CORES = [["Ciano", "", "Confirmar"], ["Laranja", "botao--laranja", "Aplicar"], ["Vermelho", "botao--vermelho", "Remover"], ["Neutro", "botao--neutro", ""]];

export function BotoesPadrao() {
  return (
    <main className="bts">
      {TIPOS.map((t) => (
        <section key={t.nome}>
          <h2>{t.nome}</h2>
          <p>{t.uso}</p>
          <div className="bts-linha bts-cab"><span /><span>Normal</span><span>Médio</span><span>Pequeno</span><span>Carregando</span><span>Desligado</span></div>
          {CORES.filter(([, , acao]) => acao || t.neutro).map(([nome, cor, acao]) => {
            const texto = acao || t.neutro;
            const c = `botao ${t.classe} ${cor}`;
            return (
              <div key={nome} className="bts-linha">
                <span>{nome}</span>
                <div><button type="button" className={c}>{texto}</button></div>
                <div><button type="button" className={`${c} botao--m`}>{texto}</button></div>
                <div><button type="button" className={`${c} botao--p`}>{texto}</button></div>
                <div><button type="button" className={c} aria-busy="true">{texto}</button></div>
                <div><button type="button" className={c} disabled>{texto}</button></div>
              </div>
            );
          })}
        </section>
      ))}
      <section>
        <h2>Chanfro</h2>
        <p>O solid nasce chanfrado; os outros, de canto reto. Em cima, o padrão; embaixo, a outra variante.</p>
        <div style={{ display: "flex", gap: 16, marginBottom: 12 }}>
          <button type="button" className="botao botao--solid">Confirmar</button>
          <button type="button" className="botao">Confirmar</button>
          <button type="button" className="botao botao--tonal">Confirmar</button>
          <button type="button" className="botao botao--outline">Confirmar</button>
          <button type="button" className="botao botao--outline botao--neutro">Cancelar</button>
        </div>
        <div style={{ display: "flex", gap: 16 }}>
          <button type="button" className="botao botao--solid botao--reto">Confirmar</button>
          <button type="button" className="botao botao--chanfro">Confirmar</button>
          <button type="button" className="botao botao--tonal botao--chanfro">Confirmar</button>
          <button type="button" className="botao botao--outline botao--chanfro">Confirmar</button>
          <button type="button" className="botao botao--outline botao--neutro botao--chanfro">Cancelar</button>
        </div>
      </section>
      <section>
        <h2>Largura cheia</h2>
        <p>Quando o botão fica sozinho na linha. Vale para todos os tipos.</p>
        <div className="bts-largos">
          <button type="button" className="botao botao--solid botao--largo">Confirmar</button>
          <button type="button" className="botao botao--largo">Confirmar</button>
          <button type="button" className="botao botao--outline botao--largo">Confirmar</button>
          <button type="button" className="botao botao--outline botao--neutro botao--largo">Remover instalação</button>
        </div>
      </section>
    </main>
  );
}
