import type { Estado, Ficha } from "./tipos";

export interface RepeticaoDaFila {
  id: string;
  ficha: number;
  versao: number;
  seq: number;

  numero: number;
  entrada_em: string;
  entrega_prevista: string | null;
  qtd_prancheta: number | null;
  qtd_provas: number | null;
  tamanho_provas: string | null;

  qtd_pecas?: number | null;
  observacoes: string | null;

  estado: "aguardando" | "desenvolvendo" | "aguardando_envio" | "entregue" | "cancelado";
  prioridade?: number | null;
  programada_para?: string | null;
  programada_hora?: string | null;
  eng_responsavel?: string | null;
  familia_base?: string | null;

  variante_base?: string | null;

  entrega_no_dia?: boolean | null;
  entrega_hora?: string | null;

  eng_inicio?: string | null;
  criado_em?: string | null;

  cliente?: string | null;
  marca?: string | null;
  representante?: string | null;
  solicitante?: string | null;
  canal_venda?: string | null;

  entrega_a_partir_de?: string | null;
}

export function pedidoDaRepeticao(r: Pick<RepeticaoDaFila, "cliente" | "marca" | "representante" | "solicitante" | "canal_venda">, mae: Ficha) {
  const propria = (r.cliente ?? "").trim();
  if (!propria) return null;
  const mudou = propria.toUpperCase() !== String(mae.cliente ?? "").trim().toUpperCase();
  return {
    cliente: propria,

    cliente_codigo: mudou ? null : mae.cliente_codigo,
    cliente_grupo: mudou ? null : mae.cliente_grupo,
    marca: r.marca ?? null,
    representante: r.representante ?? null,
    solicitante: r.solicitante ?? null,
    canal_venda: r.canal_venda ?? null,
  };
}

export type DeOndeVeioALinha = "ficha" | "repeticao";

export type LinhaDaFila = Ficha & {
  deOnde: DeOndeVeioALinha;

  idReal: string;

  repeticao: number | null;
};

const REPETICAO_EM_ABERTO = new Set(["aguardando", "desenvolvendo"]);

function estadoDaRepeticao(r: RepeticaoDaFila): Estado {
  return r.estado === "desenvolvendo" ? "desenvolvendo" : "aguardando";
}

export function repeticaoComoLinha(r: RepeticaoDaFila, mae: Ficha): LinhaDaFila {
  return {
    ...mae,

    ...pedidoDaRepeticao(r, mae),
    entrega_a_partir_de: r.entrega_a_partir_de ?? null,
    id: `rep:${r.id}`,
    idReal: r.id,
    deOnde: "repeticao",
    estado: estadoDaRepeticao(r),

    entrada_em: r.entrada_em,
    entrega_prevista: r.entrega_prevista,
    data_solicitada: r.entrega_prevista,
    qtd_prancheta: r.qtd_prancheta,
    qtd_provas: r.qtd_provas,
    tamanho_provas: r.tamanho_provas,
    qtd_pecas: r.qtd_pecas ?? null,
    observacoes: r.observacoes,
    prioridade: r.prioridade ?? null,
    programada_para: r.programada_para ?? null,
    programada_hora: r.programada_hora ?? null,
    eng_responsavel: r.eng_responsavel ?? mae.eng_responsavel ?? null,
    familia_base: r.familia_base ?? mae.familia_base ?? null,

    variante_base: r.variante_base ?? (r.familia_base ? null : (mae.variante_base ?? null)),

    repeticao: r.numero,

    eng_inicio: r.eng_inicio ?? null,
    criado_em: r.criado_em ?? null,

    desfecho: null,
    enviada_em: null,
    retorno_em: null,
    retorno_eng_em: null,
    eng_fim: null,
    eng_veredito: null,
    comercial_ok_em: null,
    veredito_em: null,
    motivo_situacao: null,
    manifestacao: null,

    urgente: false,

    entrega_no_dia: r.entrega_no_dia ?? false,
    entrega_hora: r.entrega_hora ?? null,

    sem_data_motivo: null,
  } as LinhaDaFila;
}

export function fichaComoLinha(f: Ficha): LinhaDaFila {
  return { ...f, deOnde: "ficha", idReal: f.id, repeticao: null };
}

export function filaComRepeticoes(
  fichasDaFila: readonly Ficha[],
  repeticoes: readonly RepeticaoDaFila[],
  todasAsFichas: readonly Ficha[]
): { fila: LinhaDaFila[]; semMae: RepeticaoDaFila[] } {
  const mae = new Map<string, Ficha>();
  for (const f of todasAsFichas) mae.set(`${f.ficha}|${f.versao}|${f.seq}`, f);

  const fila: LinhaDaFila[] = fichasDaFila.map(fichaComoLinha);
  const semMae: RepeticaoDaFila[] = [];
  for (const r of repeticoes) {
    if (!REPETICAO_EM_ABERTO.has(r.estado)) continue;
    const m = mae.get(`${r.ficha}|${r.versao}|${r.seq}`);
    if (!m) {
      semMae.push(r);
      continue;
    }
    fila.push(repeticaoComoLinha(r, m));
  }
  return { fila, semMae };
}

