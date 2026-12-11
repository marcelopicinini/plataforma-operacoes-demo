import type { ResultadoRoteiro } from "./roteiro";
import { fraseDoResumo, type ResumoDasNovas } from "./sugestaoDePosicao";

export interface Pendencia {
  chave: string;

  valor: number;
  rotulo: string;

  caminho: string;

  tom: "vermelho" | "ambar" | "neutro";

  ajuda: string;

  zeroConfiavel: boolean;
}

export interface EntradaPendencias {
  roteiro: ResultadoRoteiro | null;

  novas: ResumoDasNovas | null;
}

export function calcularPendencias({ roteiro, novas }: EntradaPendencias): Pendencia[] {
  const lista: Pendencia[] = [];

  if (roteiro) {
    lista.push({
      chave: "vencido",
      valor: roteiro.prazoVencido,
      rotulo: roteiro.prazoVencido === 1 ? "OP com prazo vencido" : "OPs com prazo vencido",
      caminho: "/pcp/diagnostico?filtro=vencido",
      tom: "vermelho",
      ajuda:
        "A data prometida ao cliente já passou e a OP continua na programação. Não é removida automaticamente. Pode ser lixo esquecido ou emergência real, quem decide é você.",
      zeroConfiavel: true,
    });

    lista.push({
      chave: "atrasada",

      valor: roteiro.vaoAtrasar,
      rotulo: roteiro.vaoAtrasar === 1 ? "OP vai atrasar" : "OPs vão atrasar",
      caminho: "/pcp/diagnostico?filtro=atrasada",
      tom: "vermelho",
      ajuda:
        "Pela fila sequenciada, o fim da última operação cai mais de 1 dia depois da data prometida (até 1 dia é atenção ou possível atraso). Diferente de prazo vencido: aqui ainda dá tempo de mexer na fila.",
      zeroConfiavel: true,
    });

    lista.push({
      chave: "conflito",
      valor: roteiro.comConflito,
      rotulo: roteiro.comConflito === 1 ? "data impossível" : "datas impossíveis",
      caminho: "/pcp/diagnostico?filtro=conflito",
      tom: "ambar",
      ajuda:
        "O ERP programou uma operação para começar antes de a anterior da mesma OP terminar. É erro de dado, não de fábrica.",
      zeroConfiavel: true,
    });
  }

  if (novas) {
    lista.push({
      chave: "novas",
      valor: novas.ops,
      rotulo:
        (novas.ops === 1 ? "OP nova sem posição" : "OPs novas sem posição") +
        (novas.ops > 0 ? ` (sugestão para ${novas.opsComSugestao === novas.ops ? (novas.ops === 1 ? "ela" : "todas") : novas.opsComSugestao})` : ""),
      caminho: "/pcp/visualizar",
      tom: novas.ops > 0 ? "ambar" : "neutro",
      ajuda:
        `${fraseDoResumo(novas)}. São as que entraram pela importação e estão onde a importação as pôs, no fim da fila, sem ninguém ter decidido o lugar delas. ` +
        "A plataforma sugere onde encaixar cada uma: a posição com o menor setup a mais somado ao atraso que ela causa.",
      zeroConfiavel: true,
    });
  }

  const GRAVIDADE = ["vencido", "atrasada", "novas", "conflito"];
  const peso = (p: Pendencia) => {
    const g = GRAVIDADE.indexOf(p.chave);

    return (p.valor > 0 ? 0 : 100) + (g === -1 ? 50 : g);
  };
  return lista.sort((a, b) => peso(a) - peso(b));
}

export function temPendencia(lista: Pendencia[]): boolean {
  return lista.some((p) => p.valor > 0 && p.tom !== "neutro");
}
