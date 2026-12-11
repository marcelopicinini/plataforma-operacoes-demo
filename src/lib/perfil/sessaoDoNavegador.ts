"use client";

import { criarClienteNavegador } from "@/lib/supabase/client";

export type PapelDaSessao = "admin" | "gestor" | "engenharia" | "pcp" | "consulta" | "manutencao";

export interface LinhaDePermissao {
  recurso: string;
  ver: boolean;
  editar: boolean;
}

export interface SessaoDaPlataforma {

  usuarioId: string | null;

  email: string | null;

  nomeCadastrado: string | null;
  papel: PapelDaSessao | null;
  deveTrocarSenha: boolean;

  liberado: boolean;

  grupoId: string | null;
  temGrupo: boolean;
  permissoes: LinhaDePermissao[];
}

const INDISPONIVEL = ["42P01", "PGRST205", "42501", "42703"];

const COLUNA_AUSENTE = "42703";

const VAZIA: SessaoDaPlataforma = {
  usuarioId: null,
  email: null,
  nomeCadastrado: null,
  papel: null,
  deveTrocarSenha: false,
  liberado: true,
  grupoId: null,
  temGrupo: false,
  permissoes: [],
};

let emCurso: Promise<SessaoDaPlataforma> | null = null;

const ouvintes = new Set<(s: SessaoDaPlataforma) => void>();

let ultima: SessaoDaPlataforma | null = null;
let ligadoAoSupabase = false;

async function resolver(): Promise<SessaoDaPlataforma> {
  const supabase = criarClienteNavegador();

  const { data: sessao } = await supabase.auth.getSession();
  const id = sessao.session?.user?.id ?? null;
  const email = sessao.session?.user?.email ?? null;
  if (!id) return { ...VAZIA };

  const buscar = (colunas: string) => supabase.from("perfis").select(colunas).eq("id", id).single();

  let { data: perfil, error } = await buscar("papel, senha_temporaria_em, liberado, grupo_id, nome");
  if (error?.code === COLUNA_AUSENTE) ({ data: perfil, error } = await buscar("papel, senha_temporaria_em, liberado, grupo_id"));
  if (error?.code === COLUNA_AUSENTE) ({ data: perfil, error } = await buscar("papel, senha_temporaria_em, liberado"));
  if (error?.code === COLUNA_AUSENTE) ({ data: perfil, error } = await buscar("papel, senha_temporaria_em"));
  if (error?.code === COLUNA_AUSENTE) ({ data: perfil, error } = await buscar("papel"));

  const linha = perfil as {
    papel?: string;
    senha_temporaria_em?: string | null;
    liberado?: boolean;
    grupo_id?: string | null;
    nome?: string | null;
  } | null;

  const base: SessaoDaPlataforma = {
    usuarioId: id,
    email,
    nomeCadastrado: linha?.nome ?? null,
    papel: (linha?.papel as PapelDaSessao) ?? null,
    deveTrocarSenha: Boolean(linha?.senha_temporaria_em),

    liberado: linha?.liberado ?? true,
    grupoId: linha?.grupo_id ?? null,
    temGrupo: false,
    permissoes: [],
  };

  if (!base.grupoId) {
    if (error && !INDISPONIVEL.includes(error.code ?? "")) console.warn("permissões:", error.message);
    return base;
  }

  const r = await supabase.from("grupo_permissao").select("recurso, ver, editar").eq("grupo_id", base.grupoId);
  if (r.error) {
    if (!INDISPONIVEL.includes(r.error.code ?? "")) console.warn("permissões:", r.error.message);
    return base;
  }
  return { ...base, temGrupo: true, permissoes: (r.data ?? []) as LinhaDePermissao[] };
}

function ligarAoSupabase(): void {
  if (ligadoAoSupabase) return;
  ligadoAoSupabase = true;
  try {
    const supabase = criarClienteNavegador();
    supabase.auth.onAuthStateChange((_evento, sessao) => {
      const agora = sessao?.user?.id ?? null;

      if (ultima === null) return;
      if (ultima.usuarioId === agora) return;
      esquecerSessao();
    });
  } catch {

  }
}

export function lerSessao(): Promise<SessaoDaPlataforma> {
  ligarAoSupabase();
  if (!emCurso) {
    emCurso = resolver()
      .then((s) => {
        ultima = s;
        for (const f of ouvintes) f(s);
        return s;
      })
      .catch((e) => {

        emCurso = null;
        throw e;
      });
  }
  return emCurso;
}

export function esquecerSessao(): void {
  emCurso = null;
  ultima = null;

  void lerSessao();
}

export function sessaoConhecida(): SessaoDaPlataforma | null {
  return ultima;
}

export function ouvirSessao(f: (s: SessaoDaPlataforma) => void): () => void {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}

export function zerarParaTeste(): void {
  emCurso = null;
  ultima = null;
  ouvintes.clear();
  ligadoAoSupabase = false;
}
