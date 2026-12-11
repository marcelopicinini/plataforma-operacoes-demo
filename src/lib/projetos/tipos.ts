import { textoDoMaterial } from "./material";

export type Ficha = {
  id: string;
  ficha: number;
  versao: number;
  seq: number;
  entrada_em: string;
  entrega_prevista: string | null;
  entrega_manual: boolean;

  urgente: boolean;
  cliente: string;
  cliente_codigo: string | null;
  cliente_grupo: string | null;
  marca: string | null;
  representante: string | null;
  solicitante: string | null;
  canal_venda: string | null;
  motivo: string;
  produto: string;
  geometria: string | null;
  familia_base: string | null;

  base_tipo?: string | null;
  variante_base?: string | null;
  variante_comercial: string;
  dp: string | null;
  item: string | null;

  data_solicitada: string | null;

  desfecho: Desfecho | null;
  item_meia: string | null;
  qtd_prancheta: number | null;
  qtd_provas: number | null;
  tamanho_provas: string | null;

  qtd_pecas?: number | null;
  observacoes: string | null;
  estado: Estado;
  prioridade: number | null;
  eng_inicio: string | null;
  eng_fim: string | null;
  eng_veredito: "liberada" | "reprovada" | "cancelada" | null;
  eng_responsavel: string | null;
  eng_observacao: string | null;
  enviada_em: string | null;
  entregue_a: string | null;
  retorno_em: string | null;

  retorno_eng_em?: string | null;
  retorno_eng_por?: string | null;

  item_erp?: string | null;

  comercial_ok_em: string | null;

  veredito_em: string | null;

  criado_em: string | null;

  atualizado_em?: string | null;

  status_alterado_em?: string | null;
  status_alterado_por?: string | null;

  sem_data_motivo?: string | null;
  motivo_situacao: string | null;
  manifestacao: string | null;

  programada_para: string | null;
  programada_hora: string | null;

  entrega_no_dia?: boolean;
  entrega_hora?: string | null;

  entrega_a_partir_de?: string | null;

  origem: "plataforma" | "planilha";
  nota_importacao: string | null;
};

export type Desfecho =
  | "aprovado_com_pedido"
  | "aprovado_sem_pedido"
  | "reprovado_nova_versao"
  | "reprovado_encerrado";

export const DESFECHOS: {
  id: Desfecho;
  rotulo: string;
  explica: string;
  estado: "aprovado" | "reprovado" | "cancelado";
  tom: "bom" | "ruim";
}[] = [
  {
    id: "aprovado_com_pedido",
    rotulo: "Aprovado com pedido",
    explica: "o cliente aprovou e já colocou pedido",
    estado: "aprovado",
    tom: "bom",
  },
  {
    id: "aprovado_sem_pedido",
    rotulo: "Aprovado sem pedido",
    explica: "o cliente aprovou a variante, mas ainda não comprou",
    estado: "aprovado",
    tom: "bom",
  },
  {
    id: "reprovado_nova_versao",
    rotulo: "Reprovado, fazer nova versão",
    explica: "volta à engenharia numa versão nova",
    estado: "reprovado",
    tom: "ruim",
  },
  {
    id: "reprovado_encerrado",
    rotulo: "Reprovado, encerrar",
    explica: "o desenvolvimento acaba aqui",
    estado: "cancelado",
    tom: "ruim",
  },
];

export type Estado =
  | "aguardando"
  | "desenvolvendo"
  | "eng_reprovou"
  | "aguardando_envio"
  | "aguardando_retorno"
  | "aprovado"
  | "reprovado"
  | "cancelado";

export const ESTADOS: Record<
  Estado,
  { rotulo: string; explica: string; deQuem: "engenharia" | "cliente" | "fila"; aberto: boolean }
> = {
  aguardando: {
    rotulo: "Na fila",
    explica: "o comercial cadastrou e a engenharia ainda não começou",
    deQuem: "fila",
    aberto: true,
  },
  desenvolvendo: {

    rotulo: "Em desenvolvimento",
    explica: "a engenharia está desenvolvendo agora",
    deQuem: "engenharia",
    aberto: true,
  },
  eng_reprovou: {
    rotulo: "Reprovada na engenharia",
    explica: "não passou aqui dentro; não chega a ir ao cliente",
    deQuem: "engenharia",
    aberto: false,
  },
  aguardando_envio: {
    rotulo: "Pronta para enviar",
    explica: "a engenharia liberou e a peça piloto precisa sair",
    deQuem: "engenharia",
    aberto: true,
  },
  aguardando_retorno: {
    rotulo: "Com o cliente",
    explica: "a peça piloto foi enviada e a resposta não veio",
    deQuem: "cliente",
    aberto: true,
  },
  aprovado: { rotulo: "Aprovada", explica: "o cliente aprovou", deQuem: "cliente", aberto: false },
  reprovado: { rotulo: "Reprovada", explica: "o cliente reprovou", deQuem: "cliente", aberto: false },
  cancelado: {
    rotulo: "Cancelada",
    explica: "morreu no caminho (o motivo nº 1 do histórico é 'sem retorno')",
    deQuem: "cliente",
    aberto: false,
  },
};

export const ESTADOS_ABERTOS = (Object.keys(ESTADOS) as Estado[]).filter((e) => ESTADOS[e].aberto);

export const TRANSICOES: Record<Estado, Estado[]> = {
  aguardando: ["desenvolvendo", "cancelado"],
  desenvolvendo: ["aguardando_envio", "eng_reprovou", "cancelado"],
  eng_reprovou: ["desenvolvendo"],
  aguardando_envio: ["aguardando_retorno", "cancelado"],
  aguardando_retorno: ["aprovado", "reprovado", "cancelado"],
  aprovado: [],
  reprovado: ["desenvolvendo"],
  cancelado: [],
};

export function podeIr(de: Estado, para: Estado): boolean {
  return TRANSICOES[de]?.includes(para) ?? false;
}

export const MOTIVOS = [
  { id: "desenvolvimento", rotulo: "Desenvolvimento", explica: "variante nova pedida por cliente, interno ou externo" },
  { id: "redesenvolvimento", rotulo: "Redesenvolvimento", explica: "nova versão de uma ficha já desenvolvida" },
  { id: "troca_base", rotulo: "Troca de base", explica: "redesenvolvimento para trocar a referência de produto" },
  { id: "teste_processo", rotulo: "Teste de formulação", explica: "validação de formulação das misturas de pinturas" },
  { id: "alteracao_processo", rotulo: "Alteração de processo", explica: "validação do processo de fabricação" },
  { id: "reprocesso", rotulo: "Reprocesso", explica: "desenvolvimento sobre um produto já existente" },
  { id: "repeticao", rotulo: "Repetição de produto", explica: "refazer em engenharia uma ficha já desenvolvida" },
] as const;

export const TAMANHOS_PROVA = ["20x20", "30x45"] as const;

export const MOTIVOS_CANCELAMENTO = [
  "Mudança de padrão/produto",
  "Optou por não lançar o produto/variante",

  "Sem retorno do cliente",
  "Projeto cancelado",
  "Cancelado no meio do processo",
] as const;

export const MOTIVOS_SITUACAO: Record<"aprovado" | "reprovado" | "cancelado", string[]> = {
  aprovado: ["1. Leve Var. Variante", "2. Var. Variante", "3. Var. Acabamento"],
  reprovado: [
    "1. Leve Var. Variante",
    "2. Não Atendeu Expectativa",
    "2. Var. Variante",
    "3. Var. Acabamento",
    "1. Preço",
    "6. Mudança de Padrão",
  ],
  cancelado: [
    "3. Sem retorno",
    "6. Mudança Produto/Variante",
    "7. Projeto Cancelado",
    "4. Cancelado no meio do processo",
    "5. Cliente optou por não lançar a variante",
  ],
};

export const SEGMENTO_POR_CANAL: Record<string, string> = {
  AUTOMOTIVO: "Automotivo",
  "AGRÍCOLA": "Agrícola",
  "LINHA BRANCA": "Linha branca",
  "MÁQUINAS": "Máquinas e equipamentos",
  "CONSTRUÇÃO": "Construção",
  "REPOSIÇÃO": "Reposição",
};

export const segmentoDoCanal = (canal: string | null | undefined): string => {
  const c = String(canal ?? "").trim();
  if (!c) return "(sem canal)";
  return SEGMENTO_POR_CANAL[c.toUpperCase()] ?? SEGMENTO_POR_CANAL[c] ?? c;
};

export const CANAIS = [
  "VD - CONTAS",
  "VD - TEC",
  "VD - MOV",
  "DST - CLIENTE",
  "DST - CATÁLOGO",
  "NAUTICO",
] as const;

export const MANIFESTACOES = ["Elogio", "Sugestão", "Reclamação"] as const;

export const PRIMEIRA_FICHA = 33000;

export const PRIMEIRA_FICHA_INTERNA = 900001;

export const ehDemandaInterna = (f: { ficha: number }): boolean => f.ficha >= PRIMEIRA_FICHA_INTERNA;

export function codigoDeItemErp(texto: string | null | undefined): string | null {
  const limpo = String(texto ?? "").replace(/[\s.]/g, "");
  if (!/^\d{5,20}$/.test(limpo)) return null;
  return limpo;
}

export const nomeDaFicha = (f: { ficha: number; versao: number; seq: number }) =>
  ehDemandaInterna(f)
    ? `ENGENHARIA-${f.ficha - PRIMEIRA_FICHA_INTERNA + 1}/${f.versao}-${f.seq}`
    : `${f.ficha}/${f.versao}-${f.seq}`;

export function nomeCompletoDoItem(f: {
  item?: string | null;
  produto?: string | null;
  geometria?: string | null;
  familia_base?: string | null;
  variante_comercial?: string | null;
}): string {
  const doCadastro = (f.item ?? "").trim();

  if (doCadastro !== "" && codigoDeItemErp(doCadastro) === null) return doCadastro;

  return textoDoMaterial(f);
}
