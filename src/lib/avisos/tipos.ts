export interface Aviso {
  id: string;
  tipo: string;
  titulo: string;
  texto: string | null;
  caminho: string | null;
  criado_em: string;
  origem_tabela: string | null;
  origem_id: string | null;
}

export interface AvisoNaTela extends Aviso {
  lido: boolean;

  quando: string;
}

export function moduloDoAviso(tipo: string): string {
  const p = tipo.indexOf(".");
  return p > 0 ? tipo.slice(0, p) : tipo;
}

const ROTULOS: Record<string, string> = {
  manutencao: "Manutenção",
  pcp: "PCP",
  qualidade: "Qualidade",
  projetos: "Projetos",
  sgq: "SGQ",
  comercial: "Comercial",
  ped: "P&D",

  alertas: "Plataforma",

  reuniao: "Reuniões",

  observatorio: "Observatório",
};

export function rotuloDoModulo(tipo: string): string {
  const m = moduloDoAviso(tipo);
  return ROTULOS[m] ?? m;
}

export function quandoFoi(iso: string, agora: Date = new Date()): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const min = Math.floor((agora.getTime() - t) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  if (d === 1) return "ontem";
  if (d < 7) return `há ${d} dias`;
  const dt = new Date(iso);
  return `${String(dt.getDate()).padStart(2, "0")}/${String(dt.getMonth() + 1).padStart(2, "0")}`;
}

export function montarAvisos(
  avisos: Aviso[],
  idsLidos: Iterable<string>,
  agora: Date = new Date()
): AvisoNaTela[] {
  const lidos = new Set(idsLidos);
  return avisos
    .map((a) => ({ ...a, lido: lidos.has(a.id), quando: quandoFoi(a.criado_em, agora) }))
    .sort((a, b) => {
      if (a.lido !== b.lido) return a.lido ? 1 : -1;
      return (b.criado_em ?? "").localeCompare(a.criado_em ?? "");
    });
}

export function naoLidos(avisos: AvisoNaTela[]): number {
  return avisos.filter((a) => !a.lido).length;
}

export function idsNaoLidos(avisos: AvisoNaTela[]): string[] {
  return avisos.filter((a) => !a.lido).map((a) => a.id);
}

export function marcarComoLidos(avisos: AvisoNaTela[], ids: Iterable<string>): AvisoNaTela[] {
  const alvo = new Set(ids);
  return avisos.map((a) => (alvo.has(a.id) ? { ...a, lido: true } : a));
}

export function rotuloDoContador(n: number): string {
  if (n <= 0) return "";
  return n > 9 ? "9+" : String(n);
}
