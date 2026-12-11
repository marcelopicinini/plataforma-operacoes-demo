import { ehFerramental } from "@/lib/materiais/regua";
import type { RecebidoDoErp } from "@/lib/dw/recebidos";
import { numeroDaOp } from "./laudoPorOp";

export type TipoDoRecebido = "MP Base" | "MP Acabamento" | "MP Insumo" | "Matéria-prima";

export interface ClasseDoRecebido {
  tipo: TipoDoRecebido;

  rotulo: string;
  papel: boolean;
}

const sem = (s: string | null | undefined) =>
  String(s ?? "")
    .toUpperCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

export function classeDoRecebido(r: Pick<RecebidoDoErp, "descr" | "fam" | "famDescr">): ClasseDoRecebido | null {
  const d = sem(r.descr);
  const f = sem(r.famDescr);
  if (d.startsWith("INSUMO") || f.startsWith("INSUMO")) return { tipo: "MP Insumo", rotulo: "insumo", papel: false };
  if (d.startsWith("BASE") || f.startsWith("BASE")) return { tipo: "MP Base", rotulo: "base", papel: false };
  if (d.startsWith("ACABAMENTO") || f.startsWith("ACABAMENTO")) return { tipo: "MP Acabamento", rotulo: "acabamento", papel: false };
  if (ehFerramental(d)) return { tipo: "Matéria-prima", rotulo: "ferramenta", papel: true };
  return null;
}

export function entradaAnteriorDe(r: RecebidoDoErp, janela: readonly RecebidoDoErp[], antesDaJanela: ReadonlyMap<string, string>): string | null {
  const naJanela = janela.filter((x) => x.item === r.item && x.dia < r.dia).map((x) => x.dia).sort();
  return naJanela.at(-1) ?? antesDaJanela.get(r.item) ?? null;
}

export function sugereTestar(classe: ClasseDoRecebido, entradaAnterior: string | null): boolean {
  return classe.papel ? entradaAnterior === null : true;
}

export const refDaNf = (nf: string) => `NF ${numeroDaOp(nf)}`;

export interface RegistroDoCq {
  op: string | null;
  produto: string | null;
  tipoMaterial: string | null;
  numero: string | number | null;
  ano: number | null;
  testado: boolean | null;
  criadoEm: string | null;
}

export function textoDoRegistro(e: Pick<RegistroDoCq, "numero" | "ano" | "testado" | "criadoEm">): string {
  const quando = e.criadoEm ? ` em ${e.criadoEm.slice(8, 10)}/${e.criadoEm.slice(5, 7)}` : "";
  if (e.testado !== false && e.numero) {
    const n = String(e.numero);
    return `laudo ${n}${e.ano && !n.includes("/") ? `/${e.ano}` : ""}${quando}`;
  }
  return `guardado${quando}`;
}

function qtdDoProduto(produto: string | null): number | null {
  const m = /\(QT\s*([\d.,]+)\)/i.exec(produto ?? "");
  if (!m) return null;
  const n = Number(m[1].replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${a.slice(0, 10)}T12:00:00`) - Date.parse(`${b.slice(0, 10)}T12:00:00`)) / 86_400_000);

export const FOLGA_DO_DE_PARA = { antes: 5, depois: 20 } as const;

export function registroDoRecebido(r: RecebidoDoErp, registros: readonly RegistroDoCq[]): RegistroDoCq | null {
  const nf = numeroDaOp(r.nf);
  const descr = sem(r.descr);
  const candidatos = registros.filter((e) => {
    if (sem(e.tipoMaterial) === "PRODUZIDO") return false;
    const op = sem(e.op);
    if (op.startsWith("NF") && numeroDaOp(op) === nf) return sem(e.produto).startsWith(descr);
    if (!descr || !sem(e.produto).startsWith(descr) || !e.criadoEm) return false;
    const q = qtdDoProduto(e.produto);
    if (q === null || Math.abs(q - r.qtd) > Math.max(1, r.qtd * 0.01)) return false;
    const d = diasEntre(e.criadoEm, r.dia);
    return d >= -FOLGA_DO_DE_PARA.antes && d <= FOLGA_DO_DE_PARA.depois;
  });

  return candidatos.sort((a, b) => Number(b.testado !== false && !!b.numero) - Number(a.testado !== false && !!a.numero))[0] ?? null;
}

export interface RecebidoParaOCq extends RecebidoDoErp {
  classe: ClasseDoRecebido;
  entradaAnterior: string | null;
  testar: boolean;
  registro: RegistroDoCq | null;
}

export function montarRecebidos(
  linhas: readonly RecebidoDoErp[],
  antesDaJanela: ReadonlyMap<string, string>,
  registros: readonly RegistroDoCq[]
): RecebidoParaOCq[] {
  const out: RecebidoParaOCq[] = [];
  for (const r of linhas) {
    const classe = classeDoRecebido(r);
    if (!classe) continue;
    const entradaAnterior = entradaAnteriorDe(r, linhas, antesDaJanela);
    out.push({ ...r, classe, entradaAnterior, testar: sugereTestar(classe, entradaAnterior), registro: registroDoRecebido(r, registros) });
  }
  return out.sort((a, b) => Number(!!a.registro) - Number(!!b.registro) || b.dia.localeCompare(a.dia) || a.nf.localeCompare(b.nf) || a.item.localeCompare(b.item));
}
