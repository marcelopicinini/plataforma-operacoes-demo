import { acessoPapeis } from "@/lib/mes/acesso";
import { comCache, irmaComListas, familiaDaVersao } from "@/lib/cache/compartilhado";
import { comSentinela } from "@/lib/dw/sentinela";
import { estadoDoCache, recalcularPedido, SERVIR_VENCIDO, jsonMedido } from "@/lib/cache/erp";
import { lerProducaoDoErp } from "@/lib/leadTime/leituraDoErp";
import { CHAVE_DA_PRODUCAO, opsDoRetrato, type RetratoDaProducao } from "@/lib/leadTime/retratos";
import { lerCalendario, lerFotosDoTxt, paradasGerais } from "@/lib/leadTime/servidor";
import { datasDoPcpPorOp, primeiraFoto } from "@/lib/leadTime/programacao";
import { montarOp, resumirProducao, type AprovadaPor, type LinhaDaOp } from "@/lib/leadTime/producao";
import type { RespostaDaProducao, RespostaSemRetrato } from "@/lib/leadTime/contrato";

export const maxDuration = 240;

const semCache = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;

const VALIDADE_MS = 60 * 60 * 1000;
const LIMITE_PADRAO = 1000;
const LIMITE_MAXIMO = 8000;

const hojeBr = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const umDe = <T extends string>(v: string | null, opcoes: readonly T[], padrao: T): T => (v && (opcoes as readonly string[]).includes(v) ? (v as T) : padrao);
const ligado = (v: string | null, padrao: boolean) => (v === "1" ? true : v === "0" ? false : padrao);

export async function GET(req: Request) {
  const acesso = await acessoPapeis(["admin", "gestor", "pcp"], ["pcp.leadTime", "comercial.leadTime"]);
  if (!acesso.ok) return acesso.resposta;
  const { servico, empresaId } = acesso;
  const recalcular = recalcularPedido(req);

  const r = await comCache<RetratoDaProducao>(
    servico,
    {
      empresaId,
      chave: CHAVE_DA_PRODUCAO,

      familiaDaChave: familiaDaVersao(CHAVE_DA_PRODUCAO),
      aceitarIrma: irmaComListas("colunas", "linhas", "falhas"),
      validadeMs: VALIDADE_MS,
      recalcular,
      guardarSe: (d) => d.ok === true,

      anteriorSoSentinela: true,
      ...SERVIR_VENCIDO,
    },

    (anterior) => comSentinela(["movto"], anterior, lerProducaoDoErp)
  );
  const cache = estadoDoCache(r, (f) => (f.ok ? undefined : f.mensagem));

  if (recalcular) {
    return jsonMedido("/api/pcp/lead-time/producao",
      r.dado.ok
        ? { ok: true, cache, lidas: r.dado.linhas.length, falhas: r.dado.falhas, sonda: r.dado.sonda, ms: r.dado.ms }
        : { ok: false, cache, mensagem: r.dado.mensagem },
      { status: 200, headers: semCache }
    );
  }
  if (!r.dado.ok) {
    return jsonMedido("/api/pcp/lead-time/producao", { ok: false, mensagem: r.dado.mensagem, oQueFazer: r.dado.oQueFazer, cache } satisfies RespostaSemRetrato, { status: 200, headers: semCache });
  }

  const p = new URL(req.url).searchParams;
  const visao = umDe(p.get("visao"), ["resumo", "ops"] as const, "resumo");
  const mes = /^\d{4}-\d{2}$/.test(p.get("mes") ?? "") ? (p.get("mes") as string) : null;
  const busca = semAcento((p.get("busca") ?? "").trim()).slice(0, 60);
  const limite = Math.max(1, Math.min(LIMITE_MAXIMO, Math.round(Number(p.get("limite")) || LIMITE_PADRAO)));
  const opcoes = {
    dataPcp: umDe(p.get("dataPcp"), ["primeira", "ultima"] as const, "primeira"),
    incluirLoteParcial: ligado(p.get("meia"), true),
    incluirPequenas: ligado(p.get("pequenas"), true),
    aprovadaPor: umDe<AprovadaPor>(p.get("aprovadaPor"), ["ti", "refugo_operacao", "estoque", "produzida"] as const, "ti"),
    paradas: ligado(p.get("paradas"), false),
  };

  const [calendario, fotosLidas] = await Promise.all([lerCalendario(servico, empresaId), lerFotosDoTxt(servico, empresaId)]);
  const datasPcp = datasDoPcpPorOp(fotosLidas.fotos);

  const opsPedidas = new Set(
    (p.get("ops") ?? "")
      .split(",")
      .map((x) => x.replace(/\D/g, ""))
      .filter(Boolean)
      .slice(0, 2000)
  );
  const filtro =
    visao === "ops"
      ? (l: LinhaDaOp) =>
          (opsPedidas.size ? opsPedidas.has(l.op) : !mes || (l.emissao ?? "").startsWith(mes)) &&
          (!busca || semAcento(`${l.op} ${l.item} ${l.descricao}`).includes(busca))
      : undefined;

  const dataValida = (v: string | null) => (/^\d{4}-\d{2}-\d{2}$/.test(v ?? "") ? (v as string) : null);
  const de = dataValida(p.get("de"));
  const ate = dataValida(p.get("ate"));
  const periodoPor = umDe(p.get("periodo"), ["pedido", "comprometida"] as const, "pedido");
  const doRetrato = opsDoRetrato(r.dado);
  const ops =
    de || ate
      ? doRetrato.filter((o) => {
          const m = montarOp(o, datasPcp.get(o.op), opcoes.aprovadaPor).paraRegua;
          const d = (periodoPor === "pedido" ? m.emissao : opcoes.dataPcp === "primeira" ? m.dataPcpPrimeira : m.dataPcpUltima)?.slice(0, 10) ?? null;
          return !!d && (!de || d >= de) && (!ate || d <= ate);
        })
      : doRetrato;

  const resumo = resumirProducao(ops, datasPcp, calendario.feriados, opcoes, {
    paradasGerais: paradasGerais(calendario),
    sonda: r.dado.sonda,
    comLinhas: visao === "ops",
    filtro,
  });
  const linhas = resumo.linhas ?? [];

  return jsonMedido("/api/pcp/lead-time/producao",
    {
      ok: true,
      hoje: hojeBr(),
      lidoEm: r.gravadoEm,
      cache,
      janelaDias: r.dado.janelaDias,
      falhas: r.dado.falhas,
      calendario: { fonte: calendario.fonte, aviso: calendario.aviso, ...resumo.calendario, paradas: calendario.paradas },
      fotos: { quantas: fotosLidas.fotos.length, desde: primeiraFoto(fotosLidas.fotos), opsComData: datasPcp.size, erro: fotosLidas.erro },
      opcoes: resumo.opcoes,
      replica: resumo.replica,
      corrigida: resumo.corrigida,
      renegociacao: resumo.renegociacao,
      qualidade: resumo.qualidade,
      sonda: resumo.sonda,
      ...(visao === "ops" ? { ops: linhas.slice(0, limite), totalOps: linhas.length, limite } : {}),
    } satisfies RespostaDaProducao,
    { status: 200, headers: semCache }
  );
}
