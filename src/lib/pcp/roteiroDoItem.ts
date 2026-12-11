import { CENTRO_DO_DW } from "@/lib/dw/maquinas";
import { itemEhLoteParcial, linhaDaProgramacaoEhLoteParcial } from "@/lib/loteParcial";
import { identidadeDaOp } from "./identidade";
import type { ItemProgramacao } from "./parse";
import { ehRevisaoFinal } from "./roteiro";

export const LARGURA_DO_NOME_NO_TXT = 35;

export const OPS_QUE_VOTAM = 5;

export const CENTROS_DE_PREPARO = new Set(["CTPM", "CTIN3"]);

export interface EtapaDoRoteiro {
  seq: number;
  centro: string;
  maquina: string;

  ferramenta: string;
}

export type FonteDoRoteiro = "item" | "cadastro" | "familia";

export interface RoteiroEscolhido {
  fonte: FonteDoRoteiro;
  etapas: EtapaDoRoteiro[];

  origem: string[];

  frase: string;

  foraDaConta: string[];
}

export function normalizarNome(s: string | null | undefined): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function nomeNoTxt(descricaoErp: string): string {
  return String(descricaoErp ?? "").slice(0, LARGURA_DO_NOME_NO_TXT).trimEnd();
}

export function mesmoItemNoTxt(nomeDoTxt: string, descricaoErp: string): boolean {
  const t = normalizarNome(nomeDoTxt);
  const d = normalizarNome(descricaoErp);
  if (!t || !d) return false;
  if (t === d) return true;
  const cortado = String(nomeDoTxt ?? "").trim().length >= LARGURA_DO_NOME_NO_TXT - 1;
  return cortado && d.startsWith(t);
}

export interface FotoDeMaquina {

  referencia: string;
  centro: string;
  descricao: string;
  itens: ItemProgramacao[];
}

export interface OpNasFotos {
  op: string;
  item: string;
  etapas: EtapaDoRoteiro[];
  primeiraFoto: string;
  ultimaFoto: string;

  completa: boolean;

  loteParcial: boolean;
}

export function opsNasFotos(
  fotos: readonly FotoDeMaquina[],
  eDoItem: (nomeDoTxt: string) => boolean,
  inicioDoAcervo?: string
): OpNasFotos[] {
  const primeiraDoAcervo = inicioDoAcervo ?? fotos.reduce((mn, f) => (!mn || f.referencia < mn ? f.referencia : mn), "");
  const porOp = new Map<string, OpNasFotos & { chaves: Set<string> }>();
  for (const f of fotos) {
    if (ehRevisaoFinal(f.centro) || ehRevisaoFinal(f.descricao)) continue;
    for (const it of f.itens ?? []) {
      if (!eDoItem(String(it.item ?? ""))) continue;
      const seq = Number(String(it.seq ?? "").replace(/\D/g, ""));
      if (!Number.isFinite(seq) || seq <= 0) continue;
      const id = identidadeDaOp(it.op);
      const o =
        porOp.get(id) ??
        { op: String(it.op), item: String(it.item ?? ""), etapas: [], primeiraFoto: f.referencia, ultimaFoto: f.referencia, completa: false, loteParcial: false, chaves: new Set<string>() };
      if (linhaDaProgramacaoEhLoteParcial(f.descricao, it.item, it.referencia)) o.loteParcial = true;
      if (f.referencia < o.primeiraFoto) o.primeiraFoto = f.referencia;
      if (f.referencia > o.ultimaFoto) o.ultimaFoto = f.referencia;
      const chave = `${seq}|${f.centro}`;
      if (!o.chaves.has(chave)) {
        o.chaves.add(chave);
        o.etapas.push({ seq, centro: f.centro, maquina: f.descricao, ferramenta: String(it.ferramenta ?? "").trim() });
      }
      porOp.set(id, o);
    }
  }
  return [...porOp.values()].map(({ chaves, ...o }) => {
    void chaves;
    return { ...o, etapas: [...o.etapas].sort((a, b) => a.seq - b.seq), completa: o.primeiraFoto > primeiraDoAcervo };
  });
}

export function opsDoItem(
  ops: readonly OpNasFotos[],
  c: { descricao: string; descricaoDaOp?: (op: string) => string | undefined; ambiguo: boolean }
): OpNasFotos[] {
  const meia = itemEhLoteParcial(c.descricao);
  const alvo = normalizarNome(c.descricao);
  return ops.filter((o) => {
    if (o.loteParcial !== meia) return false;
    const inteira = c.descricaoDaOp?.(o.op);
    if (inteira) return normalizarNome(inteira) === alvo;
    return !c.ambiguo;
  });
}

export const assinatura = (etapas: readonly EtapaDoRoteiro[]): string =>
  etapas.map((e) => `${e.seq} ${e.maquina || e.centro}`).join(" > ");

export function roteiroMaisUsado(
  ops: readonly OpNasFotos[]
): { etapas: EtapaDoRoteiro[]; ops: string[]; votos: number; votantes: number; parcial: boolean } | null {
  const comEtapa = ops.filter((o) => o.etapas.length > 0);
  if (comEtapa.length === 0) return null;
  const completas = comEtapa.filter((o) => o.completa);
  const parcial = completas.length === 0;
  const recentes = [...(parcial ? comEtapa : completas)]
    .sort((a, b) => b.ultimaFoto.localeCompare(a.ultimaFoto) || b.primeiraFoto.localeCompare(a.primeiraFoto))
    .slice(0, OPS_QUE_VOTAM);
  const votos = new Map<string, OpNasFotos[]>();
  for (const o of recentes) {
    const k = o.etapas.map((e) => `${e.seq}|${e.centro}`).join(">");
    votos.set(k, [...(votos.get(k) ?? []), o]);
  }

  const [melhor] = [...votos.values()].sort((a, b) => b.length - a.length || b[0].ultimaFoto.localeCompare(a[0].ultimaFoto));
  return { etapas: melhor[0].etapas, ops: melhor.map((o) => o.op), votos: melhor.length, votantes: recentes.length, parcial };
}

export interface OperacaoDoCadastro {
  operacao: number;
  nome: string;
  grupo: string;
  maquina: string;
}

export function centrosDoGrupo(grupo: string): string[] {
  const g = String(grupo ?? "").trim().toUpperCase();
  return Object.entries(CENTRO_DO_DW)
    .filter(([, gm]) => gm.toUpperCase() === g)
    .map(([centro]) => centro);
}

export function roteiroDoCadastro(
  operacoes: readonly OperacaoDoCadastro[],
  ehDeFila: (centro: string) => boolean
): { etapas: EtapaDoRoteiro[]; foraDaConta: string[] } {
  const etapas: EtapaDoRoteiro[] = [];
  const foraDaConta: string[] = [];
  for (const o of [...operacoes].sort((a, b) => a.operacao - b.operacao)) {
    const nome = `${o.operacao} ${o.nome || o.maquina}`.trim();
    const centros = centrosDoGrupo(o.grupo);
    const centro = centros.find(ehDeFila) ?? centros[0];

    if ((centro && CENTROS_DE_PREPARO.has(centro)) || /REVISAR BASE|MISTURAR/i.test(o.nome)) {
      foraDaConta.push(`${nome} (${o.maquina}): preparo da OP, não entra na fila das máquinas`);
      continue;
    }
    if (ehRevisaoFinal(o.maquina) || (centro && ehRevisaoFinal(centro))) {
      foraDaConta.push(`${nome} (${o.maquina}): revisão, somada no fim e não como fila`);
      continue;
    }
    if (!centro) {
      foraDaConta.push(`${nome} (${o.maquina}): a máquina ${o.grupo} não tem par na programação`);
      continue;
    }
    etapas.push({ seq: o.operacao, centro, maquina: o.maquina, ferramenta: "" });
  }
  return { etapas, foraDaConta };
}

export function completarPeloCadastro(
  etapas: readonly EtapaDoRoteiro[],
  doCadastro: readonly EtapaDoRoteiro[] | null | undefined
): { etapas: EtapaDoRoteiro[]; acrescentadas: EtapaDoRoteiro[] } {
  if (!doCadastro?.length || !etapas.length) return { etapas: [...etapas], acrescentadas: [] };
  const primeira = Math.min(...etapas.map((e) => e.seq));
  const centros = new Set(etapas.map((e) => e.centro.toUpperCase()));
  const antes = doCadastro.filter((e) => e.seq < primeira && !centros.has(e.centro.toUpperCase()));
  return { etapas: [...antes, ...etapas], acrescentadas: antes };
}

export function familiaDoItem(descricao: string, itensDoRetrato: readonly (readonly [string, string])[]): string | null {
  const d = normalizarNome(descricao);
  if (!d) return null;
  for (const [descr, familia] of itensDoRetrato) if (normalizarNome(descr) === d && familia) return familia;
  let melhor: string | null = null;
  for (const familia of new Set(itensDoRetrato.map(([, f]) => f))) {
    const f = normalizarNome(familia);
    if (!f || !d.startsWith(f)) continue;
    const proximo = d.charAt(f.length);
    if (proximo !== "" && proximo !== " ") continue;
    if (!melhor || f.length > normalizarNome(melhor).length) melhor = familia;
  }
  return melhor;
}

const lista = (xs: readonly string[], max = 3) =>
  xs.length <= max ? xs.join(", ") : `${xs.slice(0, max).join(", ")} e mais ${xs.length - max}`;

export function escolherRoteiro(c: {
  doItem: ReturnType<typeof roteiroMaisUsado>;
  doCadastro: { etapas: EtapaDoRoteiro[]; foraDaConta: string[]; deQuem: string; proprio: boolean } | null;
  daFamilia: (ReturnType<typeof roteiroMaisUsado> & { familia: string }) | null;
}): RoteiroEscolhido | null {
  if (c.doItem && c.doItem.etapas.length > 0) {
    const r = c.doItem;

    const { etapas, acrescentadas } = completarPeloCadastro(r.etapas, c.doCadastro?.etapas);
    const votos =
      r.votantes === 1
        ? `Caminho da última OP deste item nas fotos da programação (${r.ops[0]}).`
        : `Das últimas ${r.votantes} OPs deste item nas fotos da programação, ${r.votos} ${r.votos === 1 ? "passou" : "passaram"} por este caminho (${lista(r.ops)}).`;
    const daFrente =
      acrescentadas.length > 0
        ? ` ${acrescentadas.map((e) => `${e.seq} ${e.maquina}`).join(" e ")} ${acrescentadas.length === 1 ? "veio" : "vieram"} do cadastro do ERP: as fotos pegaram a OP já depois ${acrescentadas.length === 1 ? "dela" : "delas"}.`
        : "";
    return {
      fonte: "item",
      etapas,
      origem: r.ops,
      frase: votos + daFrente + (r.parcial && acrescentadas.length === 0 ? " Nenhuma foi vista desde o começo: pode faltar etapa que já tinha sido feita." : ""),
      foraDaConta: [],
    };
  }
  if (c.doCadastro && c.doCadastro.etapas.length > 0) {
    const r = c.doCadastro;
    return {
      fonte: "cadastro",
      etapas: r.etapas,
      origem: [r.deQuem],
      frase: r.proprio
        ? `O item não aparece nas fotos da programação: o caminho é o roteiro do cadastro do ERP do próprio item.`
        : `O item não aparece nas fotos da programação nem tem OP aberta: o caminho é o roteiro do cadastro do ERP, emprestado de ${r.deQuem}, que usa o mesmo código de roteiro.`,
      foraDaConta: r.foraDaConta,
    };
  }
  if (c.daFamilia && c.daFamilia.etapas.length > 0) {
    const r = c.daFamilia;
    return {
      fonte: "familia",
      etapas: r.etapas,
      origem: r.ops,
      frase: `Sem OP do item e sem roteiro no cadastro: o caminho é o mais usado pelas últimas OPs da família ${r.familia} (${r.votos} de ${r.votantes}: ${lista(r.ops)}). A ferramenta é a dessas OPs, não a do item.`,
      foraDaConta: [],
    };
  }
  return null;
}
