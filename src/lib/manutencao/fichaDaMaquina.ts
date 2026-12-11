import { chaveMaquina, frequenciaDe, MESES, type TarefaPlano } from "./plano";
import {
  diasAteVencer,
  inicioDoRegistro,
  mesesDoPlano,
  situacaoDaOcorrencia,
  ultimaPresumida,
  vencimentoDaOcorrencia,
  type Ocorrencia,
} from "./preventivaPresumida";
import { ehPreventiva } from "./tipo";
import { dataDaEntrega } from "./periodo";

export const ESTADOS_ABERTOS = ["aberto", "em_andamento", "aguardando_peca", "aguardando_fornecedor"] as const;

export interface ChamadoDaFicha {
  id: string;
  local: string | null;
  estado: string;
  tipo: string | null;
  urgencia: string | null;
  descricao: string | null;
  aberto_em: string | null;
  realizado_em: string | null;
  fechado_em?: string | null;
  servico_realizado: string | null;

  tecnico?: string | null;

  plano_id: string | null;
  plano_ids: string[] | null;
  plano_ano: number | null;
  plano_mes: number | null;
}

export interface LeituraDeHorimetro {
  maquina: string;
  ano: number;
  mes: number;
  horas: number;
}

export interface PreventivaFeita {

  data: string | null;
  ano: number;
  mes: number | null;
  componente: string;
  servico: string;

  oQueFoiFeito: string | null;

  tecnico: string | null;

  presumida: boolean;
}

export interface PreventivaPendente {
  ano: number;
  mes: number;
  mesNome: string;
  componente: string;
  servico: string;
  frequencia: string;

  vencimento: string;

  diasParaVencer: number;

  atrasada: boolean;

  chamado: string | null;
}

export interface ChamadoAberto {
  id: string;
  estado: string;
  urgencia: string | null;
  descricao: string | null;
  abertoEm: string | null;

  preventiva: boolean;
  diasEmAberto: number | null;

  tecnico: string | null;

  temTecnico: boolean;
}

export interface CorretivaConcluida {
  id: string;
  data: string | null;
  descricao: string | null;
  oQueFoiFeito: string | null;
  tecnico: string | null;
}

export interface FichaDaMaquina {
  maquina: string;
  setor: string | null;
  ano: number;
  mes: number;

  inicioDoRegistro: string;

  previstasAteAgora: number;

  feitasNoAno: number;

  feitasNaPlataforma: number;

  presumidasNoAno: number;

  atrasadas: number;
  listaDeAtrasadas: PreventivaPendente[];

  vencendoEsteMes: number;

  aderencia: number | null;

  previstasNoAno: number;
  ultimas: PreventivaFeita[];

  proximas: PreventivaPendente[];

  abertos: ChamadoAberto[];

  corretivasAbertas: ChamadoAberto[];
  corretivasConcluidasNoAno: number;
  ultimasCorretivas: CorretivaConcluida[];

  horimetro: { horas: number; ano: number; mes: number } | null;

  tarefasNoPlano: number;
}

export interface OpcoesDaFicha {

  quantas?: number;

  comNomes?: boolean;

  inicio?: Date;
}

const diasEntre = (de: string, ate: Date): number | null => {
  const d = new Date(de);
  if (!Number.isFinite(d.getTime())) return null;
  const soData = (x: Date) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate());
  return Math.max(0, Math.round((soData(ate) - soData(d)) / 86_400_000));
};

const isoDia = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const anoDe = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const a = Number(iso.slice(0, 4));
  return Number.isFinite(a) && a > 1900 ? a : null;
};

export function nasceuDoPlano(c: ChamadoDaFicha): boolean {
  return Boolean(c.plano_id) || (c.plano_ids?.length ?? 0) > 0;
}

export function planosDoChamado(c: ChamadoDaFicha): string[] {
  const ids = new Set<string>();
  if (c.plano_id) ids.add(c.plano_id);
  for (const id of c.plano_ids ?? []) ids.add(id);
  return [...ids];
}

export function ehCorretiva(c: ChamadoDaFicha): boolean {
  return !nasceuDoPlano(c) && !ehPreventiva(c.tipo ?? "");
}

export function montarFicha(
  maquina: string,
  tarefas: TarefaPlano[],
  chamados: ChamadoDaFicha[],
  horimetros: LeituraDeHorimetro[],
  hoje: Date,
  opcoes: OpcoesDaFicha = {}
): FichaDaMaquina {
  const quantas = opcoes.quantas ?? 8;
  const comNomes = opcoes.comNomes ?? false;
  const inicio = opcoes.inicio ?? inicioDoRegistro();
  const nome = (t: string | null | undefined) => (comNomes ? (t ?? "").trim() || null : null);

  const chave = chaveMaquina(maquina);
  const ano = hoje.getFullYear();
  const mes = hoje.getMonth() + 1;

  const doPlano = tarefas.filter((t) => chaveMaquina(t.maquina) === chave && t.ativo);
  const porId = new Map<string, TarefaPlano>();
  for (const t of doPlano) if (t.id) porId.set(t.id, t);

  const meus = chamados.filter((c) => chaveMaquina(c.local ?? "") === chave);
  const vivo = (c: ChamadoDaFicha) => (ESTADOS_ABERTOS as readonly string[]).includes(c.estado);

  const chaveOc = (id: string, o: Ocorrencia) => `${id}::${o.ano}::${o.mes}`;
  const concluidas = new Set<string>();
  const emAberto = new Map<string, string>();
  const ultimas: PreventivaFeita[] = [];
  for (const c of meus) {
    if (!nasceuDoPlano(c) || c.plano_mes === null) continue;
    const anoDoPlano = c.plano_ano ?? anoDe(c.aberto_em) ?? ano;
    const o = { ano: anoDoPlano, mes: c.plano_mes };
    for (const id of planosDoChamado(c)) {
      const t = porId.get(id);
      if (!t) continue;
      if (c.estado === "concluido") {
        concluidas.add(chaveOc(id, o));
        ultimas.push({
          data: c.realizado_em ?? c.fechado_em ?? null,
          ano: o.ano,
          mes: o.mes,
          componente: t.componente,
          servico: t.servico,
          oQueFoiFeito: c.servico_realizado,
          tecnico: nome(c.tecnico),
          presumida: false,
        });
      } else if (vivo(c)) {
        emAberto.set(chaveOc(id, o), ROTULO_DO_ESTADO[c.estado] ?? c.estado);
      }
    }
  }

  for (const t of doPlano) {
    if (!t.id) continue;
    const o = ultimaPresumida(t.meses, inicio);
    if (!o || concluidas.has(chaveOc(t.id, o))) continue;
    ultimas.push({
      data: null,
      ano: o.ano,
      mes: o.mes,
      componente: t.componente,
      servico: t.servico,
      oQueFoiFeito: null,
      tecnico: null,
      presumida: true,
    });
  }

  const ordemDe = (p: PreventivaFeita) => p.data?.slice(0, 10) ?? isoDia(vencimentoDaOcorrencia(p.ano, p.mes ?? 12));
  ultimas.sort((a, b) => ordemDe(b).localeCompare(ordemDe(a)) || Number(a.presumida) - Number(b.presumida) || a.componente.localeCompare(b.componente));

  let previstasAteAgora = 0;
  let previstasNoAno = 0;
  let feitasNaPlataforma = 0;
  let presumidasNoAno = 0;
  let vencendoEsteMes = 0;
  const listaDeAtrasadas: PreventivaPendente[] = [];
  const proximas: PreventivaPendente[] = [];

  const primeiroAno = Math.min(ano, inicio.getFullYear());
  for (const t of doPlano) {
    const ms = mesesDoPlano(t.meses);
    if (!ms.length) continue;
    const frequencia = frequenciaDe(t.meses);
    let achouProxima = false;
    for (let a = primeiroAno; a <= ano + 1; a++) {
      for (const m of ms) {
        const o = { ano: a, mes: m };
        const registrada = t.id ? concluidas.has(chaveOc(t.id, o)) : false;
        const sit = situacaoDaOcorrencia(o, registrada, hoje, inicio);

        if (a === ano) {
          previstasNoAno++;
          if (m <= mes) {
            previstasAteAgora++;
            if (sit === "feita") feitasNaPlataforma++;
            if (sit === "presumida") presumidasNoAno++;
          }
          if (m === mes && sit === "pendente") vencendoEsteMes++;
        }
        if (sit !== "atrasada" && sit !== "pendente") continue;
        if (sit === "pendente" && achouProxima) continue;

        const linha: PreventivaPendente = {
          ano: a,
          mes: m,
          mesNome: MESES[m - 1],
          componente: t.componente,
          servico: t.servico,
          frequencia,
          vencimento: isoDia(vencimentoDaOcorrencia(a, m)),
          diasParaVencer: diasAteVencer(o, hoje),
          atrasada: sit === "atrasada",
          chamado: t.id ? emAberto.get(chaveOc(t.id, o)) ?? null : null,
        };
        if (sit === "atrasada") listaDeAtrasadas.push(linha);
        else {
          proximas.push(linha);
          achouProxima = true;
        }
      }
    }
  }

  const porVencimento = (a: PreventivaPendente, b: PreventivaPendente) =>
    a.vencimento.localeCompare(b.vencimento) || a.componente.localeCompare(b.componente);
  listaDeAtrasadas.sort(porVencimento);
  proximas.sort(porVencimento);
  const feitasNoAno = feitasNaPlataforma + presumidasNoAno;

  const abertos: ChamadoAberto[] = meus
    .filter(vivo)
    .map((c) => ({
      id: c.id,
      estado: c.estado,
      urgencia: c.urgencia,
      descricao: c.descricao,
      abertoEm: c.aberto_em,
      preventiva: !ehCorretiva(c),
      diasEmAberto: c.aberto_em ? diasEntre(c.aberto_em, hoje) : null,
      tecnico: nome(c.tecnico),
      temTecnico: Boolean((c.tecnico ?? "").trim()),
    }))
    .sort((a, b) => (b.abertoEm ?? "").localeCompare(a.abertoEm ?? ""));

  const dataDaConclusao = (c: ChamadoDaFicha) => dataDaEntrega(c.realizado_em, c.fechado_em);
  const anoDaConclusao = (c: ChamadoDaFicha) => anoDe(dataDaConclusao(c) ?? c.aberto_em ?? null);
  const concluidasNoAno = meus
    .filter((c) => c.estado === "concluido" && ehCorretiva(c) && anoDaConclusao(c) === ano)
    .sort((a, b) => (dataDaConclusao(b) ?? b.aberto_em ?? "").localeCompare(dataDaConclusao(a) ?? a.aberto_em ?? ""));

  const meusHorimetros = horimetros
    .filter((h) => chaveMaquina(h.maquina) === chave)
    .sort((a, b) => b.ano - a.ano || b.mes - a.mes);
  const horimetro = meusHorimetros.length
    ? { horas: meusHorimetros[0].horas, ano: meusHorimetros[0].ano, mes: meusHorimetros[0].mes }
    : null;

  return {
    maquina,
    setor: doPlano.find((t) => t.setor)?.setor ?? null,
    ano,
    mes,
    inicioDoRegistro: isoDia(inicio),
    previstasAteAgora,
    feitasNoAno,
    feitasNaPlataforma,
    presumidasNoAno,
    atrasadas: listaDeAtrasadas.length,
    listaDeAtrasadas,
    vencendoEsteMes,
    aderencia: previstasAteAgora > 0 ? Math.min(1, feitasNoAno / previstasAteAgora) : null,
    previstasNoAno,
    ultimas: ultimas.slice(0, quantas),
    proximas: proximas.slice(0, quantas),
    abertos,
    corretivasAbertas: abertos.filter((c) => !c.preventiva),
    corretivasConcluidasNoAno: concluidasNoAno.length,
    ultimasCorretivas: concluidasNoAno.slice(0, 3).map((c) => ({
      id: c.id,
      data: dataDaConclusao(c),
      descricao: c.descricao,
      oQueFoiFeito: c.servico_realizado,
      tecnico: nome(c.tecnico),
    })),
    horimetro,
    tarefasNoPlano: doPlano.length,
  };
}

export const ROTULO_DO_ESTADO: Record<string, string> = {
  aberto: "aberto",
  em_andamento: "em andamento",
  aguardando_peca: "aguardando peça",
  aguardando_fornecedor: "aguardando fornecedor",
  concluido: "concluído",
  cancelado: "cancelado",
};
