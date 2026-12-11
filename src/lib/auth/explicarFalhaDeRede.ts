export interface Sondagem {

  online: boolean;

  plataforma: boolean | null;

  supabase: boolean | null;
}

export interface Explicacao {

  titulo: string;

  paraTi: string[];

  tecnico: string;
}

export function ehFalhaDeRede(mensagem: string | null | undefined): boolean {
  const m = String(mensagem ?? "");
  return /failed to fetch|networkerror|load failed|network request failed|fetch failed|err_network|net::/i.test(m);
}

export function hostDe(url: string | undefined): string {
  try {
    return new URL(String(url ?? "")).host;
  } catch {
    return "o servidor de login";
  }
}

export function explicarFalhaDeRede(
  mensagem: string,
  sondagem: Sondagem,
  hostSupabase: string
): Explicacao | null {
  if (!ehFalhaDeRede(mensagem)) return null;
  const tecnico = `erro do navegador: ${mensagem}`;
  const teste = `https://${hostSupabase}/auth/v1/health`;

  if (!sondagem.online) {
    return {
      titulo: "Este computador está sem rede agora.",
      paraTi: [
        "O próprio navegador informa que está desconectado (navigator.onLine = false).",
        "Confira o cabo ou o Wi-Fi deste computador e tente de novo.",
      ],
      tecnico,
    };
  }

  if (sondagem.supabase === false && sondagem.plataforma === true) {
    return {
      titulo:
        `Este computador (ou este usuário do Windows) não consegue chegar ao servidor de login, ` +
        `${hostSupabase}. A plataforma em si responde.`,
      paraTi: [
        `Abra ${teste} neste computador, neste usuário do Windows. O Chrome vai mostrar o erro real ` +
          `(certificado, proxy ou bloqueio), que o JavaScript não recebe.`,
        `Precisa estar liberado, para este computador e este usuário: https://${hostSupabase} e wss://${hostSupabase} ` +
          `(porta 443). É o Supabase, o banco e a autenticação da plataforma.`,
        "Se funciona em outro usuário do Windows na MESMA máquina, o problema é do perfil: proxy configurado por usuário, " +
          "ou certificado raiz da inspeção TLS instalado só para um dos usuários.",
      ],
      tecnico,
    };
  }

  if (sondagem.supabase === false && sondagem.plataforma === false) {
    return {
      titulo: "A rede caiu no meio do caminho: nem a plataforma nem o servidor de login respondem agora.",
      paraTi: [
        "A página tinha carregado e agora nada responde: queda de rede ou de proxy depois de a página abrir.",
        "Recarregue a página em um minuto. Se persistir, é a saída para a internet deste computador.",
      ],
      tecnico,
    };
  }

  if (sondagem.supabase === true) {
    return {
      titulo: "O servidor de login respondeu à sondagem, mas a tentativa de entrar falhou no meio.",
      paraTi: [
        "Foi instabilidade momentânea de rede. Tente entrar de novo.",
        `Se repetir várias vezes seguidas, abra ${teste} e veja se a resposta demora ou oscila.`,
      ],
      tecnico,
    };
  }

  return {
    titulo: `O navegador não conseguiu falar com o servidor de login, ${hostSupabase}.`,
    paraTi: [
      `Abra ${teste} neste computador para ver o erro real do navegador.`,
      `Precisa estar liberado: https://${hostSupabase} e wss://${hostSupabase}, porta 443.`,
    ],
    tecnico,
  };
}
