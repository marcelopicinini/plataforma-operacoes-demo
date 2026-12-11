import type { SupabaseClient } from "@supabase/supabase-js";
import type { Aviso } from "../avisos/tipos";
import type { Pendencia } from "../pendencias/tipos";
import type { ItemDaPlataforma } from "./semana";

export interface LinhaPuxada {
  usuario_id: string;
  titulo: string;
  nota: string | null;

  data: null;
  origem_tabela: string;
  origem_id: string;
}

export function linhaPuxada(item: ItemDaPlataforma, usuarioId: string): LinhaPuxada {
  const titulo = item.titulo.trim();
  const texto = (item.texto ?? "").trim();
  return {
    usuario_id: usuarioId,
    titulo: titulo || texto || `Tarefa puxada de ${item.origem.tabela}`,
    nota: titulo ? texto || null : null,
    data: null,
    origem_tabela: item.origem.tabela,
    origem_id: item.origem.id,
  };
}

export function itemDoAviso(a: Aviso): ItemDaPlataforma {
  return {
    titulo: a.titulo,
    texto: a.texto,
    caminho: a.caminho ?? "/",
    origem:
      a.origem_tabela && a.origem_id
        ? { tabela: a.origem_tabela, id: a.origem_id }
        : { tabela: "aviso", id: a.id },
  };
}

function chaveDaPendencia(id: string): string {
  const p = id.indexOf(":");
  return p >= 0 ? id.slice(p + 1) : id;
}

export function itemDaPendencia(p: Pendencia): ItemDaPlataforma {
  const origem =
    p.modulo === "manutencao"
      ? { tabela: "manutencao_chamados", id: chaveDaPendencia(p.id) }
      : { tabela: "pendencia", id: p.id };
  return {
    titulo: `${p.verbo} ${p.alvo}`.trim(),
    texto: p.detalhe.trim() || null,
    caminho: p.link,
    origem,
  };
}

export type ResultadoDoPuxar =
  | { ok: true; jaEstava: boolean }
  | { ok: false; motivo: "sem_migracao" | "sem_sessao" | "banco"; mensagem: string };

const SEM_MIGRACAO = new Set(["PGRST205", "42P01", "42501"]);

function interpretarErro(e: { code?: string; message?: string } | null): ResultadoDoPuxar {
  if (e?.code && SEM_MIGRACAO.has(e.code)) {
    return { ok: false, motivo: "sem_migracao", mensagem: "rode a migração 94" };
  }
  return { ok: false, motivo: "banco", mensagem: e?.message || "o banco não respondeu" };
}

export async function puxarParaMinhaSemana(
  sb: SupabaseClient,
  item: ItemDaPlataforma
): Promise<ResultadoDoPuxar> {
  const { data: u } = await sb.auth.getUser();
  const meuId = u.user?.id;

  if (!meuId) {
    return { ok: false, motivo: "sem_sessao", mensagem: "sessão expirada, entre de novo" };
  }

  const existe = await sb
    .from("tarefa_pessoal")
    .select("id")
    .eq("origem_tabela", item.origem.tabela)
    .eq("origem_id", item.origem.id)
    .is("feita_em", null)
    .limit(1);
  if (existe.error) return interpretarErro(existe.error);
  if ((existe.data ?? []).length > 0) return { ok: true, jaEstava: true };

  const { error } = await sb.from("tarefa_pessoal").insert(linhaPuxada(item, meuId));

  if (error?.code === "23505") return { ok: true, jaEstava: true };
  if (error) return interpretarErro(error);
  return { ok: true, jaEstava: false };
}

export interface DesfechoDoPuxe {
  frase: string;

  deuCerto: boolean;
}

export function desfechoDoPuxe(r: ResultadoDoPuxar): DesfechoDoPuxe {
  if (r.ok) {
    return r.jaEstava
      ? { frase: "já está na sua semana", deuCerto: true }
      : { frase: "na sua semana ✓", deuCerto: true };
  }
  if (r.motivo === "sem_migracao") return { frase: "rode a migração 94", deuCerto: false };
  if (r.motivo === "sem_sessao") return { frase: r.mensagem, deuCerto: false };
  return { frase: `não consegui gravar: ${r.mensagem}`, deuCerto: false };
}
