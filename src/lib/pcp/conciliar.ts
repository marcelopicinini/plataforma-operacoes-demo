import type { MaquinaProgramacao } from "./parse";
import type { OperacaoSequencia } from "./useSequencia";

export function chaveDaOperacao(op: string, seq: string | number): string {
  const d = (v: string | number) => String(v ?? "").replace(/[^0-9]/g, "");
  return `${d(op)}/${d(seq)}`;
}

export type OperacaoConciliada = OperacaoSequencia & {

  nova: boolean;
};

export type Conciliacao = {

  operacoes: OperacaoConciliada[];

  novas: number;

  orfas: OperacaoSequencia[];
};

export function conciliar(
  maquinas: MaquinaProgramacao[],
  sequencia: OperacaoSequencia[]
): Conciliacao {
  const porChave = new Map<string, OperacaoSequencia>();
  for (const o of sequencia) porChave.set(chaveDaOperacao(o.op, o.seq), o);

  const operacoes: OperacaoConciliada[] = [];
  const usadas = new Set<string>();
  let novas = 0;

  for (const m of maquinas) {

    let posicaoBase = 0;
    for (const i of m.itens) {
      const j = porChave.get(chaveDaOperacao(i.op, i.seq));
      if (j && j.centro === m.centro) posicaoBase = Math.max(posicaoBase, j.posicao);
    }

    let ordemDoTxt = 0;
    for (const i of m.itens) {
      const chave = chaveDaOperacao(i.op, i.seq);
      const daSequencia = porChave.get(chave);
      ordemDoTxt++;

      const mesmaMaquina = daSequencia?.centro === m.centro;
      if (mesmaMaquina && daSequencia) usadas.add(chave);
      if (!mesmaMaquina) novas++;

      operacoes.push({

        id: mesmaMaquina && daSequencia ? daSequencia.id : `nova:${m.centro}:${chave}`,
        op: i.op,
        seq: Number(String(i.seq).replace(/[^0-9]/g, "")) || 0,
        centro: m.centro,
        descricao: m.descricao,
        item: i.item,
        cliente: i.cliente,
        ferramenta: i.ferramenta,
        qtd: i.qtdPrev ?? 0,
        dtTermino: i.dtTermino,
        posicao:
          mesmaMaquina && daSequencia ? daSequencia.posicao : posicaoBase + ordemDoTxt,
        estado: mesmaMaquina && daSequencia ? daSequencia.estado : "nova",
        fixada: mesmaMaquina && daSequencia ? daSequencia.fixada : false,
        origem: mesmaMaquina && daSequencia ? daSequencia.origem : "erp",
        roteiroMudouEm: mesmaMaquina && daSequencia ? (daSequencia.roteiroMudouEm ?? null) : null,
        criadoEm: mesmaMaquina && daSequencia ? (daSequencia.criadoEm ?? null) : null,
        nova: !mesmaMaquina,
      });
    }
  }

  const orfas = sequencia.filter((o) => !usadas.has(chaveDaOperacao(o.op, o.seq)));
  return { operacoes, novas, orfas };
}
