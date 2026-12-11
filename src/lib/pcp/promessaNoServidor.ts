import type { SupabaseClient } from "@supabase/supabase-js";
import { roteiroDaFabrica } from "@/lib/fabrica/programacao";
import { lerRetrato, CHAVE_DO_RETRATO_DAS_ABERTAS } from "@/lib/cache/retrato";
import { lerCalendario, paradasGerais } from "@/lib/leadTime/servidor";
import type { OrdemAberta } from "@/lib/dw/ordensAbertas";
import type { BaseDeMateriais } from "@/lib/materiais/regua";
import { montarCenarioNoServidor } from "@/lib/pcp/cenarioNoServidor";
import { identidadeDaOp } from "@/lib/pcp/identidade";
import type { ItemProgramacao } from "@/lib/pcp/parse";
import { chavesDoRetratoAnual } from "@/lib/precificacao/nova/perdaReal";
import { itemEhLoteParcial } from "@/lib/loteParcial";
import {
  LARGURA_DO_NOME_NO_TXT,
  escolherRoteiro,
  familiaDoItem,
  mesmoItemNoTxt,
  nomeNoTxt,
  opsDoItem,
  opsNasFotos,
  roteiroDoCadastro,
  roteiroMaisUsado,
  type FotoDeMaquina,
  type OperacaoDoCadastro,
} from "@/lib/pcp/roteiroDoItem";
import {
  afetadaNaTela,
  conferirMaterial,
  contaAberta,
  grauDeConfianca,
  prometerPrazo,
  textoDeQuando,
  textoDoDia,
  type LinhaDaEstrutura,
} from "@/lib/pcp/promessaDePrazo";

const DIAS_DE_FOTOS_DO_ITEM = 120;

const DIAS_DE_FOTOS_DA_FAMILIA = 45;

export interface RespostaDaPromessa {
  status: number;
  corpo: Record<string, unknown>;
}

const recusa = (mensagem: string, status = 400): RespostaDaPromessa => ({ status, corpo: { ok: false, mensagem } });
const diaIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const diasAntes = (d: Date, n: number) => diaIso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - n));

export async function calcularPromessa(
  servico: SupabaseClient,
  empresaId: string,
  pedido: { item: string; pecas: number; data: string },
  agoraDaFabrica?: Date
): Promise<RespostaDaPromessa> {
  const item = pedido.item.trim().toUpperCase();
  const pecas = pedido.pecas;
  if (!item) return recusa("Escolha o item.");
  if (!Number.isFinite(pecas) || pecas <= 0) return recusa("Informe as peças do pedido (maior que zero).");
  if (pecas > 500_000) return recusa("Peças demais para um pedido: confira o número.");
  const dataTxt = pedido.data.trim();
  if (dataTxt && !/^\d{4}-\d{2}-\d{2}$/.test(dataTxt)) return recusa("A data desejada tem de vir como AAAA-MM-DD.");

  const cenario = await montarCenarioNoServidor(servico, empresaId, agoraDaFabrica);
  if (!cenario.ok) return { status: 200, corpo: { ok: false, mensagem: cenario.mensagem, oQueFazer: cenario.oQueFazer } };
  const { maquinas, configDe, base, agora, cortes } = cenario;
  const dataDesejada = dataTxt ? new Date(Number(dataTxt.slice(0, 4)), Number(dataTxt.slice(5, 7)) - 1, Number(dataTxt.slice(8, 10))) : null;
  if (dataDesejada && dataDesejada.getTime() < base.getTime()) return recusa("A data desejada já passou.");

  const abertas = await lerRetrato(servico, empresaId, CHAVE_DO_RETRATO_DAS_ABERTAS);
  const ordens = ((abertas?.dado.ordens as OrdemAberta[] | undefined) ?? []).filter((o) => o && typeof o.item === "string");
  const cad = await servico.from("erp_item_custo").select("item, descricao").eq("empresa_id", empresaId).eq("item", item).maybeSingle();
  const descricao = String(cad.data?.descricao ?? ordens.find((o) => o.item.toUpperCase() === item)?.descricao ?? "").trim();
  if (!descricao) return recusa("Não achei este item no cadastro copiado do ERP nem nas OPs abertas.", 404);

  const descricoesDosCentros = new Map<string, string>();
  for (const m of maquinas) descricoesDosCentros.set(m.centro.toUpperCase(), m.descricao);
  const parametros = await servico.from("parametros_maquina").select("centro, descricao").eq("empresa_id", empresaId);
  for (const p of parametros.data ?? []) if (!descricoesDosCentros.has(String(p.centro).toUpperCase())) descricoesDosCentros.set(String(p.centro).toUpperCase(), String(p.descricao ?? p.centro));
  const ehDeFila = (c: string) => descricoesDosCentros.has(c.toUpperCase());

  const hojeIso = diaIso(agora);
  const acervo = await servico.from("programacao_snapshot").select("referencia").eq("empresa_id", empresaId).order("referencia", { ascending: true }).limit(1).maybeSingle();
  const inicioDoAcervo = acervo.data?.referencia ? String(acervo.data.referencia) : undefined;
  const fotosDoItem = await servico
    .from("programacao_snapshot")
    .select("referencia, centro, descricao, itens")
    .eq("empresa_id", empresaId)
    .gte("referencia", diasAntes(agora, DIAS_DE_FOTOS_DO_ITEM))
    .contains("itens", [{ item: nomeNoTxt(descricao) }]);
  const agoraComoFoto: FotoDeMaquina[] = maquinas.map((m) => ({ referencia: hojeIso, centro: m.centro, descricao: m.descricao, itens: m.itens }));
  const fotos: FotoDeMaquina[] = [...((fotosDoItem.data ?? []) as FotoDeMaquina[]), ...agoraComoFoto];

  const retratos = carregarUmaVez(() => itensDosRetratosAnuais(servico, empresaId, agora.getFullYear()));
  const cortado = nomeNoTxt(descricao).length >= LARGURA_DO_NOME_NO_TXT - 1;
  let ambiguo = false;
  const descricaoDaOp = new Map<string, string>();
  if (cortado) {
    const irmas = await servico
      .from("erp_item_custo")
      .select("item")
      .eq("empresa_id", empresaId)
      .in("grupo", ["70", "71"])
      .ilike("descricao", `${nomeNoTxt(descricao).replace(/[\\%_]/g, (c) => `\\${c}`)}%`)
      .limit(5);
    ambiguo = (irmas.data ?? []).length > 1;
    for (const o of ordens) descricaoDaOp.set(identidadeDaOp(o.op), o.descricao);
    for (const [op, d] of (await retratos()).descricaoDaOp) if (!descricaoDaOp.has(op)) descricaoDaOp.set(op, d);
  }
  const doItem = roteiroMaisUsado(
    opsDoItem(opsNasFotos(fotos, (n) => mesmoItemNoTxt(n, descricao), inicioDoAcervo), {
      descricao,
      ambiguo,
      descricaoDaOp: (op) => descricaoDaOp.get(identidadeDaOp(op)),
    })
  );

  let doCadastro: Parameters<typeof escolherRoteiro>[0]["doCadastro"] = null;
  {
    const propria = ordens.find((o) => o.item.toUpperCase() === item && o.roteiro?.length);
    if (propria) {
      doCadastro = { ...roteiroDoCadastro(propria.roteiro as OperacaoDoCadastro[], ehDeFila), deQuem: `${descricao} (${item})`, proprio: true };
    } else {
      const meu = await servico.from("erp_estrutura").select("roteiro").eq("empresa_id", empresaId).eq("item", item).not("roteiro", "is", null).limit(1).maybeSingle();
      const codigo = meu.data?.roteiro ? String(meu.data.roteiro) : null;
      if (codigo) {
        const irmaos = await servico.from("erp_estrutura").select("item").eq("empresa_id", empresaId).eq("roteiro", codigo).limit(2000);
        const comRoteiro = new Set((irmaos.data ?? []).map((l) => String(l.item).toUpperCase()));
        const emprestada = ordens.find((o) => comRoteiro.has(o.item.toUpperCase()) && o.roteiro?.length);
        if (emprestada)
          doCadastro = {
            ...roteiroDoCadastro(emprestada.roteiro as OperacaoDoCadastro[], ehDeFila),
            deQuem: `${emprestada.descricao} (${emprestada.item}, roteiro ${codigo})`,
            proprio: false,
          };
      }
    }
  }

  let daFamilia: Parameters<typeof escolherRoteiro>[0]["daFamilia"] = null;
  let familia: string | null = null;
  if (!doItem && !doCadastro?.etapas.length) {
    const itensDoAno = (await retratos()).itens;
    familia = familiaDoItem(descricao, itensDoAno);
    if (familia) {
      const todas = await servico
        .from("programacao_snapshot")
        .select("referencia, centro, descricao, itens")
        .eq("empresa_id", empresaId)
        .gte("referencia", diasAntes(agora, DIAS_DE_FOTOS_DA_FAMILIA));
      const fam = familia;

      const memoria = new Map<string, string | null>();
      const daMesmaFamilia = (n: string) => {
        if (!memoria.has(n)) memoria.set(n, familiaDoItem(n, itensDoAno));
        return memoria.get(n) === fam;
      };

      const meia = itemEhLoteParcial(descricao);
      const r = roteiroMaisUsado(
        opsNasFotos([...((todas.data ?? []) as FotoDeMaquina[]), ...agoraComoFoto], daMesmaFamilia, inicioDoAcervo).filter((o) => o.loteParcial === meia)
      );
      if (r) daFamilia = { ...r, familia };
    }
  }

  const roteiro = escolherRoteiro({ doItem, doCadastro, daFamilia }) ?? (await roteiroDaFabrica(descricao));
  if (!roteiro) {
    return {
      status: 200,
      corpo: {
        ok: true,
        semRoteiro: true,
        item: { codigo: item, descricao },
        mensagem:
          "Não achei por quais máquinas este item passa: ele não aparece nas fotos da programação, não tem roteiro no cadastro copiado do ERP e a família " +
          (familia ? `(${familia}) também não aparece nas fotos.` : "não foi reconhecida.") +
          " Sem o caminho, não dá para prometer data.",
      },
    };
  }

  const calendario = await lerCalendario(servico, empresaId);
  const feriados = new Map(calendario.feriados.map((f) => [f.dia, f.nome]));
  const gerais = new Set(paradasGerais(calendario));
  const naoUtil = (iso: string) => {
    const f = feriados.get(iso);
    return f ? `feriado: ${f}` : gerais.has(iso) ? "parada geral da fábrica" : null;
  };

  const resultado = prometerPrazo({
    maquinas,
    configDe,
    descricaoDoCentro: (c) => descricoesDosCentros.get(c.toUpperCase()) ?? c,
    base,
    agora,
    cortes,
    item: { codigo: item, descricao },
    etapas: roteiro.etapas,
    pecasPedidos: pecas,
    dataDesejada,
    naoUtil,
  });

  const est = await servico
    .from("erp_estrutura")
    .select("componente, quant_usada, quant_fixa, fator_perda, descricao, grupo, familia, unidade")
    .eq("empresa_id", empresaId)
    .eq("item", item)
    .limit(500);
  const estrutura: LinhaDaEstrutura[] | null = est.error
    ? null
    : (est.data ?? []).map((l) => ({
        componente: String(l.componente),
        quantUsada: Number(l.quant_usada ?? 0),
        quantFixa: Boolean(l.quant_fixa),
        fatorPerda: Number(l.fator_perda ?? 0),
        descricao: String(l.descricao ?? ""),
        grupo: String(l.grupo ?? ""),
        familia: String(l.familia ?? ""),
        unidade: String(l.unidade ?? ""),
      }));
  const retratoMat = await lerRetrato(servico, empresaId, "dw.materiais.v2");
  const baseMat = retratoMat && retratoMat.dado.ok === true ? (retratoMat.dado as unknown as BaseDeMateriais) : null;
  const ordem = new Map<string, { centro: string; posicao: number }>();
  for (const m of maquinas)
    m.itens.forEach((it: ItemProgramacao, i: number) => {
      const op = identidadeDaOp(it.op);
      if (op && !ordem.has(op)) ordem.set(op, { centro: m.descricao || m.centro, posicao: i + 1 });
    });
  const material = conferirMaterial({
    base: baseMat,
    estrutura,
    item,
    pecasDaOp: resultado.pecasDaOp,
    hoje: agora,
    inicioDaProducao: resultado.etapas[0]?.inicio ?? null,
    ordem,
  });

  const idadeHoras = cenario.importadoEm ? (Date.now() - Date.parse(cenario.importadoEm)) / 3_600_000 : null;
  const confianca = grauDeConfianca({
    fonte: roteiro.fonte,
    semHorario: resultado.semHorario.length,
    idadeHoras,
    material: material.situacao,
    preparoApertado: resultado.preparoApertado,
    foraDaConta: roteiro.foraDaConta.length,
  });

  return {
    status: 200,
    corpo: {
      ok: true,
      item: { codigo: item, descricao },
      roteiro: { fonte: roteiro.fonte, frase: roteiro.frase, origem: roteiro.origem, foraDaConta: roteiro.foraDaConta },
      pecasPedidos: resultado.pecasPedidos,
      pecasDaOp: resultado.pecasDaOp,
      margem: resultado.teto.explica,
      etapas: resultado.etapas.map((x) => ({
        seq: x.seq,
        maquina: x.maquina,
        naFrente: x.naFrente,
        horasDeMaquina: Math.round(((x.producaoMin + x.ajusteMin) / 60) * 10) / 10,
        inicio: textoDeQuando(x.inicio),
        fim: textoDeQuando(x.fim),
        inicioMs: x.inicio.getTime(),
        fimMs: x.fim.getTime(),
        esperaDias: x.esperaDias,
      })),
      semHorario: resultado.semHorario,
      prontaEm: textoDeQuando(resultado.fimComRevisao),
      entrega: textoDoDia(resultado.entrega),
      entregaIso: resultado.entrega ? diaIso(resultado.entrega) : null,
      dataDesejada: textoDoDia(resultado.dataDesejada),
      cabeSemFurar: resultado.cabeSemFurar,
      folgaDiasUteis: resultado.folgaDiasUteis,
      furando: resultado.furando && {
        nivel: resultado.furando.nivel,
        rotulo: resultado.furando.rotulo,
        prontaEm: textoDeQuando(resultado.furando.fimComRevisao),
        entrega: textoDoDia(resultado.furando.entrega),
        impossivel: resultado.furando.impossivel,
        quebras: resultado.furando.quebras.map(afetadaNaTela),
        afetadas: resultado.furando.afetadas.map(afetadaNaTela),
        paradasExtras: resultado.furando.paradasExtras,
        minutosTrocaExtras: resultado.furando.minutosTrocaExtras,
      },
      preparoApertado: resultado.preparoApertado,
      material: {
        situacao: material.situacao,
        frase: material.frase,
        materiais: material.materiais.map((m) => ({
          item: m.item,
          descricao: m.descricao,
          unidade: m.unidade,
          categoria: m.categoria,
          precisa: m.precisa,
          disponivel: m.disponivel,
          outrasOps: m.outrasOps,
          situacao: m.situacao,
          porque: m.porque,
        })),
        lidoEm: retratoMat?.gravadoEm ?? null,
      },
      confianca,
      conta: contaAberta(resultado, roteiro),
      fontes: {
        programacaoImportadaEm: cenario.importadoEm,
        abertasLidasEm: abertas?.gravadoEm ?? null,
        paradasLidas: cenario.leu.paradas,
        marcasDeFimDeDia: cenario.leu.cortes,
        calendario: calendario.fonte,
        avisoDoCalendario: calendario.aviso,
      },
    },
  };
}

export async function listarItensDaPromessa(servico: SupabaseClient, empresaId: string): Promise<RespostaDaPromessa> {
  const itens = new Map<string, string>();
  for (let de = 0; de < 20_000; de += 1000) {
    const r = await servico
      .from("erp_item_custo")
      .select("item, descricao")
      .eq("empresa_id", empresaId)
      .in("grupo", ["70", "71"])
      .order("item")
      .range(de, de + 999);
    if (r.error) break;
    for (const l of r.data ?? []) if (l.descricao) itens.set(String(l.item).toUpperCase(), String(l.descricao).trim());
    if ((r.data ?? []).length < 1000) break;
  }
  const abertas = await lerRetrato(servico, empresaId, CHAVE_DO_RETRATO_DAS_ABERTAS);
  for (const o of (abertas?.dado.ordens as OrdemAberta[] | undefined) ?? []) {
    const k = String(o.item ?? "").toUpperCase();
    if (k.startsWith("7") && o.descricao && !itens.has(k)) itens.set(k, String(o.descricao).trim());
  }
  return {
    status: 200,
    corpo: { ok: true, itens: [...itens.entries()].map(([codigo, descricao]) => ({ codigo, descricao })).sort((a, b) => a.descricao.localeCompare(b.descricao)) },
  };
}

function carregarUmaVez<T>(ler: () => Promise<T>): () => Promise<T> {
  let pronto: Promise<T> | null = null;
  return () => (pronto ??= ler());
}

async function itensDosRetratosAnuais(
  servico: SupabaseClient,
  empresaId: string,
  ano: number
): Promise<{ itens: [string, string][]; descricaoDaOp: Map<string, string> }> {
  const itens: [string, string][] = [];
  const descricaoDaOp = new Map<string, string>();
  for (const a of [ano, ano - 1]) {
    for (const chave of chavesDoRetratoAnual(a)) {
      const r = await lerRetrato(servico, empresaId, chave);
      const doAno = r?.dado.itens;
      if (!Array.isArray(doAno)) continue;
      itens.push(...(doAno as [string, string][]));
      for (const l of (r?.dado.linhas as unknown[][] | undefined) ?? []) {
        const op = identidadeDaOp(String(l[1] ?? ""));
        const d = (doAno as [string, string][])[Number(l[2])]?.[0];
        if (op && d && !descricaoDaOp.has(op)) descricaoDaOp.set(op, d);
      }
      break;
    }
  }
  return { itens, descricaoDaOp };
}
