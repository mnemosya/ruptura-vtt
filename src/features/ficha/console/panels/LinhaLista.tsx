import type { ComponentProps } from "react";
import "./linha-lista.css";

type PropsLinhaLista = { ativa?: boolean } & (
  | ({ as?: "button" } & ComponentProps<"button">)
  | ({ as: "div" } & ComponentProps<"div">)
);

/** A linha pode ser um botão ou conter controles independentes. */
export function LinhaLista({ className = "", ativa = true, ...props }: PropsLinhaLista) {
  const classes = `${ativa ? "linha-lista " : ""}${className}`;
  if (props.as === "div") {
    const { as: _as, ...div } = props;
    return <div {...div} className={classes} />;
  }
  const { as: _as, ...button } = props;
  return <button {...button} className={classes} />;
}

export function IconeLinhaLista({ className = "", ativa = true, ...props }: ComponentProps<"span"> & { ativa?: boolean }) {
  return <span {...props} className={`${ativa ? "linha-lista-icone " : ""}${className}`} />;
}
