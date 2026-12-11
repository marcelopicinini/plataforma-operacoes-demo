import { diasCorridosEntre, diasUteisEntre, somarDiasUteis, type Feriados } from "@/lib/datas/diasUteis";
import { REGUA_DE_ENTREGA_PADRAO, REGRA_PADRAO, maximoAceito, minimoAceito, type RegraDoCliente, type ReguaDeEntrega } from "@/lib/comercial/tolerancia";
import { ehNotaDeVenda } from "@/lib/dw/notaDeVenda";

export interface NotaParaJulgar {
  emissao: string;
  qtd: number | null;

  natureza?: string | null;
}

export interface ItemParaJulgar {
  cliente: string;
  pedido: string;
  sequencia: string;
  item: string;
  familia: "700" | "711";
  implantacao: string | null;

  entrega: string | null;

  entradaOrigem: string | null;
  cancelada: string | null;
  situacao: string;
  pedida: number;
  atendida: number;
  saldo: number;

  qtdOriginal?: number | null;
  notas: readonly NotaParaJulgar[];
}

export interface OpcoesDoCliente {

  data: "atual" | "original" | "prazo_cliente";

  nota: "primeira" | "ultima";

  checarMaximo: boolean;
}

export const OPCOES_DO_CLIENTE: OpcoesDoCliente = { data: "atual", nota: "ultima", checarMaximo: true };

export const NOME_DO_NO_PRAZO = "No prazo (data comprometida do item)";

export function regraDoNoPrazo(opcoes: Pick<OpcoesDoCliente, "data" | "nota"> = OPCOES_DO_CLIENTE): string {
  const data =
    opcoes.data === "original"
      ? "a Data Entrada Origem"
      : opcoes.data === "prazo_cliente"
        ? "a implantação mais o prazo do cliente"
        : "a data de entrega do item (renegociação incluída)";
  const nota =
    opcoes.nota === "primeira"
      ? "A primeira nota de venda"
      : `A nota de venda que completou o item (o faturado chegou ao mínimo aceito: o pedido menos ${REGUA_DE_ENTREGA_PADRAO.aceitaAbaixoPct}%, ou a tolerância do cliente)`;
  return `${nota} saiu até ${data}, mais a folga do cliente em dias úteis (padrão: nenhuma).`;
}

export type EstadoNoCliente = "cancelado" | "remessa" | "sem_data" | "sem_nota" | "a_vencer" | "julgado";

export interface VereditoDoCliente {
  estado: EstadoNoCliente;

  dataComprometida: string | null;
  fonteDaData: "original" | "atual" | "prazo_cliente" | "nenhuma";

  limite: string | null;

  mes: string | null;
  primeiraNota: string | null;
  ultimaNota: string | null;

  notaQueCompletou: string | null;

  notaDoPrazo: string | null;

  notasForaDaConta: number;
  faturadoAteLimite: number;
  faturadoTotal: number;

  base: number | null;
  fonteDaQuantidade: "original" | "pedida_erp" | "nenhuma";

  pedidaAjustada: boolean;
  minimo: number | null;
  maximo: number | null;

  concluido: boolean;
  noPrazo: boolean | null;
  completo: boolean | null;
  otif: boolean | null;

  nota5050: number | null;

  primeiraNotaAteAData: boolean | null;

  emAbertoVencido: boolean;

  atrasoUteis: number | null;
  atrasoCorridos: number | null;

  dataEmpurradaDias: number | null;

  julgadoPelaNotaEmVezDaEntrega: boolean;

  prazoDaImplantacao: boolean;
  frase: string;
}

const soma = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const dias = (n: number) => `${n} ${Math.abs(n) === 1 ? "dia" : "dias"}`;
const uteis = (n: number) => `${n} ${Math.abs(n) === 1 ? "dia útil" : "dias úteis"}`;

function somarDiasCorridos(iso: string, n: number): string {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(a!, m! - 1, d! + n)).toISOString().slice(0, 10);
}

export function julgarItemDoCliente(
  it: ItemParaJulgar,
  hojeISO: string,
  feriados: Feriados,
  regua: ReguaDeEntrega = REGUA_DE_ENTREGA_PADRAO,
  regraAcima: RegraDoCliente = REGRA_PADRAO,
  opcoes: OpcoesDoCliente = OPCOES_DO_CLIENTE
): VereditoDoCliente {

  const comData = it.notas.filter((n) => /^\d{4}-\d{2}-\d{2}$/.test(n.emissao));
  const notas = comData.filter((n) => ehNotaDeVenda(n.natureza)).sort((a, b) => a.emissao.localeCompare(b.emissao));
  const notasForaDaConta = comData.length - notas.length;
  const primeiraNota = notas[0]?.emissao ?? null;
  const ultimaNota = notas.length ? notas[notas.length - 1].emissao : null;
  const faturadoTotal = soma(notas.map((n) => n.qtd ?? 0));
  const querOriginal = opcoes.data === "original" && !!it.entradaOrigem;
  const prazoDoCliente = opcoes.data === "prazo_cliente" && regua.prazoDiasCorridos && it.implantacao ? somarDiasCorridos(it.implantacao, regua.prazoDiasCorridos) : null;

  const dataBruta = prazoDoCliente ?? (querOriginal ? it.entradaOrigem : it.entrega);
  const implantadoEm = it.implantacao?.slice(0, 10) ?? null;
  const prazoDaImplantacao = !!dataBruta && !!implantadoEm && dataBruta.slice(0, 10) < implantadoEm;
  const dataComprometida = prazoDaImplantacao ? implantadoEm : dataBruta;
  const fonteDaData: VereditoDoCliente["fonteDaData"] = !dataComprometida ? "nenhuma" : prazoDoCliente ? "prazo_cliente" : querOriginal ? "original" : "atual";
  const dataEmpurradaDias = it.entradaOrigem && it.entrega ? diasCorridosEntre(it.entradaOrigem, it.entrega) : null;
  const original = typeof it.qtdOriginal === "number" && it.qtdOriginal > 0 ? it.qtdOriginal : null;
  const base = original ?? (it.pedida > 0 ? it.pedida : null);
  const fonteDaQuantidade: VereditoDoCliente["fonteDaQuantidade"] = original ? "original" : base ? "pedida_erp" : "nenhuma";
  const pedidaAjustada = !original && it.situacao === "TOTAL" && it.pedida > 0 && Math.abs(it.pedida - it.atendida) < 0.005;
  const minimo = base ? minimoAceito(base, regua) : null;
  const maximo = base ? maximoAceito(base, regraAcima) : null;
  const julgadoPelaNotaEmVezDaEntrega = regua.julgaPor === "entrega";

  const vazio: VereditoDoCliente = {
    estado: "sem_data", dataComprometida, fonteDaData, limite: null, mes: dataComprometida ? dataComprometida.slice(0, 7) : null,
    primeiraNota, ultimaNota, notaQueCompletou: null, notaDoPrazo: null, notasForaDaConta, faturadoAteLimite: 0, faturadoTotal,
    base, fonteDaQuantidade, pedidaAjustada, minimo, maximo, concluido: false,
    noPrazo: null, completo: null, otif: null, nota5050: null, primeiraNotaAteAData: null, emAbertoVencido: false,
    atrasoUteis: null, atrasoCorridos: null, dataEmpurradaDias, julgadoPelaNotaEmVezDaEntrega, prazoDaImplantacao, frase: "",
  };

  if (it.cancelada) return { ...vazio, estado: "cancelado", frase: `Cancelado em ${it.cancelada}: fora da conta.` };
  if (!notas.length && notasForaDaConta > 0) {
    return { ...vazio, estado: "remessa", frase: `Remessa ou amostra: ${notasForaDaConta === 1 ? "a nota do item não é de venda" : `as ${notasForaDaConta} notas do item não são de venda`} (remessa, amostra, bonificação). Fora da conta.` };
  }
  if (!dataComprometida) return { ...vazio, frase: "Sem data de entrega: não dá para julgar o prazo." };

  const limite = somarDiasUteis(dataComprometida, regua.folgaDataDiasUteis, feriados) ?? dataComprometida;
  let acumulado = 0;
  let notaQueCompletou: string | null = null;
  for (const n of notas) {
    acumulado += n.qtd ?? 0;
    if (notaQueCompletou === null && minimo !== null && acumulado >= minimo - 1e-9 && acumulado > 0) notaQueCompletou = n.emissao;
  }
  const faturadoAteLimite = soma(notas.filter((n) => n.emissao <= limite).map((n) => n.qtd ?? 0));
  const concluido = it.situacao === "TOTAL" || notaQueCompletou !== null || (it.saldo <= 0 && faturadoTotal > 0);
  const vencido = limite < hojeISO;

  if (concluido && !notas.length) {
    return { ...vazio, estado: "sem_nota", limite, concluido, frase: "O ERP dá o item como saído, mas nenhuma nota casou com ele: não dá para dizer quando saiu." };
  }
  if (!concluido && !vencido) {
    return { ...vazio, estado: "a_vencer", limite, faturadoAteLimite, frase: `Em aberto, vence em ${limite}: ainda não conta.` };
  }

  const dataDaResposta = opcoes.nota === "primeira" ? primeiraNota : concluido ? notaQueCompletou ?? ultimaNota : null;
  const completouAntesDaUltima = opcoes.nota === "ultima" && notaQueCompletou !== null && ultimaNota !== null && notaQueCompletou < ultimaNota;
  const noPrazo = dataDaResposta !== null && dataDaResposta <= limite;
  const dentro = minimo !== null && faturadoAteLimite >= minimo - 1e-9 && faturadoAteLimite > 0;
  const passou = opcoes.checarMaximo && maximo !== null && faturadoAteLimite > maximo + 1e-9;
  const completo = base === null ? null : dentro && !passou;
  const otif = completo === null ? null : noPrazo && completo;
  const nota5050 = completo === null ? null : ((noPrazo ? 1 : 0) + (completo ? 1 : 0)) / 2;
  const emAbertoVencido = !concluido && vencido;

  const ateQuando = noPrazo ? null : dataDaResposta ?? hojeISO;

  const atrasoUteis = noPrazo ? 0 : ateQuando ? Math.max(1, diasUteisEntre(limite, ateQuando, feriados) ?? 0) : null;
  const atrasoCorridos = noPrazo ? 0 : ateQuando ? Math.max(0, diasCorridosEntre(limite, ateQuando) ?? 0) : null;
  const primeiraNotaAteAData = primeiraNota ? primeiraNota <= dataComprometida : emAbertoVencido ? false : null;

  const partes: string[] = [];
  if (emAbertoVencido) partes.push(`venceu em ${limite} e ainda não saiu inteiro (${uteis(atrasoUteis ?? 0)} de atraso até hoje)`);
  else if (noPrazo) partes.push(opcoes.nota === "primeira" ? `a primeira nota (${primeiraNota}) saiu até ${limite}` : `terminou de sair em ${dataDaResposta}, até ${limite}`);
  else partes.push(`${opcoes.nota === "primeira" ? "a primeira nota" : notaQueCompletou ? "a nota que completou o item" : "a última nota"} saiu em ${dataDaResposta}, ${uteis(atrasoUteis ?? 0)} depois de ${limite}`);
  if (completouAntesDaUltima) partes.push(`a nota de ${ultimaNota} veio depois de o item estar completo e não conta para o prazo`);
  if (notasForaDaConta > 0) partes.push(`${notasForaDaConta === 1 ? "1 nota não é de venda" : `${notasForaDaConta} notas não são de venda`} (remessa, amostra, bonificação) e ${notasForaDaConta === 1 ? "ficou" : "ficaram"} fora da conta`);
  if (completo === true) partes.push(`completo: ${faturadoAteLimite} de ${base} até a data (mínimo ${minimo})`);
  else if (completo === false) partes.push(passou ? `passou do máximo aceito: ${faturadoAteLimite} contra ${maximo}` : `incompleto: ${faturadoAteLimite} de ${base} até a data (mínimo ${minimo})`);
  else partes.push("sem quantidade para julgar o completo");
  if (fonteDaQuantidade === "pedida_erp") partes.push(pedidaAjustada ? "a pedida do ERP foi igualada à atendida ao fechar: o completo não diz nada aqui" : "julgado contra a pedida do ERP, não contra a original");
  if (prazoDaImplantacao) partes.push(`a data do pedido (${dataBruta!.slice(0, 10)}) era anterior à implantação do item: o prazo conta da implantação, ${implantadoEm}`);
  if (fonteDaData === "atual") partes.push("data julgada: a atual do pedido (renegociação incluída)");
  if (fonteDaData === "original") partes.push("data julgada: a Data Entrada Origem (candidata a original, a confirmar)");
  if (fonteDaData === "prazo_cliente") partes.push(`data julgada: o prazo do cliente, ${regua.prazoDiasCorridos} dias corridos da implantação`);
  if (opcoes.data === "prazo_cliente" && fonteDaData === "atual") partes.push("o cliente não tem prazo cadastrado: julgado pela data do pedido");
  if (dataEmpurradaDias !== null && dataEmpurradaDias !== 0) partes.push(`a data atual está ${dias(Math.abs(dataEmpurradaDias))} ${dataEmpurradaDias > 0 ? "depois" : "antes"} da Data Entrada Origem`);
  if (regua.folgaDataDiasUteis > 0) partes.push(`folga do cliente: ${uteis(regua.folgaDataDiasUteis)}`);
  if (julgadoPelaNotaEmVezDaEntrega) partes.push("o cliente mede pelo recebimento, e a plataforma só tem a nota");

  return {
    ...vazio,
    estado: "julgado",
    limite,
    notaQueCompletou,
    notaDoPrazo: dataDaResposta,
    faturadoAteLimite,
    concluido,
    noPrazo,
    completo,
    otif,
    nota5050,
    primeiraNotaAteAData,
    emAbertoVencido,
    atrasoUteis,
    atrasoCorridos,
    frase: partes.join("; ") + ".",
  };
}

export interface ContagemDoCliente {
  itens: number;

  julgados: number;
  noPrazo: number;
  completos: number;

  comQuantidade: number;
  otif: number;
  soma5050: number;

  pedidaAjustada: number;
  emAbertoVencidos: number;
  aVencer: number;
  semData: number;

  semNota: number;
  cancelados: number;

  remessa: number;

  atrasoDeUmDiaUtil: number;
  somaAtrasoUteis: number;
  atrasados: number;

  primeiraNotaAteAData: number;
  comPrimeiraNota: number;

  pecas: number;

  dataEmpurrada: number;
}

export interface PercentuaisDoCliente {
  noPrazo: number | null;
  completo: number | null;
  otif: number | null;
  eficacia5050: number | null;
  primeiraNotaAteAData: number | null;
  atrasoMedioUteis: number | null;
}

export const contagemVazia = (): ContagemDoCliente => ({
  itens: 0, julgados: 0, noPrazo: 0, completos: 0, comQuantidade: 0, otif: 0, soma5050: 0, pedidaAjustada: 0,
  emAbertoVencidos: 0, aVencer: 0, semData: 0, semNota: 0, cancelados: 0, remessa: 0, atrasoDeUmDiaUtil: 0, somaAtrasoUteis: 0, atrasados: 0,
  primeiraNotaAteAData: 0, comPrimeiraNota: 0, pecas: 0, dataEmpurrada: 0,
});

export function contar(c: ContagemDoCliente, v: VereditoDoCliente): void {
  c.itens++;
  if (v.estado === "cancelado") { c.cancelados++; return; }
  if (v.estado === "remessa") { c.remessa++; return; }
  if (v.estado === "sem_data") { c.semData++; return; }
  if (v.estado === "sem_nota") { c.semNota++; return; }
  if (v.estado === "a_vencer") { c.aVencer++; return; }
  c.julgados++;
  if (v.noPrazo) c.noPrazo++;
  else {
    c.atrasados++;
    c.somaAtrasoUteis += v.atrasoUteis ?? 0;
    if (v.atrasoUteis === 1) c.atrasoDeUmDiaUtil++;
  }
  if (v.completo !== null) {
    c.comQuantidade++;
    if (v.completo) c.completos++;
    if (v.otif) c.otif++;
    c.soma5050 += v.nota5050 ?? 0;
  }
  if (v.pedidaAjustada) c.pedidaAjustada++;
  if (v.emAbertoVencido) c.emAbertoVencidos++;
  if (v.primeiraNotaAteAData !== null) {
    c.comPrimeiraNota++;
    if (v.primeiraNotaAteAData) c.primeiraNotaAteAData++;
  }
  c.pecas += v.base ?? 0;
  if ((v.dataEmpurradaDias ?? 0) > 0) c.dataEmpurrada++;
}

export function percentuais(c: ContagemDoCliente): PercentuaisDoCliente {
  const p = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null);
  return {
    noPrazo: p(c.noPrazo, c.julgados),
    completo: p(c.completos, c.comQuantidade),
    otif: p(c.otif, c.comQuantidade),
    eficacia5050: c.comQuantidade > 0 ? (c.soma5050 / c.comQuantidade) * 100 : null,
    primeiraNotaAteAData: p(c.primeiraNotaAteAData, c.comPrimeiraNota),
    atrasoMedioUteis: c.atrasados > 0 ? c.somaAtrasoUteis / c.atrasados : null,
  };
}
