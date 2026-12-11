import { NextResponse } from "next/server";
import { acessoPapeis, SEM_CACHE } from "@/lib/mes/acesso";
import { gerador, hojeLocal, msDoDia, semente, MOTIVOS_DE_REFUGO } from "@/lib/fabrica/modelo";
import { simulacaoAtual } from "@/lib/fabrica/servidor";
import {
  cruzar,
  reclamadoSobreFaturado,
  reincidencias,
  resumoDasReclamacoes,
  type LaudoDaReclamacao,
  type NotaDaReclamacao,
  type Reclamacao,
} from "@/lib/qualidade/reclamacoes";
import { UNIDADE_DA_META } from "@/lib/indicadores/metasDoMes";

export const dynamic = "force-dynamic";

const MESES = 12;
const CHANCE = 0.035;
const ETAPAS_ABERTAS = ["Análise de causa", "Plano de ação", "Verificação de eficácia"];
const PROCESSOS = ["Pintura", "Prensa", "Inspeção", "Linha", "Embalagem"];

// Reclamações de cliente simuladas: no lugar da API do sistema de gestão da qualidade,
// nascem das OPs entregues da fábrica fictícia, então a OP, o laudo e a máquina batem.
export async function GET() {
  const a = await acessoPapeis(["admin"], "qualidade.reclamacoes");
  if (!a.ok) return a.resposta;

  const sim = await simulacaoAtual();
  const hoje = hojeLocal();
  const desde = new Date(msDoDia(hoje) - MESES * 31 * 86_400_000).toISOString().slice(0, 10);
  const entregues = sim.ops.filter((o) => o.entradaEstoque && o.entradaEstoque >= desde && o.entradaEstoque <= hoje);

  const reclamacoes: Reclamacao[] = [];
  const laudoPorOp = new Map<string, LaudoDaReclamacao>();
  const notaPorNfItem = new Map<string, NotaDaReclamacao>();
  const maquinasPorOp = new Map<string, string[]>();
  let n = 0;
  for (const o of entregues) {
    const g = gerador(semente(`rnc|${o.op}`));
    if (g.r() >= CHANCE) continue;
    n++;
    const entrega = o.entradaEstoque!;
    const ocorrencia = new Date(msDoDia(entrega) + g.inteiro(5, 25) * 86_400_000).toISOString().slice(0, 10);
    if (ocorrencia > hoje) continue;
    const idade = (msDoDia(hoje) - msDoDia(ocorrencia)) / 86_400_000;
    const aberta = idade < 45 && g.r() < 0.7;
    const procede = aberta && idade < 10 ? "analise" : g.r() < 0.6 ? "sim" : "nao";
    const problema = g.um(MOTIVOS_DE_REFUGO);
    const nf = String(100000 + o.op);
    const qtd = Math.round(o.aprov * g.entre(0.03, 0.25));
    const id = `RNC-${ocorrencia.slice(0, 4)}-${String(n).padStart(3, "0")}`;
    reclamacoes.push({
      id,
      titulo: `${problema.toLowerCase()} na OP ${o.op}`,
      cliente: o.cliente,
      item: o.item.codigo,
      descricaoItem: o.item.descricao,
      op: String(o.op),
      nf,
      ocorrencia,
      abertaEm: ocorrencia,
      encerradaEm: aberta ? null : new Date(msDoDia(ocorrencia) + g.inteiro(7, 30) * 86_400_000).toISOString().slice(0, 10),
      aberta,
      etapa: aberta ? g.um(ETAPAS_ABERTAS) : "Encerrada",
      procede,
      devolucao: procede === "sim" && g.r() < 0.3,
      problema,
      processo: g.um(PROCESSOS),
      unidade: UNIDADE_DA_META,
      origem: "Cliente",
      iniciador: "Atendimento",
      qtdProblema: qtd,
      qtdPedido: o.qtdOrdem,
      despesa: procede === "sim" ? Math.round(qtd * g.entre(8, 20)) : 0,
      resumo: `Cliente relatou ${problema.toLowerCase()} em parte do lote.`,
      descricao: `Material da OP ${o.op} (${o.item.descricao}) com ${problema.toLowerCase()} identificado no recebimento do cliente.`,
      possuiAmostra: g.r() < 0.6,
    });
    laudoPorOp.set(String(o.op), {
      numero: `Q${o.op}`,
      resultado: g.r() < 0.8 ? "Aprovado" : "Reprovado",
      data: entrega,
      id: `Q${o.op}`,
      hidrolise: [],
    });
    notaPorNfItem.set(`${nf}|${o.item.codigo}`, { cliente: o.cliente, emissao: entrega, qtd: o.aprov, valor: null });
    maquinasPorOp.set(String(o.op), [o.linha.nome, ...o.rota.map((r) => r.centro)]);
  }

  const faturadoPorCliente = new Map<string, number>();
  const opsPorMesMap = new Map<string, number>();
  for (const o of entregues) {
    faturadoPorCliente.set(o.cliente, (faturadoPorCliente.get(o.cliente) ?? 0) + o.aprov);
    const mes = o.entradaEstoque!.slice(0, 7);
    opsPorMesMap.set(mes, (opsPorMesMap.get(mes) ?? 0) + 1);
  }
  const opsPorMes = [...opsPorMesMap].map(([mes, ops]) => ({ mes, ops })).sort((x, y) => x.mes.localeCompare(y.mes));
  const cruzamentos = cruzar(reclamacoes, laudoPorOp, notaPorNfItem, maquinasPorOp);

  return NextResponse.json(
    {
      ok: true,
      hoje,
      lidoEm: new Date().toISOString(),
      reclamacoes,
      resumo: resumoDasReclamacoes(reclamacoes, hoje),
      reincidencias: reincidencias(reclamacoes),
      cruzamentos,
      reclamadoSobreFaturado: reclamadoSobreFaturado(reclamacoes, cruzamentos, faturadoPorCliente),
      faturadoDesde: desde,
      erp: { ok: true, avisos: [] },
      avisoDosLaudos: null,
      opsPorMes,
    },
    { headers: SEM_CACHE }
  );
}
