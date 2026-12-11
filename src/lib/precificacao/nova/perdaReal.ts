import { montarBase, periodoDoAtalho, porFamilia, type AnoDeProducao, type BaseDeProducao } from "@/lib/dw/producaoHistorico";
import { itemEhLoteParcial } from "@/lib/loteParcial";
import { abrirPerda, juntarTotais, somarPerdaPor, totaisVazios } from "@/lib/producao/perda";
import { FAIXAS_DE_LOTE, type PerdaDaFaixa, type PerdaReal } from "./perda";

export const DIAS_MINIMOS_NO_ANO = 90;

export const chavesDoRetratoAnual = (ano: number): [string, string] => [`dw.producaoHistorico.${ano}.v2`, `dw.producaoHistorico.${ano}.v1`];

export interface JanelaDaPerdaReal {
  de: string;
  ate: string;

  rotulo: string;

  anos: number[];
}

const dataCurta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export function janelaDaPerdaReal(hoje: string): JanelaDaPerdaReal {
  const ano = Number(hoje.slice(0, 4));
  const dias = Math.round((Date.parse(`${hoje}T00:00:00Z`) - Date.parse(`${ano}-01-01T00:00:00Z`)) / 86_400_000) + 1;
  if (dias >= DIAS_MINIMOS_NO_ANO) return { de: `${ano}-01-01`, ate: hoje, rotulo: `${ano} até hoje`, anos: [ano] };
  const p = periodoDoAtalho("12meses", hoje);
  return { ...p, rotulo: `últimos 12 meses (${dataCurta(p.de)} a ${dataCurta(p.ate)})`, anos: [ano, ano - 1] };
}

export function perdaPorFaixaDeLote(base: BaseDeProducao, de: string, ate: string): { faixas: PerdaDaFaixa[]; geral: number | null } {

  const descrDaOp = new Map(base.producao.map((p) => [p.op, p.descr]));
  const porOp = somarPerdaPor(base.producao, (p) => Number(p.op), de, ate);
  const faixas: PerdaDaFaixa[] = FAIXAS_DE_LOTE.map((f) => ({ ...f, ops: 0, realizado: 0, refugo: 0, fora: 0, pct: null }));
  const totaisDaFaixa = FAIXAS_DE_LOTE.map(() => totaisVazios());
  let geral = totaisVazios();
  for (const [op, t] of porOp) {

    if (itemEhLoteParcial(descrDaOp.get(op) ?? "")) continue;
    const tamanho = t.bom + t.fora;
    const i = faixas.findIndex((x) => tamanho >= x.de && tamanho < x.ate);
    if (i < 0) continue;
    totaisDaFaixa[i] = juntarTotais(totaisDaFaixa[i]!, t);
    geral = juntarTotais(geral, t);
  }
  faixas.forEach((f, i) => {
    const t = totaisDaFaixa[i]!;
    f.ops = t.ops;
    f.realizado = t.bom;
    f.refugo = t.refugo;
    f.fora = t.fora;
    f.pct = t.perda;
  });
  return { faixas, geral: geral.perda };
}

export interface PerdaRealDosAnos {
  janela: JanelaDaPerdaReal;

  familias: PerdaReal[];
  faixas: { faixas: PerdaDaFaixa[]; geral: number | null };

  total: { ops: number; realizado: number; refugo: number; fora: number; pct: number | null };
}

export function perdaRealDosAnos(anos: readonly AnoDeProducao[], janela: JanelaDaPerdaReal): PerdaRealDosAnos {
  const base = montarBase(anos);
  const familias: PerdaReal[] = porFamilia(base, janela.de, janela.ate).map((f) => ({
    familia: f.familia,
    realizado: f.aprovado,
    refugo: f.refugado,
    fora: f.fora,
    ops: f.ops,
    pct: f.perda,
  }));
  const total = familias.reduce((t, f) => ({ ops: t.ops + f.ops, realizado: t.realizado + f.realizado, refugo: t.refugo + f.refugo, fora: t.fora + f.fora, pct: null }), {
    ops: 0,
    realizado: 0,
    refugo: 0,
    fora: 0,
    pct: null as number | null,
  });
  total.pct = abrirPerda(total.realizado, total.refugo, total.fora).perda;
  return { janela, familias, faixas: perdaPorFaixaDeLote(base, janela.de, janela.ate), total };
}
