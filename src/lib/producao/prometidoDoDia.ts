import { calcularCarteiraDetalhada, diasAteEntrega, opsDeLoteParcialDaProgramacao } from "../pcp/carteira";
import type { ItemProgramacao, MaquinaProgramacao } from "../pcp/parse";

export interface FotoDaProgramacao {

  referencia: string;
  centro: string;
  descricao: string;
  itens: ItemProgramacao[] | null;
  gerado_em?: string | null;
  importado_em: string;
}

export interface OpPrometida {

  op: string;

  chave: string;
  item: string;

  pecas: number;
  loteParcial: boolean;

  entrega: string;

  naFotoDeHoje: boolean;
}

export interface BaseDoPrometido {
  hoje: string;

  fonte: "hoje" | "anterior" | "nenhuma";

  referenciaAnterior: string | null;

  importadoHojeEm: string | null;
  prometidas: OpPrometida[];

  atrasadas: OpPrometida[];

  basePintadaFora: number;
}

const digitos = (op: unknown) => String(op ?? "").replace(/\D/g, "");

function comoMaquinas(fotos: readonly FotoDaProgramacao[]): MaquinaProgramacao[] {
  return fotos.map((f) => ({ centro: f.centro, descricao: f.descricao, itens: Array.isArray(f.itens) ? f.itens : [] }));
}

function ultimaImportacao(fotos: readonly FotoDaProgramacao[]): FotoDaProgramacao[] {
  const max = fotos.reduce((m, f) => (String(f.importado_em) > m ? String(f.importado_em) : m), "");
  return fotos.filter((f) => String(f.importado_em) === max);
}

function opsDaFoto(fotos: readonly FotoDaProgramacao[], hoje: string) {
  const maquinas = comoMaquinas(fotos);
  const carteira = calcularCarteiraDetalhada(maquinas, new Date(`${hoje}T12:00:00`));
  const meias = opsDeLoteParcialDaProgramacao(maquinas);
  const porChave = new Map<string, Omit<OpPrometida, "naFotoDeHoje">>();
  for (const l of carteira.linhas) {
    const chave = digitos(l.op) || l.op;
    const meia = meias.has(chave);
    porChave.set(chave, { op: l.op, chave, item: l.item, pecas: l.qtd * (meia ? 0.5 : 1), loteParcial: meia, entrega: l.entrega });
  }
  return { porChave, baseFora: carteira.basePintadaFora.ops };
}

export function baselineDoPrometido(fotos: readonly FotoDaProgramacao[], hoje: string): BaseDoPrometido {
  const dia = hoje.slice(0, 10);
  const deHoje = fotos.filter((f) => String(f.referencia).slice(0, 10) === dia);
  const antes = fotos.filter((f) => String(f.referencia).slice(0, 10) < dia);
  const referenciaAnterior = antes.reduce<string | null>(
    (m, f) => (m === null || String(f.referencia).slice(0, 10) > m ? String(f.referencia).slice(0, 10) : m),
    null
  );
  const anterior = referenciaAnterior
    ? ultimaImportacao(antes.filter((f) => String(f.referencia).slice(0, 10) === referenciaAnterior))
    : [];
  const hojeUltima = ultimaImportacao(deHoje);

  const daAnterior = opsDaFoto(anterior, dia);

  const deHojeTudo = opsDaFoto(deHoje, dia);
  const deHojeUltima = opsDaFoto(hojeUltima, dia);
  const temHoje = deHoje.length > 0;

  const todas = new Map<string, OpPrometida>();
  for (const [k, o] of daAnterior.porChave) todas.set(k, { ...o, naFotoDeHoje: false });
  for (const [k, o] of deHojeTudo.porChave) todas.set(k, { ...o, naFotoDeHoje: deHojeUltima.porChave.has(k) });

  const prometidas: OpPrometida[] = [];
  for (const o of todas.values()) if (diasAteEntrega(o.entrega, dia) === 0) prometidas.push(o);

  const maisNova = temHoje ? deHojeUltima.porChave : daAnterior.porChave;
  const atrasadas: OpPrometida[] = [];
  for (const [k, o] of maisNova) {
    const d = diasAteEntrega(o.entrega, dia);
    if (d !== null && d < 0) atrasadas.push({ ...o, naFotoDeHoje: temHoje && deHojeUltima.porChave.has(k) });
  }

  const porPecas = (a: OpPrometida, b: OpPrometida) => b.pecas - a.pecas;
  return {
    hoje: dia,
    fonte: temHoje ? "hoje" : referenciaAnterior ? "anterior" : "nenhuma",
    referenciaAnterior,
    importadoHojeEm: hojeUltima[0]?.importado_em ?? null,
    prometidas: prometidas.sort(porPecas),
    atrasadas: atrasadas.sort(porPecas),
    basePintadaFora: temHoje ? deHojeTudo.baseFora : daAnterior.baseFora,
  };
}

export interface RevisadaHoje {
  op: string;
  pecas: number;
}

export interface AcompanhamentoDoPrometido {
  prometido: { ops: number; pecas: number };

  entregue: {
    ops: number;
    pecas: number;

    pelaRevisao: number;

    saiuDaProgramacao: number;
  } | null;
  faltam: { ops: number; pecas: number } | null;

  pctPecas: number | null;
  pctOps: number | null;
  atrasadas: { ops: number; pecas: number };
}

export function acompanharPrometido(base: BaseDoPrometido, revisadas: readonly RevisadaHoje[] | null): AcompanhamentoDoPrometido {
  const soma = (l: readonly OpPrometida[]) => l.reduce((s, o) => s + o.pecas, 0);
  const prometido = { ops: base.prometidas.length, pecas: soma(base.prometidas) };

  const revisadoPorChave = new Map<string, number>();
  for (const r of revisadas ?? []) {
    const k = digitos(r.op);
    if (k) revisadoPorChave.set(k, (revisadoPorChave.get(k) ?? 0) + (Number(r.pecas) || 0));
  }
  const atrasadasAbertas = base.atrasadas.filter((o) => !revisadoPorChave.has(o.chave));
  const atrasadas = { ops: atrasadasAbertas.length, pecas: soma(atrasadasAbertas) };

  if (revisadas === null) return { prometido, entregue: null, faltam: null, pctPecas: null, pctOps: null, atrasadas };

  let ops = 0;
  let pecas = 0;
  let pelaRevisao = 0;
  let saiuDaProgramacao = 0;
  const faltam = { ops: 0, pecas: 0 };
  for (const o of base.prometidas) {
    const revisado = revisadoPorChave.get(o.chave);
    if (revisado !== undefined) {
      ops++;
      pelaRevisao++;
      pecas += revisado;
    } else if (base.fonte === "hoje" && !o.naFotoDeHoje) {
      ops++;
      saiuDaProgramacao++;
      pecas += o.pecas;
    } else {
      faltam.ops++;
      faltam.pecas += o.pecas;
    }
  }
  return {
    prometido,
    entregue: { ops, pecas, pelaRevisao, saiuDaProgramacao },
    faltam,
    pctPecas: prometido.pecas > 0 ? pecas / prometido.pecas : null,
    pctOps: prometido.ops > 0 ? ops / prometido.ops : null,
    atrasadas,
  };
}
