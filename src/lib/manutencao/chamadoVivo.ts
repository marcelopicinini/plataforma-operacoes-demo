import { tipoNormalizado, tipoReconhecido, type TipoDemanda } from "./tipo";
import { classeDaUrgencia, situacaoPeloPrazo } from "./prazo";

export type EstadoChamado =
  | "aberto"
  | "em_andamento"
  | "aguardando_peca"
  | "aguardando_fornecedor"
  | "concluido"
  | "cancelado";

export interface ChamadoVivo {
  id: string;
  origem: string;
  origemId: string | null;
  abertoEm: Date | null;
  solicitante: string;
  setor: string;
  local: string;
  descricao: string;
  urgencia: string;
  tipo: string;
  dataProgramada: Date | null;
  estado: EstadoChamado;
  iniciadoEm: Date | null;
  aguardandoOQue: string | null;
  aguardandoDesde: Date | null;
  realizadoEm: Date | null;
  servicoRealizado: string | null;
  custoEstimado: number | null;

  horasTrabalhadas: number | null;

  tecnico: string | null;

  tecnicosApoio: string[];

  tecnicoEm: Date | null;
  fechadoEm: Date | null;

  criadoEm: Date | null;
}

export const ROTULO_ESTADO: Record<EstadoChamado, string> = {
  aberto: "Aberto",
  em_andamento: "Em andamento",
  aguardando_peca: "Aguardando peça",
  aguardando_fornecedor: "Aguardando fornecedor",
  concluido: "Concluído",
  cancelado: "Cancelado",
};

export const ESTADOS_VIVOS: EstadoChamado[] = [
  "aberto",
  "em_andamento",
  "aguardando_peca",
  "aguardando_fornecedor",
];

export const estaVivo = (c: ChamadoVivo) => ESTADOS_VIVOS.includes(c.estado);

export const DIAS_CONCLUIDO_EDITAVEL = 7;

export function concluidoRecente(
  c: ChamadoVivo,
  agora: Date,
  dias = DIAS_CONCLUIDO_EDITAVEL
): boolean {
  if (c.estado !== "concluido" || !c.fechadoEm) return false;
  const idade = agora.getTime() - c.fechadoEm.getTime();
  return idade >= 0 && idade <= dias * 86_400_000;
}

export const estaTravado = (c: ChamadoVivo) =>
  c.estado === "aguardando_peca" || c.estado === "aguardando_fornecedor";

export function pesoUrgencia(urgencia: string): number {
  const c = classeDaUrgencia(urgencia);
  return c === "maquina parada" || c === "alta" ? 3 : c === "media" ? 2 : c === "baixa" ? 1 : 0;
}

export function diasAberto(c: ChamadoVivo, agora: Date): number | null {
  if (!c.abertoEm) return null;
  return Math.floor((agora.getTime() - c.abertoEm.getTime()) / 86_400_000);
}

export interface Filtro {
  texto: string;

  estado: EstadoChamado | "";

  dono: "" | "meus";

  urgencia: string;

  soUrgentes: boolean;

  prazo: "" | "atrasado" | "atencao" | "no_prazo";

  tipo: "" | TipoDemanda | "outra";

  ordem: "prioridade" | "mais_antigo" | "mais_parado";
}

export const FILTRO_VAZIO: Filtro = {
  texto: "",
  estado: "",
  dono: "",
  urgencia: "",
  soUrgentes: false,
  prazo: "",
  tipo: "",
  ordem: "prioridade",
};

const normalizar = (s: string) =>
  (s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function ordenarFila(
  chamados: ChamadoVivo[],
  tecnico: string | null,
  agora: Date,
  ordem: "prioridade" | "mais_antigo" | "mais_parado" = "prioridade"
): ChamadoVivo[] {

  if (ordem === "mais_antigo") {
    return [...chamados].sort((a, b) => {
      const da = diasAberto(a, agora);
      const db = diasAberto(b, agora);
      if (da === null && db === null) return 0;
      if (da === null) return 1;
      if (db === null) return -1;
      return db - da;
    });
  }

  if (ordem === "mais_parado") {
    const desde = (c: ChamadoVivo): number =>
      c.aguardandoDesde ? c.aguardandoDesde.getTime() : Number.POSITIVE_INFINITY;
    return [...chamados].sort((a, b) => {
      const ta = estaTravado(a);
      const tb = estaTravado(b);
      if (ta !== tb) return ta ? -1 : 1;
      return desde(a) - desde(b);
    });
  }

  const grupo = (c: ChamadoVivo): number => {
    if (c.estado === "em_andamento" && tecnico && nomesDoChamado(c).includes(tecnico)) return 0;
    if (c.estado === "em_andamento") return 1;
    if (estaTravado(c)) return 2;
    return 3;
  };

  return [...chamados].sort((a, b) => {
    const ga = grupo(a);
    const gb = grupo(b);
    if (ga !== gb) return ga - gb;

    const ua = pesoUrgencia(a.urgencia);
    const ub = pesoUrgencia(b.urgencia);
    if (ua !== ub) return ub - ua;

    const da = diasAberto(a, agora);
    const db = diasAberto(b, agora);
    if (da === null && db === null) return 0;
    if (da === null) return 1;
    if (db === null) return -1;
    return db - da;
  });
}

export function filtrarFila(
  chamados: ChamadoVivo[],
  filtro: Filtro,
  tecnico: string | null,

  agora: Date = new Date()
): ChamadoVivo[] {
  const busca = normalizar(filtro.texto).trim();

  return chamados.filter((c) => {
    if (filtro.estado && c.estado !== filtro.estado) return false;

    if (filtro.dono === "meus" && (!tecnico || !nomesDoChamado(c).includes(tecnico)))
      return false;
    if (filtro.urgencia && normalizar(c.urgencia) !== normalizar(filtro.urgencia)) return false;

    if (filtro.soUrgentes && pesoUrgencia(c.urgencia) < 3) return false;

    if (filtro.tipo === "outra") {
      if (tipoReconhecido(c.tipo)) return false;
    } else if (filtro.tipo && tipoNormalizado(c.tipo) !== filtro.tipo) return false;

    if (filtro.prazo) {

      const s = situacaoPeloPrazo(
        { tipo: c.tipo, urgencia: c.urgencia, abertura: c.abertoEm },
        agora
      );

      if (s?.estado !== filtro.prazo) return false;
    }

    if (busca) {

      const alvo = normalizar(
        [c.descricao, c.local, c.solicitante, c.setor, c.tipo].join(" ")
      );
      if (!alvo.includes(busca)) return false;
    }
    return true;
  });
}

export interface Resumo {
  meus: number;
  emAndamento: number;

  travados: number;

  aguardandoPeca: number;
  aguardandoFornecedor: number;
  abertos: number;

  velhos: number;
}

export function resumir(
  chamados: ChamadoVivo[],
  tecnico: string | null,
  agora: Date,
  { diasParaVelho = 15 } = {}
): Resumo {
  const vivos = chamados.filter(estaVivo);
  return {
    meus: vivos.filter(
      (c) => tecnico && nomesDoChamado(c).includes(tecnico) && c.estado === "em_andamento"
    ).length,
    emAndamento: vivos.filter((c) => c.estado === "em_andamento").length,
    travados: vivos.filter(estaTravado).length,
    aguardandoPeca: vivos.filter((c) => c.estado === "aguardando_peca").length,
    aguardandoFornecedor: vivos.filter((c) => c.estado === "aguardando_fornecedor").length,
    abertos: vivos.filter((c) => c.estado === "aberto").length,
    velhos: vivos.filter((c) => (diasAberto(c, agora) ?? 0) > diasParaVelho).length,
  };
}

export function tecnicosConhecidos(chamados: ChamadoVivo[]): string[] {
  const nomes = new Set<string>();
  for (const c of chamados) {
    for (const n of (c.tecnico ?? "").split(",")) {
      const nome = n.trim();
      if (nome) nomes.add(nome);
    }
  }
  return [...nomes].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export interface DadosFechamento {
  realizadoEm: string;
  servicoRealizado: string;
  custoEstimado: string;
  horasTrabalhadas: string;
  tecnico: string;
}

export function problemasDoFechamento(d: DadosFechamento, hoje: Date): string[] {
  const problemas: string[] = [];

  if (!d.tecnico.trim()) problemas.push("Diga quem fez o serviço.");
  if (!d.servicoRealizado.trim()) problemas.push("Descreva o que foi feito.");

  if (!d.realizadoEm) {
    problemas.push("Informe a data do serviço.");
  } else {
    const data = new Date(`${d.realizadoEm}T12:00:00`);
    if (Number.isNaN(data.getTime())) problemas.push("Data inválida.");
    else if (data.getTime() > hoje.getTime() + 86_400_000) {
      problemas.push("A data do serviço está no futuro.");
    }
  }

  if (!d.custoEstimado.trim()) {
    problemas.push("Informe o custo. Se não houve custo, escreva 0.");
  } else if (lerCusto(d.custoEstimado) === null) {
    problemas.push("Custo inválido.");
  }

  if (!d.horasTrabalhadas.trim()) {
    problemas.push("Informe as horas trabalhadas. Se preferir, escreva 0.");
  } else {

    const n = lerHoras(d.horasTrabalhadas);
    if (n === null) problemas.push("Horas inválidas.");

    else if (n > HORAS_ABSURDAS) {
      problemas.push(`${n} horas parece engano. O limite é ${HORAS_ABSURDAS}.`);
    }
  }
  return problemas;
}

export const HORAS_ABSURDAS = 999;

const valido = (n: number) => (Number.isFinite(n) && n >= 0 ? n : null);

export function lerCusto(bruto: string): number | null {
  const s = bruto.trim();
  if (!s) return null;
  return valido(Number(s.replace(/\./g, "").replace(",", ".")));
}

export function lerHoras(bruto: string): number | null {
  const s = bruto.trim();
  if (!s) return null;
  return valido(Number(s.replace(",", ".")));
}

export function nomesDoChamado(c: {
  tecnico: string | null;
  tecnicosApoio?: string[];
}): string[] {
  const nomes = [
    ...String(c.tecnico ?? "")
      .split(",")
      .map((n) => n.trim()),
    ...(c.tecnicosApoio ?? []).map((n) => String(n).trim()),
  ].filter(Boolean);
  return [...new Set(nomes)];
}

export function mudancaAoAssumir(
  c: Pick<ChamadoVivo, "iniciadoEm" | "tecnicoEm">,
  tecnico: string,
  agora: Date
): Record<string, unknown> {
  return {
    estado: "em_andamento",
    tecnico,
    iniciado_em: c.iniciadoEm?.toISOString() ?? agora.toISOString(),
    tecnico_em: c.tecnicoEm?.toISOString() ?? agora.toISOString(),
    aguardando_o_que: null,
    aguardando_desde: null,
  };
}
