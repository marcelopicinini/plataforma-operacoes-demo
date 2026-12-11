import { criarClienteNavegador } from "@/lib/supabase/client";
import { mensagemErroBanco } from "@/lib/supabase/erros";
import { nomeDoEmail } from "@/lib/perfil/useMeuNome";
import { CANAIS, MOTIVOS, TAMANHOS_PROVA, nomeDaFicha, type Ficha } from "./tipos";

export const CAMPOS_EDITAVEIS = [
  { id: "cliente", rotulo: "Cliente", tipo: "texto", obrigatorio: true },
  { id: "marca", rotulo: "Marca", tipo: "texto" },
  { id: "representante", rotulo: "Representante", tipo: "texto" },
  { id: "solicitante", rotulo: "Solicitante (no cliente)", tipo: "texto" },
  { id: "canal_venda", rotulo: "Canal / unidade", tipo: "opcoes", opcoes: CANAIS },
  { id: "motivo", rotulo: "Motivo", tipo: "opcoes", opcoes: MOTIVOS.map((m) => m.rotulo), obrigatorio: true },
  { id: "produto", rotulo: "Família / produto", tipo: "texto", obrigatorio: true },
  { id: "geometria", rotulo: "Geometria", tipo: "texto" },
  { id: "familia_base", rotulo: "Liga", tipo: "texto" },
  { id: "variante_comercial", rotulo: "Variante comercial", tipo: "texto", obrigatorio: true },
  { id: "dp", rotulo: "DP", tipo: "texto" },

  { id: "item", rotulo: "Item ERP (largura cheia)", tipo: "texto" },
  { id: "item_meia", rotulo: "Item ERP (lote parcial)", tipo: "texto" },
  { id: "qtd_prancheta", rotulo: "Pranchetas", tipo: "numero" },
  { id: "qtd_provas", rotulo: "Peças", tipo: "numero" },
  { id: "tamanho_provas", rotulo: "Tamanho das peças", tipo: "opcoes", opcoes: TAMANHOS_PROVA },
  { id: "data_solicitada", rotulo: "Data pedida pelo cliente", tipo: "data" },
  { id: "urgente", rotulo: "Urgente", tipo: "sim_nao" },
  { id: "motivo_situacao", rotulo: "Motivo da situação", tipo: "texto" },
  { id: "observacoes", rotulo: "Observações", tipo: "longo" },
] as const satisfies readonly {
  id: keyof Ficha;
  rotulo: string;
  tipo: "texto" | "longo" | "data" | "numero" | "opcoes" | "sim_nao";
  opcoes?: readonly string[];
  obrigatorio?: boolean;
}[];

export type CampoEditavel = (typeof CAMPOS_EDITAVEIS)[number]["id"];

export const CAMPOS_PROTEGIDOS = [
  "estado",
  "desfecho",
  "versao",
  "seq",
  "entrada_em",
  "eng_inicio",
  "eng_fim",
  "enviada_em",
  "retorno_em",
] as const;

export interface Mudanca {
  campo: CampoEditavel;
  rotulo: string;
  de: string;
  para: string;
}

const texto = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());

export function mudancasDe(ficha: Ficha, novos: Partial<Record<CampoEditavel, string>>): Mudanca[] {
  const fora: Mudanca[] = [];
  for (const campo of CAMPOS_EDITAVEIS) {
    if (!(campo.id in novos)) continue;
    const de = texto((ficha as unknown as Record<string, unknown>)[campo.id]);
    const para = texto(novos[campo.id]);
    if (de === para) continue;
    fora.push({ campo: campo.id, rotulo: campo.rotulo, de, para });
  }
  return fora;
}

export function faltamObrigatorios(
  ficha: Ficha,
  novos: Partial<Record<CampoEditavel, string>>
): string[] {
  return CAMPOS_EDITAVEIS.filter((c) => "obrigatorio" in c && c.obrigatorio)
    .filter((c) => {
      const valor = c.id in novos ? texto(novos[c.id]) : texto((ficha as unknown as Record<string, unknown>)[c.id]);
      return valor === "";
    })
    .map((c) => c.rotulo);
}

export function resumoDasMudancas(mudancas: Mudanca[]): string {
  return mudancas
    .map((m) => `${m.rotulo}: ${m.de === "" ? "(vazio)" : m.de} > ${m.para === "" ? "(vazio)" : m.para}`)
    .join(" · ");
}

const TIPO_DO_CAMPO = new Map<string, string>(CAMPOS_EDITAVEIS.map((c) => [c.id, c.tipo]));

export function valorParaOBanco(campo: CampoEditavel, texto: string): unknown {
  const tipo = TIPO_DO_CAMPO.get(campo);
  if (tipo === "sim_nao") return texto === "true" || texto === "sim";
  if (texto === "") return null;
  if (tipo === "numero") {
    const n = Number(texto.replace(",", "."));
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  return texto;
}

export function errosDeValor(novos: Partial<Record<CampoEditavel, string>>): string[] {
  const erros: string[] = [];
  for (const c of CAMPOS_EDITAVEIS) {
    if (c.tipo !== "numero" || !(c.id in novos)) continue;
    const t = (novos[c.id] ?? "").trim();
    if (t === "") continue;
    const n = Number(t.replace(",", "."));
    if (!Number.isFinite(n) || n < 0) erros.push(`${c.rotulo} precisa ser um número maior ou igual a zero`);
  }
  return erros;
}

export const CAMPOS_DA_FICHA = ["variante_comercial", "cliente", "marca"] as const;

export async function salvarEdicao(
  ficha: Ficha,
  novos: Partial<Record<CampoEditavel, string>>
): Promise<{ erro: string | null; mudancas: Mudanca[]; irmas: number }> {
  const faltam = faltamObrigatorios(ficha, novos);
  if (faltam.length > 0) {
    return { erro: `Faltou preencher: ${faltam.join(", ")}.`, mudancas: [], irmas: 0 };
  }
  const tortos = errosDeValor(novos);
  if (tortos.length > 0) return { erro: tortos.join("; ") + ".", mudancas: [], irmas: 0 };

  const mudancas = mudancasDe(ficha, novos);
  if (mudancas.length === 0) return { erro: null, mudancas: [], irmas: 0 };

  const supabase = criarClienteNavegador();
  const agora = new Date().toISOString();
  const campos: Record<string, unknown> = { atualizado_em: agora };
  for (const m of mudancas) campos[m.campo] = valorParaOBanco(m.campo, m.para);

  const { data: gravadas, error } = await supabase.from("projetos_ficha").update(campos).eq("id", ficha.id).select("id");
  if (error) {
    return { erro: mensagemErroBanco(error, "Não consegui salvar a edição"), mudancas: [], irmas: 0 };
  }
  if (!gravadas || gravadas.length === 0) {
    return { erro: "A ficha não foi alterada: seu grupo não tem permissão de editar o histórico.", mudancas: [], irmas: 0 };
  }

  const irmasTocadas = new Map<string, string[]>();
  const daFicha = mudancas.filter((m) => (CAMPOS_DA_FICHA as readonly string[]).includes(m.campo));
  for (const m of daFicha) {
    const antigo = (ficha as unknown as Record<string, unknown>)[m.campo];
    let q = supabase
      .from("projetos_ficha")
      .update({ [m.campo]: valorParaOBanco(m.campo, m.para), atualizado_em: agora })
      .eq("ficha", ficha.ficha)
      .neq("id", ficha.id);
    q = antigo === null || antigo === undefined || antigo === "" ? q.is(m.campo, null) : q.eq(m.campo, antigo as string);
    const r = await q.select("id");
    if (r.error) {
      return {
        erro: `A ficha ${nomeDaFicha(ficha)} mudou, mas as outras linhas da ficha ${ficha.ficha} não (${m.rotulo}): ${mensagemErroBanco(r.error, "erro ao propagar")}`,
        mudancas,
        irmas: 0,
      };
    }
    for (const l of (r.data ?? []) as { id: string }[]) {
      irmasTocadas.set(l.id, [...(irmasTocadas.get(l.id) ?? []), `${m.rotulo}: "${m.de}" → "${m.para}"`]);
    }
  }
  const irmas = irmasTocadas.size;
  if (irmas > 0) {
    try {
      const { data: sessao } = await supabase.auth.getUser();
      const quem = {
        por: sessao.user?.id ?? null,
        por_nome: nomeDoEmail(sessao.user?.email) ?? sessao.user?.email ?? null,
      };
      await Promise.all(
        [...irmasTocadas.entries()].map(([id, o]) =>
          supabase.from("projetos_ficha_evento").insert({
            ficha_id: id,
            evento: "editada",
            ...quem,
            detalhe: `${o.join("; ")} (junto com a ficha ${nomeDaFicha(ficha)})`,
          })
        )
      );
    } catch {

    }
  }

  try {
    const { data: sessao } = await supabase.auth.getUser();
    await supabase.from("projetos_ficha_evento").insert({
      ficha_id: ficha.id,
      evento: "editada",
      por: sessao.user?.id ?? null,
      por_nome: nomeDoEmail(sessao.user?.email) ?? sessao.user?.email ?? null,
      detalhe: resumoDasMudancas(mudancas),
    });
  } catch {

  }

  return { erro: null, mudancas, irmas };
}
