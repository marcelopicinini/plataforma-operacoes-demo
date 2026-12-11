export const CAMINHO_DO_CODIGO = "/conta/codigo";

export const CAMINHO_DA_SEGURANCA = "/conta/seguranca";

export const EMISSOR_DO_AUTENTICADOR = "Plataforma de Operações";

export type Nivel = "aal1" | "aal2";

export interface FatorMinimo {
  id?: string;
  status?: string;
  factor_type?: string;
  friendly_name?: string;
}

export function nivelDoToken(claims: { aal?: unknown } | null | undefined): Nivel | null {
  if (!claims) return null;
  return claims.aal === "aal2" ? "aal2" : "aal1";
}

export function nivelConhecido(nivel: string | null | undefined): Nivel | null {
  if (nivel === "aal2") return "aal2";
  if (nivel === "aal1") return "aal1";
  return null;
}

export function fatoresVerificados<T extends FatorMinimo>(fatores: readonly T[] | null | undefined): T[] {
  return (fatores ?? []).filter((f) => f?.status === "verified");
}

export function temFatorVerificado(fatores: readonly FatorMinimo[] | null | undefined): boolean {
  return fatoresVerificados(fatores).length > 0;
}

export function proximoNivelPelosFatores(
  nivelAtual: Nivel | null,
  fatores: readonly FatorMinimo[] | null | undefined
): Nivel | null {
  return temFatorVerificado(fatores) ? "aal2" : nivelAtual;
}

export function fatoresDoCookie(usuario: unknown): FatorMinimo[] {
  if (!usuario || typeof usuario !== "object") return [];
  const descritor = Object.getOwnPropertyDescriptor(usuario, "factors");
  const valor: unknown = descritor && "value" in descritor ? descritor.value : undefined;
  return Array.isArray(valor) ? (valor as FatorMinimo[]) : [];
}

export type DecisaoDoAutenticador = "liberar" | "aviso_cadastrar" | "pedir_codigo" | "cadastrar";

export function decidirAutenticador(e: {
  nivelAtual: Nivel | null;
  proximoNivel: Nivel | null;

  ehAdmin: boolean | null;
  exigirParaAdmin: boolean;
}): DecisaoDoAutenticador {
  if (e.nivelAtual === "aal2") return "liberar";

  if (e.proximoNivel === "aal2") return "pedir_codigo";

  if (e.ehAdmin === true) return e.exigirParaAdmin ? "cadastrar" : "aviso_cadastrar";
  return "liberar";
}

export type RumoDoPedido =
  | { tipo: "seguir" }
  | { tipo: "redirecionar"; para: string; guardarDestino: boolean }
  | { tipo: "recusar"; status: 401 | 403; codigo: "autenticador_pendente" | "autenticador_obrigatorio"; mensagem: string };

export const MENSAGEM_CODIGO_PENDENTE =
  "Falta o código do autenticador. Abra a plataforma e digite o código de 6 números do aplicativo.";
export const MENSAGEM_CADASTRO_OBRIGATORIO =
  "Esta conta precisa do autenticador. Cadastre em Segurança da conta antes de continuar.";

export function rumoDoPedido(decisao: DecisaoDoAutenticador, caminho: string): RumoDoPedido {
  const ehApi = caminho === "/api" || caminho.startsWith("/api/");
  if (decisao === "pedir_codigo") {
    if (caminho === CAMINHO_DO_CODIGO) return { tipo: "seguir" };
    if (ehApi) return { tipo: "recusar", status: 401, codigo: "autenticador_pendente", mensagem: MENSAGEM_CODIGO_PENDENTE };
    return { tipo: "redirecionar", para: CAMINHO_DO_CODIGO, guardarDestino: true };
  }
  if (decisao === "cadastrar") {
    if (caminho === CAMINHO_DA_SEGURANCA) return { tipo: "seguir" };
    if (ehApi) return { tipo: "recusar", status: 403, codigo: "autenticador_obrigatorio", mensagem: MENSAGEM_CADASTRO_OBRIGATORIO };
    return { tipo: "redirecionar", para: CAMINHO_DA_SEGURANCA, guardarDestino: false };
  }
  return { tipo: "seguir" };
}

export function interruptorLigado(texto: string | null | undefined): boolean {
  return /^(1|sim|s|true|ligado|on|yes)$/i.test((texto ?? "").trim());
}

export function limparCodigo(texto: string): string {
  return texto.replace(/\D/g, "").slice(0, 6);
}

export function codigoCompleto(codigo: string): boolean {
  return /^\d{6}$/.test(codigo);
}

export function segredoEmBlocos(segredo: string): string {
  return (segredo.replace(/\s/g, "").match(/.{1,4}/g) ?? []).join(" ");
}

export function nomeDisponivel(desejado: string, existentes: readonly (string | null | undefined)[]): string {
  const base = desejado.trim().replace(/\s+/g, " ").slice(0, 40) || "Celular";
  const usados = new Set(existentes.filter((n): n is string => !!n).map((n) => n.trim().toLowerCase()));
  if (!usados.has(base.toLowerCase())) return base;
  for (let i = 2; i < 100; i++) {
    const candidato = `${base} ${i}`;
    if (!usados.has(candidato.toLowerCase())) return candidato;
  }
  return `${base} ${Date.now()}`;
}

export interface ErroDoAuth {
  message?: string;
  code?: string;
  status?: number;
}

export function traduzirErroDoAutenticador(erro: ErroDoAuth | null | undefined): string {
  const codigo = erro?.code ?? "";
  const msg = erro?.message ?? "";
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(msg)) {
    return "Não foi possível falar com o servidor de login. Confira a internet e tente de novo.";
  }
  if (codigo === "mfa_verification_failed" || /invalid totp code/i.test(msg)) {
    return "Código incorreto. Digite o código que está aparecendo agora no aplicativo (ele muda a cada 30 segundos). Se errar sempre, confira se a hora do celular está automática.";
  }
  if (codigo === "mfa_challenge_expired" || /challenge.*expired/i.test(msg)) {
    return "O tempo para digitar o código acabou. Digite o código novo que o aplicativo mostra.";
  }
  if (codigo === "insufficient_aal" || /aal2 required/i.test(msg)) {
    return "Para mexer nos autenticadores, entre primeiro com o código de um aparelho já cadastrado.";
  }
  if (codigo === "mfa_factor_name_conflict") return "Já existe um autenticador com esse nome. Escolha outro nome.";
  if (codigo === "too_many_enrolled_mfa_factors") {
    return "A conta chegou ao limite de autenticadores. Remova um aparelho antes de cadastrar outro.";
  }
  if (codigo === "mfa_factor_not_found") return "Esse autenticador não existe mais. Recarregue a página.";
  if (codigo === "mfa_ip_address_mismatch") {
    return "A internet mudou no meio da conferência (por exemplo, o celular trocou do Wi-Fi para o 4G). Tente de novo.";
  }
  if (codigo === "mfa_totp_enroll_not_enabled" || codigo === "mfa_totp_verify_not_enabled") {
    return "O autenticador está desligado no Supabase. Ligue em Authentication, Multi-Factor (passo a passo em docs/SEGURANCA.md).";
  }
  if (codigo === "mfa_verification_rejected") return "O código foi recusado. Entre de novo com e-mail e senha.";
  if (erro?.status === 429 || codigo === "over_request_rate_limit" || /rate limit|too many requests/i.test(msg)) {
    return "Muitas tentativas seguidas. Espere um minuto e tente de novo.";
  }
  if (
    ["session_not_found", "session_expired", "bad_jwt", "refresh_token_not_found", "refresh_token_already_used"].includes(codigo) ||
    /auth session missing|session.*(expired|not found)/i.test(msg)
  ) {
    return "Sua sessão terminou. Entre de novo com e-mail e senha.";
  }
  return "Não deu certo agora. Tente de novo em instantes.";
}
