import { createHash } from "node:crypto";

export const COMPENDIO_V12 = {
  versao: "1.2",
  apiNotion: "2022-06-28",
  raiz: "17f0a1363552827fab1601753924fb3a",
  destino: { tipo: "supabase", pack: "notion-ruptura-v1-2", bucket: "compendio" },
} as const;

const capitulos = [
  "4310a13635528180965de6310cd03dbb", // 01. UM MUNDO EM RUPTURA
  "4310a1363552811d8697f79d73c3a89e", // 02. COMO JOGAR RUPTURA
  "4310a136355281f08064d19b08bde0e5", // 03. CRIANDO SEU REFRATÁRIO
  "4310a136355281638a9cd6ec581ff6b2", // 04. TRAJETÓRIA
  "4310a1363552811b8c91e5f5ad0e3f2d", // 05. CLASSES E SUBCLASSES
  "4310a136355281328f2bf0554d3d2e79", // 06. MAGIA E VERTENTES
  "4310a13635528190b558c1bc15b19eb7", // 07. SOBRECARGA E RUPTURA
  "4310a136355281e0a646c1b8cf233cda", // 08. INTEGRIDADE
  "4310a136355281a39f3cc6338626e236", // 09. PROGRESSÃO DE PERSONAGEM
  "4310a13635528134a350cfe26998fcbc", // 10. BANDO REFRATÁRIO
  "4310a13635528164b0f9ce9c773f6746", // 11. ROLANDO OS DADOS
  "4310a136355281f4a848d5e7e4b309d2", // 12. ATRIBUTOS E PERÍCIAS
  "4310a13635528190b074d03af41b9825", // 13. RECURSOS DO PERSONAGEM
  "4310a136355281a384a5eec8b5dbe35b", // 14. DANO, PROTEÇÃO E RECUPERAÇÃO
  "4310a1363552812d89ecce9c8b170b7a", // 15. CONDIÇÕES
  "4310a13635528135a422df8cb7d0f584", // 16. PERIGOS E AMBIENTES
  "4310a13635528142bd52e4259c2d951a", // 17. CONFLITOS SOCIAIS
  "4310a1363552811b8dc5e8d78d991e54", // 18. INVESTIGAÇÃO
  "4310a13635528146bb70ca9d2b7d3523", // 19. ACESSOS E SEGURANÇA
  "4310a136355281b69bc6dec835b0ddb9", // 20. TECENDO A MALHA
  "4310a136355281fcb479dc4d6f54bf7b", // 21. COMBATE
  "4310a136355281d3a285f0587734421e", // 22. INVENTÁRIO
  "4310a13635528151b7b0ec84b7d59a5e", // 23. ARSENAL
  "4310a1363552816aad56fc0bb61a4bf2", // 24. UTILIDADES
  "4310a136355281d68fb3ed41c1920530", // 25. TRAJES E MOBILIDADE
  "4310a1363552816faac2f2eb9a6b364a", // 26. ESCALPOS
  "4310a136355281eab4b9c659688555f5", // 27. MÁQUINAS AUTÔNOMAS
  "4310a136355281378b4acdc4c701bdf5", // 28. FARMÁCIA E VERTINAS
  "4310a1363552819984cfe2eaefd623b3", // 29. BENS E SERVIÇOS
  "4310a136355281b1baabedb9d493d261", // 30. MERCADO NOTURNO
  "4310a13635528195828be0f5776778e5", // 31. O MUNDO CONHECIDO
  "4310a136355281608ff3c133cb8896c9", // 32. ZONAS ANÔMALAS
  "4310a13635528108956bd33788a25146", // 33. HISTÓRIA DE BRAXUS
  "4310a1363552816bbbb5de424759e7e0", // 34. IMPÉRIO CENTRAL
  "4310a136355281d594f1eccd95e94312", // 35. AS CINCO MACRORREGIÕES
  "4310a136355281ceb818fdde2a4be94f", // 36. VIDA SOB O IMPÉRIO
  "4310a1363552818ab4d4db3e58f9d746", // 37. MAGISTAS
  "4310a13635528142bb71e8d74ec880e1", // 38. VOSEK
  "4310a1363552813294fdcd146558791b", // 39. SUBMUNDO
  "4310a136355281629961e9b34061d404", // 40. NARRANDO RUPTURA
  "4310a136355281a2899ccaed231efce0", // 41. CONSTRUINDO E CONDUZINDO OPERAÇÕES
  "4310a136355281af91d5febedb964fab", // 42. CONDUZINDO CAMPANHAS
] as const;

export const COMPENDIO_V15 = {
  versao: "1.5",
  apiNotion: "2025-09-03",
  raiz: "41d0a13635528095b961fe3c5a8e57bc",
  destino: { tipo: "arquivo-local", pack: "notion-ruptura-v1-5", pasta: ".cache/compendio-v15" },
  profundidadeMaximaSubpaginas: 3,
  capitulos,
  fimDasPartes: [2, 10, 16, 21, 30, 39, 42],
  galerias: [
    {
      capitulo: capitulos[4],
      bloco: "42d0a136355281aa8adaf127272af9a8",
      view: "42e0a136-3552-8193-bc2b-000c94756582",
      fonte: "ec60a136-3552-820d-981e-8795f7520951",
      paginas: [
        "b990a136355282e2b4bf01f8b5b609d9",
        "4cd0a1363552825f97968143f8e6ec5b",
        "4b30a1363552827695ad01104206535b",
        "e090a136355282a888ca814a0ac08c7d",
        "50d0a1363552829793a6010e2d8d34af",
        "ac80a136355283a5b10b014a160a9002",
        "3f10a1363552825e847081c9568b3f09",
      ],
    },
    {
      capitulo: capitulos[5],
      bloco: "42d0a13635528106b43edffce8a5861d",
      view: "42d0a136-3552-81dc-b333-000c404c094f",
      fonte: "2870a136-3552-8375-bca2-87d4214f97b9",
      paginas: [
        "92e0a136355283da844a81d582c30de6",
        "3ab0a136355282cfbd59815df4d648ea",
        "92c0a136355282248b6c81ceb14dab83",
        "6360a136355283078c0e8129bc307526",
        "34a0a136355282b4a06f0166b4e50816",
        "0a60a1363552823096eb81e991f65908",
      ],
    },
  ],
} as const;

export type ConfiguracaoCompendio = typeof COMPENDIO_V12 | typeof COMPENDIO_V15;

// Incremente ao mudar a estrutura produzida ou os critérios de preparação.
export const VERSAO_CONVERSOR = 2;

export function versaoProcessamento(configuracao: ConfiguracaoCompendio, conversor = VERSAO_CONVERSOR): string {
  return createHash("sha256").update(JSON.stringify([configuracao, conversor])).digest("hex");
}

/** Defina COMPENDIO_AMBIENTE=previa nas prévias locais. Vercel Preview também bloqueia. */
export function sincronizacaoCompendioPermitida(ambiente: Readonly<Record<string, string | undefined>> = process.env): boolean {
  const modo = ambiente.COMPENDIO_AMBIENTE;
  const vercel = ambiente.VERCEL_ENV;
  const alvo = ambiente.VERCEL_TARGET_ENV;
  return (modo === undefined || modo === "normal")
    && (vercel === undefined || vercel === "production" || vercel === "development")
    && (alvo === undefined || alvo === "production" || alvo === "development");
}
