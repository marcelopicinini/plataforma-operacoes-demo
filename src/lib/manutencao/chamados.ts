export interface Chamado {

  abertura: Date | null;

  tipo: string;
  solicitante: string;
  setor: string;

  local: string;
  descricao: string;
  urgencia: string;
  status: string;

  tecnicos: string[];
  dataProgramada: Date | null;
  conclusao: Date | null;
  servicoRealizado: string;
}

import { ehPreventiva, tipoNormalizado, type TipoDemanda } from "./tipo";
import { diasEntre, fimDoMes, situacaoPeloPrazo, type Estado, type Situacao } from "./prazo";

export { ehPreventiva, tipoNormalizado, type TipoDemanda };

export function separarTecnicos(bruto: string): string[] {
  return bruto
    .split(/;#|;/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export const APELIDOS_EQUIPAMENTO: Record<string, string> = {
  "linha a": "Linha Alfa",
  "la01": "Linha Alfa",
  "linha b": "Linha Beta",
  "lb01": "Linha Beta",
};

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function chaveEquipamento(local: string): string {
  const n = normalizar(local);
  return APELIDOS_EQUIPAMENTO[n] ?? local.trim();
}

export { PRAZOS_CORRETIVA } from "./prazo";
export type { Estado, Situacao };

export function situacaoDoChamado(c: Chamado, hoje: Date): Situacao | null {
  return situacaoPeloPrazo({ tipo: c.tipo, urgencia: c.urgencia, abertura: c.abertura }, hoje);
}

export function estaConcluido(status: string): boolean {
  return normalizar(status) === "concluido";
}

export function estaAberto(c: Chamado): boolean {
  return !estaConcluido(c.status);
}

export interface Pendencia {
  chave: string;
  rotulo: string;
  quantidade: number;

  criterio: string;
}

export function pendencias(chamados: Chamado[], hoje: Date): Pendencia[] {
  const abertos = chamados.filter(estaAberto);
  const comSituacao = abertos.map((c) => ({ c, s: situacaoDoChamado(c, hoje) }));

  const corretivaAtrasada = comSituacao.filter(
    ({ c, s }) => !ehPreventiva(c.tipo) && s?.estado === "atrasado"
  ).length;
  const altaAberta = abertos.filter((c) => normalizar(c.urgencia) === "alta").length;
  const semTecnico = abertos.filter((c) => c.tecnicos.length === 0).length;

  const preventivaAtrasada = preventivasAgrupadas(chamados, hoje).filter(
    (g) => g.estado === "atrasado"
  ).length;

  const fechadoSemRegistro = chamados.filter(
    (c) => estaConcluido(c.status) && (!c.conclusao || !c.servicoRealizado.trim())
  ).length;

  return [
    {
      chave: "corretiva-atrasada",
      rotulo: "Corretivas atrasadas",
      quantidade: corretivaAtrasada,
      criterio: "passou do prazo da urgência (alta 3d · média 7d · baixa 15d)",
    },
    {
      chave: "urgencia-alta",
      rotulo: "Urgência alta em aberto",
      quantidade: altaAberta,
      criterio: "qualquer chamado de urgência alta ainda não concluído",
    },
    {
      chave: "sem-tecnico",
      rotulo: "Sem técnico atribuído",
      quantidade: semTecnico,
      criterio: "aberto e sem ninguém no campo Técnico Responsável",
    },
    {
      chave: "preventiva-atrasada",
      rotulo: "Preventivas atrasadas",
      quantidade: preventivaAtrasada,
      criterio: "equipamentos com checklist aberto além do mês (não itens soltos)",
    },
    {
      chave: "fechado-sem-registro",
      rotulo: "Concluídos sem registro",
      quantidade: fechadoSemRegistro,
      criterio: "marcado como concluído sem data de conclusão ou sem o serviço realizado",
    },
  ];
}

export interface CargaTecnico {
  tecnico: string;
  abertos: number;
  atrasados: number;
  concluidos: number;

  maisAntigo: number | null;
}

export function cargaPorTecnico(chamados: Chamado[], hoje: Date): CargaTecnico[] {
  const mapa = new Map<string, CargaTecnico>();
  for (const c of chamados) {
    for (const t of c.tecnicos) {
      if (!mapa.has(t))
        mapa.set(t, { tecnico: t, abertos: 0, atrasados: 0, concluidos: 0, maisAntigo: null });
      const reg = mapa.get(t)!;
      if (estaConcluido(c.status)) {
        reg.concluidos++;
        continue;
      }
      reg.abertos++;
      const s = situacaoDoChamado(c, hoje);
      if (s?.estado === "atrasado") reg.atrasados++;
      if (s && (reg.maisAntigo === null || s.diasAberto > reg.maisAntigo))
        reg.maisAntigo = s.diasAberto;
    }
  }

  return [...mapa.values()].sort(
    (a, b) => b.atrasados - a.atrasados || b.abertos - a.abertos
  );
}

export interface Cumprimento {
  dentroDoMes: number;
  foraDoMes: number;

  semData: number;

  percentual: number | null;
}

export function cumprimentoPreventivo(chamados: Chamado[]): Cumprimento {
  let dentroDoMes = 0;
  let foraDoMes = 0;
  let semData = 0;
  for (const c of chamados) {
    if (!ehPreventiva(c.tipo) || !estaConcluido(c.status) || !c.abertura) continue;
    if (!c.conclusao) {
      semData++;
      continue;
    }
    if (c.conclusao <= fimDoMes(c.abertura)) dentroDoMes++;
    else foraDoMes++;
  }
  const medivel = dentroDoMes + foraDoMes;
  return {
    dentroDoMes,
    foraDoMes,
    semData,
    percentual: medivel > 0 ? (dentroDoMes / medivel) * 100 : null,
  };
}

const PESO_ESTADO: Record<Estado, number> = { atrasado: 0, atencao: 1, no_prazo: 2 };
const PESO_URGENCIA: Record<string, number> = { alta: 0, media: 1, baixa: 2 };

export function filaPriorizada(
  chamados: Chamado[],
  hoje: Date
): { chamado: Chamado; situacao: Situacao }[] {
  return chamados
    .filter(estaAberto)
    .map((c) => ({ chamado: c, situacao: situacaoDoChamado(c, hoje) }))
    .filter((x): x is { chamado: Chamado; situacao: Situacao } => x.situacao !== null)
    .sort(
      (a, b) =>
        PESO_ESTADO[a.situacao.estado] - PESO_ESTADO[b.situacao.estado] ||
        (PESO_URGENCIA[normalizar(a.chamado.urgencia)] ?? 1) -
          (PESO_URGENCIA[normalizar(b.chamado.urgencia)] ?? 1) ||
        b.situacao.diasAberto - a.situacao.diasAberto
    );
}

export interface Reincidencia {
  equipamento: string;
  total: number;
  corretivas: number;
  preventivas: number;
  abertos: number;
}

export function reincidencia(chamados: Chamado[]): Reincidencia[] {
  const mapa = new Map<string, Reincidencia>();
  for (const c of chamados) {
    if (!c.local.trim()) continue;
    const eq = chaveEquipamento(c.local);
    if (!mapa.has(eq))
      mapa.set(eq, { equipamento: eq, total: 0, corretivas: 0, preventivas: 0, abertos: 0 });
    const reg = mapa.get(eq)!;
    reg.total++;
    if (ehPreventiva(c.tipo)) reg.preventivas++;
    else reg.corretivas++;
    if (estaAberto(c)) reg.abertos++;
  }

  return [...mapa.values()].sort((a, b) => b.corretivas - a.corretivas || b.total - a.total);
}

export interface MesDaManutencao {

  mes: string;

  rotulo: string;
  corretivas: number;
  preventivas: number;
  concluidos: number;
}

export function porMes(chamados: Chamado[], meses = 12, hoje = new Date()): MesDaManutencao[] {
  const mapa = new Map<string, MesDaManutencao>();

  for (let i = meses - 1; i >= 0; i--) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
    const mes = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    mapa.set(mes, {
      mes,
      rotulo: d.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }).replace(".", ""),
      corretivas: 0,
      preventivas: 0,
      concluidos: 0,
    });
  }

  for (const c of chamados) {
    if (!c.abertura) continue;
    const mes = `${c.abertura.getFullYear()}-${String(c.abertura.getMonth() + 1).padStart(2, "0")}`;
    const linha = mapa.get(mes);
    if (!linha) continue;
    if (ehPreventiva(c.tipo)) linha.preventivas++;
    else linha.corretivas++;
    if (estaConcluido(c.status)) linha.concluidos++;
  }

  return [...mapa.values()];
}

export function estaParado(c: Chamado): boolean {
  return estaAberto(c) && c.tecnicos.length === 0 && c.dataProgramada === null;
}

export function diasEmAberto(c: Chamado, hoje: Date): number | null {
  if (!c.abertura) return null;
  return diasEntre(c.abertura, hoje);
}

export interface Filtro {

  texto: string;

  situacao:
    | "todos"
    | "abertos"
    | "concluidos"
    | "parados"
    | "sem_tecnico"
    | "sem_registro";
  estado: "todos" | Estado;

  tipo: "todos" | TipoDemanda | "corretiva";
  tecnico: string;
  setor: string;
  urgencia: string;

  equipamento: string;
}

export const FILTRO_VAZIO: Filtro = {
  texto: "",
  situacao: "abertos",
  estado: "todos",
  tipo: "todos",
  tecnico: "",
  setor: "",
  urgencia: "",
  equipamento: "",
};

export function filtroDaPendencia(chave: string): Partial<Filtro> {
  switch (chave) {
    case "corretiva-atrasada":
      return { situacao: "abertos", estado: "atrasado", tipo: "corretiva" };
    case "urgencia-alta":
      return { situacao: "abertos", estado: "todos", urgencia: "Alta" };
    case "sem-tecnico":
      return { situacao: "sem_tecnico", estado: "todos", tecnico: "" };
    case "preventiva-atrasada":
      return { situacao: "abertos", estado: "atrasado", tipo: "preventiva" };
    case "fechado-sem-registro":
      return { situacao: "sem_registro", estado: "todos" };
    default:
      return {};
  }
}

export function filtrarChamados(
  chamados: Chamado[],
  f: Filtro,
  hoje: Date
): Chamado[] {
  const q = f.texto.trim().toLowerCase();

  return chamados.filter((c) => {
    if (f.situacao === "abertos" && !estaAberto(c)) return false;
    if (f.situacao === "concluidos" && estaAberto(c)) return false;
    if (f.situacao === "parados" && !estaParado(c)) return false;
    if (f.situacao === "sem_tecnico" && (!estaAberto(c) || c.tecnicos.length > 0)) return false;

    if (
      f.situacao === "sem_registro" &&
      !(estaConcluido(c.status) && (!c.conclusao || !c.servicoRealizado.trim()))
    )
      return false;

    if (f.urgencia && normalizar(c.urgencia) !== normalizar(f.urgencia)) return false;
    if (f.equipamento && chaveEquipamento(c.local) !== f.equipamento) return false;

    if (f.estado !== "todos") {
      const s = situacaoDoChamado(c, hoje);

      if (!s || !estaAberto(c) || s.estado !== f.estado) return false;
    }

    if (f.tipo === "corretiva" && ehPreventiva(c.tipo)) return false;
    if (f.tipo !== "todos" && f.tipo !== "corretiva" && tipoNormalizado(c.tipo) !== f.tipo)
      return false;
    if (f.tecnico && !c.tecnicos.some((t) => t === f.tecnico)) return false;
    if (f.setor && c.setor !== f.setor) return false;

    if (!q) return true;
    const alvo = [c.descricao, c.local, c.solicitante, c.setor, c.status, c.urgencia, ...c.tecnicos]
      .join(" ")
      .toLowerCase();
    return alvo.includes(q);
  });
}

export function ordenarParaLista(chamados: Chamado[], hoje: Date): Chamado[] {
  const peso: Record<Estado, number> = { atrasado: 0, atencao: 1, no_prazo: 2 };
  return [...chamados].sort((a, b) => {
    const sa = situacaoDoChamado(a, hoje);
    const sb = situacaoDoChamado(b, hoje);
    const pa = sa && estaAberto(a) ? peso[sa.estado] : 3;
    const pb = sb && estaAberto(b) ? peso[sb.estado] : 3;
    if (pa !== pb) return pa - pb;
    return (sb?.diasAberto ?? 0) - (sa?.diasAberto ?? 0);
  });
}

export function opcoesDoFiltro(chamados: Chamado[]): { tecnicos: string[]; setores: string[] } {
  const tecnicos = new Set<string>();
  const setores = new Set<string>();
  for (const c of chamados) {
    c.tecnicos.forEach((t) => t && tecnicos.add(t));
    if (c.setor) setores.add(c.setor);
  }
  return {
    tecnicos: [...tecnicos].sort((a, b) => a.localeCompare(b, "pt-BR")),
    setores: [...setores].sort((a, b) => a.localeCompare(b, "pt-BR")),
  };
}

export interface PreventivaAgrupada {
  equipamento: string;

  mes: string;
  itens: Chamado[];
  concluidos: number;

  estado: Estado | null;
  motivo: string;
  diasAberto: number;
}

const mesDe = (d: Date | null): string =>
  d ? `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}` : "sem-data";

export function preventivasAgrupadas(
  chamados: Chamado[],
  hoje: Date
): PreventivaAgrupada[] {
  const peso: Record<Estado, number> = { atrasado: 0, atencao: 1, no_prazo: 2 };
  const grupos = new Map<string, Chamado[]>();

  for (const c of chamados) {
    if (!ehPreventiva(c.tipo)) continue;
    const chave = `${chaveEquipamento(c.local)}||${mesDe(c.abertura)}`;
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave)!.push(c);
  }

  const saida: PreventivaAgrupada[] = [];
  for (const [chave, itens] of grupos) {
    const abertos = itens.filter(estaAberto);
    if (abertos.length === 0) continue;

    const situacoes = abertos
      .map((c) => situacaoDoChamado(c, hoje))
      .filter((s): s is Situacao => s !== null)
      .sort((a, b) => peso[a.estado] - peso[b.estado]);

    const [equipamento, mes] = chave.split("||");
    saida.push({
      equipamento,
      mes,
      itens,
      concluidos: itens.length - abertos.length,
      estado: situacoes[0]?.estado ?? null,
      motivo: situacoes[0]?.motivo ?? "sem data de abertura",
      diasAberto: Math.max(0, ...situacoes.map((s) => s.diasAberto)),
    });
  }

  return saida.sort((a, b) => {
    const pa = a.estado ? peso[a.estado] : 3;
    const pb = b.estado ? peso[b.estado] : 3;
    return pa !== pb ? pa - pb : b.diasAberto - a.diasAberto;
  });
}
