import { DESFECHOS, ESTADOS, ehDemandaInterna, type Desfecho, type Estado, type Ficha } from "./tipos";

export type ColunaHistorico =
  | "ficha"
  | "cliente"
  | "produto"
  | "geometria"
  | "variante_comercial"
  | "familia_base"
  | "estado"
  | "entrada_em"
  | "entrega_prevista"
  | "status_alterado_em";

export function situacaoDaFicha(
  f: Pick<Ficha, "estado" | "desfecho" | "motivo_situacao">
): string {
  const motivo = (f.motivo_situacao ?? "").trim();

  if (f.estado === "cancelado" && motivo) return ESTADOS.cancelado.rotulo + " · " + motivo;
  const base = f.desfecho
    ? (DESFECHOS.find((d) => d.id === f.desfecho)?.rotulo ?? f.desfecho)
    : ESTADOS[f.estado].rotulo;
  return f.estado === "cancelado" && motivo ? base + " · " + motivo : base;
}

export const DATAS_DA_FICHA: {
  id: keyof Ficha;
  rotulo: string;
  explica: string;
}[] = [
  { id: "criado_em", rotulo: "Criada", explica: "quando o comercial cadastrou o desenvolvimento" },
  { id: "entrada_em", rotulo: "Entrada", explica: "a data de entrada da ficha, que é por onde o histórico é recortado" },
  { id: "data_solicitada", rotulo: "Pedida pelo cliente", explica: "a data que o cliente pediu" },
  { id: "entrega_prevista", rotulo: "Entrega prevista", explica: "a promessa que a plataforma calculou pelos dias úteis do cliente" },
  { id: "programada_para", rotulo: "Programada na engenharia", explica: "o dia em que a engenharia se comprometeu a fazer" },
  { id: "eng_inicio", rotulo: "Recebida na engenharia", explica: "quando a engenharia começou" },
  { id: "eng_fim", rotulo: "Finalizada na engenharia", explica: "quando a engenharia terminou" },
  { id: "comercial_ok_em", rotulo: "Ok do comercial", explica: "quando o comercial conferiu que a variante servia" },
  { id: "enviada_em", rotulo: "Enviada ao cliente", explica: "quando a peça piloto saiu" },
  { id: "retorno_em", rotulo: "Retorno do cliente", explica: "o dia em que o cliente respondeu, da primeira vez. O prazo se mede daqui" },
  { id: "veredito_em", rotulo: "Veredito registrado", explica: "o instante em que a resposta foi lançada na plataforma" },
  { id: "retorno_eng_em", rotulo: "Peça piloto de volta", explica: "quando a engenharia confirmou que a peça piloto voltou fisicamente" },
  { id: "status_alterado_em", rotulo: "Status alterado", explica: "quando alguém corrigiu o desfecho depois. Vazio = o desfecho é o original" },
];

export interface FiltroHistorico {

  busca: string;
  estado: Estado | "todos";
  desfecho: Desfecho | "todos";

  de: string;
  ate: string;

  enviadaDe?: string;
  enviadaAte?: string;

  semInternas?: boolean;
}

export const FILTRO_VAZIO: FiltroHistorico = {
  busca: "",
  estado: "todos",
  desfecho: "todos",
  de: "",
  ate: "",
  enviadaDe: "",
  enviadaAte: "",
  semInternas: false,
};

export function filtroDoEndereco(params: { get(nome: string): string | null }): FiltroHistorico {
  const data = (n: string) => {
    const v = params.get(n) ?? "";
    return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "";
  };
  const e = params.get("estado") ?? "";
  return {
    ...FILTRO_VAZIO,
    estado: Object.prototype.hasOwnProperty.call(ESTADOS, e) ? (e as Estado) : "todos",
    de: data("de"),
    ate: data("ate"),
    enviadaDe: data("enviada_de"),
    enviadaAte: data("enviada_ate"),
    semInternas: params.get("internas") === "0",
  };
}

export function corteDeMeses(meses: number, hoje: Date = new Date()): string {
  const d = new Date(hoje.getFullYear(), hoje.getMonth() - meses, 1);
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(hoje.getDate(), ultimo));
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export const DIAS_DE_ABERTURA = 90;

export function corteDeDias(dias: number, hoje: Date = new Date()): string {
  const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - dias);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

const texto = (v: unknown): string => String(v ?? "").toUpperCase();

export const COLUNAS_DA_BUSCA = [
  "cliente",
  "marca",
  "produto",
  "geometria",
  "variante_comercial",
  "familia_base",
  "item",
  "item_meia",
  "motivo",
  "representante",
  "solicitante",
  "eng_responsavel",
  "dp",
] as const;

export const COLUNAS_DA_LISTA = [
  "id", "ficha", "versao", "seq",
  "cliente", "cliente_codigo", "cliente_grupo", "marca", "representante", "solicitante", "canal_venda",
  "produto", "geometria", "familia_base", "base_tipo", "variante_base", "variante_comercial", "dp",
  "item", "item_meia", "item_erp",
  "estado", "desfecho", "motivo", "motivo_situacao", "urgente", "eng_responsavel",
  "criado_em", "entrada_em", "data_solicitada", "entrega_prevista", "programada_para", "eng_inicio", "eng_fim",
  "comercial_ok_em", "enviada_em", "retorno_em", "veredito_em", "retorno_eng_em", "status_alterado_em",
] as const;

export const SELECT_DA_LISTA = COLUNAS_DA_LISTA.join(", ");

export function termosDaBusca(busca: string): string[] {
  return busca
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/[,()"'\\]/g, "").trim())
    .filter(Boolean);
}

export function filtrosDaBusca(busca: string, colunaUnica = true): string[] {
  const termos = termosDaBusca(busca);
  return termos.map((t) => {
    if (colunaUnica) return `busca.ilike.%${t}%`;
    const partes: string[] = COLUNAS_DA_BUSCA.map((c) => `${c}.ilike.%${t}%`);
    if (/^\d+$/.test(t)) partes.unshift(`ficha.eq.${t}`);
    return partes.join(",");
  });
}

export const SEM_COLUNA_DE_BUSCA = "42703";

export function combinaBusca(f: Ficha, busca: string): boolean {
  const termos = busca.trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (termos.length === 0) return true;
  const alvo = [
    f.ficha,
    f.versao,
    f.seq,
    f.cliente,
    f.marca,
    f.produto,
    f.geometria,
    f.variante_comercial,
    f.familia_base,
    f.item,
    f.item_meia,
    f.motivo,
    f.representante,
    f.solicitante,
    f.eng_responsavel,
    f.dp,
  ]
    .map(texto)
    .join(" | ");
  return termos.every((t) => alvo.includes(t));
}

export function filtrarHistorico(fichas: readonly Ficha[], filtro: FiltroHistorico): Ficha[] {
  return fichas.filter((f) => {
    if (filtro.estado !== "todos" && f.estado !== filtro.estado) return false;
    if (filtro.desfecho !== "todos" && f.desfecho !== filtro.desfecho) return false;
    if (filtro.de && (f.entrada_em ?? "") < filtro.de) return false;
    if (filtro.ate && (f.entrada_em ?? "") > filtro.ate) return false;
    if (filtro.semInternas && ehDemandaInterna(f)) return false;
    if (filtro.enviadaDe && (!f.enviada_em || f.enviada_em.slice(0, 10) < filtro.enviadaDe)) return false;
    if (filtro.enviadaAte && (!f.enviada_em || f.enviada_em.slice(0, 10) > filtro.enviadaAte)) return false;
    return combinaBusca(f, filtro.busca);
  });
}

export function ordenarHistorico(
  fichas: readonly Ficha[],
  coluna: ColunaHistorico,
  crescente: boolean
): Ficha[] {
  const sinal = crescente ? 1 : -1;
  const numerica = coluna === "ficha";
  return [...fichas].sort((a, b) => {
    if (numerica) {
      const d = (a.ficha - b.ficha) || (a.versao - b.versao) || (a.seq - b.seq);
      return d * sinal;
    }

    const x = coluna === "estado" ? situacaoDaFicha(a) : texto(a[coluna as keyof Ficha]);
    const y = coluna === "estado" ? situacaoDaFicha(b) : texto(b[coluna as keyof Ficha]);

    if (x === "" && y !== "") return 1;
    if (y === "" && x !== "") return -1;
    return x.localeCompare(y) * sinal || (a.ficha - b.ficha);
  });
}

export function resumoDoHistorico(fichas: readonly Ficha[]): {
  total: number;
  clientes: number;
  familias: number;
  projetos: number;
  aprovadas: number;
} {
  return {
    total: fichas.length,
    clientes: new Set(fichas.map((f) => texto(f.cliente)).filter(Boolean)).size,
    familias: new Set(fichas.map((f) => texto(f.produto)).filter(Boolean)).size,
    projetos: new Set(fichas.map((f) => texto(f.variante_comercial)).filter(Boolean)).size,
    aprovadas: fichas.filter((f) => f.estado === "aprovado").length,
  };
}
