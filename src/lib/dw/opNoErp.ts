import { erpSql } from "@/lib/erp/simulado/sql";
import { ESTABELECIMENTO } from "./ordensAbertas";

export function numeroDaOp(texto: string): string | null {
  const d = String(texto ?? "").replace(/\D/g, "");
  return d.length >= 6 && d.length <= 8 ? d : null;
}

export function sqlOpNoErp(op: string): string {
  return erpSql("sqlOpNoErp", { op });
}

export function sqlOperacoesDaOp(op: string): string {
  return erpSql("sqlOperacoesDaOp", { op });
}

export interface OperacaoNoErp {
  operacao: number;
  maquina: string;

  fim: string | null;
}

export interface OpNoErp {
  op: string;
  item: string;
  descricao: string;
  estado: string;
  qtde: number;
  saldo: number;
  inicio: string | null;
  cliente: string;
  operacoes: OperacaoNoErp[];

  ultima: OperacaoNoErp | null;
}

const texto = (v: unknown) => String(v ?? "").trim();
const data = (v: unknown) => {
  const s = texto(v).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
};

export function montarOpNoErp(
  cabecalho: readonly Record<string, unknown>[],
  operacoes: readonly Record<string, unknown>[]
): OpNoErp | null {
  const c = cabecalho[0];
  if (!c) return null;
  const ops: OperacaoNoErp[] = operacoes
    .map((o) => ({ operacao: Number(o.operacao) || 0, maquina: texto(o.maquina), fim: data(o.fim) }))
    .sort((a, b) => a.operacao - b.operacao);
  const terminadas = ops.filter((o) => o.fim !== null);

  const ultima = terminadas.reduce<OperacaoNoErp | null>(
    (m, o) => (!m || o.fim! > m.fim! || (o.fim === m.fim && o.operacao > m.operacao) ? o : m),
    null
  );
  return {
    op: texto(c.op).replace(/\D/g, ""),
    item: texto(c.item),
    descricao: texto(c.descricao),
    estado: texto(c.estado),
    qtde: Number(c.qtde) || 0,
    saldo: Number(c.saldo) || 0,
    inicio: data(c.inicio),
    cliente: texto(c.cliente),
    operacoes: ops,
    ultima,
  };
}

export interface OpNosRetratos {
  op: OpNoErp;
  fonte: "abertas" | "produzidos";

  rodandoEm: string | null;
}

export function opNosRetratos(
  op: string,
  abertas: readonly { op: string; item: string; descricao: string; estado: string; qtde: number; saldo: number; inicio: string | null; cliente: string; rodandoEm: string | null }[] | null,
  produzidos: readonly { op: number | string; descr: string; aprov: number; primeiroDia: string; ultimoDia: string }[] | null
): OpNosRetratos | null {
  const alvo = op.replace(/\D/g, "");
  if (!alvo) return null;
  const aberta = (abertas ?? []).find((o) => String(o.op).replace(/\D/g, "") === alvo);
  if (aberta) {
    return {
      fonte: "abertas",
      rodandoEm: aberta.rodandoEm,
      op: {
        op: alvo,
        item: aberta.item,
        descricao: aberta.descricao,
        estado: aberta.estado,
        qtde: aberta.qtde,
        saldo: aberta.saldo,
        inicio: aberta.inicio,
        cliente: aberta.cliente,
        operacoes: [],
        ultima: null,
      },
    };
  }
  const feita = (produzidos ?? []).find((p) => String(p.op).replace(/\D/g, "") === alvo);
  if (feita) {
    return {
      fonte: "produzidos",
      rodandoEm: null,
      op: {
        op: alvo,
        item: "",
        descricao: feita.descr,
        estado: "Entrou no estoque",
        qtde: feita.aprov,
        saldo: 0,
        inicio: feita.primeiroDia || null,
        cliente: "",
        operacoes: [],
        ultima: { operacao: 0, maquina: "entrada no estoque", fim: feita.ultimoDia || null },
      },
    };
  }
  return null;
}
