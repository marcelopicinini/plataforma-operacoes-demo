export interface PedidoDeAbertura {
  solicitante: string;
  solicitanteEmail: string;
  setor: string;
  local: string;
  descricao: string;
  urgencia: string;
  tipo: string;

  isca?: string;
}

export const URGENCIAS = ["Baixa", "Média", "Alta", "Máquina parada"] as const;

export const TIPOS = [
  "Manutenção industrial",
  "Manutenção predial",
  "Melhoria",
] as const;

export const SETORES = [
  "Administrativo",
  "PCP",
  "Qualidade",
  "Laboratório",
  "Engenharia",
  "Manutenção",
  "Comercial",
  "Logística",
  "Expedição",
  "Almoxarifado",
  "RH",
  "Segurança do Trabalho",
  "Produção",
] as const;

export const LIMITES = {
  solicitante: 200,
  email: 200,
  setor: 200,
  local: 300,
  descricao: 4000,
} as const;

const limpo = (s: string | undefined, max: number) => (s ?? "").trim().slice(0, max);

export function emailPlausivel(email: string): boolean {
  const e = email.trim();
  if (!e) return true;

  return /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(e);
}

export interface Validacao {
  problemas: string[];

  limpo: Required<Omit<PedidoDeAbertura, "isca">> | null;

  ehRobo: boolean;
}

export function validarAbertura(p: PedidoDeAbertura): Validacao {
  if ((p.isca ?? "").trim()) {
    return { problemas: [], limpo: null, ehRobo: true };
  }

  const dados = {
    solicitante: limpo(p.solicitante, LIMITES.solicitante),
    solicitanteEmail: limpo(p.solicitanteEmail, LIMITES.email).toLowerCase(),
    setor: limpo(p.setor, LIMITES.setor),
    local: limpo(p.local, LIMITES.local),
    descricao: limpo(p.descricao, LIMITES.descricao),
    urgencia: limpo(p.urgencia, 100) || "Média",
    tipo: limpo(p.tipo, 200) || TIPOS[0],
  };

  const problemas: string[] = [];
  if (!dados.solicitante) problemas.push("Diga seu nome.");
  if (!dados.local) problemas.push("Diga qual equipamento ou local.");
  if (!dados.descricao) problemas.push("Descreva o que está acontecendo.");
  else if (dados.descricao.length < 10) {

    problemas.push("Descreva com um pouco mais de detalhe, para o técnico já ir sabendo o que levar.");
  }
  if (!emailPlausivel(dados.solicitanteEmail)) problemas.push("O e-mail parece incompleto.");

  return { problemas, limpo: problemas.length === 0 ? dados : null, ehRobo: false };
}

export function sugestoes(valores: (string | null)[], limite = 40): string[] {
  const contagem = new Map<string, { rotulo: string; n: number }>();
  for (const v of valores) {
    const texto = (v ?? "").trim();
    if (!texto) continue;
    const chave = texto.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const atual = contagem.get(chave);
    if (atual) atual.n++;
    else contagem.set(chave, { rotulo: texto, n: 1 });
  }
  return [...contagem.values()]
    .sort((a, b) => b.n - a.n || a.rotulo.localeCompare(b.rotulo, "pt-BR"))
    .slice(0, limite)
    .map((x) => x.rotulo);
}

export function chaveDoEnvio(): string {
  return `plataforma#${crypto.randomUUID()}`;
}
