import "../../_design/switch-vtt.css";

type Props = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  quadrado?: boolean;
  testId?: string;
} & (
  | { rotulo: string; sub?: string; nomeAcessivel?: never }
  | { rotulo?: never; sub?: never; nomeAcessivel: string }
);

export function SwitchVtt({
  checked, onChange, disabled, quadrado, rotulo, sub, nomeAcessivel, testId,
}: Props) {
  const classes = [
    "rv-fp-switch",
    quadrado && "rv-obj-encaixe",
    nomeAcessivel && "rv-fp-switch--sem-rotulo",
  ].filter(Boolean).join(" ");

  return (
    <label className={classes}>
      <input
        type="checkbox"
        role={quadrado || nomeAcessivel ? "switch" : undefined}
        checked={checked}
        disabled={disabled}
        aria-label={nomeAcessivel}
        data-testid={testId}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="rv-fp-switch-tr" aria-hidden="true" />
      {rotulo && (
        <span className="rv-fp-switch-txt">
          <span>{rotulo}</span>
          {sub && <span className="rv-fp-switch-sub">{sub}</span>}
        </span>
      )}
    </label>
  );
}
