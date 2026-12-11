import type { EstadoDoCache } from "@/lib/cache/estado";
import type { FamiliaDoCliente, SondaDoCliente } from "@/lib/dw/cumprimento";
import type { CalendarioLido } from "./servidor";
import type { ResumoDaProducao, LinhaDaOp } from "./producao";
import type { ResumoDoCliente, LinhaDoCumprimento } from "./cumprimentoAoCliente";
import type { ClienteDesconsiderado } from "./desconsiderados";

export interface RespostaSemRetrato {
  ok: false;
  mensagem: string;
  oQueFazer?: string;
  cache: EstadoDoCache;
}

export interface RespostaDaProducao {
  ok: true;

  hoje: string;

  lidoEm: string;
  cache: EstadoDoCache;
  janelaDias: number;

  falhas: string[];
  calendario: {
    fonte: CalendarioLido["fonte"];
    aviso: string | null;
    feriadosDaPlanilha: number;
    feriadosNoCompleto: number;
    planilhaCobreAte: string;
    paradasGeraisContadas: string[];
    paradas: CalendarioLido["paradas"];
  };

  fotos: { quantas: number; desde: string | null; opsComData: number; erro: string | null };
  opcoes: ResumoDaProducao["opcoes"];
  replica: ResumoDaProducao["replica"];
  corrigida: ResumoDaProducao["corrigida"];
  renegociacao: ResumoDaProducao["renegociacao"];
  qualidade: ResumoDaProducao["qualidade"];
  sonda: ResumoDaProducao["sonda"];

  ops?: LinhaDaOp[];
  totalOps?: number;
  limite?: number;
}

export type FamiliaNaResposta =
  | {
      familia: FamiliaDoCliente;
      ok: true;
      lidoEm: string;
      cache: EstadoDoCache;

      hojeDaLeitura: string;

      itens: number;

      desconsiderados: number;
      falhas: string[];
      descartes: { datasImpossiveis: number; notasSemData: number; notasSemItem: number };
      sonda: SondaDoCliente;
    }
  | { familia: FamiliaDoCliente; ok: false; mensagem: string; oQueFazer?: string; cache: EstadoDoCache };

export interface RespostaDoCliente {

  ok: boolean;
  hoje: string;
  familias: FamiliaNaResposta[];
  opcoes: ResumoDoCliente["opcoes"];
  calendario: { fonte: CalendarioLido["fonte"]; aviso: string | null; dias: number; paradasContadas: boolean };
  cadastro: { clientes: number; comReguaDeEntrega: boolean; aviso: string | null };
  elos: { avisos: string[]; opsDaProducao: number; producaoLidaEm: string | null };

  desconsiderados: { clientes: ClienteDesconsiderado[]; itensFora: number; semTabela: boolean; aviso: string | null };
  totais: ResumoDoCliente["totais"];
  meses: ResumoDoCliente["meses"];
  clientes: ResumoDoCliente["clientes"];
  qualidade: ResumoDoCliente["qualidade"];

  itens?: LinhaDoCumprimento[];
  totalItens?: number;
  limite?: number;

  desde?: number;
}
