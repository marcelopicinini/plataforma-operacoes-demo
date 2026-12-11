export const NOME_DO_MES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
] as const;

export type AnoMes = { ano: number; mes: number };

export function chaveDoMes({ ano, mes }: AnoMes): string {
  return `${ano}-${String(mes).padStart(2, "0")}`;
}

export function rotuloDoMes({ ano, mes }: AnoMes): string {
  return `${NOME_DO_MES[mes - 1]}/${String(ano).slice(2)}`;
}

export function mesAtras(dia: string, n: number): AnoMes {
  const [ano, mes] = dia.slice(0, 7).split("-").map(Number);
  const total = ano * 12 + (mes - 1) - n;
  return { ano: Math.floor(total / 12), mes: (total % 12) + 1 };
}

export function mesAnterior(dia: string): AnoMes & { chave: string; rotulo: string } {
  const m = mesAtras(dia, 1);
  return { ...m, chave: chaveDoMes(m), rotulo: rotuloDoMes(m) };
}

export function ultimoDiaDoMes({ ano, mes }: AnoMes): string {
  return new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10);
}

export type OpcaoBase = 1 | 3 | 6 | "ano";

export type JanelaBase = {

  de: string;

  ate: string;

  rotulo: string;

  meses: string[];
};

function mesesEntre(inicio: AnoMes, fim: AnoMes): string[] {
  const de = inicio.ano * 12 + (inicio.mes - 1);
  const ate = fim.ano * 12 + (fim.mes - 1);
  const lista: string[] = [];
  for (let t = de; t <= ate; t++) {
    lista.push(chaveDoMes({ ano: Math.floor(t / 12), mes: (t % 12) + 1 }));
  }
  return lista;
}

function rotuloDaFaixa(inicio: AnoMes, fim: AnoMes, anoDeHoje: number): string {
  const nomeIni = NOME_DO_MES[inicio.mes - 1];
  const nomeFim = NOME_DO_MES[fim.mes - 1];
  if (inicio.ano === anoDeHoje && fim.ano === anoDeHoje) return `${nomeIni}–${nomeFim}`;
  if (inicio.ano === fim.ano) return `${nomeIni}–${nomeFim}/${String(fim.ano).slice(2)}`;
  return `${rotuloDoMes(inicio)}–${rotuloDoMes(fim)}`;
}

export function janelaDaBase(hoje: string, quantosMeses: number): JanelaBase {
  const n = Math.max(1, Math.floor(quantosMeses));
  const fim = mesAtras(hoje, 1);
  const inicio = mesAtras(hoje, n);
  return {
    de: `${chaveDoMes(inicio)}-01`,
    ate: ultimoDiaDoMes(fim),
    rotulo: n === 1 ? rotuloDoMes(fim) : rotuloDaFaixa(inicio, fim, Number(hoje.slice(0, 4))),
    meses: mesesEntre(inicio, fim),
  };
}

export function janelaDoAnoPassado(hoje: string): JanelaBase {
  const ano = Number(hoje.slice(0, 4)) - 1;
  return {
    de: `${ano}-01-01`,
    ate: `${ano}-12-31`,
    rotulo: String(ano),
    meses: mesesEntre({ ano, mes: 1 }, { ano, mes: 12 }),
  };
}

export function janelaDaOpcao(hoje: string, opcao: OpcaoBase): JanelaBase {
  return opcao === "ano" ? janelaDoAnoPassado(hoje) : janelaDaBase(hoje, opcao);
}

export const OPCOES_BASE: { valor: OpcaoBase; botao: string }[] = [
  { valor: 1, botao: "mês anterior" },
  { valor: 3, botao: "3 meses" },
  { valor: 6, botao: "6 meses" },
  { valor: "ano", botao: "ano passado" },
];

export type Cobertura = {
  primeiroDia: string | null;

  opsPorMes: Record<string, number>;
};

export type Disponibilidade = { ok: true } | { ok: false; porque: string };

function diaFalado(dia: string): string {
  return `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`;
}

export function baseDisponivel(
  janela: JanelaBase,
  cobertura: Cobertura,
  minimoOps: number
): Disponibilidade {
  if (cobertura.primeiroDia === null) {
    return { ok: false, porque: "não há apontamento no histórico" };
  }
  if (janela.de < cobertura.primeiroDia) {
    return {
      ok: false,
      porque: `o apontamento só começa em ${diaFalado(cobertura.primeiroDia)}`,
    };
  }
  const ops = janela.meses.reduce((s, m) => s + (cobertura.opsPorMes[m] ?? 0), 0);
  if (ops < minimoOps) {
    return { ok: false, porque: `só ${ops} OPs no período, mínimo ${minimoOps}` };
  }
  return { ok: true };
}
