export const MOTIVOS_DE_PARADA = [
  { id: "setup", rotulo: "Setup / troca de ferramenta" },
  { id: "troca_matriz", rotulo: "Troca de ferramenta" },
  { id: "rompimento", rotulo: "Rompimento" },
  { id: "ajuste_acabamento", rotulo: "Ajuste de prensa" },
  { id: "manutencao", rotulo: "Manutenção" },
  { id: "falta_material", rotulo: "Falta de material" },
  { id: "outro", rotulo: "Outro" },
] as const;
export type MotivoDeParada = (typeof MOTIVOS_DE_PARADA)[number]["id"];

export interface PedidoDeApontamento {
  maquina: string;
  tipo: "producao" | "parada";
  op?: string | null;
  pecas?: number | string | null;
  motivo?: string | null;
  minutos?: number | string | null;
  observacao?: string | null;
  quem?: string | null;

  isca?: string | null;

  chave?: string | null;
}

export interface ApontamentoLimpo {
  maquina: string;
  tipo: "producao" | "parada";
  op: string | null;
  pecas: number | null;
  motivo: MotivoDeParada | null;
  minutos: number | null;
  observacao: string | null;
  quem: string | null;
}

export const TETO_DE_PECAS = 20000;
export const TETO_DE_MINUTOS = 24 * 60;

const numero = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

export function validarApontamento(p: PedidoDeApontamento): { problemas: string[]; limpo: ApontamentoLimpo | null; ehRobo: boolean } {
  if ((p.isca ?? "").trim()) return { problemas: [], limpo: null, ehRobo: true };
  const problemas: string[] = [];
  const maquina = String(p.maquina ?? "").trim();
  if (!maquina) problemas.push("Diga a máquina.");
  const tipo = p.tipo === "parada" ? "parada" : p.tipo === "producao" ? "producao" : null;
  if (!tipo) problemas.push("Diga se é produção ou parada.");

  let op: string | null = null;
  let pecas: number | null = null;
  let motivo: MotivoDeParada | null = null;
  let minutos: number | null = null;
  if (tipo === "producao") {
    op = String(p.op ?? "").replace(/\D/g, "");
    if (!op) problemas.push("Diga o número da OP.");
    pecas = numero(p.pecas);
    if (pecas === null || pecas <= 0) problemas.push("Diga as peças produzidas (maior que zero).");
    else if (pecas > TETO_DE_PECAS) problemas.push(`Peças acima de ${TETO_DE_PECAS.toLocaleString("pt-BR")} num registro só: confira o número.`);
  } else if (tipo === "parada") {
    const m = String(p.motivo ?? "");
    if (!MOTIVOS_DE_PARADA.some((x) => x.id === m)) problemas.push("Escolha o motivo da parada.");
    else motivo = m as MotivoDeParada;
    minutos = numero(p.minutos);
    if (minutos === null || minutos <= 0) problemas.push("Diga quantos minutos parou (maior que zero).");
    else if (minutos > TETO_DE_MINUTOS) problemas.push("Uma parada não passa de um dia num registro só: confira os minutos.");
    else minutos = Math.round(minutos);
  }
  const observacao = String(p.observacao ?? "").trim().slice(0, 300) || null;
  const quem = String(p.quem ?? "").trim().slice(0, 60) || null;
  if (problemas.length || !tipo) return { problemas, limpo: null, ehRobo: false };
  return { problemas: [], limpo: { maquina, tipo, op, pecas, motivo, minutos, observacao, quem }, ehRobo: false };
}

export interface ApontamentoLido {
  id: string;
  maquina: string;
  tipo: "producao" | "parada";
  op: string | null;
  pecas: number | null;
  motivo: string | null;
  minutos: number | null;
  observacao: string | null;
  quem: string | null;
  criado_em: string;
}

export type ApontamentoPublico = Pick<ApontamentoLido, "id" | "tipo" | "op" | "pecas" | "motivo" | "minutos" | "criado_em">;

export function resumirApontamentos(lista: readonly Pick<ApontamentoLido, "tipo" | "op" | "pecas" | "motivo" | "minutos">[]) {
  const producao = lista.filter((a) => a.tipo === "producao");
  const paradas = lista.filter((a) => a.tipo === "parada");
  const porMotivo = new Map<string, number>();
  for (const p of paradas) porMotivo.set(p.motivo ?? "outro", (porMotivo.get(p.motivo ?? "outro") ?? 0) + (p.minutos ?? 0));
  return {
    pecas: producao.reduce((s, a) => s + (a.pecas ?? 0), 0),
    registros: producao.length,
    ops: new Set(producao.map((a) => a.op)).size,
    minutosParados: paradas.reduce((s, a) => s + (a.minutos ?? 0), 0),
    paradas: paradas.length,
    porMotivo,
  };
}

export function apontamentosDeHoje<T extends Pick<ApontamentoLido, "criado_em">>(lista: readonly T[], agora: Date = new Date()): T[] {
  const inicio = new Date(agora);
  inicio.setHours(0, 0, 0, 0);
  return lista.filter((a) => new Date(a.criado_em).getTime() >= inicio.getTime());
}
