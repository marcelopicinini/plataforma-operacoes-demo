import {
  baldeDe,
  chaveOp,
  ehOrdemReal,
  pecasPlausiveis,
  opsImplausiveis,
  semLancamentosRepetidos,
  MAXIMO_PECAS_POR_LANCAMENTO,
  MAXIMO_M_POR_MIN,
  MINIMO_DIGITOS_OP,
  MINIMO_PARA_CONTAR_MIN,
  type Balde,
} from "./paradas";
import { FAIXA_VELOCIDADE } from "../eficiencia/limpeza";

export {
  ehOrdemReal,
  pecasPlausiveis,
  opsImplausiveis,
  semLancamentosRepetidos,
  MAXIMO_PECAS_POR_LANCAMENTO,
  MAXIMO_M_POR_MIN,
  MINIMO_DIGITOS_OP,
  MINIMO_PARA_CONTAR_MIN,
};

export type EventoCru = {
  recurso: string | null;
  estado: string | null;
  duracao_min: number | string | null;
  parada_nome: string | null;
  parada_tipo: string | null;
  ordem: string | null;

  item?: string | null;

  performance_padrao?: number | string | null;
  qtde_boas: number | string | null;
  inicio: string;
};

export type ParadaDoDia = {
  motivo: string;
  tipo: string;
  balde: Balde;
  minutos: number;

  ocorrencias: number;
};

export type SetupLongo = {
  min: number;

  inicio: string;
  ordem: string | null;
};

export const SETUP_LONGO_MIN = 30;

export type DiaMaquina = {

  dia: string;
  maquina: string;
  minutosProduzindo: number;
  paradas: ParadaDoDia[];

  ops: string[];

  opsApontadas: string[];
  pecas: number;

  pecasDescartados: number;
  lancamentosDescartados: number;

  setupsMin: number[];

  setupsLongos: SetupLongo[];

  transicoesDeMatriz: number;
};

const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

export function diaLocal(iso: string): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  return new Date(t).toISOString().slice(0, 10);
}

export function resumirPorDia(eventosCrus: EventoCru[]): DiaMaquina[] {

  const limpos = semLancamentosRepetidos(eventosCrus);
  const eventos = limpos;

  const ruins = opsImplausiveis(eventos);

  type Acc = {
    dia: string;
    maquina: string;
    minutosProduzindo: number;
    paradas: Map<string, ParadaDoDia>;
    ops: Set<string>;
    opsApontadas: Set<string>;
    pecas: number;
    pecasDescartados: number;
    lancamentosDescartados: number;
    setupsMin: number[];
    setupsLongos: SetupLongo[];

    producoes: { inicio: string; ferramenta: string | null }[];
  };
  const mapa = new Map<string, Acc>();

  for (const e of eventos) {
    const maquina = (e.recurso ?? "").trim();
    if (!maquina) continue;
    const dia = diaLocal(e.inicio);
    if (!dia) continue;

    const chave = `${maquina}|${dia}`;
    let acc = mapa.get(chave);
    if (!acc) {
      acc = {
        dia,
        maquina,
        minutosProduzindo: 0,
        paradas: new Map(),
        ops: new Set(),
        opsApontadas: new Set(),
        pecas: 0,
        pecasDescartados: 0,
        lancamentosDescartados: 0,
        setupsMin: [],
        setupsLongos: [],
        producoes: [],
      };
      mapa.set(chave, acc);
    }

    const ordem = (e.ordem ?? "").trim();
    const opValida = ehOrdemReal(ordem) ? ordem : null;
    if (opValida) acc.ops.add(opValida);

    const qtde = num(e.qtde_boas);
    if (qtde > 0) {
      const opRuim = opValida !== null && ruins.has(chaveOp(maquina, opValida));
      if (!opRuim && pecasPlausiveis(qtde)) {
        acc.pecas += qtde;
        if (opValida) acc.opsApontadas.add(opValida);
      } else {
        acc.pecasDescartados += qtde;
        acc.lancamentosDescartados += 1;
      }
    }

    const duracao = num(e.duracao_min);
    const estado = (e.estado ?? "").toUpperCase();

    if (estado === "PRODUCAO") {
      if (duracao > 0) {
        acc.minutosProduzindo += duracao;

        if ((e.item ?? "").trim()) {
          acc.producoes.push({ inicio: e.inicio, ferramenta: ferramentaDoItem(e.item!) });
        }
      }
      continue;
    }
    if (estado !== "PARADA" || duracao <= 0) continue;

    const motivo = e.parada_nome?.trim() || "(sem motivo)";
    const tipo = e.parada_tipo?.trim() || "";
    let p = acc.paradas.get(motivo);
    if (!p) {
      p = {
        motivo,
        tipo,
        balde: baldeDe({ parada: { nomeParada: motivo, tipoParada: { nomeTipoParada: tipo } } }),
        minutos: 0,
        ocorrencias: 0,
      };
      acc.paradas.set(motivo, p);
    }
    p.minutos += duracao;
    if (duracao >= MINIMO_PARA_CONTAR_MIN) p.ocorrencias += 1;

    if (tipo.toLowerCase().includes("setup")) {
      acc.setupsMin.push(Math.round(duracao * 10) / 10);
      if (duracao >= SETUP_LONGO_MIN) {
        acc.setupsLongos.push({
          min: Math.round(duracao * 10) / 10,
          inicio: e.inicio,
          ordem: ehOrdemReal((e.ordem ?? "").trim()) ? (e.ordem ?? "").trim() : null,
        });
      }
    }
  }

  return [...mapa.values()]
    .map((a) => {

      a.producoes.sort((x, y) => x.inicio.localeCompare(y.inicio));

      let transicoes = 0;
      let naoClassificaveis = 0;
      let anterior: string | null = null;
      for (const pr of a.producoes) {
        if (pr.ferramenta === null) {
          if (anterior !== null) naoClassificaveis++;
          continue;
        }
        if (anterior !== null && pr.ferramenta !== anterior) transicoes++;
        anterior = pr.ferramenta;
      }
      return {
        dia: a.dia,
        maquina: a.maquina,
        minutosProduzindo: a.minutosProduzindo,
        paradas: [...a.paradas.values()],
        ops: [...a.ops],
        opsApontadas: [...a.opsApontadas],
        pecas: a.pecas,
        pecasDescartados: a.pecasDescartados,
        lancamentosDescartados: a.lancamentosDescartados,
        setupsMin: a.setupsMin,
        setupsLongos: a.setupsLongos,
        transicoesDeMatriz: transicoes,
        transicoesNaoClassificaveis: naoClassificaveis,
      };
    })
    .sort((x, y) => x.dia.localeCompare(y.dia) || x.maquina.localeCompare(y.maquina));
}

export type LinhaParada = {
  chave: string;
  tipo: string;
  balde: Balde;
  minutos: number;
  ocorrencias: number;

  minutosPorOp: number;

  media: number;

  fatia: number;
};

export type Agrupamento = "motivo" | "tipo";

export type ResumoPeriodo = {
  maquinas: string[];
  dias: number;

  diasComProducao: number;
  minutosProduzindo: number;
  minutosParadaProducao: number;
  minutosDesconexao: number;
  minutosDesconsiderado: number;
  ocorrenciasProducao: number;
  ops: number;
  opsApontadas: number;
  pecas: number;
  pecasDescartados: number;
  lancamentosDescartados: number;

  minutosParadaPorOp: number;
  pecasPorOp: number;

  velocidade: number;

  pecasPorDiaTipico: number;

  ocupacao: number;
};

export function mediana(valores: number[]): number {
  if (valores.length === 0) return 0;
  const s = valores.slice().sort((a, b) => a - b);
  const meio = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[meio - 1] + s[meio]) / 2 : s[meio];
}

export function resumirPeriodo(dias: DiaMaquina[]): ResumoPeriodo {
  const ops = new Set<string>();
  const opsApontadas = new Set<string>();
  const maquinas = new Set<string>();
  const datas = new Set<string>();
  let minutosProduzindo = 0;
  let pecas = 0;
  let pecasDescartados = 0;
  let lancamentosDescartados = 0;
  let paradaProducao = 0;
  let desconexao = 0;
  let desconsiderado = 0;
  let ocorrenciasProducao = 0;

  const pecasPorData = new Map<string, number>();

  for (const d of dias) {
    maquinas.add(d.maquina);
    datas.add(d.dia);
    minutosProduzindo += d.minutosProduzindo;
    pecas += d.pecas;
    pecasDescartados += d.pecasDescartados;
    lancamentosDescartados += d.lancamentosDescartados;
    for (const o of d.ops) ops.add(o);
    for (const o of d.opsApontadas) opsApontadas.add(o);
    pecasPorData.set(d.dia, (pecasPorData.get(d.dia) ?? 0) + d.pecas);

    for (const p of d.paradas) {
      if (p.balde === "desconexao") desconexao += p.minutos;
      else if (p.balde === "desconsiderado") desconsiderado += p.minutos;
      else {
        paradaProducao += p.minutos;
        ocorrenciasProducao += p.ocorrencias;
      }
    }
  }

  const comProducao = [...pecasPorData.values()].filter((m) => m > 0);
  const ligado = minutosProduzindo + paradaProducao;

  return {
    maquinas: [...maquinas].sort(),
    dias: datas.size,
    diasComProducao: comProducao.length,
    minutosProduzindo,
    minutosParadaProducao: paradaProducao,
    minutosDesconexao: desconexao,
    minutosDesconsiderado: desconsiderado,
    ocorrenciasProducao,
    ops: ops.size,
    opsApontadas: opsApontadas.size,
    pecas,
    pecasDescartados,
    lancamentosDescartados,
    minutosParadaPorOp: ops.size > 0 ? paradaProducao / ops.size : 0,
    pecasPorOp: opsApontadas.size > 0 ? pecas / opsApontadas.size : 0,
    velocidade: minutosProduzindo > 0 ? pecas / minutosProduzindo : 0,
    pecasPorDiaTipico: mediana(comProducao),
    ocupacao: ligado > 0 ? minutosProduzindo / ligado : 0,
  };
}

export function tabelaDeParadas(
  dias: DiaMaquina[],
  agrupamento: Agrupamento,
  totalOps: number
): LinhaParada[] {
  const mapa = new Map<string, LinhaParada>();
  let totalProducao = 0;

  for (const d of dias) {
    for (const p of d.paradas) {
      const chave = agrupamento === "tipo" ? p.tipo || "(sem tipo)" : p.motivo;
      let l = mapa.get(chave);
      if (!l) {
        l = {
          chave,
          tipo: p.tipo,
          balde: p.balde,
          minutos: 0,
          ocorrencias: 0,
          minutosPorOp: 0,
          media: 0,
          fatia: 0,
        };
        mapa.set(chave, l);
      }
      l.minutos += p.minutos;
      l.ocorrencias += p.ocorrencias;

      if (p.balde === "producao") l.balde = "producao";
      if (p.balde === "producao") totalProducao += p.minutos;
    }
  }

  return [...mapa.values()]
    .map((l) => {

      const ehSetupAutomatico = l.chave.toUpperCase().includes("SETUP OPERACIONAL");
      const ocorrencias = ehSetupAutomatico && totalOps > 1 ? totalOps : l.ocorrencias;
      return {
        ...l,
        ocorrencias,
        media: ocorrencias > 0 ? l.minutos / ocorrencias : 0,
        minutosPorOp: totalOps > 0 ? l.minutos / totalOps : 0,
        fatia: l.balde === "producao" && totalProducao > 0 ? l.minutos / totalProducao : 0,
      };
    })
    .sort((a, b) => {
      const peso = (x: LinhaParada) =>
        x.balde === "producao" ? 0 : x.balde === "desconexao" ? 1 : 2;
      return peso(a) - peso(b) || b.minutos - a.minutos;
    });
}

export type PontoMes = {
  mes: string;
  pecas: number;
  minutosProduzindo: number;
  minutosParadaProducao: number;
  ops: number;
  velocidade: number;
  paradaPorOp: number;
  ocupacao: number;
};

export function serieMensal(dias: DiaMaquina[]): PontoMes[] {
  type Acc = {
    pecas: number;
    prod: number;
    parada: number;
    ops: Set<string>;
  };
  const mapa = new Map<string, Acc>();
  for (const d of dias) {
    const mes = d.dia.slice(0, 7);
    let a = mapa.get(mes);
    if (!a) {
      a = { pecas: 0, prod: 0, parada: 0, ops: new Set() };
      mapa.set(mes, a);
    }
    a.pecas += d.pecas;
    a.prod += d.minutosProduzindo;
    for (const o of d.ops) a.ops.add(o);
    for (const p of d.paradas) if (p.balde === "producao") a.parada += p.minutos;
  }

  return [...mapa.entries()]
    .sort((x, y) => x[0].localeCompare(y[0]))
    .map(([mes, a]) => ({
      mes,
      pecas: a.pecas,
      minutosProduzindo: a.prod,
      minutosParadaProducao: a.parada,
      ops: a.ops.size,
      velocidade: a.prod > 0 ? a.pecas / a.prod : 0,
      paradaPorOp: a.ops.size > 0 ? a.parada / a.ops.size : 0,
      ocupacao: a.prod + a.parada > 0 ? a.prod / (a.prod + a.parada) : 0,
    }));
}

export function filtrar(
  dias: DiaMaquina[],
  de: string,
  ate: string,
  maquina: string | null
): DiaMaquina[] {
  return dias.filter(
    (d) => d.dia >= de && d.dia <= ate && (maquina === null || d.maquina === maquina)
  );
}

export type FatiaDia = {
  dia: string;
  maquina: string;

  prod: number[];

  parada: number[];

  fora: number[];
};

const HORA_MS = 3_600_000;

export function fatiarPorHora(eventos: EventoCru[]): FatiaDia[] {
  const mapa = new Map<string, FatiaDia>();

  for (const e of eventos) {
    const maquina = (e.recurso ?? "").trim();
    if (!maquina) continue;
    let restante = num(e.duracao_min);
    if (restante <= 0) continue;

    const estado = (e.estado ?? "").toUpperCase();
    let alvo: keyof Pick<FatiaDia, "prod" | "parada" | "fora">;
    if (estado === "PRODUCAO") alvo = "prod";
    else if (estado === "PARADA") {
      const balde = baldeDe({
        parada: {
          nomeParada: e.parada_nome ?? "",
          tipoParada: { nomeTipoParada: e.parada_tipo ?? "" },
        },
      });
      alvo = balde === "producao" ? "parada" : "fora";
    } else continue;

    const t0 = new Date(e.inicio).getTime();
    if (!Number.isFinite(t0)) continue;
    let t = t0;

    let passos = 0;
    const MAXIMO_PASSOS = 90_000;

    while (restante > 0 && passos < MAXIMO_PASSOS) {
      passos++;
      const iso = new Date(t).toISOString();
      const dia = iso.slice(0, 10);
      const hora = Number(iso.slice(11, 13));

      const chave = `${maquina}|${dia}`;
      let f = mapa.get(chave);
      if (!f) {
        f = {
          dia,
          maquina,
          prod: new Array(24).fill(0),
          parada: new Array(24).fill(0),
          fora: new Array(24).fill(0),
        };
        mapa.set(chave, f);
      }

      const fimDaHora = Math.floor(t / HORA_MS) * HORA_MS + HORA_MS;
      const cabeNaHora = (fimDaHora - t) / 60_000;
      const usa = Math.min(restante, cabeNaHora);
      f[alvo][hora] += usa;
      restante -= usa;
      t = fimDaHora;
    }
  }

  return [...mapa.values()]
    .map((f) => ({
      ...f,
      prod: f.prod.map((v) => Math.round(v)),
      parada: f.parada.map((v) => Math.round(v)),
      fora: f.fora.map((v) => Math.round(v)),
    }))
    .sort((x, y) => x.dia.localeCompare(y.dia) || x.maquina.localeCompare(y.maquina));
}

export function filtrarFatias(
  fatias: FatiaDia[],
  de: string,
  ate: string,
  maquina: string | null
): FatiaDia[] {
  return fatias.filter(
    (f) => f.dia >= de && f.dia <= ate && (maquina === null || f.maquina === maquina)
  );
}

export const MINIMO_PADRAO_M_MIN = 3;

export type OpDaMaquina = {
  maquina: string;
  ordem: string;

  item: string;

  dia: string;
  minutosProduzindo: number;

  pecas: number;

  setupMin: number;

  inicio: string;
  fim: string;

  padrao: number;
};

export function resumirPorOps(eventosCrus: EventoCru[]): OpDaMaquina[] {

  const limpos = semLancamentosRepetidos(eventosCrus);
  const eventos = limpos;
  const ruins = opsImplausiveis(eventos);

  type Acc = {
    maquina: string;
    ordem: string;
    dia: string;
    diaProducao: string | null;
    minutosProduzindo: number;
    pecas: number;
    setupMin: number;
    inicioMs: number;
    fimMs: number;

    itens: Map<string, number>;

    padroes: Map<number, number>;
  };
  const mapa = new Map<string, Acc>();

  for (const e of eventos) {
    const maquina = (e.recurso ?? "").trim();
    const ordem = String(e.ordem ?? "").trim();
    if (!maquina || !ehOrdemReal(ordem)) continue;

    const dia = diaLocal(e.inicio);
    if (!dia) continue;

    const chave = chaveOp(maquina, ordem);
    let a = mapa.get(chave);
    if (!a) {
      a = {
        maquina,
        ordem,
        dia,
        diaProducao: null,
        minutosProduzindo: 0,
        pecas: 0,
        setupMin: 0,
        inicioMs: Number.POSITIVE_INFINITY,
        fimMs: 0,
        itens: new Map(),
        padroes: new Map(),
      };
      mapa.set(chave, a);
    }
    if (dia < a.dia) a.dia = dia;

    const duracao = num(e.duracao_min);
    const estado = (e.estado ?? "").toUpperCase();
    const item = (e.item ?? "").trim();

    const quandoMs = Date.parse(e.inicio);
    if (Number.isFinite(quandoMs)) {
      if (quandoMs < a.inicioMs) a.inicioMs = quandoMs;
      const fimDoEvento = quandoMs + Math.max(0, duracao) * 60_000;
      if (fimDoEvento > a.fimMs) a.fimMs = fimDoEvento;
    }

    if (estado === "PRODUCAO" && duracao > 0) {
      a.minutosProduzindo += duracao;
      if (a.diaProducao === null || dia < a.diaProducao) a.diaProducao = dia;
      if (item) a.itens.set(item, (a.itens.get(item) ?? 0) + duracao);
      const pp = num(e.performance_padrao);
      if (pp >= MINIMO_PADRAO_M_MIN) a.padroes.set(pp, (a.padroes.get(pp) ?? 0) + duracao);
    }

    if (estado === "PARADA" && duracao > 0) {
      const tipo = (e.parada_tipo ?? "").toLowerCase();
      if (tipo.includes("setup")) a.setupMin += duracao;
    }

    const qtde = num(e.qtde_boas);
    if (qtde > 0 && !ruins.has(chave) && pecasPlausiveis(qtde)) {
      a.pecas += qtde;
    }
  }

  return [...mapa.values()]
    .map((a) => {
      let item = "";
      let maior = -1;
      for (const [nome, min] of a.itens) {
        if (min > maior) {
          maior = min;
          item = nome;
        }
      }
      let padrao = 0;
      let pesoPadrao = -1;
      for (const [p, min] of a.padroes) {
        if (min > pesoPadrao) {
          pesoPadrao = min;
          padrao = p;
        }
      }
      return {
        maquina: a.maquina,
        ordem: a.ordem,
        item,
        dia: a.diaProducao ?? a.dia,
        minutosProduzindo: Math.round(a.minutosProduzindo * 10) / 10,
        pecas: Math.round(a.pecas),
        inicio: Number.isFinite(a.inicioMs) ? new Date(a.inicioMs).toISOString() : "",
        fim: a.fimMs > 0 ? new Date(a.fimMs).toISOString() : "",
        setupMin: Math.round(a.setupMin * 10) / 10,
        padrao: Math.round(padrao * 10) / 10,
      };
    })
    .sort((x, y) => x.dia.localeCompare(y.dia) || x.ordem.localeCompare(y.ordem));
}

export type OpNoDia = {
  maquina: string;
  ordem: string;
  dia: string;

  minutosProduzindo: number;

  pecas: number;

  padrao: number;
};

export function resumirPorOpDia(eventos: EventoCru[]): OpNoDia[] {
  const porOp = new Map(resumirPorOps(eventos).map((o) => [chaveOp(o.maquina, o.ordem), o]));

  const minutos = new Map<string, number>();
  for (const e of eventos) {
    if ((e.estado ?? "").toUpperCase() !== "PRODUCAO") continue;
    const duracao = num(e.duracao_min);
    if (duracao <= 0) continue;
    const maquina = (e.recurso ?? "").trim();
    const ordem = String(e.ordem ?? "").trim();
    if (!maquina || !ehOrdemReal(ordem)) continue;
    const dia = diaLocal(e.inicio);
    if (!dia) continue;
    const k = `${chaveOp(maquina, ordem)}|${dia}`;
    minutos.set(k, (minutos.get(k) ?? 0) + duracao);
  }

  const saida: OpNoDia[] = [];
  for (const [k, min] of minutos) {
    const corte = k.lastIndexOf("|");
    const op = porOp.get(k.slice(0, corte));

    if (!op || op.minutosProduzindo <= 0) continue;
    saida.push({
      maquina: op.maquina,
      ordem: op.ordem,
      dia: k.slice(corte + 1),
      minutosProduzindo: Math.round(min * 10) / 10,
      pecas: Math.round(op.pecas * (min / op.minutosProduzindo)),
      padrao: op.padrao,
    });
  }
  return saida.sort((a, b) => a.dia.localeCompare(b.dia) || a.ordem.localeCompare(b.ordem));
}

export function filtrarOps(
  ops: OpDaMaquina[],
  de: string,
  ate: string,
  maquina: string | null
): OpDaMaquina[] {
  return ops.filter(
    (o) => o.dia >= de && o.dia <= ate && (maquina === null || o.maquina === maquina)
  );
}

export type DiscordanciaDeQuantidade = {
  maquina: string;
  ordem: string;
  item: string;

  pecasCrus: number;
  minutosProduzindo: number;

  velocidadeImplicita: number;

  primeiroDia?: string;
  ultimoDia?: string;
  maiorLancamento?: { pecas: number; quando: string };
};

export function discordanciasDeQuantidade(
  eventosCrus: EventoCru[],
  limite = 10
): DiscordanciaDeQuantidade[] {

  const eventos = semLancamentosRepetidos(eventosCrus);
  const ruins = opsImplausiveis(eventos);
  if (ruins.size === 0) return [];

  type Acc = { maquina: string; ordem: string; item: string; pecas: number; minutos: number; primeiro: string; ultimo: string; maior: { pecas: number; quando: string } };
  const mapa = new Map<string, Acc>();

  for (const e of eventos) {
    const maquina = (e.recurso ?? "").trim();
    const ordem = String(e.ordem ?? "").trim();
    if (!maquina || !ehOrdemReal(ordem)) continue;
    const chave = chaveOp(maquina, ordem);
    if (!ruins.has(chave)) continue;

    let a = mapa.get(chave);
    if (!a) {
      a = { maquina, ordem, item: "", pecas: 0, minutos: 0, primeiro: e.inicio, ultimo: e.inicio, maior: { pecas: 0, quando: e.inicio } };
      mapa.set(chave, a);
    }
    const item = (e.item ?? "").trim();
    if (item && !a.item) a.item = item;
    a.pecas += num(e.qtde_boas);
    if (e.inicio < a.primeiro) a.primeiro = e.inicio;
    if (e.inicio > a.ultimo) a.ultimo = e.inicio;
    if (num(e.qtde_boas) > a.maior.pecas) a.maior = { pecas: Math.round(num(e.qtde_boas)), quando: e.inicio };
    if ((e.estado ?? "").toUpperCase() === "PRODUCAO") a.minutos += num(e.duracao_min);
  }

  return [...mapa.values()]
    .map((a) => ({
      maquina: a.maquina,
      ordem: a.ordem,
      item: a.item,
      pecasCrus: Math.round(a.pecas),
      minutosProduzindo: Math.round(a.minutos),
      velocidadeImplicita:
        a.minutos > 0 ? Math.round((a.pecas / a.minutos) * 10) / 10 : 0,
      primeiroDia: diaLocal(a.primeiro),
      ultimoDia: diaLocal(a.ultimo),
      maiorLancamento: a.maior,
    }))

    .sort((x, y) => y.ultimoDia.localeCompare(x.ultimoDia) || y.velocidadeImplicita - x.velocidadeImplicita)
    .slice(0, limite);
}

const ACABAMENTOS_DE_ITEM = new Set([
  "ZINCADO", "BRUTO", "FOSFATIZADO", "PINTADO", "PRETO", "CROMADO", "NIQUELADO",
  "OXIDADO", "GALVANIZADO", "ANODIZADO", "DECAPADO", "NATURAL", "TEMPERADO",
]);

function ehAcabamentoDeItem(token: string): boolean {
  if (ACABAMENTOS_DE_ITEM.has(token)) return true;
  if (token.length < 4 || !/^[A-Z]+$/.test(token)) return false;
  for (const acabamento of ACABAMENTOS_DE_ITEM) {
    if (acabamento.length > token.length && acabamento.startsWith(token)) return true;
  }
  return false;
}

export const LIMITE_DO_ITEM_NO_MES = 18;

export function itemVeioCortado(itemBruto: string): boolean {
  return itemBruto.trim().length === LIMITE_DO_ITEM_NO_MES;
}

export function ferramentaDoItem(itemBruto: string): string | null {
  const nome = itemBruto.toUpperCase().trim();
  if (!nome) return null;

  if (itemVeioCortado(nome)) return null;
  const tokens = nome.split(/\s+/);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (!/^\d{2,}$/.test(t)) continue;

    if (i === tokens.length - 1 && t.length === 2) continue;
    return t;
  }
  return null;
}

export function familiaDoItemMes(itemBruto: string): string {
  const nome = itemBruto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
  if (!nome) return "";

  const tokens = nome.split(" ");
  while (tokens.length > 1) {
    const ultimo = tokens[tokens.length - 1];

    if (/^\d+[.,]\d+$/.test(ultimo)) break;
    const ehCodigo = /^\d+$/.test(ultimo);
    const ehAcabamento = ehAcabamentoDeItem(ultimo);
    const ehCurto = /^[A-Z]{1,3}$/.test(ultimo);
    const ehMisto = /\d/.test(ultimo) && /[A-Z]/.test(ultimo);
    if (!ehCodigo && !ehAcabamento && !ehCurto && !ehMisto) break;
    tokens.pop();
  }
  return tokens.join(" ");
}

export type BaldeDeTempo = "semana" | "mes";

export type PontoTendencia = {

  chave: string;
  rotulo: string;
  ops: number;

  valores: Record<string, number>;
};

function segundaDaSemana(dia: string): string {
  const d = new Date(`${dia}T12:00:00Z`);
  const desloca = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - desloca);
  return d.toISOString().slice(0, 10);
}

export function mesesNoRecorte(linhas: readonly { dia: string }[]): number {
  const meses = new Set<string>();
  for (const l of linhas) if (l.dia) meses.add(l.dia.slice(0, 7));
  return meses.size;
}

export function baldeDoRecorte(linhas: readonly { dia: string }[]): BaldeDeTempo {
  return mesesNoRecorte(linhas) >= 2 ? "mes" : "semana";
}

export const MOTIVO_TEMPO_TOTAL = "Tempo total (com setup)";
export const MOTIVO_PARADAS_TOTAIS = "Paradas totais (sem setup)";

const ehSetupOperacional = (motivo: string) => motivo.toUpperCase().includes("SETUP OPERACIONAL");

export function tendenciaDeParadas(
  dias: DiaMaquina[],
  motivos: string[],
  balde: BaldeDeTempo
): PontoTendencia[] {
  type Acc = { ops: Set<string>; minutos: Map<string, number> };
  const mapa = new Map<string, Acc>();

  const querTempoTotal = motivos.includes(MOTIVO_TEMPO_TOTAL);
  const querParadasTotais = motivos.includes(MOTIVO_PARADAS_TOTAIS);

  for (const d of dias) {
    const chave = balde === "mes" ? d.dia.slice(0, 7) : segundaDaSemana(d.dia);
    let a = mapa.get(chave);
    if (!a) {
      a = { ops: new Set(), minutos: new Map() };
      mapa.set(chave, a);
    }
    for (const o of d.ops) a.ops.add(o);
    for (const p of d.paradas) {

      if (p.balde === "producao") {
        if (querTempoTotal) {
          a.minutos.set(MOTIVO_TEMPO_TOTAL, (a.minutos.get(MOTIVO_TEMPO_TOTAL) ?? 0) + p.minutos);
        }
        if (querParadasTotais && !ehSetupOperacional(p.motivo)) {
          a.minutos.set(MOTIVO_PARADAS_TOTAIS, (a.minutos.get(MOTIVO_PARADAS_TOTAIS) ?? 0) + p.minutos);
        }
      }
      if (!motivos.includes(p.motivo)) continue;
      a.minutos.set(p.motivo, (a.minutos.get(p.motivo) ?? 0) + p.minutos);
    }
  }

  return [...mapa.entries()]
    .sort((x, y) => x[0].localeCompare(y[0]))
    .map(([chave, a]) => {
      const valores: Record<string, number> = {};
      for (const m of motivos) {
        valores[m] = a.ops.size > 0 ? Math.round(((a.minutos.get(m) ?? 0) / a.ops.size) * 10) / 10 : 0;
      }
      const rotulo =
        balde === "mes"
          ? new Date(`${chave}-15T12:00:00Z`)
              .toLocaleDateString("pt-BR", { month: "short", year: "2-digit" })
              .replace(".", "")
          : `${chave.slice(8, 10)}/${chave.slice(5, 7)}`;
      return { chave, rotulo, ops: a.ops.size, valores };
    });
}

export const MINIMO_MIN_PARA_VELOCIDADE = 5;

export function opMedeVelocidade(o: { pecas: number; minutosProduzindo: number }): boolean {
  if (!(o.pecas > 0) || !(o.minutosProduzindo >= MINIMO_MIN_PARA_VELOCIDADE)) return false;
  const v = o.pecas / o.minutosProduzindo;
  return v >= FAIXA_VELOCIDADE.min && v <= FAIXA_VELOCIDADE.max;
}

export const MINIMO_OPS_POR_PRODUTO = 5;

export type VelocidadeProduto = {

  item: string;

  itens: number;
  ops: number;
  horasProduzindo: number;

  mediana: number;
  p25: number;
  p75: number;

  padrao: number;
};

export type VelocidadeDoRecorte = {
  produtos: VelocidadeProduto[];

  referencia: number;

  opsNaReferencia: number;
};

export function velocidadePorProduto(ops: OpDaMaquina[]): VelocidadeDoRecorte {
  const velocidades: number[] = [];
  const porFamilia = new Map<
    string,
    { vels: number[]; minutos: number; padroes: number[]; itens: Set<string> }
  >();

  for (const o of ops) {

    if (!opMedeVelocidade(o)) continue;
    const v = o.pecas / o.minutosProduzindo;
    velocidades.push(v);
    if (!o.item) continue;

    const familia = familiaDoItemMes(o.item);
    if (!familia) continue;
    let p = porFamilia.get(familia);
    if (!p) {
      p = { vels: [], minutos: 0, padroes: [], itens: new Set() };
      porFamilia.set(familia, p);
    }
    p.vels.push(v);
    p.minutos += o.minutosProduzindo;
    p.itens.add(o.item);
    if (o.padrao >= MINIMO_PADRAO_M_MIN) p.padroes.push(o.padrao);
  }

  const quartil = (ordenado: number[], f: number) =>
    ordenado[Math.min(ordenado.length - 1, Math.floor(ordenado.length * f))];

  const produtos = [...porFamilia.entries()]
    .filter(([, p]) => p.vels.length >= MINIMO_OPS_POR_PRODUTO)
    .map(([item, p]) => {
      const ordenado = [...p.vels].sort((a, b) => a - b);
      return {
        item,
        itens: p.itens.size,
        ops: p.vels.length,
        horasProduzindo: Math.round(p.minutos / 6) / 10,
        mediana: Math.round(mediana(p.vels) * 10) / 10,
        p25: Math.round(quartil(ordenado, 0.25) * 10) / 10,
        p75: Math.round(quartil(ordenado, 0.75) * 10) / 10,
        padrao: Math.round(mediana(p.padroes) * 10) / 10,
      };
    })
    .sort((a, b) => b.horasProduzindo - a.horasProduzindo);

  return {
    produtos,
    referencia: Math.round(mediana(velocidades) * 10) / 10,
    opsNaReferencia: velocidades.length,
  };
}
