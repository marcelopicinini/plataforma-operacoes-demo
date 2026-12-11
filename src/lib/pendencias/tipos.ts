export type Urgencia = "agora" | "esta_semana" | "quando_der";

export type Modulo = "projetos" | "manutencao" | "qualidade" | "documentos" | "pcp" | "ped" | "trading" | "reuniao";

export interface Pendencia {

  id: string;

  verbo: string;

  alvo: string;

  detalhe: string;
  urgencia: Urgencia;

  dias: number | null;
  modulo: Modulo;

  link: string;

  peso: number;
}

export const MAXIMO_POR_BLOCO = 7;

const ORDEM_URGENCIA: Record<Urgencia, number> = {
  agora: 3,
  esta_semana: 2,
  quando_der: 1,
};

export function ordenarPorConsequencia(itens: readonly Pendencia[]): Pendencia[] {
  return [...itens].sort((a, b) => {
    const u = ORDEM_URGENCIA[b.urgencia] - ORDEM_URGENCIA[a.urgencia];
    if (u !== 0) return u;
    if (b.peso !== a.peso) return b.peso - a.peso;

    const da = a.dias ?? -1;
    const db = b.dias ?? -1;
    if (db !== da) return db - da;

    return a.id.localeCompare(b.id);
  });
}

export interface Corte {

  mostrados: Pendencia[];

  restantes: number;
}

export function cortar(itens: readonly Pendencia[], maximo: number = MAXIMO_POR_BLOCO): Corte {
  const ordenados = ordenarPorConsequencia(itens);
  return {
    mostrados: ordenados.slice(0, Math.max(0, maximo)),
    restantes: Math.max(0, ordenados.length - Math.max(0, maximo)),
  };
}

export function fraseDoResto(restantes: number, nomeDaTela: string): string | null {
  if (restantes <= 0) return null;
  return `e mais ${restantes} em ${nomeDaTela}`;
}

export function dentroDaJanela(
  dias: number | null,
  minimoDias: number,
  maximoDias: number
): boolean {
  if (dias === null) return true;
  return dias >= minimoDias && dias <= maximoDias;
}

export interface Bloco {
  modulo: Modulo;

  titulo: string;

  nomeDaTela: string;
  link: string;
  mostrados: Pendencia[];
  restantes: number;

  lidoEm: string;

  janela: string;

  ressalva: string | null;

  vazio: boolean;

  falhou: boolean;

  erro: string | null;

  rotuloDoModulo?: string;
}

export interface EntradaDeBloco {
  modulo: Modulo;
  titulo: string;
  nomeDaTela: string;
  link: string;
  itens: readonly Pendencia[];
  lidoEm: string;
  janela: string;
  ressalva?: string | null;
  maximo?: number;
  rotuloDoModulo?: string;
}

export function montarBloco(e: EntradaDeBloco): Bloco {
  const { mostrados, restantes } = cortar(e.itens, e.maximo ?? MAXIMO_POR_BLOCO);
  return {
    modulo: e.modulo,
    titulo: e.titulo,
    nomeDaTela: e.nomeDaTela,
    link: e.link,
    mostrados,
    restantes,
    lidoEm: e.lidoEm,
    janela: e.janela,
    ressalva: e.ressalva ?? null,
    vazio: mostrados.length === 0,
    falhou: false,
    erro: null,
    ...(e.rotuloDoModulo ? { rotuloDoModulo: e.rotuloDoModulo } : {}),
  };
}

export function blocoQueFalhou(
  modulo: Modulo,
  titulo: string,
  nomeDaTela: string,
  link: string,
  erro: string
): Bloco {
  return {
    modulo,
    titulo,
    nomeDaTela,
    link,
    mostrados: [],
    restantes: 0,
    lidoEm: new Date().toISOString(),
    janela: "",
    ressalva: null,
    vazio: false,
    falhou: true,
    erro,
  };
}

export function idadeEmTexto(dias: number | null, oQueFalta = "sem data"): string {
  if (dias === null) return oQueFalta;
  if (dias <= 0) return "hoje";
  return dias === 1 ? "há 1 dia" : `há ${dias} dias`;
}

export function contar(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

export function totalDaFila(blocos: readonly Bloco[]): number {
  return blocos
    .filter((b) => !b.falhou)
    .reduce((s, b) => s + b.mostrados.length + b.restantes, 0);
}

export function algumaFalhou(blocos: readonly Bloco[]): boolean {
  return blocos.some((b) => b.falhou);
}
