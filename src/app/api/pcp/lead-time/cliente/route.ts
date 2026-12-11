import type { SupabaseClient } from "@supabase/supabase-js";
import { acessoPapeis } from "@/lib/mes/acesso";
import { comCache, irmaComListas, familiaDaVersao } from "@/lib/cache/compartilhado";
import { estadoDoCache, recalcularPedido, SERVIR_VENCIDO, jsonMedido } from "@/lib/cache/erp";
import { FAMILIAS_DO_CLIENTE, familiaValida, sondarItens, type FamiliaDoCliente, type ItemDoPedido } from "@/lib/dw/cumprimento";
import { calendarioCompleto } from "@/lib/datas/feriados";
import { registrarDatasVistas } from "@/lib/pcp/promessaVista";
import { lerClienteDoErp } from "@/lib/leadTime/leituraDoErp";
import { prontoDaOpDoRetrato } from "@/lib/leadTime/prontoDoItem";
import { CHAVE_DA_PRODUCAO, chaveDoCliente, itensDoRetrato, opsDoRetrato, type RetratoDaProducao, type RetratoDoCliente } from "@/lib/leadTime/retratos";
import { lerCadastroDeClientes, lerCalendario, lerClientesDesconsiderados, lerElos, lerRetratoGuardado, paradasGerais } from "@/lib/leadTime/servidor";
import { tirarDesconsiderados } from "@/lib/leadTime/desconsiderados";
import { resumirCumprimentoAoCliente, type LinhaDoCumprimento, type OpDoElo } from "@/lib/leadTime/cumprimentoAoCliente";
import type { OpcoesDoCliente, VereditoDoCliente } from "@/lib/leadTime/cliente";
import type { FamiliaNaResposta, RespostaDoCliente } from "@/lib/leadTime/contrato";

export const maxDuration = 240;

const semCache = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;
const VALIDADE_MS = 60 * 60 * 1000;
const LIMITE_PADRAO = 500;
const LIMITE_MAXIMO = 5000;

const hojeBr = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const umDe = <T extends string>(v: string | null, opcoes: readonly T[], padrao: T): T => (v && (opcoes as readonly string[]).includes(v) ? (v as T) : padrao);
const ligado = (v: string | null, padrao: boolean) => (v === "1" ? true : v === "0" ? false : padrao);

function retratoDaFamilia(servico: SupabaseClient, empresaId: string, familia: FamiliaDoCliente, recalcular: boolean) {
  return comCache<RetratoDoCliente>(
    servico,
    {
      empresaId,
      chave: chaveDoCliente(familia),

      familiaDaChave: familiaDaVersao(chaveDoCliente(familia)),
      aceitarIrma: irmaComListas("colunas", "linhas", "falhas"),
      validadeMs: VALIDADE_MS,
      recalcular,
      guardarSe: (d) => d.ok === true,
      ...SERVIR_VENCIDO,
    },
    () => lerClienteDoErp(familia)
  );
}

const ESTADOS = ["todos", "julgados", "atrasados", "em_aberto_vencidos", "incompletos", "a_vencer", "sem_data", "sem_nota", "remessa", "cancelados", "sem_elo", "com_elo", "pedida_ajustada", "data_empurrada"] as const;
type EstadoDoFiltro = (typeof ESTADOS)[number];

function passaNoEstado(l: LinhaDoCumprimento, e: EstadoDoFiltro): boolean {
  const v = l.veredito;
  switch (e) {
    case "julgados": return v.estado === "julgado";
    case "atrasados": return v.estado === "julgado" && v.noPrazo === false;
    case "em_aberto_vencidos": return v.emAbertoVencido;
    case "incompletos": return v.completo === false;
    case "a_vencer": return v.estado === "a_vencer";
    case "sem_data": return v.estado === "sem_data";
    case "sem_nota": return v.estado === "sem_nota";
    case "remessa": return v.estado === "remessa";
    case "cancelados": return v.estado === "cancelado";
    case "sem_elo": return l.familia === "700" && v.estado === "julgado" && l.elos.length === 0;

    case "com_elo": return l.familia === "700" && l.elos.length > 0;
    case "pedida_ajustada": return v.estado === "julgado" && v.pedidaAjustada;
    case "data_empurrada": return (v.dataEmpurradaDias ?? 0) > 0;
    default: return true;
  }
}

export async function GET(req: Request) {
  const acesso = await acessoPapeis(["admin", "gestor", "pcp"], ["pcp.leadTime", "comercial.leadTime"]);
  if (!acesso.ok) return acesso.resposta;
  const { servico, empresaId } = acesso;
  const recalcular = recalcularPedido(req);
  const p = new URL(req.url).searchParams;
  const familiaPedida = familiaValida(p.get("familia"));
  const familias: readonly FamiliaDoCliente[] = familiaPedida ? [familiaPedida] : FAMILIAS_DO_CLIENTE;

  const retratos: { familia: FamiliaDoCliente; r: Awaited<ReturnType<typeof retratoDaFamilia>> }[] = [];
  for (const f of familias) retratos.push({ familia: f, r: await retratoDaFamilia(servico, empresaId, f, recalcular) });
  const caches = Object.fromEntries(retratos.map(({ familia, r }) => [familia, estadoDoCache(r, (x) => (x.ok ? undefined : x.mensagem))]));

  if (recalcular) {
    const porFamilia = retratos.map(({ familia, r }) =>
      r.dado.ok
        ? { familia, ok: true, itens: r.dado.linhas.length, notas: r.dado.notas.linhas.length, falhas: r.dado.falhas, descartes: r.dado.descartes, ms: r.dado.ms }
        : { familia, ok: false, mensagem: r.dado.mensagem }
    );

    const itensVistos = retratos.flatMap(({ r }) =>
      r.dado.ok
        ? itensDoRetrato(r.dado).map((it) => ({ cliente: it.cliente, pedido: it.pedido, sequencia: it.sequencia, item: it.item, entrega: it.entrega, cancelado: !!it.cancelada }))
        : []
    );
    const memoria = itensVistos.length ? await registrarDatasVistas(servico, empresaId, itensVistos) : null;
    const memoriaDasDatas = memoria ? { novos: memoria.novos, mudaram: memoria.mudaram, erro: memoria.erro } : null;

    const estados = Object.values(caches);
    const maisVelho = [...estados].sort((a, b) => String(a.lidoEm ?? "").localeCompare(String(b.lidoEm ?? "")))[0];
    const cache = maisVelho
      ? {
          ...maisVelho,
          vencido: estados.some((e) => e.vencido),
          atualizando: estados.some((e) => e.atualizando),
          aviso: estados.find((e) => e.aviso)?.aviso,
        }
      : undefined;
    return jsonMedido("/api/pcp/lead-time/cliente", { ok: porFamilia.every((x) => x.ok), cache, caches, familias: porFamilia, memoriaDasDatas }, { status: 200, headers: semCache });
  }

  const visao = umDe(p.get("visao"), ["resumo", "itens"] as const, "resumo");
  const opcoes: OpcoesDoCliente = {
    data: umDe(p.get("data"), ["atual", "original", "prazo_cliente"] as const, "atual"),
    nota: umDe(p.get("nota"), ["primeira", "ultima"] as const, "ultima"),
    checarMaximo: ligado(p.get("maximo"), true),
  };
  const contarParadas = ligado(p.get("paradas"), false);

  const [calendario, cadastro, elosLidos, producao, desconsiderados] = await Promise.all([
    lerCalendario(servico, empresaId),
    lerCadastroDeClientes(servico, empresaId),
    lerElos(servico, empresaId),
    lerRetratoGuardado<RetratoDaProducao>(servico, empresaId, CHAVE_DA_PRODUCAO),
    lerClientesDesconsiderados(servico, empresaId),
  ]);
  const nomesFora = desconsiderados.clientes.map((c) => c.cliente);
  const feriados = calendarioCompleto(calendario.feriados, contarParadas ? paradasGerais(calendario) : []);

  const opsPorNumero = new Map<string, OpDoElo>();
  if (producao?.dado.ok) {
    for (const o of opsDoRetrato(producao.dado)) {
      opsPorNumero.set(o.op, { op: o.op, estado: o.estado, inicio: o.inicio, fimReal: o.ultimaEntrada, pronto: prontoDaOpDoRetrato(o), prazoErp: o.prazo ?? null });
    }
  }

  const itens: ItemDoPedido[] = [];
  let itensFora = 0;
  const porFamilia = retratos.map(({ familia, r }): FamiliaNaResposta => {
    if (!r.dado.ok) return { familia, ok: false as const, mensagem: r.dado.mensagem, oQueFazer: r.dado.oQueFazer, cache: caches[familia] };

    const corte = tirarDesconsiderados(itensDoRetrato(r.dado), nomesFora);
    itens.push(...corte.ficam);
    itensFora += corte.fora;
    return {
      familia, ok: true as const, lidoEm: r.gravadoEm, cache: caches[familia], hojeDaLeitura: r.dado.hoje,
      itens: r.dado.linhas.length - corte.fora, desconsiderados: corte.fora, falhas: r.dado.falhas, descartes: r.dado.descartes,
      sonda: corte.fora ? sondarItens(corte.ficam, r.dado.hoje) : r.dado.sonda,
    };
  });

  const clienteBusca = semAcento((p.get("cliente") ?? "").trim()).slice(0, 60);
  const busca = semAcento((p.get("busca") ?? "").trim()).slice(0, 60);
  const mes = /^\d{4}-\d{2}$/.test(p.get("mes") ?? "") ? (p.get("mes") as string) : null;
  const estado = umDe<EstadoDoFiltro>(p.get("estado"), ESTADOS, "todos");
  const canal = umDe(p.get("canal"), ["todos", "venda_direta", "distribuidora"] as const, "todos");
  const limite = Math.max(1, Math.min(LIMITE_MAXIMO, Math.round(Number(p.get("limite")) || LIMITE_PADRAO)));

  const desde = Math.max(0, Math.round(Number(p.get("desde")) || 0));
  const filtro =
    visao === "itens"
      ? (l: LinhaDoCumprimento) =>
          (!clienteBusca || semAcento(l.cliente).includes(clienteBusca)) &&
          (!mes || l.veredito.mes === mes) &&
          (canal === "todos" || l.canal === canal) &&
          passaNoEstado(l, estado) &&
          (!busca ||
            semAcento([l.pedido, l.ordemCompra, l.item, l.descricao ?? "", ...l.notas.map((n) => n.nota), ...l.elos.map((e) => e.op)].join(" ")).includes(busca))
      : undefined;

  const dataValida = (v: string | null) => (/^\d{4}-\d{2}-\d{2}$/.test(v ?? "") ? (v as string) : null);
  const de = dataValida(p.get("de"));
  const ate = dataValida(p.get("ate"));
  const periodoPor = umDe(p.get("periodo"), ["pedido", "comprometida"] as const, "pedido");
  const recorte =
    de || ate
      ? (it: ItemDoPedido, v: VereditoDoCliente) => {
          const d = (periodoPor === "pedido" ? it.implantacao : v.dataComprometida)?.slice(0, 10) ?? null;
          if (!d) return false;
          return (!de || d >= de) && (!ate || d <= ate);
        }
      : undefined;

  const mensalDe = p.get("mensal")?.slice(0, 200) || undefined;
  const resumo = resumirCumprimentoAoCliente(
    itens,
    { hojeISO: hojeBr(), feriados, cadastros: cadastro.linhas, elos: elosLidos.elos, opsPorNumero, opcoes },
    { comLinhas: visao === "itens", filtro, recorte, semEstoque: p.get("estoque") === "0", mensalDe }
  );
  const linhas = resumo.linhas ?? [];

  return jsonMedido("/api/pcp/lead-time/cliente",
    {
      ok: porFamilia.some((f) => f.ok),
      hoje: hojeBr(),
      familias: porFamilia,
      opcoes: resumo.opcoes,
      calendario: { fonte: calendario.fonte, aviso: calendario.aviso, dias: feriados.dias.size, paradasContadas: contarParadas },
      cadastro: { clientes: cadastro.linhas.length, comReguaDeEntrega: cadastro.comReguaDeEntrega, aviso: cadastro.aviso },
      elos: { avisos: elosLidos.avisos, opsDaProducao: opsPorNumero.size, producaoLidaEm: producao?.gravadoEm ?? null },
      desconsiderados: { clientes: desconsiderados.clientes, itensFora, semTabela: desconsiderados.semTabela, aviso: desconsiderados.aviso },
      totais: resumo.totais,
      meses: resumo.meses,
      clientes: resumo.clientes,
      qualidade: resumo.qualidade,
      ...(visao === "itens" ? { itens: linhas.slice(desde, desde + limite), totalItens: linhas.length, limite, desde } : {}),
    } satisfies RespostaDoCliente,
    { status: 200, headers: semCache }
  );
}
