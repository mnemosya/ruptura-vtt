import { TelaJoinVerificando } from "./JoinTelas";
import "../../_design/auth.css";

/**
 * Enquanto o convite é lido: já dentro da moldura de acesso, com as peças
 * e medidas da confirmação (o caso de quem já está logado), para a página
 * entrar no lugar sem empurrar nada.
 */
export default function JoinLoading() {
  return <TelaJoinVerificando />;
}
