// Ferramentas do assistente: funções de leitura sobre a fábrica fictícia.
//
// O modelo de linguagem não acessa o banco nem inventa números: ele escolhe uma destas
// ferramentas, o servidor executa e devolve só o resultado agregado. As mesmas regras
// das telas (paradas, refugo, prazos) valem aqui, então a resposta bate com o que o
// usuário vê no módulo correspondente.
import { LINHAS, hojeLocal, isoDe, msDoDia, type Simulacao } from "@/lib/fabrica/modelo";

export type Args = Record<string, unknown>;

export interface Ferramenta {
  nome: string;
  descricao: string;
  parametros: { type: "object"; properties: Record<string, { type: string; description: string; enum?: string[] }>; required?: string[] };
  rotulo: (a: Args) => string;
  executar: (sim: Simulacao, a: Args, hoje: string) => unknown;
}

const DIA = 86_400_000;
const r1 = (n: number) => Math.round(n * 10) / 10;
const pct = (a: number, b: number) => (b > 0 ? r1((a / b) * 100) : null);

function janela(a: Args, hoje: string, padrao = 7) {
  const dias = Math.min(90, Math.max(1, Math.round(Number(a.dias) || padrao)));
  const ate = hoje;
  const de = isoDe(msDoDia(hoje) - (dias - 1) * DIA);
  const antesAte = isoDe(msDoDia(de) - DIA);
  const antesDe = isoDe(msDoDia(de) - dias * DIA);
  return { dias, de, ate, antesDe, antesAte };
}

function linhaDoArg(v: unknown) {
  const t = String(v ?? "").toUpperCase();
  if (!t || t === "TODAS") return null;
  return LINHAS.find((l) => l.nome.includes(t.replace(/^LINHA\s*/, "")) || l.recurso === t) ?? null;
}

function resumoDaLinha(sim: Simulacao, recurso: string, de: string, ate: string) {
  let produzindo = 0, parado = 0, pecas = 0;
  const ops = new Set<string>();
  for (const e of sim.eventos) {
    if (e.recurso !== recurso) continue;
    const dia = e.inicio.slice(0, 10);
    if (dia < de || dia > ate) continue;
    if (e.estado === "PRODUCAO") {
      produzindo += e.duracao_min;
      pecas += e.qtde_boas ?? 0;
      if (e.ordem) ops.add(e.ordem);
    } else if (!/FIM DE TURNO|INTERVALO|REFEI/i.test(e.parada_nome ?? "")) {
      parado += e.duracao_min;
    }
  }
  return {
    horasProduzindo: r1(produzindo / 60),
    horasParadas: r1(parado / 60),
    ocupacaoPct: pct(produzindo, produzindo + parado),
    pecasBoas: Math.round(pecas),
    velocidadePcMin: produzindo > 0 ? r1(pecas / produzindo) : null,
    ops: ops.size,
  };
}

const ferramentaDesempenho: Ferramenta = {
  nome: "desempenho_das_linhas",
  descricao:
    "Desempenho de produção de cada linha (Linha Alfa e Linha Beta) num período, comparado com o período anterior de mesmo tamanho: horas produzindo, horas paradas, ocupação, peças boas, velocidade média em peças por minuto e número de OPs.",
  parametros: { type: "object", properties: { dias: { type: "number", description: "Tamanho do período em dias, contando até hoje. Padrão 7." } } },
  rotulo: (a) => `desempenho das linhas, últimos ${Number(a.dias) || 7} dias`,
  executar: (sim, a, hoje) => {
    const j = janela(a, hoje);
    return {
      periodo: `${j.de} a ${j.ate}`,
      periodoAnterior: `${j.antesDe} a ${j.antesAte}`,
      linhas: LINHAS.map((l) => ({
        linha: l.nome,
        atual: resumoDaLinha(sim, l.recurso, j.de, j.ate),
        anterior: resumoDaLinha(sim, l.recurso, j.antesDe, j.antesAte),
      })),
    };
  },
};

const ferramentaParadas: Ferramenta = {
  nome: "paradas_por_motivo",
  descricao:
    "Pareto das paradas de uma linha (ou das duas, separadas por linha) num período: minutos, ocorrências, minutos por ocorrência e percentual do tempo ligado de cada motivo, comparado com o período anterior. Não inclui fim de turno e intervalos.",
  parametros: {
    type: "object",
    properties: {
      linha: { type: "string", description: "ALFA, BETA ou TODAS.", enum: ["ALFA", "BETA", "TODAS"] },
      dias: { type: "number", description: "Tamanho do período em dias. Padrão 7." },
    },
  },
  rotulo: (a) => `paradas por motivo${a.linha && a.linha !== "TODAS" ? ` da Linha ${String(a.linha).toLowerCase()}` : ""}, últimos ${Number(a.dias) || 7} dias`,
  executar: (sim, a, hoje) => {
    const j = janela(a, hoje);
    const escolhida = linhaDoArg(a.linha);
    const paraLinha = (linha: (typeof LINHAS)[number]) => {
    const acumular = (de: string, ate: string) => {
      const por = new Map<string, { min: number; n: number }>();
      let ligado = 0;
      for (const e of sim.eventos) {
        if (e.recurso !== linha.recurso) continue;
        const dia = e.inicio.slice(0, 10);
        if (dia < de || dia > ate) continue;
        if (e.estado === "PRODUCAO") { ligado += e.duracao_min; continue; }
        const motivo = e.parada_nome ?? "(sem motivo)";
        if (/FIM DE TURNO|INTERVALO|REFEI/i.test(motivo)) continue;
        ligado += e.duracao_min;
        const x = por.get(motivo) ?? { min: 0, n: 0 };
        x.min += e.duracao_min; x.n += 1; por.set(motivo, x);
      }
      return { por, ligado };
    };
    const atual = acumular(j.de, j.ate);
    const antes = acumular(j.antesDe, j.antesAte);
    const motivos = [...atual.por.entries()]
      .sort((x, y) => y[1].min - x[1].min)
      .slice(0, 8)
      .map(([motivo, x]) => {
        const ant = antes.por.get(motivo);
        return {
          motivo,
          minutos: Math.round(x.min),
          ocorrencias: x.n,
          minPorOcorrencia: r1(x.min / x.n),
          pctDoTempoLigado: pct(x.min, atual.ligado),
          minutosNoPeriodoAnterior: Math.round(ant?.min ?? 0),
          pctDoTempoLigadoAntes: pct(ant?.min ?? 0, antes.ligado),
        };
      });
    return { linha: linha.nome, horasLigadas: r1(atual.ligado / 60), motivos };
    };
    // Sempre separado por linha: somar as duas esconderia de qual linha vem cada parada.
    return { periodo: `${j.de} a ${j.ate}`, linhas: (escolhida ? [escolhida] : LINHAS).map(paraLinha) };
  },
};

const ferramentaRefugo: Ferramenta = {
  nome: "refugo_por_motivo",
  descricao:
    "Refugo das OPs finalizadas num período: peças aprovadas, refugadas, percentual de perda, principais motivos de refugo e perda por família de produto (EIXO, FLANGE, SUPORTE, BUCHA, ENGRENAGEM, CHAPA ESTAMPADA).",
  parametros: { type: "object", properties: { dias: { type: "number", description: "Tamanho do período em dias. Padrão 30." } } },
  rotulo: (a) => `refugo por motivo e família, últimos ${Number(a.dias) || 30} dias`,
  executar: (sim, a, hoje) => {
    const j = janela(a, hoje, 30);
    const ops = sim.ops.filter((o) => o.entradaEstoque && o.entradaEstoque >= j.de && o.entradaEstoque <= j.ate);
    const aprov = ops.reduce((s, o) => s + o.aprov, 0);
    const refug = ops.reduce((s, o) => s + o.refug, 0);
    const motivos = new Map<string, number>();
    const familias = new Map<string, { aprov: number; refug: number; ops: number }>();
    for (const o of ops) {
      for (const m of o.motivos) motivos.set(m.motivo, (motivos.get(m.motivo) ?? 0) + m.pecas);
      const f = familias.get(o.item.familia.nome) ?? { aprov: 0, refug: 0, ops: 0 };
      f.aprov += o.aprov; f.refug += o.refug; f.ops += 1; familias.set(o.item.familia.nome, f);
    }
    return {
      periodo: `${j.de} a ${j.ate}`,
      ops: ops.length,
      pecasAprovadas: Math.round(aprov),
      pecasRefugadas: Math.round(refug),
      perdaPct: pct(refug, aprov + refug),
      motivos: [...motivos.entries()].sort((x, y) => y[1] - x[1]).map(([motivo, pecas]) => ({ motivo, pecas: Math.round(pecas) })),
      familias: [...familias.entries()].map(([familia, f]) => ({ familia, ops: f.ops, perdaPct: pct(f.refug, f.aprov + f.refug) })).sort((x, y) => (y.perdaPct ?? 0) - (x.perdaPct ?? 0)),
    };
  },
};

const ferramentaCarteira: Ferramenta = {
  nome: "carteira_e_prazos",
  descricao:
    "Carteira de OPs ainda não entregues ao estoque: total por linha, OPs atrasadas (prazo já passou), OPs com prazo nos próximos 7 dias e os clientes com mais peças em carteira.",
  parametros: { type: "object", properties: {} },
  rotulo: () => "carteira de OPs e prazos",
  executar: (sim, _a, hoje) => {
    const abertas = sim.ops.filter((o) => !o.entradaEstoque && o.liberada <= hoje);
    const em7 = isoDe(msDoDia(hoje) + 7 * DIA);
    const porCliente = new Map<string, number>();
    for (const o of abertas) porCliente.set(o.cliente, (porCliente.get(o.cliente) ?? 0) + o.qtdOrdem);
    const resumo = (lista: typeof abertas) => lista.map((o) => ({ op: o.op, item: o.item.descricao, cliente: o.cliente, prazo: o.prazo, linha: o.linha.nome, pecas: o.qtdOrdem }));
    return {
      hoje,
      totalOps: abertas.length,
      totalPecas: abertas.reduce((s, o) => s + o.qtdOrdem, 0),
      porLinha: LINHAS.map((l) => ({ linha: l.nome, ops: abertas.filter((o) => o.linha.recurso === l.recurso).length })),
      atrasadas: resumo(abertas.filter((o) => o.prazo < hoje)).slice(0, 15),
      vencemEm7Dias: resumo(abertas.filter((o) => o.prazo >= hoje && o.prazo <= em7)).slice(0, 15),
      clientesComMaisPecas: [...porCliente.entries()].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([cliente, pecas]) => ({ cliente, pecas })),
    };
  },
};

const ferramentaOp: Ferramenta = {
  nome: "consultar_op",
  descricao: "Situação de uma OP pelo número: item, cliente, quantidade, prazo, linha, quanto já foi produzido, por quais etapas passou e se já entrou no estoque.",
  parametros: { type: "object", properties: { op: { type: "string", description: "Número da OP, por exemplo 612988." } }, required: ["op"] },
  rotulo: (a) => `OP ${String(a.op ?? "")}`,
  executar: (sim, a) => {
    const n = Number(String(a.op ?? "").replace(/\D/g, ""));
    const o = sim.ops.find((x) => x.op === n);
    if (!o) return { encontrada: false, op: a.op };
    return {
      encontrada: true,
      op: o.op, item: o.item.descricao, cliente: o.cliente, linha: o.linha.nome,
      liberada: o.liberada, prazo: o.prazo, pecasDaOrdem: o.qtdOrdem, produzidoNaLinha: Math.round(o.produzidoLinha),
      etapas: o.rota.map((r) => ({ centro: r.centro, dia: r.dia, aprovado: Math.round(r.aprovado), refugado: Math.round(r.refugado) })),
      entradaNoEstoque: o.entradaEstoque,
    };
  },
};

export const FERRAMENTAS: Ferramenta[] = [ferramentaDesempenho, ferramentaParadas, ferramentaRefugo, ferramentaCarteira, ferramentaOp];

export function executarFerramenta(sim: Simulacao, nome: string, args: Args, hoje = hojeLocal()) {
  const f = FERRAMENTAS.find((x) => x.nome === nome);
  if (!f) return { rotulo: nome, resultado: { erro: `ferramenta desconhecida: ${nome}` } };
  try {
    return { rotulo: f.rotulo(args), resultado: f.executar(sim, args, hoje) };
  } catch (e) {
    return { rotulo: f.rotulo(args), resultado: { erro: e instanceof Error ? e.message : String(e) } };
  }
}
