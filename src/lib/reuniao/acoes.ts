import type { Pendencia } from "@/lib/pendencias/tipos";

export type Situacao = "aberta" | "feita" | "cancelada";
export type Origem = "diaria" | "semanal" | "manutencao";

export const ROTULO_DA_ORIGEM: Record<Origem, string> = {
  diaria: "Reunião diária",
  semanal: "Reunião semanal",
  manutencao: "Reunião da manutenção",
};

export const FUSO_DA_FABRICA = "America/Sao_Paulo";

export const CAMINHO_DAS_ACOES = "/manutencao/painel";

export interface RascunhoDeAcao {
  oQue: string;
  setor?: string;
  contexto?: string;
  chave: number;
}

export const SETORES_DA_REUNIAO = [
  "PPCP",
  "P&D",
  "Eng. Processos",
  "Laboratório",
  "CQ",
  "Químicos",
  "Revisão Base",
  "Revisão Final",
  "Produção",
  "Manutenção",
  "Expedição",
] as const;

export const JANELA_DOS_INDICADORES = 30;

export const MOTIVO_DESFEITO = "desfeito logo depois de marcar como feita";

export const DIAS_PARA_URGENTE = 7;

export interface Acao {
  id: string;
  oQue: string;
  setor: string;
  responsavel: string;

  prazo: string;

  prazoInicial: string | null;
  situacao: Situacao;
  origem: Origem;
  contexto: string | null;

  criadoEm: string;

  concluidaEm: string | null;
  notaFechamento: string | null;
  motivoReabertura: string | null;
}

export const COLUNAS_DA_ACAO =
  "id, o_que, setor, responsavel, prazo, prazo_inicial, situacao, origem, contexto, criado_em, concluida_em, nota_fechamento, motivo_reabertura";

const texto = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());
const textoOuNulo = (v: unknown): string | null => {
  const t = texto(v);
  return t === "" ? null : t;
};

export function deLinha(l: Record<string, unknown>): Acao {
  const situacao = texto(l.situacao);
  const origem = texto(l.origem);
  return {
    id: texto(l.id),
    oQue: texto(l.o_que),
    setor: texto(l.setor),
    responsavel: texto(l.responsavel),
    prazo: texto(l.prazo).slice(0, 10),
    prazoInicial: textoOuNulo(l.prazo_inicial)?.slice(0, 10) ?? null,
    situacao: situacao === "feita" || situacao === "cancelada" ? situacao : "aberta",
    origem: origem === "semanal" || origem === "manutencao" ? origem : "diaria",
    contexto: textoOuNulo(l.contexto),
    criadoEm: texto(l.criado_em),
    concluidaEm: textoOuNulo(l.concluida_em),
    notaFechamento: textoOuNulo(l.nota_fechamento),
    motivoReabertura: textoOuNulo(l.motivo_reabertura),
  };
}

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

export function diaLocal(instante: string | Date | null | undefined): string | null {
  if (!instante) return null;
  const d = instante instanceof Date ? instante : new Date(instante);
  if (!Number.isFinite(d.getTime())) return null;

  return new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO_DA_FABRICA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function hojeNaFabrica(agora: Date = new Date()): string {
  return diaLocal(agora) ?? "";
}

export function somarDias(dia: string, n: number): string {
  const d = new Date(dia + "T00:00:00Z");
  if (!Number.isFinite(d.getTime())) return dia;
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function diasEntre(a: string, b: string): number {
  if (!DATA_ISO.test(a) || !DATA_ISO.test(b)) return NaN;
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000);
}

function diaDaSemana(dia: string): number {
  return new Date(dia + "T00:00:00Z").getUTCDay();
}

const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export function diaMes(dia: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(dia);
  return m ? `${m[2]}/${m[1]}` : dia;
}

export function rotuloDoPrazo(prazo: string, hoje: string): string {
  const d = diasEntre(hoje, prazo);
  if (!Number.isFinite(d)) return prazo || "sem prazo";
  if (d === 0) return "hoje";
  if (d === 1) return "amanhã";
  if (d === -1) return "venceu ontem";
  if (d < 0) return `venceu há ${-d} dias`;
  return `${DIAS_CURTOS[diaDaSemana(prazo)]} ${diaMes(prazo)}`;
}

export function prazosRapidos(hoje: string): { rotulo: string; dia: string }[] {
  if (!DATA_ISO.test(hoje)) return [];
  let util = somarDias(hoje, 1);
  while (diaDaSemana(util) === 0 || diaDaSemana(util) === 6) util = somarDias(util, 1);
  const rotuloUtil = diasEntre(hoje, util) === 1 ? "Amanhã" : "Segunda";

  const sexta = somarDias(hoje, (5 - diaDaSemana(hoje) + 7) % 7 || 7);
  const lista = [
    { rotulo: rotuloUtil, dia: util },
    { rotulo: `Sexta ${diaMes(sexta)}`, dia: sexta },
    { rotulo: "1 semana", dia: somarDias(hoje, 7) },
  ];

  return lista.filter((p, i) => lista.findIndex((q) => q.dia === p.dia) === i);
}

export function estaVencida(a: Pick<Acao, "situacao" | "prazo">, hoje: string): boolean {
  return a.situacao === "aberta" && DATA_ISO.test(a.prazo) && a.prazo < hoje;
}

export function diasDeAtraso(a: Pick<Acao, "situacao" | "prazo">, hoje: string): number {
  return estaVencida(a, hoje) ? diasEntre(a.prazo, hoje) : 0;
}

export function ordenarAbertas(lista: readonly Acao[], hoje: string): Acao[] {
  return lista
    .filter((a) => a.situacao === "aberta")
    .sort((a, b) => {
      const va = estaVencida(a, hoje) ? 0 : 1;
      const vb = estaVencida(b, hoje) ? 0 : 1;
      if (va !== vb) return va - vb;
      if (a.prazo !== b.prazo) return a.prazo < b.prazo ? -1 : 1;
      if (a.criadoEm !== b.criadoEm) return a.criadoEm < b.criadoEm ? -1 : 1;
      return a.id.localeCompare(b.id);
    });
}

export function chave(s: string | null | undefined): string {
  return (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export interface SetorNoQuadro {
  setor: string;

  acoes: Acao[];

  vencidas: number;
}

export interface QuadroDeAcoes {

  vencidas: Acao[];
  porSetor: SetorNoQuadro[];
}

export function montarQuadro(lista: readonly Acao[], hoje: string, ordemDosSetores: readonly string[] = SETORES_DA_REUNIAO): QuadroDeAcoes {
  const abertas = ordenarAbertas(lista, hoje);
  const vencidas = abertas.filter((a) => estaVencida(a, hoje));
  const nomeDoSetor = new Map<string, string>();
  for (const s of ordemDosSetores) nomeDoSetor.set(chave(s), s);
  const extras = new Map<string, string>();
  for (const a of abertas) {
    const k = chave(a.setor);
    if (!nomeDoSetor.has(k) && !extras.has(k)) extras.set(k, a.setor);
  }
  const setores = [...ordemDosSetores, ...[...extras.values()].sort((x, y) => x.localeCompare(y, "pt-BR"))];
  return {
    vencidas,
    porSetor: setores.map((setor) => {
      const k = chave(setor);
      const doSetor = abertas.filter((a) => chave(a.setor) === k);
      return {
        setor,
        acoes: doSetor.filter((a) => !estaVencida(a, hoje)),
        vencidas: doSetor.filter((a) => estaVencida(a, hoje)).length,
      };
    }),
  };
}

export interface IndicadoresDaRotina {
  abertas: number;
  vencidas: number;

  desde: string;
  janelaDias: number;

  feitas: number;

  noPrazo: number;

  pctNoPrazo: number | null;

  tempoMedioDias: number | null;

  canceladas: number;
}

export function indicadoresDaRotina(lista: readonly Acao[], hoje: string, janelaDias: number = JANELA_DOS_INDICADORES): IndicadoresDaRotina {
  const desde = somarDias(hoje, -(Math.max(1, janelaDias) - 1));
  const abertas = lista.filter((a) => a.situacao === "aberta");
  const naJanela = (a: Acao) => {
    const dia = diaLocal(a.concluidaEm);
    return dia !== null && dia >= desde && dia <= hoje;
  };
  const feitas = lista.filter((a) => a.situacao === "feita" && naJanela(a));
  const canceladas = lista.filter((a) => a.situacao === "cancelada" && naJanela(a)).length;
  let noPrazo = 0;
  let somaDias = 0;
  let comTempo = 0;
  for (const a of feitas) {
    const fim = diaLocal(a.concluidaEm)!;
    if (fim <= (a.prazoInicial ?? a.prazo)) noPrazo++;
    const inicio = diaLocal(a.criadoEm);
    const d = inicio ? diasEntre(inicio, fim) : NaN;
    if (Number.isFinite(d)) {
      somaDias += Math.max(0, d);
      comTempo++;
    }
  }
  return {
    abertas: abertas.length,
    vencidas: abertas.filter((a) => estaVencida(a, hoje)).length,
    desde,
    janelaDias,
    feitas: feitas.length,
    noPrazo,
    pctNoPrazo: feitas.length ? (noPrazo / feitas.length) * 100 : null,
    tempoMedioDias: comTempo ? somaDias / comTempo : null,
    canceladas,
  };
}

export function feitaNoPrazo(a: Acao): boolean | null {
  if (a.situacao !== "feita") return null;
  const fim = diaLocal(a.concluidaEm);
  if (!fim) return null;
  return fim <= (a.prazoInicial ?? a.prazo);
}

export function fechadasNaJanela(lista: readonly Acao[], hoje: string, janelaDias: number = JANELA_DOS_INDICADORES): Acao[] {
  const desde = somarDias(hoje, -(Math.max(1, janelaDias) - 1));
  return lista
    .filter((a) => {
      if (a.situacao === "aberta") return false;
      const dia = diaLocal(a.concluidaEm);
      return dia !== null && dia >= desde && dia <= hoje;
    })
    .sort((a, b) => ((a.concluidaEm ?? "") < (b.concluidaEm ?? "") ? 1 : (a.concluidaEm ?? "") > (b.concluidaEm ?? "") ? -1 : a.id.localeCompare(b.id)));
}

export function sugerirResponsaveis(lista: readonly Acao[], digitado: string, maximo = 6): string[] {
  const porChave = new Map<string, { nome: string; vezes: number; ultimo: string }>();
  for (const a of lista) {
    const k = chave(a.responsavel);
    if (!k) continue;
    const atual = porChave.get(k);
    if (!atual) porChave.set(k, { nome: a.responsavel.trim(), vezes: 1, ultimo: a.criadoEm });
    else {
      atual.vezes++;
      if (a.criadoEm > atual.ultimo) {
        atual.ultimo = a.criadoEm;
        atual.nome = a.responsavel.trim();
      }
    }
  }
  const alvo = chave(digitado);
  const palavras = alvo.split(" ").filter(Boolean);
  return [...porChave.entries()]
    .filter(([k]) => k !== alvo && palavras.every((p) => k.includes(p)))
    .sort((a, b) => b[1].vezes - a[1].vezes || a[1].nome.localeCompare(b[1].nome, "pt-BR"))
    .slice(0, Math.max(0, maximo))
    .map(([, v]) => v.nome);
}

export interface CamposDaAcao {
  oQue: string;
  setor: string;
  responsavel: string;
  prazo: string;
}

export function conferirAcao(c: CamposDaAcao, hoje: string): { falta: string | null; perguntar: string | null } {
  if (!c.oQue.trim()) return { falta: "Escreva o que precisa ser feito.", perguntar: null };
  if (c.oQue.trim().length > 500) return { falta: "O que fazer passou de 500 letras: resuma, e o detalhe vai no contexto.", perguntar: null };
  if (!c.setor.trim()) return { falta: "Escolha o setor.", perguntar: null };
  if (!c.responsavel.trim()) return { falta: "Diga quem é o responsável. Ação sem dono não é cobrada por ninguém.", perguntar: null };
  if (!c.prazo) return { falta: "Escolha o prazo. Ação sem prazo nunca vence, e nunca é cobrada.", perguntar: null };
  if (!DATA_ISO.test(c.prazo) || !Number.isFinite(diasEntre(hoje, c.prazo))) return { falta: "O prazo não é uma data válida.", perguntar: null };
  const d = diasEntre(hoje, c.prazo);
  if (d < 0) return { falta: null, perguntar: `O prazo ${diaMes(c.prazo)} já passou: a ação nasce vencida. Gravar assim mesmo?` };
  if (d > 90) return { falta: null, perguntar: `O prazo é daqui a ${d} dias. Confere? Ação de reunião costuma ser de dias ou semanas.` };
  return { falta: null, perguntar: null };
}

export function pendenciasDasAcoes(lista: readonly Acao[], hoje: string): Pendencia[] {
  return lista
    .filter((a) => estaVencida(a, hoje))
    .map((a) => {
      const atraso = diasDeAtraso(a, hoje);
      return {
        id: `reuniao:${a.id}`,
        verbo: "Cobrar",
        alvo: `${a.responsavel} (${a.setor})`,
        detalhe: `${a.oQue} · ${rotuloDoPrazo(a.prazo, hoje)}, prazo ${diaMes(a.prazo)}${a.contexto ? ` · ${a.contexto}` : ""}`,
        urgencia: atraso >= DIAS_PARA_URGENTE ? ("agora" as const) : ("esta_semana" as const),
        dias: atraso,
        modulo: "reuniao" as const,
        link: CAMINHO_DAS_ACOES,
        peso: atraso,
      };
    });
}

const MAXIMO_NO_AVISO = 10;

export function textoDoAvisoDasAcoes(lista: readonly Acao[], hoje: string): { titulo: string; texto: string } | null {
  const vencidas = ordenarAbertas(lista, hoje).filter((a) => estaVencida(a, hoje));
  if (vencidas.length === 0) return null;
  const n = vencidas.length;
  const titulo = n === 1 ? "1 ação da reunião está vencida" : `${n} ações da reunião estão vencidas`;
  const linhas = vencidas
    .slice(0, MAXIMO_NO_AVISO)
    .map((a) => `${a.setor} · ${a.responsavel}: ${a.oQue} (${rotuloDoPrazo(a.prazo, hoje)})`);
  if (n > MAXIMO_NO_AVISO) linhas.push(`e mais ${n - MAXIMO_NO_AVISO}.`);
  return { titulo, texto: `${linhas.join("\n")}\n\nA reunião começa por elas: feita, adiada com motivo ou cancelada.` };
}
