import {
  DIAS_DA_PRODUCAO,
  MESES_DO_CLIENTE,
  deColunas,
  type FamiliaDoCliente,
  type ItemDoPedido,
  type NotaDoItem,
  type OpDoErp,
  type Renegociacao,
  type SondaDaProducao,
  type SondaDoCliente,
  type Valor,
} from "@/lib/dw/cumprimento";

export const CHAVE_DA_PRODUCAO = `dw.ltProducao.${DIAS_DA_PRODUCAO}d.v2`;

export const chaveDoCliente = (familia: FamiliaDoCliente) => `dw.ltCliente.${MESES_DO_CLIENTE}pç.${familia}.v1`;

export type RetratoDaProducao =
  | {
      ok: true;
      geradoEm: string;
      janelaDias: number;
      colunas: readonly string[];
      linhas: Valor[][];

      renegociacoes: { colunas: readonly string[]; linhas: Valor[][] } | null;

      falhas: string[];
      sonda: SondaDaProducao;
      ms: number;
    }
  | { ok: false; mensagem: string; oQueFazer?: string };

export type RetratoDoCliente =
  | {
      ok: true;
      familia: FamiliaDoCliente;
      meses: number;
      geradoEm: string;

      hoje: string;
      colunas: readonly string[];
      linhas: Valor[][];

      notas: { colunas: readonly string[]; linhas: Valor[][] };

      descricoes: Record<string, string>;
      falhas: string[];
      sonda: SondaDoCliente;

      descartes: { datasImpossiveis: number; notasSemData: number; notasSemItem: number };
      ms: number;
    }
  | { ok: false; mensagem: string; oQueFazer?: string };

export function opsDoRetrato(dado: Extract<RetratoDaProducao, { ok: true }>): OpDoErp[] {
  const ops = deColunas(dado.colunas, dado.linhas) as unknown as OpDoErp[];
  if (dado.renegociacoes) {
    const por = new Map<string, Renegociacao[]>();
    for (const l of deColunas(dado.renegociacoes.colunas, dado.renegociacoes.linhas)) {
      const op = String(l.op ?? "");
      const lista = por.get(op) ?? [];
      lista.push({
        seq: typeof l.seq === "number" ? l.seq : null,
        antiga: typeof l.antiga === "string" ? l.antiga : null,
        nova: typeof l.nova === "string" ? l.nova : null,
        calculo: typeof l.calculo === "string" ? l.calculo : null,
      });
      por.set(op, lista);
    }
    for (const o of ops) o.renegociacoes = por.get(o.op) ?? [];
  } else {
    for (const o of ops) o.renegociacoes = null;
  }
  return ops;
}

export function itensDoRetrato(dado: Extract<RetratoDoCliente, { ok: true }>): ItemDoPedido[] {
  const itens = deColunas(dado.colunas, dado.linhas).map((o) => ({
    ...(o as unknown as ItemDoPedido),
    familia: dado.familia,
    descricao: dado.descricoes[String(o.item ?? "")] ?? null,
    notas: [] as NotaDoItem[],
  }));
  for (const n of deColunas(dado.notas.colunas, dado.notas.linhas)) {
    const i = typeof n.i === "number" ? n.i : Number(n.i);
    const it = itens[i];
    if (!it || typeof n.emissao !== "string") continue;
    it.notas.push({
      nota: String(n.nota ?? ""),
      serie: String(n.serie ?? ""),
      emissao: n.emissao,
      qtd: typeof n.qtd === "number" ? n.qtd : null,
      natureza: typeof n.natureza === "string" ? n.natureza : null,
      embarque: typeof n.embarque === "string" ? n.embarque : null,
    });
  }
  return itens;
}
