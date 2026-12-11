import { erpSql } from "@/lib/erp/simulado/sql";
export const ROTULO_DA_PERDA = "Perda";

export const EXPLICACAO_DA_PERDA =
  "refugo + fora de especificação (FE1/FE2/FE3/LOC-FE na entrada da OP) ÷ (produzido bom + refugo + fora); o refugo da OP conta uma vez no período";

export const EXPLICACAO_DO_PRODUZIDO =
  "o que a OP pôs no estoque (sem o CQ, menos os estornos) menos o fora de especificação (FE1/FE2/FE3/LOC-FE na entrada da OP); lote parcial pela metade";

export const DEPOSITOS_FORA_DE_ESPECIFICACAO = ["FE1", "FE2", "FE3"] as const;

export const LOCALIZACAO_FORA_DE_ESPECIFICACAO = "LOC-FE";

export const SQL_APROVADO_DA_LINHA = (m = "m") =>
  erpSql("SQL_APROVADO_DA_LINHA", { m });

export const SQL_CQ_DA_LINHA = (m = "m") =>
  erpSql("SQL_CQ_DA_LINHA", { m });

export const SQL_ESTORNO_DA_LINHA = (m = "m") =>
  erpSql("SQL_ESTORNO_DA_LINHA", { m });

export const SQL_ONDE_FORA_DE_ESPECIFICACAO = (m = "m") =>
  erpSql("SQL_ONDE_FORA_DE_ESPECIFICACAO", { m });

export const SQL_FORA_DA_LINHA = (m = "m") =>
  erpSql("SQL_FORA_DA_LINHA", { m });

export const SQL_BOM_DA_LINHA = (m = "m") => `(${SQL_APROVADO_DA_LINHA(m)}) - (${SQL_FORA_DA_LINHA(m)})`;

export const METADE_MEIA = (coluna: string) =>
  `sum(case when right(descr, 3) = 'lote parcial' then (${coluna}) / 2 else ${coluna} end)`;

export interface PerdaAberta {

  perda: number | null;

  perdaRefugo: number | null;

  perdaFora: number | null;
}

export function abrirPerda(bom: number, refugo: number, fora: number): PerdaAberta {
  const b = Number(bom) || 0;
  const r = Number(refugo) || 0;
  const f = Number(fora) || 0;
  const total = b + r + f;
  if (!(total > 0)) return { perda: null, perdaRefugo: null, perdaFora: null };
  return { perda: (r + f) / total, perdaRefugo: r / total, perdaFora: f / total };
}

export interface LinhaDeProducao {
  dia: string;
  op: number | string;
  aprov: number;
  refug: number;
  fora?: number | null;
}

export const bomDaLinha = (l: { aprov?: number | null; fora?: number | null }): number => (Number(l.aprov) || 0) - (Number(l.fora) || 0);

export const foraDaLinha = (l: { fora?: number | null }): number => Number(l.fora) || 0;

export interface TotaisDePerda extends PerdaAberta {

  bom: number;

  refugo: number;

  fora: number;

  ops: number;
}

export const totaisVazios = (): TotaisDePerda => ({ bom: 0, refugo: 0, fora: 0, ops: 0, perda: null, perdaRefugo: null, perdaFora: null });

export class SomaDePerda {
  bom = 0;
  refugo = 0;
  fora = 0;
  private readonly vistas = new Set<string>();

  somar(l: LinhaDeProducao): boolean {
    this.bom += bomDaLinha(l);
    this.fora += foraDaLinha(l);
    const op = String(l.op);
    if (this.vistas.has(op)) return false;
    this.vistas.add(op);
    this.refugo += Number(l.refug) || 0;
    return true;
  }

  get ops(): number {
    return this.vistas.size;
  }

  get totais(): TotaisDePerda {
    return { bom: this.bom, refugo: this.refugo, fora: this.fora, ops: this.vistas.size, ...abrirPerda(this.bom, this.refugo, this.fora) };
  }
}

const dentro = (dia: string, de?: string, ate?: string) => (!de || dia >= de) && (!ate || dia <= ate);

export function somarPerda(linhas: readonly LinhaDeProducao[], de?: string, ate?: string): TotaisDePerda {
  const s = new SomaDePerda();
  for (const l of linhas) if (dentro(l.dia, de, ate)) s.somar(l);
  return s.totais;
}

export function somarPerdaPor<K>(
  linhas: readonly LinhaDeProducao[],
  chave: (l: LinhaDeProducao) => K | readonly K[],
  de?: string,
  ate?: string
): Map<K, TotaisDePerda> {
  const somas = new Map<K, SomaDePerda>();
  for (const l of linhas) {
    if (!dentro(l.dia, de, ate)) continue;
    const c = chave(l);
    const chaves = (Array.isArray(c) ? c : [c]) as readonly K[];
    for (const k of chaves) {
      let s = somas.get(k);
      if (!s) {
        s = new SomaDePerda();
        somas.set(k, s);
      }
      s.somar(l);
    }
  }
  return new Map([...somas.entries()].map(([k, s]) => [k, s.totais]));
}

export function juntarTotais(a: TotaisDePerda, b: TotaisDePerda): TotaisDePerda {
  const bom = a.bom + b.bom;
  const refugo = a.refugo + b.refugo;
  const fora = a.fora + b.fora;
  return { bom, refugo, fora, ops: a.ops + b.ops, ...abrirPerda(bom, refugo, fora) };
}

export const pecasPerdidos = (t: { refugo: number; fora: number }): number => (t.refugo || 0) + (t.fora || 0);

export const pecasNoTotal = (t: { bom: number; refugo: number; fora: number }): number => (t.bom || 0) + (t.refugo || 0) + (t.fora || 0);
