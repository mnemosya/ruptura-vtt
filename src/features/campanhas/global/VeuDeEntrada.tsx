import type { ComponentPropsWithRef } from "react";

export function VeuDeEntrada(props: ComponentPropsWithRef<"div">) {
  return (
    <div className="v1-chegada" {...props}>
      <span className="v1-chegada-ponto" aria-hidden="true" />
      ENTRANDO NA MALHA
    </div>
  );
}
