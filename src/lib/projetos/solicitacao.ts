import type { Ficha } from "./tipos";

export type EstadoDaSolicitacao = "aberta" | "atendida" | "recusada";

export type OrigemDaSolicitacao = "representante" | "nova_versao";

export const ORIGEM_DA_SOLICITACAO: Record<OrigemDaSolicitacao, { rotulo: string; explica: string }> = {
  representante: { rotulo: "representante", explica: "Pedida pelo representante na tela Solicitar ficha." },
  nova_versao: {
    rotulo: "nova versão",
    explica: "A ficha liga foi reprovada e vai de novo à engenharia como versão seguinte. Ajuste observação, fichas e peças e crie a ficha.",
  },
};

export interface Representante {
  id: string;

  email: string;
  nome: string | null;

  clientes: string[];

  marcas: string[];
  ativo: boolean;
  observacao: string | null;
}

export interface Solicitacao {
  id: string;
  criadoEm: string;
  criadoPor: string | null;
  email: string | null;
  representante: string | null;
  cliente: string;
  marca: string | null;
  solicitante: string | null;
  canalVenda: string | null;
  motivo: string;
  produto: string | null;
  geometria: string | null;
  familiaBase: string | null;
  varianteComercial: string;
  dp: string | null;
  qtdPrancheta: number | null;
  qtdProvas: number | null;
  tamanhoProvas: string | null;

  dataDesejada: string | null;

  urgente: boolean;
  observacoes: string | null;

  tipo: TipoDoItem;

  varianteBase: string | null;

  qtdPecas: number | null;

  lote: string | null;
  estado: EstadoDaSolicitacao;
  respondidaEm: string | null;
  respondidaPor: string | null;
  resposta: string | null;
  fichaId: string | null;
  origem: OrigemDaSolicitacao;

  fichaBaseId: string | null;
  fichaBase: { ficha: number; versao: number; seq: number } | null;
}

export type TipoDoItem = "novo" | "repeticao";

export const CANAIS_DO_REPRESENTANTE: readonly { valor: string; rotulo: string }[] = [
  { valor: "VD - CONTAS", rotulo: "VD - CONTAS" },
  { valor: "VD - TEC", rotulo: "VD - TEC" },
  { valor: "DST - CLIENTE", rotulo: "DST - CLIENTE" },
  { valor: "DST - CATÁLOGO", rotulo: "CATÁLOGO" },
];

export interface CabecalhoDaSolicitacao {
  cliente: string;
  marca: string;
  solicitante: string;
  canalVenda: string;

  dataDesejada: string | null;
}

export interface ItemDaSolicitacao {
  tipo: TipoDoItem;

  ficha: number | null;
  versao: number | null;
  seq: number | null;

  fichaBaseId: string | null;
  produto: string;
  geometria: string;
  varianteBase: string;
  varianteComercial: string;
  dp: string;
  qtdPrancheta: number | null;
  qtdProvas: number | null;
  tamanhoProvas: string | null;
  qtdPecas: number | null;
  observacoes: string;
}

export const ESTADO_DA_SOLICITACAO: Record<EstadoDaSolicitacao, { rotulo: string; explica: string; classe: string }> = {
  aberta: {
    rotulo: "aguardando o comercial",
    explica: "O comercial ainda não olhou: vai conferir, completar e criar a ficha, ou recusar com o motivo.",
    classe: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  },
  atendida: {
    rotulo: "virou ficha",
    explica: "O comercial criou a ficha de desenvolvimento a partir desta solicitação; ela está na fila da engenharia.",
    classe: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  recusada: {
    rotulo: "recusada",
    explica: "O comercial não abriu ficha. O motivo está na resposta.",
    classe: "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
  },
};

export const mesmoNome = (a: string, b: string): boolean => a.trim().toUpperCase() === b.trim().toUpperCase();

export function marcasParaEscolher(cliente: string, marcasDoCliente: readonly string[]): string[] {
  const limpas = [...new Set(marcasDoCliente.map((m) => m.trim()).filter(Boolean))];
  if (limpas.length > 0) return limpas;
  return cliente.trim() ? [cliente.trim()] : [];
}

export function validarCabecalho(
  c: CabecalhoDaSolicitacao,
  clientesPermitidos: readonly string[],
  marcasPermitidas: readonly string[] = []
): string[] {
  const faltando: string[] = [];
  if (!c.cliente.trim()) faltando.push("cliente");
  else if (clientesPermitidos.length > 0 && !clientesPermitidos.some((x) => mesmoNome(x, c.cliente))) {
    faltando.push("um cliente que você atende");
  }
  if (!c.marca.trim()) faltando.push("marca");
  else if (marcasPermitidas.length > 0 && !marcasPermitidas.some((m) => mesmoNome(m, c.marca))) faltando.push("uma marca do cliente");
  if (!c.solicitante.trim()) faltando.push("solicitante");
  if (!c.canalVenda.trim()) faltando.push("canal de venda");
  else if (!CANAIS_DO_REPRESENTANTE.some((x) => x.valor === c.canalVenda)) faltando.push("um canal da lista");
  if (!c.dataDesejada) faltando.push("data desejada");
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(c.dataDesejada)) faltando.push("a data desejada");
  return faltando;
}

const inteiroPositivo = (n: number | null): boolean => n !== null && Number.isInteger(n) && n > 0;

export const ENG_DEFINIR = "ENGENHARIA. DEFINIR";
export const ehEngDefinir = (v: string | null | undefined) =>
  (v ?? "").trim().toUpperCase().replace(/[.\s]+/g, " ").trim() === "ENG DEFINIR";

export function validarItem(i: ItemDaSolicitacao): string[] {
  const faltando: string[] = [];
  if (i.tipo === "repeticao") {
    if (!inteiroPositivo(i.ficha)) faltando.push("ficha");
    if (!inteiroPositivo(i.seq)) faltando.push("sequência");
    if (!inteiroPositivo(i.versao)) faltando.push("versão");
  } else {
    if (!i.produto.trim()) faltando.push("família");
    if (!i.geometria.trim()) faltando.push("geometria");
    if (!i.varianteBase.trim()) faltando.push("variante de base");
  }
  if (!i.varianteComercial.trim()) faltando.push("variante comercial");
  if (i.qtdPrancheta === null) faltando.push("pranchetas");
  else if (i.qtdPrancheta < 0) faltando.push("fichas (não pode ser negativo)");
  if (i.qtdProvas !== null && i.qtdProvas < 0) faltando.push("peças (não pode ser negativo)");
  if (i.qtdProvas && !i.tamanhoProvas) faltando.push("tamanho das peças");
  if (i.qtdPecas !== null && !(i.qtdPecas >= 0)) faltando.push("peças (não pode ser negativo)");
  const total = (i.qtdPrancheta ?? 0) + (i.qtdProvas ?? 0) + (i.qtdPecas ?? 0);
  if (i.qtdPrancheta !== null && total <= 0) faltando.push("a peça piloto (fichas, peças ou peças)");
  return faltando;
}

export function camposDaFicha(s: Solicitacao): {
  cliente: string;
  marca: string;
  representante: string;
  solicitante: string;
  produto: string;
  geometria: string;
  familiaBase: string;
  cor: string;
  dp: string;
  pranchetas: string;
  provas: string;
  tamanho: string | null;
  dataSolicitada: string | null;
  urgente: boolean;
  observacoes: string;
  canal: string;
  varianteBase: string;
  pecas: string;

  repetir: { ficha: number; versao: number; seq: number } | null;
} {
  return {
    canal: (s.canalVenda ?? "").trim(),

    varianteBase: ehEngDefinir(s.varianteBase) ? "" : (s.varianteBase ?? "").trim(),
    pecas: s.qtdPecas === null || s.qtdPecas === 0 ? "" : String(s.qtdPecas),
    repetir: s.origem !== "nova_versao" && s.tipo === "repeticao" ? s.fichaBase : null,
    cliente: s.cliente.trim(),
    marca: (s.marca ?? "").trim(),
    representante: (s.representante ?? "").trim(),
    solicitante: (s.solicitante ?? "").trim(),
    produto: (s.produto ?? "").trim(),
    geometria: (s.geometria ?? "").trim(),
    familiaBase: (s.familiaBase ?? "").trim(),
    cor: s.varianteComercial.trim(),
    dp: (s.dp ?? "").trim(),
    pranchetas: s.qtdPrancheta === null ? "3" : String(s.qtdPrancheta),
    provas: s.qtdProvas === null || s.qtdProvas === 0 ? "" : String(s.qtdProvas),
    tamanho: s.qtdProvas && s.tamanhoProvas ? s.tamanhoProvas : null,
    dataSolicitada: s.dataDesejada,
    urgente: s.urgente,
    observacoes: (s.observacoes ?? "").trim(),
  };
}

type L = Record<string, unknown>;
const texto = (v: unknown): string | null => (v === null || v === undefined || String(v).trim() === "" ? null : String(v));
const numero = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : Number(v));
const lista = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => String(x)).filter((x) => x.trim()) : []);

export function paraSolicitacao(l: L): Solicitacao {
  const estado = String(l.estado ?? "aberta");
  return {
    id: String(l.id),
    criadoEm: String(l.criado_em ?? ""),
    criadoPor: texto(l.criado_por),
    email: texto(l.email),
    representante: texto(l.representante),
    cliente: String(l.cliente ?? ""),
    marca: texto(l.marca),
    solicitante: texto(l.solicitante),
    canalVenda: texto(l.canal_venda),
    motivo: String(l.motivo ?? "Desenvolvimento"),
    produto: texto(l.produto),
    geometria: texto(l.geometria),
    familiaBase: texto(l.familia_base),
    varianteComercial: String(l.variante_comercial ?? ""),
    dp: texto(l.dp),
    qtdPrancheta: numero(l.qtd_prancheta),
    qtdProvas: numero(l.qtd_provas),
    tamanhoProvas: texto(l.tamanho_provas),
    dataDesejada: texto(l.data_desejada)?.slice(0, 10) ?? null,
    urgente: l.urgente === true,
    observacoes: texto(l.observacoes),
    tipo: l.tipo === "repeticao" ? "repeticao" : "novo",
    varianteBase: texto(l.variante_base),
    qtdPecas: numero(l.qtd_pecas),
    lote: texto(l.lote),
    estado: estado === "atendida" || estado === "recusada" ? estado : "aberta",
    respondidaEm: texto(l.respondida_em),
    respondidaPor: texto(l.respondida_por),
    resposta: texto(l.resposta),
    fichaId: texto(l.ficha_id),
    origem: l.origem === "nova_versao" ? "nova_versao" : "representante",
    fichaBaseId: texto(l.ficha_base_id),
    fichaBase:
      numero(l.ficha) !== null && numero(l.versao) !== null && numero(l.seq) !== null
        ? { ficha: Number(l.ficha), versao: Number(l.versao), seq: Number(l.seq) }
        : null,
  };
}

export function linhaDaNovaVersao(
  f: Pick<
    Ficha,
    | "id" | "ficha" | "versao" | "seq" | "cliente" | "marca" | "representante" | "solicitante" | "canal_venda"
    | "produto" | "geometria" | "familia_base" | "variante_comercial" | "dp" | "qtd_prancheta" | "qtd_provas"
    | "tamanho_provas" | "urgente" | "observacoes"
  >,
  motivo: string | null,
  quem: { criadoPor: string; email: string | null }
): L {
  const razao = motivo?.trim() || null;
  return {
    origem: "nova_versao",
    ficha_base_id: f.id,
    ficha: f.ficha,
    versao: f.versao,
    seq: f.seq,
    criado_por: quem.criadoPor,
    email: quem.email,
    representante: f.representante?.trim() || null,
    cliente: f.cliente.trim(),
    marca: f.marca?.trim() || null,
    solicitante: f.solicitante?.trim() || null,
    canal_venda: f.canal_venda?.trim() || null,
    motivo: "Redesenvolvimento",
    produto: f.produto?.trim() || null,
    geometria: f.geometria?.trim() || null,
    familia_base: f.familia_base?.trim() || null,
    variante_comercial: f.variante_comercial.trim(),
    dp: f.dp?.trim() || null,
    qtd_prancheta: f.qtd_prancheta,
    qtd_provas: f.qtd_provas,
    tamanho_provas: f.qtd_provas ? f.tamanho_provas : null,
    data_desejada: null,
    urgente: f.urgente === true,
    observacoes: [razao ? `Refazer: ${razao}` : null, f.observacoes?.trim() || null].filter(Boolean).join(" · ") || null,
  };
}

export function paraRepresentante(l: L): Representante {
  return {
    id: String(l.id),
    email: String(l.email ?? "").trim().toLowerCase(),
    nome: texto(l.nome),
    clientes: lista(l.clientes),
    marcas: lista(l.marcas),
    ativo: l.ativo !== false,
    observacao: texto(l.observacao),
  };
}

export function linhasDaSolicitacao(
  c: CabecalhoDaSolicitacao,
  itens: readonly ItemDaSolicitacao[],
  quem: { criadoPor: string; email: string | null; representante: string | null },
  lote: string
): L[] {
  return itens.map((i) => {
    const repete = i.tipo === "repeticao";
    return {
      criado_por: quem.criadoPor,
      email: quem.email,
      representante: quem.representante,
      lote,
      cliente: c.cliente.trim(),
      marca: c.marca.trim() || null,
      solicitante: c.solicitante.trim() || null,
      canal_venda: c.canalVenda.trim() || null,
      data_desejada: c.dataDesejada || null,
      tipo: i.tipo,
      motivo: repete ? "Repetição de produto" : "Desenvolvimento",
      ficha: repete ? i.ficha : null,
      versao: repete ? i.versao : null,
      seq: repete ? i.seq : null,
      ficha_base_id: repete ? i.fichaBaseId : null,
      produto: i.produto.trim() || null,
      geometria: i.geometria.trim() || null,
      variante_base: i.varianteBase.trim() || null,
      variante_comercial: i.varianteComercial.trim(),
      dp: i.dp.trim() || null,
      qtd_prancheta: i.qtdPrancheta,
      qtd_provas: i.qtdProvas,
      tamanho_provas: i.qtdProvas ? i.tamanhoProvas : null,
      qtd_pecas: i.qtdPecas || null,
      urgente: false,
      observacoes: i.observacoes.trim() || null,
    };
  });
}

export function linhaDoRepresentante(r: Omit<Representante, "id">): L {
  const limpa = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))];
  return {
    email: r.email.trim().toLowerCase(),
    nome: r.nome?.trim() || null,
    clientes: limpa(r.clientes),

    marcas: [],
    ativo: r.ativo,
    observacao: r.observacao?.trim() || null,
  };
}

export function vinculoDoEmail(representantes: readonly Representante[], email: string | null | undefined): Representante | null {
  const e = (email ?? "").trim().toLowerCase();
  if (!e) return null;
  return representantes.find((r) => r.email === e && r.ativo) ?? null;
}
