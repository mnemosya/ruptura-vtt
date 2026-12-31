import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/* Só o código do app. Scripts, testes e conteúdo têm outras regras de
   módulo (CommonJS, tsx avulso) e não são o que este lint protege. */
export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Os `eslint-disable` de regras desligadas abaixo ficam no código sem acusar.
    linterOptions: { reportUnusedDisableDirectives: "off" },
    rules: {
      /* Escolhas do projeto, não defeitos. */
      "@next/next/no-img-element": "off", // imagens privadas saem por rota própria, sem o otimizador
      "react/jsx-no-comment-textnodes": "off", // "//" é texto de HUD ("SYS.RUPTURA // NÓ")
      "react/no-unescaped-entities": "off",
      /* Regras do React Compiler, que o projeto não usa. Os padrões que
         elas barram são deliberados aqui: espelho em ref no desenho,
         estado semeado em efeito, `Date.now()` no desenho. */
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/purity": "off",
      "react-hooks/preserve-manual-memoization": "off",
      /* Avisam, não barram: precisam de leitura caso a caso
         (docs/development/REVISAO-DE-CODIGO.md). */
      "react-hooks/immutability": "warn",
      "react-hooks/static-components": "warn", // hoje só acusa ícone escolhido por tabela
      "@next/next/no-html-link-for-pages": "warn",
      "@typescript-eslint/no-empty-object-type": "warn",
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "node_modules/**", "scripts/**", "tests/**", "content/**", "public/**", "supabase/**", "skills/**", "docs/**"]),
]);
