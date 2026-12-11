import { CATALOGO, RECURSOS, type ModuloCatalogo } from "@/lib/perfil/catalogo";

export interface AbaDoApp {
  chave: string;
  rotulo: string;
  caminho: string;
  recurso: string;
  icone: IconeDoApp;
}

export type IconeDoApp = "inicio" | "semana" | "busca" | "grafico" | "lista" | "calendario" | "caixa" | "alerta" | "menu" | "modulo";

const TITULO_CURTO: Record<string, string> = {
  "/manutencao/tecnico": "Atividades",
  "/manutencao/solicitacoes": "Minhas solicitações",
  "/manutencao/pendencias": "Minhas pendências",
  "/manutencao/plano": "Plano de preventivas",
  "/manutencao/painel": "Gráficos e controles",
  "/manutencao/confiabilidade": "Confiabilidade",
  "/manutencao/parada": "Parada programada",
};

const ABAS_DO_MODULO: Record<string, Omit<AbaDoApp, "chave">[]> = {
  manutencao: [
    { rotulo: "Início", caminho: "/manutencao", recurso: "manutencao", icone: "inicio" },
    { rotulo: "Atividades", caminho: "/manutencao/tecnico", recurso: "manutencao.tecnico", icone: "lista" },
    { rotulo: "Pendências", caminho: "/manutencao/pendencias", recurso: "manutencao.solicitacoes", icone: "alerta" },
    { rotulo: "Plano", caminho: "/manutencao/plano", recurso: "manutencao.plano", icone: "calendario" },
  ],
  eficiencia: [
    { rotulo: "Visão geral", caminho: "/eficiencia", recurso: "eficiencia.geral", icone: "inicio" },
    { rotulo: "Gestão à vista", caminho: "/eficiencia/gestao-a-vista", recurso: "eficiencia.gestao", icone: "grafico" },
    { rotulo: "OEE", caminho: "/eficiencia/oee", recurso: "eficiencia.oee", icone: "grafico" },
    { rotulo: "Paradas", caminho: "/eficiencia/paradas", recurso: "eficiencia.paradas", icone: "alerta" },
  ],
  projetos: [
    { rotulo: "Início", caminho: "/desenvolvimento", recurso: "projetos", icone: "inicio" },
    { rotulo: "Fila", caminho: "/desenvolvimento/programacao-eng", recurso: "projetos.programacao_eng", icone: "lista" },
    { rotulo: "Com o cliente", caminho: "/desenvolvimento/aguardando-retorno", recurso: "projetos.fila", icone: "caixa" },
    { rotulo: "Indicadores", caminho: "/desenvolvimento/indicadores", recurso: "projetos.indicadores", icone: "grafico" },
  ],
  qualidade: [
    { rotulo: "Início", caminho: "/qualidade", recurso: "qualidade", icone: "inicio" },
    { rotulo: "Laudos", caminho: "/qualidade/consulta", recurso: "qualidade.consulta", icone: "busca" },
    { rotulo: "Gráficos", caminho: "/qualidade/graficos", recurso: "qualidade.graficos", icone: "grafico" },
    { rotulo: "Reclamações", caminho: "/qualidade/reclamacoes", recurso: "qualidade.reclamacoes", icone: "alerta" },
  ],
  pcp: [
    { rotulo: "Início", caminho: "/pcp", recurso: "pcp", icone: "inicio" },
    { rotulo: "Programação", caminho: "/pcp/visualizar", recurso: "pcp.visualizar", icone: "calendario" },
    { rotulo: "OP", caminho: "/pcp/op", recurso: "pcp.consultaOp", icone: "busca" },
    { rotulo: "Carteira", caminho: "/pcp/carteira", recurso: "pcp.carteira", icone: "caixa" },
  ],
};

export function moduloDoCaminho(caminho: string): ModuloCatalogo | null {
  let melhor: ModuloCatalogo | null = null;
  for (const m of CATALOGO) {
    if (caminho === m.caminho || caminho.startsWith(m.caminho + "/")) {
      if (!melhor || m.caminho.length > melhor.caminho.length) melhor = m;
    }
  }
  return melhor;
}

export function tituloDoCaminho(caminho: string): string {
  if (TITULO_CURTO[caminho]) return TITULO_CURTO[caminho];
  const exato = RECURSOS.find((r) => r.caminho === caminho);
  if (exato) return exato.nome;
  const modulo = moduloDoCaminho(caminho);
  if (modulo) {

    const pai = RECURSOS.filter((r) => caminho.startsWith(r.caminho + "/")).sort((a, b) => b.caminho.length - a.caminho.length)[0];
    return pai ? (TITULO_CURTO[pai.caminho] ?? pai.nome) : modulo.nome;
  }
  return "Operações Industriais";
}

export function ehRaiz(caminho: string): boolean {
  if (caminho === "/" || caminho === "/pessoal") return true;
  return CATALOGO.some((m) => m.caminho === caminho);
}

export function paiDoCaminho(caminho: string): string {
  const modulo = moduloDoCaminho(caminho);
  if (modulo && modulo.caminho !== caminho) return modulo.caminho;

  return "/";
}

export function abasDoCaminho(caminho: string): AbaDoApp[] {
  const modulo = moduloDoCaminho(caminho);
  const proprias = modulo ? ABAS_DO_MODULO[modulo.id] : undefined;
  if (proprias) return proprias.map((a) => ({ ...a, chave: a.caminho }));

  return [
    { chave: "/", rotulo: "Início", caminho: "/", recurso: "", icone: "inicio" },
    ...CATALOGO.filter((m) => m.disponivel).map((m): AbaDoApp => ({ chave: m.caminho, rotulo: m.caminho === "/tv" ? "Planta" : m.caminho === "/qualidade" ? "Qualidade" : m.nome.split(" ")[0], caminho: m.caminho, recurso: m.id, icone: "modulo" })),
  ];
}

export function abaAtiva(aba: AbaDoApp, caminho: string): boolean {
  if (ehRaiz(aba.caminho)) return caminho === aba.caminho;
  return caminho === aba.caminho || caminho.startsWith(aba.caminho + "/");
}
