// Respostas do ERP simulado: cada consulta (pelo nome da função que a montava no sistema
// original) é respondida a partir da mesma fábrica fictícia que alimenta o MES simulado.
import { simulacaoAtual } from "@/lib/fabrica/servidor";
import { hojeLocal, isoDe, msDoDia, proximoDiaUtil, ITENS, LINHAS, gerador, semente, type OpSimulada, type Simulacao } from "@/lib/fabrica/modelo";

type Linha = Record<string, unknown>;
type P = Record<string, unknown>;

const DIA = 86_400_000;
const str = (v: unknown) => (typeof v === "string" ? v : "");
const desde = (p: P) => str(p.desdeISO) || str(p.deISO) || "1900-01-01";

const NOMES_DOS_CENTROS: Record<string, string> = {
  "LA-01": "LINHA ALFA", "LB-01": "LINHA BETA",
  "PT-01": "TRATAMENTO TERMICO 1", "PT-02": "TRATAMENTO TERMICO 2", "PT-03": "ZINCAGEM",
  "PR-01": "PRENSA 1", "PR-02": "PRENSA 2", "PR-03": "PRENSA 3",
  "IN-01": "INSPECAO 1", "IN-02": "INSPECAO 2", "IN-03": "INSPECAO 3", "IN-04": "INSPECAO 4", "IN-05": "INSPECAO 5",
  "CL-01": "CENTRO DE USINAGEM", "MU-01": "MULTIUSO", "CO-01": "GUILHOTINA", "PM-01": "PREPARACAO DE BLANKS",
};

function saida(op: OpSimulada): string | null {
  if (!op.entradaEstoque) return null;
  const g = gerador(semente(`saida|${op.op}`));
  return proximoDiaUtil(op.entradaEstoque, g.inteiro(1, 6));
}

function pedidoDe(op: OpSimulada) {
  const g = gerador(semente(`pedido|${op.op}`));
  const implantado = isoDe(msDoDia(op.liberada) - g.inteiro(1, 4) * DIA);
  return { pedido: `PV${String(op.op).slice(-5)}`, implantado, entrega: op.prazo, usuario: g.um(["analista.a", "analista.b", "analista.c", "analista.d"]) };
}

const producaoDaOp = (op: OpSimulada) => ({
  dia: op.entradaEstoque!, op: op.op, descr: op.item.descricao, familia: op.item.familia.nome,
  aprov: op.aprov, refug: op.refug, qtdOrdem: op.qtdOrdem, lote: op.qtdOrdem, cq: 0, estorno: 0, fora: op.fora,
});

function abertas(sim: Simulacao, hoje: string) {
  return sim.ops.filter((o) => o.liberada <= hoje && !o.entradaEstoque);
}

function estoque(sim: Simulacao, hoje: string) {
  const porItem = new Map<string, { saldo: number; lotes: number; maisVelho: string; maisNovo: string; ultimaSaida: string | null }>();
  for (const o of sim.ops) {
    if (!o.entradaEstoque) continue;
    const s = saida(o);
    const it = porItem.get(o.item.codigo) ?? { saldo: 0, lotes: 0, maisVelho: o.entradaEstoque, maisNovo: o.entradaEstoque, ultimaSaida: null };
    if (s && s <= hoje) { it.ultimaSaida = !it.ultimaSaida || s > it.ultimaSaida ? s : it.ultimaSaida; }
    else { it.saldo += o.aprov; it.lotes += 1; if (o.entradaEstoque < it.maisVelho || it.lotes === 1) it.maisVelho = o.entradaEstoque; if (o.entradaEstoque > it.maisNovo) it.maisNovo = o.entradaEstoque; }
    porItem.set(o.item.codigo, it);
  }
  return porItem;
}

function opPeloNumero(ops: OpSimulada[], v: unknown): OpSimulada | undefined {
  const alvo = String(v ?? "").replace(/\D/g, "");
  return ops.find((o) => String(o.op) === alvo);
}

function rodandoEm(o: OpSimulada, sim: Simulacao): string | null {
  const ultimo = [...sim.eventos].reverse().find((e) => e.recurso === o.linha.recurso);
  return ultimo && ultimo.ordem === String(o.op) && ultimo.estado === "PRODUCAO" ? o.linha.centro : null;
}

function cabecalhoDaOp(o: OpSimulada, hoje: string) {
  const estado = o.entradaEstoque && o.entradaEstoque <= hoje ? "Terminada" : o.inicioLinha ? "Iniciada" : "Liberada";
  const feita = o.entradaEstoque && o.entradaEstoque <= hoje ? o.aprov : Math.round(o.produzidoLinha);
  return { op: String(o.op), item: o.item.codigo, descricao: o.item.descricao, estado, qtde: o.qtdOrdem, saldo: Math.max(0, o.qtdOrdem - feita), inicio: o.liberada, cliente: o.cliente };
}

function roteiroDaOp(o: OpSimulada, hoje: string) {
  const feito = (prefixo: string) => o.rota.find((r) => r.centro.startsWith(prefixo) && r.dia <= hoje);
  const passos = [
    { operacao: 10, grupo: o.linha.centro, maquina: o.linha.centro, nome: o.linha.nome, fim: o.fimLinha && o.fimLinha <= Date.now() ? isoDe(o.fimLinha) : null, tempoMaquina: o.item.familia.padrao },
    { operacao: 20, grupo: "PT", maquina: feito("PT")?.centro ?? "PT", nome: "PINTURA", fim: feito("PT")?.dia ?? null, tempoMaquina: 30 },
    ...(o.item.familia.geometria ? [{ operacao: 30, grupo: "PR", maquina: feito("PR")?.centro ?? "PR", nome: "PRENSA", fim: feito("PR")?.dia ?? null, tempoMaquina: 25 }] : []),
    { operacao: 40, grupo: "IN", maquina: feito("IN")?.centro ?? "IN", nome: "INSPECAO", fim: feito("IN")?.dia ?? (o.entradaEstoque && o.entradaEstoque <= hoje ? o.entradaEstoque : null), tempoMaquina: 40 },
  ];
  return passos;
}

const dias = (de: string, ate: string) => Math.max(0, Math.round((msDoDia(ate) - msDoDia(de)) / DIA));

export async function responder(nome: string, p: P): Promise<Linha[]> {
  const sim = await simulacaoAtual();
  const hoje = hojeLocal();
  const ops = sim.ops;
  const entradas = () => ops.filter((o) => o.entradaEstoque && o.entradaEstoque >= desde(p) && (!p.ateExclusivoISO || o.entradaEstoque < str(p.ateExclusivoISO)));

  switch (nome) {
    case "sqlProducaoPorOpDia":
      if (p.diaISO) return ops.filter((o) => o.entradaEstoque === p.diaISO).map(producaoDaOp);
      return entradas().map(producaoDaOp);
    case "sqlOpsDoPeriodo":
      return entradas().map(producaoDaOp);
    case "sqlMotivosPorOp":
      return entradas().flatMap((o) => o.motivos.map((m) => ({ op: o.op, motivo: m.motivo, pecas: m.pecas })));
    case "sqlRevisadasNoDia":
      return ops.filter((o) => o.entradaEstoque === p.diaISO).map((o) => ({ op: o.op, descr: o.item.descricao, aprov: o.aprov, refug: o.refug }));
    case "sqlMotivosDaRevisaoNoDia":
      return ops.filter((o) => o.entradaEstoque === p.diaISO).flatMap((o) => o.motivos.map((m) => ({ op: o.op, motivo: m.motivo, perda: m.pecas })));
    case "sqlMotivosDeRefugo": {
      const mapa = new Map<string, { refugado: number; apontamentos: number }>();
      for (const o of entradas()) for (const m of o.motivos) { const a = mapa.get(m.motivo) ?? { refugado: 0, apontamentos: 0 }; a.refugado += m.pecas; a.apontamentos++; mapa.set(m.motivo, a); }
      return [...mapa].map(([motivo, a]) => ({ motivo, refugado: a.refugado, retrabalho: 0, apontamentos: a.apontamentos, sem_anotacao: 0 }));
    }
    case "sqlOperacoesPorMaquina": {
      const de = str(p.deISO), ate = str(p.ateISO).slice(0, 10) || "9999-12-31";
      return ops.flatMap((o) => o.rota.filter((r) => r.dia >= de && r.dia <= ate).map((r) => ({ dia: r.dia, centro: r.centro, op: o.op, aprovado: r.aprovado, refugado: r.refugado, descr: o.item.descricao, familia: o.item.familia.nome })));
    }
    case "sqlCentrosPorDia": {
      const mapa = new Map<string, { dia: string; centro: string; aprovado: number; refugado: number; ops: number }>();
      for (const o of ops) for (const r of o.rota) {
        if (r.dia < desde(p)) continue;
        const k = `${r.dia}|${r.centro}`;
        const a = mapa.get(k) ?? { dia: r.dia, centro: r.centro, aprovado: 0, refugado: 0, ops: 0 };
        a.aprovado += r.aprovado; a.refugado += r.refugado; a.ops++;
        mapa.set(k, a);
      }
      return [...mapa.values()];
    }
    case "sqlNomesDasMaquinas":
      return Object.entries(NOMES_DOS_CENTROS).map(([centro, nome]) => ({ centro, nome }));
    case "sqlPadraoDasOps": {
      const quais = new Set((Array.isArray(p.ops) ? p.ops : []).map(String));
      return ops.filter((o) => quais.has(String(o.op))).map((o) => ({
        op: String(o.op), itemCodigo: o.item.codigo, itemNome: o.item.descricao, previsto: o.pecasLinha,
        padOperac: Math.round((o.pecasLinha / o.item.familia.padrao) * 60), padSetup: 15 * 60,
      }));
    }
    case "sqlFamiliasDasOps":
    case "sqlFamiliasDoErp": {
      const quais = new Set((Array.isArray(p.lote) ? p.lote : []).map(String));
      return ops.filter((o) => quais.size === 0 || quais.has(String(o.op))).map((o) => ({ op: String(o.op), familia: o.item.familia.nome }));
    }
    case "sqlSaiuPorDia": {
      const mapa = new Map<string, number>();
      for (const o of ops) { const s = saida(o); if (s && s >= desde(p) && s <= hoje) mapa.set(s, (mapa.get(s) ?? 0) + o.aprov); }
      return [...mapa].map(([dia, pecas]) => ({ dia, pecas }));
    }
    case "sqlEntrouPorDia": {
      const mapa = new Map<string, { pecas: number; itens: Set<string> }>();
      for (const o of ops) { if (!o.entradaEstoque || o.entradaEstoque < desde(p)) continue; const a = mapa.get(o.entradaEstoque) ?? { pecas: 0, itens: new Set() }; a.pecas += o.aprov; a.itens.add(o.item.codigo); mapa.set(o.entradaEstoque, a); }
      return [...mapa].map(([dia, a]) => ({ dia, pecas: a.pecas, itens: a.itens.size }));
    }
    case "sqlEntrouDetalhe":
      return ops.map((o) => ({ o, p: pedidoDe(o) })).filter(({ p: pd }) => pd.implantado >= desde(p) && pd.implantado <= hoje)
        .map(({ o, p: pd }) => ({ dia: pd.implantado, pedido: pd.pedido, cliente: o.cliente, item: o.item.codigo, descricao: o.item.descricao, pecas: o.qtdOrdem }));
    case "sqlOpsAbertas":
      return abertas(sim, hoje).map((o) => ({ op: o.op, item: o.item.codigo, inicio: o.liberada, saldo: Math.max(0, o.qtdOrdem - Math.round(o.produzidoLinha)), qtdOrdem: o.qtdOrdem, produzida: Math.round(o.produzidoLinha), cliente: o.cliente, prazo: o.prazo, descricao: o.item.descricao }));
    case "sqlOpsNovas": {
      const limite = isoDe(msDoDia(hoje) - Number(p.dias ?? 7) * DIA);
      return ops.filter((o) => o.liberada >= limite && o.liberada <= hoje).map((o) => ({ op: o.op, inicio: o.liberada, item: o.item.codigo, descricao: o.item.descricao, qtd: o.qtdOrdem, estado: o.entradaEstoque ? "Terminada" : o.inicioLinha ? "Iniciada" : "Liberada" }));
    }
    case "sqlEntregasProximas":
    case "sqlPedidosNaJanela":
    case "sqlPedidosAbertos": {
      const ate = isoDe(msDoDia(hoje) + Number(p.diasAdiante ?? 14) * DIA);
      const de = isoDe(msDoDia(hoje) - Number(p.diasAtras ?? 0) * DIA);
      return ops.filter((o) => o.liberada <= hoje && o.prazo >= de && o.prazo <= ate && !(saida(o) && saida(o)! <= hoje)).map((o) => {
        const pd = pedidoDe(o);
        const atendida = saida(o) && saida(o)! <= hoje ? o.aprov : 0;
        const preco = 30 + (o.op % 7) * 2.5;
        return { entrega: o.prazo, cliente: o.cliente, item: o.item.codigo, referencia: o.item.codigo, descricao: o.item.descricao, qtde: o.qtdOrdem - atendida, pedida: o.qtdOrdem, atendida, saldo: o.qtdOrdem - atendida, alocada: 0, situacao: atendida > 0 ? "PARCIAL" : "ABERTO", sequencia: 1, entrada: pd.implantado, precoUnitario: preco, valorTotal: Math.round(preco * o.qtdOrdem), usuario: pd.usuario, ordemCompra: `OC-${String(o.op).slice(-4)}`, unidade: "M", representante: null, canalVenda: null, ultimaNota: null, ultimaNotaEm: null, parcelas: 1, pedido: pd.pedido, pedidos: 1 };
      });
    }
    case "sqlLiberacoes":
      return ops.filter((o) => o.liberada >= desde(p) && o.liberada <= hoje).map((o) => ({ dia: o.liberada, usuario: pedidoDe(o).usuario, cliente: o.cliente, item: o.item.codigo, descricao: o.item.descricao, qtde: o.qtdOrdem, entrega: o.prazo }));
    case "sqlSaldoPro":
    case "sqlEstoqueVendavel": {
      const est = estoque(sim, hoje);
      return [...est].filter(([, e]) => e.saldo > 0).map(([item, e]) => ({ item, deposito: "PRO", saldo: e.saldo, fab: e.saldo, dst: 0, pro: 0 }));
    }
    case "sqlItens": {
      const est = estoque(sim, hoje);
      return ITENS.map((it) => {
        const e = est.get(it.codigo);
        return {
          item: it.codigo, descricao: it.descricao, familia: it.familia.nome, obsoleto: 0, unidade: "pç", diasDeCadastro: 600,
          saldo: e?.saldo ?? 0, lotes: e?.lotes ?? 0, diasMaisVelho: e && e.saldo > 0 ? dias(e.maisVelho, hoje) : null, diasMaisNovo: e && e.saldo > 0 ? dias(e.maisNovo, hoje) : null,
          aVencer: 0, jaEmProvisao: 0, ultimoConsumo: null, ultimoFaturamento: e?.ultimaSaida ?? null, saidaRecente: 0, saidaAnterior: 0,
        };
      });
    }
    case "sqlPorDeposito": {
      const total = [...estoque(sim, hoje).values()].reduce((s, e) => s + e.saldo, 0);
      return [{ deposito: "PRO", saldo: total, lotes: [...estoque(sim, hoje).values()].reduce((s, e) => s + e.lotes, 0), jaEmProvisao: 0 }];
    }
    case "sqlOpNoErp": {
      const o = opPeloNumero(ops, p.op);
      return o ? [cabecalhoDaOp(o, hoje)] : [];
    }
    case "sqlOperacoesDaOp": {
      const o = opPeloNumero(ops, p.op);
      return o ? roteiroDaOp(o, hoje).map((r) => ({ operacao: r.operacao, maquina: r.maquina, fim: r.fim })) : [];
    }
    case "sqlOrdensAbertas":
    case "sqlOpUnica":
    case "sqlOpsAbertasAntesDaJanela":
      return abertas(sim, hoje).map((o) => ({ ...cabecalhoDaOp(o, hoje), referencia: o.item.cor, prazo: o.prazo, rodandoEm: rodandoEm(o, sim), qtdOrdem: o.qtdOrdem, produzida: Math.round(o.produzidoLinha), pedido: pedidoDe(o).pedido }));
    case "sqlRoteiroDosItens": {
      const vistos = new Set<string>();
      const linhas: Linha[] = [];
      for (const o of abertas(sim, hoje)) {
        if (vistos.has(o.item.codigo)) continue;
        vistos.add(o.item.codigo);
        for (const r of roteiroDaOp(o, hoje)) linhas.push({ item: o.item.codigo, roteiro: "1", grupo: r.grupo, maquina: r.maquina, operacao: r.operacao, nome: r.nome, tempoMaquina: r.tempoMaquina, tempoPreparo: 30 });
      }
      return linhas;
    }
    case "sqlProduzidosPorOp":
      return ops.filter((o) => o.entradaEstoque && o.entradaEstoque >= desde(p) && o.entradaEstoque <= hoje).map((o) => ({ op: o.op, descr: o.item.descricao, qtdOrdem: o.qtdOrdem, familia: o.item.familia.nome, aprov: o.aprov, primeiroDia: o.rota[0]?.dia ?? o.entradaEstoque, ultimoDia: o.entradaEstoque, dias: 1 + dias(o.rota[0]?.dia ?? o.entradaEstoque!, o.entradaEstoque!) }));
    case "sqlOpsDoElo":
    case "sqlOpsDaProducao":
      return ops.filter((o) => o.liberada >= desde(p) && o.liberada <= hoje).map((o) => ({
        op: o.op, item: o.item.codigo, descricao: o.item.descricao, estado: o.entradaEstoque ? "Terminada" : o.inicioLinha ? "Iniciada" : "Liberada",
        inicio: o.liberada, termino: o.entradaEstoque, qtdOrdem: o.qtdOrdem, qtd_ordem: o.qtdOrdem, produzida: o.entradaEstoque ? o.aprov : Math.round(o.produzidoLinha),
        primeiraEntrada: o.entradaEstoque, primeiraEntradaAprovada: o.entradaEstoque, ultimaEntrada: o.entradaEstoque, ultimaEntradaAprovada: o.entradaEstoque,
        aprovadaEstoque: o.entradaEstoque ? o.aprov : 0, cqEstoque: 0, estornoEstoque: 0,
        fimOperacao: o.rota.length ? o.rota[o.rota.length - 1].dia : null, fimRevisao: o.entradaEstoque, refugoOperacao: o.refug,
        pronto_em: o.entradaEstoque, pronto_ate: o.entradaEstoque, pronto_pecas: o.entradaEstoque ? o.aprov : 0,
      }));
    case "sqlTiDasOps":
      return ops.filter((o) => o.liberada >= desde(p) && o.liberada <= hoje).map((o) => ({
        op: o.op, emissao: o.liberada, prazo: o.prazo, prazoOrigem: o.prazo, inicioTi: o.liberada, qtdOrdemTi: o.qtdOrdem,
        produzidaTi: o.entradaEstoque ? o.aprov : 0, refugadaTi: o.entradaEstoque ? o.refug : 0, perdaTi: 0, planejador: "analista.a", ultimoMovimento: o.entradaEstoque ?? o.liberada, alteradaEm: o.liberada,
      }));
    case "sqlSaldoDasOps":
      return abertas(sim, hoje).map((o) => { const prod = Math.min(o.qtdOrdem, Math.round(o.produzidoLinha)); return { op: o.op, item: o.item.codigo, descricao: o.item.descricao, estado: prod > 0 ? "Iniciada" : "Liberada", qtdOrdem: o.qtdOrdem, produzida: prod, saldo: Math.max(0, o.qtdOrdem - prod), ultimaOp: null, revisado: 0 }; });
    case "sqlOpsAbertasPorItem":
      return abertas(sim, hoje).map((o) => ({ op: String(o.op), item: o.item.codigo, termino: o.prazo, saldo: Math.max(0, o.qtdOrdem - Math.round(o.produzidoLinha)), qtde: o.qtdOrdem }));
    case "sqlLotesVendaveis": {
      const linhas: Linha[] = [];
      for (const o of ops) {
        if (!o.entradaEstoque || o.entradaEstoque > hoje) continue;
        const s = saida(o);
        if (s && s <= hoje) continue;
        linhas.push({ item: o.item.codigo, dep: "PRO", local: "EXP", lote: `L${o.op}`, qtd: o.aprov, fabricacao: o.entradaEstoque, descricao: o.item.descricao });
      }
      return linhas;
    }
    case "sqlLotesPertoDaProvisao":
    case "sqlDepositosEspeciais":
    case "sqlOpsSemRoteiro":
    case "sqlOpsSemRoteiroLista":
    case "sqlDaSentinela":
      return [];
    default:
      return [];
  }
}

export const LINHAS_DO_MES = LINHAS.map((l) => l.recurso);
