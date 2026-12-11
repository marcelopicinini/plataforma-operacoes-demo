import { diasUteisEntre } from "./fila";
import { ESTADOS, segmentoDoCanal, type Estado, type Ficha } from "./tipos";

export type FiltroProjetos = {

  dias: number | null;

  estados: Set<string>;
  segmento: string | null;
  motivo: string | null;
  cliente: string | null;
  representante: string | null;
  marca: string | null;
};

export const FILTRO_VAZIO = (): FiltroProjetos => ({
  dias: null,
  estados: new Set(),
  segmento: null,
  motivo: null,
  cliente: null,
  representante: null,
  marca: null,
});

export const PERIODOS = [
  { dias: 90, rotulo: "90 dias" },
  { dias: 365, rotulo: "1 ano" },
  { dias: 730, rotulo: "2 anos" },
  { dias: null, rotulo: "tudo" },
] as const;

export const filtroAtivo = (f: FiltroProjetos): number =>
  (f.dias !== null ? 1 : 0) +
  f.estados.size +
  [f.segmento, f.motivo, f.cliente, f.representante, f.marca].filter(Boolean).length;

export function aplicarFiltro(fichas: Ficha[], f: FiltroProjetos, hoje: string): Ficha[] {
  if (filtroAtivo(f) === 0) return fichas;
  const corte =
    f.dias === null
      ? null
      : new Date(new Date(`${hoje}T12:00:00`).getTime() - f.dias * 86_400_000)
          .toISOString()
          .slice(0, 10);
  const cabe = (escolhido: string | null, v: string | null | undefined) =>
    escolhido === null || (v ?? "") === escolhido;
  return fichas.filter(
    (x) =>
      (corte === null || String(x.entrada_em ?? "") >= corte) &&
      (f.estados.size === 0 || f.estados.has(x.estado)) &&
      cabe(f.segmento, x.canal_venda ? segmentoDoCanal(x.canal_venda) : null) &&
      cabe(f.motivo, x.motivo) &&
      cabe(f.cliente, x.cliente) &&
      cabe(f.representante, x.representante) &&
      cabe(f.marca, x.marca)
  );
}

export function opcoesDoFiltro(fichas: Ficha[]) {
  const porFrequencia = (f: (x: Ficha) => string | null | undefined) => {
    const conta = new Map<string, number>();
    for (const x of fichas) {
      const v = f(x);
      if (!v || !String(v).trim()) continue;
      conta.set(String(v), (conta.get(String(v)) ?? 0) + 1);
    }
    return [...conta.entries()].sort((a, b) => b[1] - a[1]).map(([v, n]) => ({ valor: v, quantas: n }));
  };
  return {
    estados: porFrequencia((x) => x.estado),
    segmentos: porFrequencia((x) => (x.canal_venda ? segmentoDoCanal(x.canal_venda) : null)),
    motivos: porFrequencia((x) => x.motivo),
    clientes: porFrequencia((x) => x.cliente),
    representantes: porFrequencia((x) => x.representante),
    marcas: porFrequencia((x) => x.marca),
  };
}

const FECHADOS: Estado[] = ["aprovado", "reprovado", "cancelado", "eng_reprovou"];
export const ehFechada = (e: Estado) => FECHADOS.includes(e);

export type PorCliente = {
  cliente: string;
  total: number;
  aprovadas: number;
  reprovadas: number;
  canceladas: number;

  fechadas: number;

  taxaAprovacao: number | null;

  taxaSobreTotal: number | null;

  cicloMediano: number | null;
};

export function porCliente(fichas: Ficha[], feriados?: Set<string>): PorCliente[] {
  const mapa = new Map<string, Ficha[]>();
  for (const f of fichas) {
    const c = (f.cliente || "(sem cliente)").trim();
    if (!mapa.has(c)) mapa.set(c, []);
    mapa.get(c)!.push(f);
  }
  return [...mapa.entries()]
    .map(([cliente, lista]) => {
      const fechadas = lista.filter((f) => ehFechada(f.estado));
      const aprovadas = lista.filter((f) => f.estado === "aprovado").length;
      const ciclos = lista
        .filter((f) => f.enviada_em)
        .map((f) => diasUteisEntre(f.entrada_em, f.enviada_em!, feriados))
        .filter((d) => d >= 0);
      return {
        cliente,
        total: lista.length,
        aprovadas,
        reprovadas: lista.filter((f) => f.estado === "reprovado").length,
        canceladas: lista.filter((f) => f.estado === "cancelado").length,
        fechadas: fechadas.length,
        taxaAprovacao: fechadas.length > 0 ? aprovadas / fechadas.length : null,
        taxaSobreTotal: lista.length > 0 ? aprovadas / lista.length : null,
        cicloMediano: mediana(ciclos),
      };
    })
    .sort((a, b) => b.total - a.total);
}

export type FaixaAbc = "A" | "B" | "C";

export type LinhaAbc = PorCliente & {
  faixa: FaixaAbc;

  acumulado: number;
};

export function curvaAbc(linhas: PorCliente[]): LinhaAbc[] {
  const total = linhas.reduce((s, l) => s + l.total, 0);
  if (total === 0) return [];
  let soma = 0;
  return [...linhas]
    .sort((a, b) => b.total - a.total)
    .map((l) => {
      soma += l.total;
      const acumulado = soma / total;
      const faixa: FaixaAbc = acumulado <= 0.8 ? "A" : acumulado <= 0.95 ? "B" : "C";
      return { ...l, acumulado, faixa };
    });
}

export type ResumoAbc = { faixa: FaixaAbc; clientes: number; fichas: number; fatia: number }[];

export function resumoAbc(abc: LinhaAbc[]): ResumoAbc {
  const total = abc.reduce((s, l) => s + l.total, 0);
  return (["A", "B", "C"] as FaixaAbc[])
    .map((faixa) => {
      const doGrupo = abc.filter((l) => l.faixa === faixa);
      const fichas = doGrupo.reduce((s, l) => s + l.total, 0);
      return { faixa, clientes: doGrupo.length, fichas, fatia: total > 0 ? fichas / total : 0 };
    })
    .filter((x) => x.clientes > 0);
}

export type PorEstado = { estado: Estado; rotulo: string; quantas: number; fatia: number }[];

export function porEstado(fichas: Ficha[]): PorEstado {
  const conta = new Map<Estado, number>();
  for (const f of fichas) conta.set(f.estado, (conta.get(f.estado) ?? 0) + 1);
  const total = fichas.length;
  return [...conta.entries()]
    .map(([estado, quantas]) => ({
      estado,
      rotulo: ESTADOS[estado]?.rotulo ?? estado,
      quantas,
      fatia: total > 0 ? quantas / total : 0,
    }))
    .sort((a, b) => b.quantas - a.quantas);
}

export function motivosDeNaoAprovacao(fichas: Ficha[]): { motivo: string; quantas: number }[] {
  const conta = new Map<string, number>();
  for (const f of fichas) {
    if (f.estado !== "reprovado" && f.estado !== "cancelado" && f.estado !== "eng_reprovou") continue;
    const m = (f.motivo_situacao || "(sem motivo registrado)").trim();
    conta.set(m, (conta.get(m) ?? 0) + 1);
  }
  return [...conta.entries()]
    .map(([motivo, quantas]) => ({ motivo, quantas }))
    .sort((a, b) => b.quantas - a.quantas);
}

export function porCampo(
  fichas: Ficha[],
  campo: "representante" | "marca" | "produto" | "canal_venda" | "motivo" | "geometria"
): { valor: string; quantas: number }[] {
  const conta = new Map<string, number>();
  for (const f of fichas) {
    const v = String(f[campo] ?? "").trim();
    if (!v) continue;
    conta.set(v, (conta.get(v) ?? 0) + 1);
  }
  return [...conta.entries()]
    .map(([valor, quantas]) => ({ valor, quantas }))
    .sort((a, b) => b.quantas - a.quantas);
}

export type PontoDoMes = {
  mes: string;
  entradas: number;
  aprovadas: number;
  canceladas: number;
  cicloMediano: number | null;
};

export function evolucaoMensal(fichas: Ficha[], feriados?: Set<string>): PontoDoMes[] {
  const mapa = new Map<string, Ficha[]>();
  for (const f of fichas) {
    const mes = String(f.entrada_em ?? "").slice(0, 7);
    if (mes.length !== 7) continue;
    if (!mapa.has(mes)) mapa.set(mes, []);
    mapa.get(mes)!.push(f);
  }
  return [...mapa.entries()]
    .map(([mes, lista]) => ({
      mes,
      entradas: lista.length,
      aprovadas: lista.filter((f) => f.estado === "aprovado").length,
      canceladas: lista.filter((f) => f.estado === "cancelado").length,
      cicloMediano: mediana(
        lista
          .filter((f) => f.enviada_em)
          .map((f) => diasUteisEntre(f.entrada_em, f.enviada_em!, feriados))
          .filter((d) => d >= 0)
      ),
    }))
    .sort((a, b) => (a.mes < b.mes ? -1 : 1));
}

export type Panorama = {
  total: number;
  abertas: number;
  cicloMediano: number | null;
  retornoMediano: number | null;
  taxaAprovacao: number | null;
  noPrazo: number | null;
  esperandoResposta: number;
};

export function panorama(fichas: Ficha[], feriados?: Set<string>, hoje?: string): Panorama {
  const ciclos: number[] = [];
  const retornos: number[] = [];
  let noPrazoSim = 0;
  let noPrazoTotal = 0;
  let esperando = 0;
  for (const f of fichas) {

    if (!f.enviada_em && f.entrega_prevista && hoje && f.entrega_prevista < hoje) {
      noPrazoTotal++;
    }
    if (f.enviada_em) {
      const c = diasUteisEntre(f.entrada_em, f.enviada_em, feriados);
      if (c >= 0) ciclos.push(c);
      if (f.entrega_prevista) {
        noPrazoTotal++;
        if (f.enviada_em <= f.entrega_prevista) noPrazoSim++;
      }
      if (f.retorno_em) {
        const dias = Math.round(
          (new Date(`${f.retorno_em}T12:00:00`).getTime() -
            new Date(`${f.enviada_em}T12:00:00`).getTime()) /
            86_400_000
        );
        if (dias >= 0) retornos.push(dias);
      } else if (f.estado === "aguardando_retorno") {
        esperando++;
      }
    }
  }
  const fechadas = fichas.filter((f) => ehFechada(f.estado));
  const aprovadas = fichas.filter((f) => f.estado === "aprovado").length;
  return {
    total: fichas.length,
    abertas: fichas.filter((f) => ESTADOS[f.estado].aberto).length,
    cicloMediano: mediana(ciclos),
    retornoMediano: mediana(retornos),
    taxaAprovacao: fechadas.length > 0 ? aprovadas / fechadas.length : null,
    noPrazo: noPrazoTotal > 0 ? noPrazoSim / noPrazoTotal : null,
    esperandoResposta: esperando,
  };
}

export function mediana(v: number[]): number | null {
  if (v.length === 0) return null;
  const o = [...v].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : Math.round(((o[m - 1] + o[m]) / 2) * 10) / 10;
}
