import { diasCorridosEntre, diasUteisEntre, type Feriados } from "@/lib/datas/diasUteis";
import { mediana } from "./analises";
import { FONTE_OFICIAL_DESDE } from "./corte";
import { projetosEntregues, type FichaDoIndicador, type Intervalo } from "./indicadoresGestao";
import { resumoDasRespostas, respostaDoCliente } from "./respostaDoCliente";
import { ehDemandaInterna, type Desfecho } from "./tipos";

export type { Intervalo } from "./indicadoresGestao";

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const p2 = (n: number) => String(n).padStart(2, "0");
const isoDe = (a: number, m: number, d: number) => `${a}-${p2(m)}-${p2(d)}`;

export function ultimoDiaDoMes(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

const partes = (s: string) => s.split("-").map(Number) as [number, number, number];
const ehFimDoMes = (s: string) => {
  const [a, m, d] = partes(s);
  return d === ultimoDiaDoMes(a, m);
};

export function umAnoAntes(dia: string, fimDoMes = false): string {
  const [a, m, d] = partes(dia);
  const ultimo = ultimoDiaDoMes(a - 1, m);
  if (fimDoMes && ehFimDoMes(dia)) return isoDe(a - 1, m, ultimo);
  return isoDe(a - 1, m, Math.min(d, ultimo));
}

export function intervaloUmAnoAntes(i: Intervalo): Intervalo {
  return { de: umAnoAntes(i.de), ate: umAnoAntes(i.ate, true) };
}

export function rotuloDoIntervalo(i: Intervalo): string {
  const [a1, m1, d1] = partes(i.de);
  const [a2, m2, d2] = partes(i.ate);
  const fim = `${p2(d2)}/${p2(m2)}/${a2}`;
  if (i.de === i.ate) return fim;
  return a1 === a2 ? `${p2(d1)}/${p2(m1)} a ${fim}` : `${p2(d1)}/${p2(m1)}/${a1} a ${fim}`;
}

export const diasNoIntervalo = (i: Intervalo): number => (diasCorridosEntre(i.de, i.ate) ?? -1) + 1;

export type PresetDoComparativo = "mes" | "trimestre" | "ano" | "ano_ate_hoje" | "livre";

export const PRESETS_DO_COMPARATIVO: { id: PresetDoComparativo; rotulo: string }[] = [
  { id: "mes", rotulo: "Mês" },
  { id: "trimestre", rotulo: "Trimestre" },
  { id: "ano", rotulo: "Ano inteiro" },
  { id: "ano_ate_hoje", rotulo: "Do início do ano até hoje" },
  { id: "livre", rotulo: "Período livre" },
];

export interface EscolhaDoPeriodo {
  preset: PresetDoComparativo;

  mes?: string;

  ano?: number;
  trimestre?: 1 | 2 | 3 | 4;

  de?: string;
  ate?: string;
}

export interface PeriodosComparados {

  escolhido: Intervalo;
  atual: Intervalo;
  anterior: Intervalo;

  parcial: boolean;
}

export function mesFechado(hoje: string): string {
  const [a, m] = partes(hoje);
  return m === 1 ? `${a - 1}-12` : `${a}-${p2(m - 1)}`;
}

export function intervaloEscolhido(e: EscolhaDoPeriodo, hoje: string): Intervalo | null {
  const [anoHoje, mesHoje] = partes(hoje);
  switch (e.preset) {
    case "mes": {
      const mes = e.mes ?? hoje.slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(mes)) return null;
      const [a, m] = mes.split("-").map(Number);
      if (m < 1 || m > 12) return null;
      return { de: `${mes}-01`, ate: isoDe(a, m, ultimoDiaDoMes(a, m)) };
    }
    case "trimestre": {
      const a = e.ano ?? anoHoje;
      const t = e.trimestre ?? (Math.floor((mesHoje - 1) / 3) + 1);
      const m1 = (t - 1) * 3 + 1;
      return { de: isoDe(a, m1, 1), ate: isoDe(a, m1 + 2, ultimoDiaDoMes(a, m1 + 2)) };
    }
    case "ano": {
      const a = e.ano ?? anoHoje;
      return { de: `${a}-01-01`, ate: `${a}-12-31` };
    }
    case "ano_ate_hoje":
      return { de: `${anoHoje}-01-01`, ate: hoje };
    case "livre": {
      const de = e.de ?? "";
      const ate = e.ate || hoje;
      if (!DATA.test(de) || !DATA.test(ate) || de > ate) return null;
      return { de, ate };
    }
  }
}

export function periodosComparados(e: EscolhaDoPeriodo, hoje: string): PeriodosComparados | null {
  const escolhido = intervaloEscolhido(e, hoje);
  if (!escolhido || escolhido.de > hoje) return null;
  const parcial = escolhido.ate >= hoje;
  const atual = parcial ? { de: escolhido.de, ate: hoje } : escolhido;

  const anterior = parcial ? { de: umAnoAntes(atual.de), ate: umAnoAntes(atual.ate) } : intervaloUmAnoAntes(atual);
  return { escolhido, atual, anterior, parcial };
}

export interface FichaDoComparativo extends FichaDoIndicador {
  cliente_grupo: string | null;
  representante: string | null;
  marca: string | null;
  motivo: string | null;
  urgente: boolean | null;
  desfecho: Desfecho | null;
  motivo_situacao: string | null;
}

export const COLUNAS_DO_COMPARATIVO =
  "id,ficha,versao,seq,estado,cliente,cliente_grupo,representante,marca,motivo,urgente,desfecho,motivo_situacao,entrada_em,eng_fim,eng_veredito,enviada_em,eng_responsavel" as const;

export function filtroDoComparativo(i: Intervalo): string {
  return [
    `and(entrada_em.gte.${i.de},entrada_em.lte.${i.ate})`,
    `and(enviada_em.gte.${i.de},enviada_em.lte.${i.ate})`,
    `and(eng_fim.gte.${i.de}T00:00:00-03:00,eng_fim.lte.${i.ate}T23:59:59.999-03:00)`,
  ].join(",");
}

const dentro = (d: string | null | undefined, i: Intervalo): boolean => !!d && d.slice(0, 10) >= i.de && d.slice(0, 10) <= i.ate;

export function fichasDoIntervalo<T extends FichaDoComparativo>(fichas: readonly T[], i: Intervalo): T[] {
  const eng = new Set(
    projetosEntregues(
      fichas.filter((f) => f.eng_fim),
      [],
      () => null
    )
      .filter((c) => c.entregue >= i.de && c.entregue <= i.ate)
      .map((c) => c.chave)
  );
  return fichas.filter((f) => dentro(f.entrada_em, i) || dentro(f.enviada_em, i) || eng.has(`f:${f.id}`));
}

export interface NumerosDoPeriodo {
  solicitacoes: number;
  entregues: number;
  finalizadas: number;

  finalizadasPeloEnvio: number;

  respondidas: number;
  aprovadas: number;
  reprovadas: number;
  semResposta: number;

  esperando: number;

  canceladasSemRetorno: number;

  canceladas: number;

  taxaDeResposta: number | null;

  taxaSemResposta: number | null;

  aprovacaoDasRespondidas: number | null;

  urgentes: number | null;

  urgenteIncompleto: boolean;
  tempoMedioCorridos: number | null;
  tempoMedianoCorridos: number | null;
  tempoMedioUteis: number | null;
  tempoMedianoUteis: number | null;

  comTempo: number;
  diasComAtividade: number;
  solicitacoesPorDia: number | null;
  entreguesPorDia: number | null;
}

const media = (v: readonly number[]): number | null => (v.length === 0 ? null : v.reduce((s, x) => s + x, 0) / v.length);
const umaCasa = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);

export function numerosDoPeriodo(fichas: readonly FichaDoComparativo[], i: Intervalo, feriados?: Feriados): NumerosDoPeriodo {
  const externas = fichas.filter((f) => !ehDemandaInterna(f));
  const safra = externas.filter((f) => dentro(f.entrada_em, i));
  const enviadas = externas.filter((f) => dentro(f.enviada_em, i));
  const finalizadas = projetosEntregues(externas, [], () => null).filter((c) => c.entregue >= i.de && c.entregue <= i.ate);

  const resposta = resumoDasRespostas(enviadas);

  const corridos: number[] = [];
  const uteis: number[] = [];
  for (const f of enviadas) {
    const c = diasCorridosEntre(f.entrada_em, f.enviada_em);

    const u = diasUteisEntre(f.entrada_em, f.enviada_em, feriados);
    if (c === null || u === null || c < 0) continue;
    corridos.push(c);
    uteis.push(u);
  }

  const semRegistroDeUrgente = i.ate < FONTE_OFICIAL_DESDE;

  const ativos = new Set<string>();
  for (const f of safra) ativos.add(f.entrada_em.slice(0, 10));
  for (const f of enviadas) ativos.add(f.enviada_em!.slice(0, 10));
  const dias = ativos.size;

  return {
    solicitacoes: safra.length,
    entregues: enviadas.length,
    finalizadas: finalizadas.length,
    finalizadasPeloEnvio: finalizadas.filter((c) => c.fonte === "envio").length,
    respondidas: resposta.respondidas,
    aprovadas: resposta.aprovadas,
    reprovadas: resposta.reprovadas,
    semResposta: resposta.semResposta,
    esperando: resposta.esperando,
    canceladasSemRetorno: resposta.canceladasSemRetorno,
    canceladas: resposta.canceladas,
    taxaDeResposta: resposta.taxaDeResposta,
    taxaSemResposta: resposta.taxaSemResposta,
    aprovacaoDasRespondidas: resposta.aprovacaoDasRespondidas,
    urgentes: semRegistroDeUrgente ? null : safra.filter((f) => f.urgente === true).length,
    urgenteIncompleto: !semRegistroDeUrgente && i.de < FONTE_OFICIAL_DESDE,
    tempoMedioCorridos: umaCasa(media(corridos)),
    tempoMedianoCorridos: mediana(corridos),
    tempoMedioUteis: umaCasa(media(uteis)),
    tempoMedianoUteis: mediana(uteis),
    comTempo: corridos.length,
    diasComAtividade: dias,
    solicitacoesPorDia: dias > 0 ? safra.length / dias : null,
    entreguesPorDia: dias > 0 ? enviadas.length / dias : null,
  };
}

export interface Diferenca {
  absoluta: number | null;

  percentual: number | null;
}

export function diferenca(atual: number | null, anterior: number | null): Diferenca {
  if (atual === null || anterior === null) return { absoluta: null, percentual: null };
  return { absoluta: atual - anterior, percentual: anterior === 0 ? null : (atual - anterior) / anterior };
}

export type Sentido = "maior_melhor" | "menor_melhor" | "neutro";

export type Tom = "bom" | "ruim" | "neutro";

export function tomDaDiferenca(d: Diferenca, sentido: Sentido): Tom {
  if (sentido === "neutro" || d.absoluta === null || d.absoluta === 0) return "neutro";
  const subiu = d.absoluta > 0;
  return (sentido === "maior_melhor") === subiu ? "bom" : "ruim";
}

export type FormatoDoIndicador = "inteiro" | "decimal" | "percentual" | "dias";

export interface LinhaDoComparativo {
  chave: keyof NumerosDoPeriodo;
  rotulo: string;
  regra: string;
  formato: FormatoDoIndicador;
  sentido: Sentido;
  atual: number | null;
  anterior: number | null;
  diferenca: Diferenca;
  tom: Tom;
}

const INDICADORES: { chave: keyof NumerosDoPeriodo; rotulo: string; regra: string; formato: FormatoDoIndicador; sentido: Sentido }[] = [
  { chave: "solicitacoes", rotulo: "Solicitações", regra: "fichas que entraram no período, cada versão uma ficha; sem a demanda interna", formato: "inteiro", sentido: "neutro" },
  { chave: "entregues", rotulo: "Variantes entregues ao cliente", regra: "peças piloto enviadas no período (data de envio)", formato: "inteiro", sentido: "maior_melhor" },
  { chave: "finalizadas", rotulo: "Variantes finalizadas na engenharia", regra: "clique em Variante finalizada no período; antes de 15/09/2026, a data de envio; sem as reprovadas pelo próprio engenharia", formato: "inteiro", sentido: "maior_melhor" },
  { chave: "respondidas", rotulo: "Respondidas pelo cliente", regra: "das peças piloto enviadas no período, as aprovadas ou reprovadas pelo cliente até hoje (inclui o Reprovado, encerrar)", formato: "inteiro", sentido: "maior_melhor" },
  { chave: "taxaDeResposta", rotulo: "% respondidas", regra: "respondidas sobre todas as peças piloto enviadas no período", formato: "percentual", sentido: "maior_melhor" },
  { chave: "semResposta", rotulo: "Sem resposta", regra: "das peças piloto enviadas no período, as ainda com o cliente e as canceladas por falta de retorno", formato: "inteiro", sentido: "menor_melhor" },
  { chave: "taxaSemResposta", rotulo: "% sem resposta", regra: "sem resposta sobre todas as peças piloto enviadas no período", formato: "percentual", sentido: "menor_melhor" },
  { chave: "esperando", rotulo: "Sem resposta: ainda com o cliente", regra: "enviadas no período que ainda aguardam o retorno", formato: "inteiro", sentido: "neutro" },
  { chave: "canceladasSemRetorno", rotulo: "Sem resposta: canceladas sem retorno", regra: "enviadas no período e canceladas com o motivo sem retorno", formato: "inteiro", sentido: "menor_melhor" },
  { chave: "aprovadas", rotulo: "Aprovadas pelo cliente", regra: "das peças piloto enviadas no período, as aprovadas até hoje", formato: "inteiro", sentido: "neutro" },
  { chave: "reprovadas", rotulo: "Reprovadas pelo cliente", regra: "das peças piloto enviadas no período, as reprovadas até hoje (inclui o Reprovado, encerrar)", formato: "inteiro", sentido: "neutro" },
  { chave: "aprovacaoDasRespondidas", rotulo: "Taxa de aprovação das respondidas", regra: "aprovadas sobre as respondidas (aprovadas e reprovadas) das peças piloto enviadas no período", formato: "percentual", sentido: "maior_melhor" },
  { chave: "canceladas", rotulo: "Canceladas por outro motivo", regra: "das peças piloto enviadas no período, as canceladas por desistência (projeto cancelado, mudança de produto, optou por não lançar)", formato: "inteiro", sentido: "neutro" },
  { chave: "tempoMedioCorridos", rotulo: "Tempo médio da entrada ao envio", regra: "das variantes entregues no período, em dias corridos", formato: "dias", sentido: "menor_melhor" },
  { chave: "tempoMedianoCorridos", rotulo: "Tempo mediano da entrada ao envio", regra: "das variantes entregues no período, em dias corridos", formato: "dias", sentido: "menor_melhor" },
  { chave: "tempoMedioUteis", rotulo: "Tempo médio em dias úteis", regra: "das variantes entregues no período; dias úteis de segunda a sexta, descontados os feriados da engenharia", formato: "dias", sentido: "menor_melhor" },
  { chave: "tempoMedianoUteis", rotulo: "Tempo mediano em dias úteis", regra: "das variantes entregues no período; dias úteis de segunda a sexta, descontados os feriados da engenharia", formato: "dias", sentido: "menor_melhor" },
  { chave: "urgentes", rotulo: "Urgentes", regra: "das que entraram no período, as marcadas como urgentes (a marca existe só nas fichas da plataforma, desde 01/09/2026)", formato: "inteiro", sentido: "neutro" },
  { chave: "solicitacoesPorDia", rotulo: "Solicitações por dia com atividade", regra: "solicitações divididas pelos dias em que alguma ficha entrou ou alguma peça piloto saiu", formato: "decimal", sentido: "neutro" },
  { chave: "entreguesPorDia", rotulo: "Variantes entregues por dia com atividade", regra: "variantes entregues divididas pelos mesmos dias com atividade", formato: "decimal", sentido: "maior_melhor" },
];

export function linhasDoComparativo(atual: NumerosDoPeriodo, anterior: NumerosDoPeriodo): LinhaDoComparativo[] {
  return INDICADORES.map((ind) => {
    const a = atual[ind.chave] as number | null;
    const b = anterior[ind.chave] as number | null;
    const d = diferenca(a, b);
    return { ...ind, atual: a, anterior: b, diferenca: d, tom: tomDaDiferenca(d, ind.sentido) };
  });
}

export type Agrupamento = "cliente" | "grupo" | "representante" | "marca" | "motivo";

export const AGRUPAMENTOS: { id: Agrupamento; rotulo: string; explica: string }[] = [
  { id: "cliente", rotulo: "Cliente", explica: "o cliente da ficha, como nas Análises e nos Indicadores" },
  { id: "grupo", rotulo: "Grupo", explica: "o grupo do cliente; ficha sem grupo cadastrado fica com o nome do cliente" },
  { id: "representante", rotulo: "Representante", explica: "o representante da ficha" },
  { id: "marca", rotulo: "Marca", explica: "a marca da ficha" },
  { id: "motivo", rotulo: "Motivo", explica: "o motivo da solicitação (desenvolvimento, redesenvolvimento, troca de base…)" },
];

export const SEM_NOME: Record<Agrupamento, string> = {
  cliente: "(sem cliente)",
  grupo: "(sem cliente)",
  representante: "(sem representante)",
  marca: "(sem marca)",
  motivo: "(sem motivo)",
};

const limpo = (s: string | null | undefined): string | null => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t === "" ? null : t;
};

export function nomeNoAgrupamento(f: FichaDoComparativo, a: Agrupamento): string {
  const v =
    a === "cliente"
      ? limpo(f.cliente)
      : a === "grupo"
        ? (limpo(f.cliente_grupo) ?? limpo(f.cliente))
        : a === "representante"
          ? limpo(f.representante)
          : a === "marca"
            ? limpo(f.marca)
            : limpo(f.motivo);
  return v ?? SEM_NOME[a];
}

export interface LadoDoGrupo {
  solicitacoes: number;
  entregues: number;

  respondidas: number;
  aprovadas: number;
  semResposta: number;

  taxaDeResposta: number | null;

  taxaSemResposta: number | null;

  aprovacaoDasRespondidas: number | null;
}

export type SituacaoDoGrupo = "novo" | "sumiu" | null;

export interface LinhaDoGrupo {
  nome: string;
  atual: LadoDoGrupo;
  anterior: LadoDoGrupo;
  diferenca: Diferenca;

  situacao: SituacaoDoGrupo;
}

const ladoVazio = (): LadoDoGrupo => ({
  solicitacoes: 0,
  entregues: 0,
  respondidas: 0,
  aprovadas: 0,
  semResposta: 0,
  taxaDeResposta: null,
  taxaSemResposta: null,
  aprovacaoDasRespondidas: null,
});

export function porAgrupamento(
  atual: readonly FichaDoComparativo[],
  anterior: readonly FichaDoComparativo[],
  ia: Intervalo,
  ib: Intervalo,
  a: Agrupamento
): LinhaDoGrupo[] {
  const grupos = new Map<string, { grafias: Map<string, number>; atual: LadoDoGrupo; anterior: LadoDoGrupo }>();
  const somar = (fichas: readonly FichaDoComparativo[], i: Intervalo, lado: "atual" | "anterior") => {
    for (const f of fichas) {
      if (ehDemandaInterna(f)) continue;
      const entrou = dentro(f.entrada_em, i);
      const saiu = dentro(f.enviada_em, i);
      if (!entrou && !saiu) continue;
      const nome = nomeNoAgrupamento(f, a);
      const k = nome.toUpperCase();
      if (!grupos.has(k)) grupos.set(k, { grafias: new Map(), atual: ladoVazio(), anterior: ladoVazio() });
      const g = grupos.get(k)!;
      g.grafias.set(nome, (g.grafias.get(nome) ?? 0) + 1);
      const l = g[lado];
      if (entrou) l.solicitacoes++;
      if (saiu) {
        l.entregues++;
        const r = respostaDoCliente(f);
        if (r === "respondida") {
          l.respondidas++;
          if (f.estado === "aprovado") l.aprovadas++;
        } else if (r === "sem_resposta") l.semResposta++;
      }
    }
  };
  somar(atual, ia, "atual");
  somar(anterior, ib, "anterior");
  return [...grupos.values()]
    .map((g) => {
      for (const l of [g.atual, g.anterior]) {
        l.taxaDeResposta = l.entregues > 0 ? l.respondidas / l.entregues : null;
        l.taxaSemResposta = l.entregues > 0 ? l.semResposta / l.entregues : null;
        l.aprovacaoDasRespondidas = l.respondidas > 0 ? l.aprovadas / l.respondidas : null;
      }
      const nome = [...g.grafias.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "pt-BR"))[0][0];
      const situacao: SituacaoDoGrupo =
        g.anterior.solicitacoes === 0 && g.atual.solicitacoes > 0
          ? "novo"
          : g.anterior.solicitacoes > 0 && g.atual.solicitacoes === 0
            ? "sumiu"
            : null;
      return { nome, atual: g.atual, anterior: g.anterior, diferenca: diferenca(g.atual.solicitacoes, g.anterior.solicitacoes), situacao };
    })
    .sort(
      (x, y) =>
        y.atual.solicitacoes - x.atual.solicitacoes ||
        y.anterior.solicitacoes - x.anterior.solicitacoes ||
        x.nome.localeCompare(y.nome, "pt-BR")
    );
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export const temMaisDeUmMes = (i: Intervalo): boolean => i.de.slice(0, 7) !== i.ate.slice(0, 7);

export interface PontoDoMesComparado {

  rotulo: string;

  mes: string;
  solicitacoesAtual: number;
  solicitacoesAnterior: number;
  entreguesAtual: number;
  entreguesAnterior: number;
}

export function mesAMes(
  atual: readonly FichaDoComparativo[],
  anterior: readonly FichaDoComparativo[],
  ia: Intervalo,
  ib: Intervalo
): PontoDoMesComparado[] {
  const pontos: PontoDoMesComparado[] = [];
  const indice = new Map<string, number>();
  for (let m = ia.de.slice(0, 7); m <= ia.ate.slice(0, 7); ) {
    const [a, mm] = m.split("-").map(Number);
    indice.set(m, pontos.length);
    pontos.push({ rotulo: MESES[mm - 1], mes: m, solicitacoesAtual: 0, solicitacoesAnterior: 0, entreguesAtual: 0, entreguesAnterior: 0 });
    m = mm === 12 ? `${a + 1}-01` : `${a}-${p2(mm + 1)}`;
  }
  const mesDoAtual = (d: string, deslocar: boolean) => {
    const m = d.slice(0, 7);
    if (!deslocar) return m;
    const [a, mm] = m.split("-").map(Number);
    return `${a + 1}-${p2(mm)}`;
  };
  const contar = (fichas: readonly FichaDoComparativo[], i: Intervalo, lado: "Atual" | "Anterior") => {
    for (const f of fichas) {
      if (ehDemandaInterna(f)) continue;
      if (dentro(f.entrada_em, i)) {
        const n = indice.get(mesDoAtual(f.entrada_em, lado === "Anterior"));
        if (n !== undefined) pontos[n][`solicitacoes${lado}`]++;
      }
      if (dentro(f.enviada_em, i)) {
        const n = indice.get(mesDoAtual(f.enviada_em!, lado === "Anterior"));
        if (n !== undefined) pontos[n][`entregues${lado}`]++;
      }
    }
  };
  contar(atual, ia, "Atual");
  contar(anterior, ib, "Anterior");

  if (ia.de.slice(0, 4) !== ia.ate.slice(0, 4)) for (const p of pontos) p.rotulo = `${p.rotulo}/${p.mes.slice(2, 4)}`;
  return pontos;
}
