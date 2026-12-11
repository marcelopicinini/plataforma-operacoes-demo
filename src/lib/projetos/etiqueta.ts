import { ehDemandaInterna, nomeDaFicha, type Ficha } from "./tipos";

export type RegraEtiqueta = {

  cliente: string | null;

  porPrancheta: number;

  porProva: number;
  extras: number;

  mostrarGeometria: boolean;
};

export const REGRA_PADRAO: RegraEtiqueta = {
  cliente: null,
  porPrancheta: 1,
  porProva: 1,
  extras: 0,

  mostrarGeometria: true,
};

export function regraDoCliente(
  cliente: string | null | undefined,
  regras: RegraEtiqueta[]
): RegraEtiqueta {
  const padrao = regras.find((r) => r.cliente === null) ?? REGRA_PADRAO;
  if (!cliente) return padrao;
  const chave = cliente.trim().toLowerCase();
  return regras.find((r) => r.cliente && r.cliente.trim().toLowerCase() === chave) ?? padrao;
}

export const MAXIMO_POR_FICHA = 100;

export type ContaDeEtiquetas = {
  total: number;

  dePranchetas: number;
  deProvas: number;
  extras: number;

  limitado: boolean;

  regra: RegraEtiqueta;
};

export function quantasEtiquetas(ficha: Ficha, regras: RegraEtiqueta[]): ContaDeEtiquetas {
  const regra = regraDoCliente(ficha.cliente, regras);
  const pranchetas = Math.max(0, ficha.qtd_prancheta ?? 0);
  const provas = Math.max(0, ficha.qtd_provas ?? 0);

  const dePranchetas = pranchetas * regra.porPrancheta;

  const deProvas = provas > 0 ? regra.porProva : 0;
  const bruto = dePranchetas + deProvas + regra.extras;
  const total = Math.min(bruto, MAXIMO_POR_FICHA);

  return {
    total,
    dePranchetas,
    deProvas,
    extras: regra.extras,
    limitado: bruto > MAXIMO_POR_FICHA,
    regra,
  };
}

export type DadosDaEtiqueta = {
  material: string;
  geometria: string;
  cor: string;
  ficha: string;
  versao: string;
  dataEnvio: string;
  marca: string;

  mostrarGeometria?: boolean;
};

const ddmmaaaa = (iso: string | null | undefined): string => {
  if (!iso) return "";

  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};

export function dataDeEnvioDaEtiqueta(
  f: Pick<Ficha, "programada_para" | "enviada_em"> & { sem_data_motivo?: string | null },
  hojeISO: string
): string {
  const entrega = f.sem_data_motivo?.trim() ? null : f.programada_para;
  return ddmmaaaa(entrega) || ddmmaaaa(f.enviada_em) || ddmmaaaa(hojeISO);
}

export function dadosDaEtiqueta(ficha: Ficha, hojeISO: string, mostrarGeometria = true): DadosDaEtiqueta {
  return {
    mostrarGeometria,

    material: (ficha.produto?.trim() || ficha.dp?.trim() || "").toString(),
    geometria: ficha.geometria?.trim() ?? "",
    cor: ficha.variante_comercial?.trim() ?? "",

    ficha: ehDemandaInterna(ficha) ? nomeDaFicha(ficha) : String(ficha.ficha),
    versao: String(ficha.versao),
    dataEnvio: dataDeEnvioDaEtiqueta(ficha, hojeISO),
    marca: ficha.marca?.trim() ?? "",
  };
}

export function mostraGeometria(
  ficha: Ficha,
  regras: RegraEtiqueta[],

  escolhido: Record<string, boolean> = {}
): boolean {
  const daTela = escolhido[ficha.id];
  if (daTela !== undefined) return daTela;
  return regraDoCliente(ficha.cliente, regras).mostrarGeometria;
}

export function listaParaImprimir(
  fichas: Ficha[],
  regras: RegraEtiqueta[],
  hojeISO: string,

  forcado: Record<string, number> = {},

  geometria: Record<string, boolean> = {}
): DadosDaEtiqueta[] {
  const saida: DadosDaEtiqueta[] = [];
  for (const f of fichas) {
    const quantas =
      forcado[f.id] !== undefined
        ? Math.max(0, Math.min(MAXIMO_POR_FICHA, Math.round(forcado[f.id])))
        : quantasEtiquetas(f, regras).total;
    const dados = dadosDaEtiqueta(f, hojeISO, mostraGeometria(f, regras, geometria));
    for (let i = 0; i < quantas; i++) saida.push(dados);
  }
  return saida;
}

export const POR_FOLHA = 10;

export const PULAR_MAXIMO = POR_FOLHA - 1;

export const sanearPulo = (pular: number): number =>
  Math.max(0, Math.min(PULAR_MAXIMO, Math.floor(Number(pular) || 0)));

export const folhas = (quantas: number, pular = 0): number =>
  quantas <= 0 ? 0 : Math.ceil((quantas + sanearPulo(pular)) / POR_FOLHA);
