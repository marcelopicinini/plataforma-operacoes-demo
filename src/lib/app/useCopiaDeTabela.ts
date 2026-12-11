"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { registrarSeLento } from "@/lib/telemetria/registrarNaTela";
import { apagarCopiasDeOutros, gravarCopia, lerCopia } from "./copiaLocal";
import { filtroDepoisDe, lerPorCursor } from "./lerPorCursor";
import {
  chaveDaCopia,
  conferirExistentes,
  desdeQuandoPedir,
  faltaColuna,
  linhasDaGuardada,
  maisNovo,
  mesclar,
  precisaConferir,
  remendar as remendarLinhas,
  tirar as tirarLinha,
  type CopiaGuardada,
  type DefinicaoDaCopia,
  type LinhaDaCopia,
} from "./copiaDeTabela";

const POR_PAGINA = 1000;
const PAGINAS_POR_LEVA = 4;

const SINCRONIZAR_A_CADA_MS = 5 * 60 * 1000;

export type FaseDaCopia = "abrindo" | "sem" | "baixando" | "pronta" | "indisponivel";

export interface EstadoDaCopia<T> {
  fase: FaseDaCopia;
  linhas: T[] | null;
  progresso: { lidas: number; total: number } | null;
  baixadaEm: string | null;
  sincronizadaEm: string | null;
  erro: string | null;
}

type ErroDoBanco = { code?: string; message: string };
type Resposta = { data: unknown[] | null; error: ErroDoBanco | null };
type Sb = ReturnType<typeof criarClienteNavegador>;

function consulta(sb: Sb, def: DefinicaoDaCopia, colunas: string, opcoes?: { count: "exact"; head: true }) {
  let q = sb.from(def.tabela).select(colunas, opcoes);
  for (const f of def.filtro ?? []) q = q.eq(f.coluna, f.valor);
  return q;
}

async function lerTudo(
  montar: (de: number, ate: number) => PromiseLike<Resposta>,
  total: number,
  aoAvancar?: (lidas: number) => void
): Promise<{ ok: true; linhas: unknown[] } | { ok: false; erro: ErroDoBanco }> {
  const linhas: unknown[] = [];
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  for (let inicio = 0; inicio < paginas; inicio += PAGINAS_POR_LEVA) {
    const nesta = Math.min(PAGINAS_POR_LEVA, paginas - inicio);
    const leva = await Promise.all(
      Array.from({ length: nesta }, (_, i) => montar((inicio + i) * POR_PAGINA, (inicio + i + 1) * POR_PAGINA - 1))
    );
    for (const r of leva) {
      if (r.error) return { ok: false, erro: r.error };
      linhas.push(...(r.data ?? []));
    }
    aoAvancar?.(linhas.length);
  }
  return { ok: true, linhas };
}

export function useCopiaDeTabela<T extends LinhaDaCopia>(
  def: DefinicaoDaCopia,
  {
    automatico,
    esperaAntesDeBaixarMs = 1500,
  }: {

    automatico: boolean;

    esperaAntesDeBaixarMs?: number;
  }
) {
  const [estado, setEstado] = useState<EstadoDaCopia<T>>({ fase: "abrindo", linhas: null, progresso: null, baixadaEm: null, sincronizadaEm: null, erro: null });
  const copia = useRef<CopiaGuardada<T> | null>(null);
  const chave = useRef<string | null>(null);
  const ocupado = useRef(false);

  const naFila = useRef(false);

  const remendadas = useRef(new Set<string>());
  const sincronizarRef = useRef<() => Promise<void>>(async () => {});

  const publicar = useCallback((c: CopiaGuardada<T>, sincronizadaEm: string | null) => {
    copia.current = c;
    setEstado({ fase: "pronta", linhas: c.linhas, progresso: null, baixadaEm: c.baixadaEm, sincronizadaEm, erro: null });
  }, []);

  const liberar = useCallback(() => {
    ocupado.current = false;
    if (naFila.current) {
      naFila.current = false;
      void sincronizarRef.current();
    }
  }, []);

  const baixar = useCallback(async () => {
    if (ocupado.current || !chave.current) return;
    ocupado.current = true;
    const inicio = Date.now();
    try {
      const sb = criarClienteNavegador();
      const contagem = await consulta(sb, def, "id", { count: "exact", head: true });
      if (contagem.error) {
        setEstado((e) => ({ ...e, fase: copia.current ? "pronta" : "sem", erro: contagem.error!.message }));
        return;
      }
      const total = contagem.count ?? 0;
      setEstado((e) => ({ ...e, fase: "baixando", progresso: { lidas: 0, total }, erro: null }));
      const r = await lerTudo(
        (de, ate) => consulta(sb, def, def.colunas).order("id", { ascending: true }).range(de, ate) as unknown as PromiseLike<Resposta>,
        total,
        (lidas) => setEstado((e) => ({ ...e, progresso: { lidas, total } }))
      );
      if (!r.ok) {
        if (faltaColuna(r.erro)) {
          setEstado((e) => ({ ...e, fase: "indisponivel", progresso: null, erro: null }));
          return;
        }
        setEstado((e) => ({ ...e, fase: copia.current ? "pronta" : "sem", progresso: null, erro: r.erro.message }));
        return;
      }
      const linhas = r.linhas as T[];
      const agora = new Date().toISOString();
      const nova: CopiaGuardada<T> = { versao: def.versao, linhas, ate: maisNovo(linhas), conferidaEm: agora, baixadaEm: agora };
      await gravarCopia(chave.current, nova);
      publicar(nova, agora);
      registrarSeLento(def.tela, inicio, { acao: "baixar copia", linhas: linhas.length });
    } finally {
      liberar();
    }
  }, [def, publicar, liberar]);

  const sincronizar = useCallback(async () => {
    if (!copia.current || !chave.current) return;
    if (ocupado.current) {
      naFila.current = true;
      return;
    }
    ocupado.current = true;
    remendadas.current = new Set();
    try {
      const sb = criarClienteNavegador();
      const c = copia.current;
      const desde = desdeQuandoPedir(c.ate);

      const mudou = await lerPorCursor<T>((depoisDe, porPagina) => {
        let q = consulta(sb, def, def.colunas);
        if (desde) q = q.gt("atualizado_em", desde);
        if (depoisDe) q = q.or(filtroDepoisDe(depoisDe));
        return q
          .order("atualizado_em", { ascending: true })
          .order("id", { ascending: true })
          .limit(porPagina) as unknown as PromiseLike<Resposta>;
      });
      if (!mudou.ok) {
        if (!faltaColuna(mudou.erro)) setEstado((e) => ({ ...e, erro: `Não consegui atualizar a cópia: ${mudou.erro.message}` }));
        return;
      }
      const chegaram = mudou.linhas;
      let existentes: Set<string> | null = null;
      const faltantes: T[] = [];

      if (precisaConferir(c.conferidaEm)) {
        const contagem = await consulta(sb, def, "id", { count: "exact", head: true });
        if (!contagem.error) {
          const ids = await lerTudo(
            (de, ate) => consulta(sb, def, "id").order("id", { ascending: true }).range(de, ate) as unknown as PromiseLike<Resposta>,
            contagem.count ?? 0
          );
          if (ids.ok) {
            existentes = new Set((ids.linhas as { id: string }[]).map((x) => x.id));
            const faltando = conferirExistentes(mesclar(c.linhas, chegaram).linhas, existentes).faltando;
            for (let i = 0; i < faltando.length; i += 200) {
              const lote = await consulta(sb, def, def.colunas).in("id", faltando.slice(i, i + 200));
              if (!lote.error) faltantes.push(...((lote.data ?? []) as unknown as T[]));
            }
          }
        }
      }

      const atual = copia.current ?? c;
      const frescas = (xs: T[]) => xs.filter((x) => !remendadas.current.has(x.id));
      let linhas = mesclar(atual.linhas, frescas(chegaram)).linhas;
      let conferidaEm = atual.conferidaEm;
      if (existentes) {
        linhas = mesclar(conferirExistentes(linhas, existentes).linhas, frescas(faltantes)).linhas;
        conferidaEm = new Date().toISOString();
      }
      const nova: CopiaGuardada<T> = { ...atual, linhas, ate: maisNovo(linhas) ?? atual.ate, conferidaEm };
      await gravarCopia(chave.current, nova);
      publicar(nova, new Date().toISOString());
    } finally {
      liberar();
    }
  }, [def, publicar, liberar]);

  useEffect(() => {
    sincronizarRef.current = sincronizar;
  }, [sincronizar]);

  const trocarNaHora = useCallback((id: string, nova: CopiaGuardada<T>) => {
    remendadas.current.add(id);
    copia.current = nova;
    setEstado((e) => ({ ...e, linhas: nova.linhas }));
    if (chave.current) void gravarCopia(chave.current, nova);
  }, []);

  const remendar = useCallback(
    (id: string, campos: Partial<T>): boolean => {
      const c = copia.current;
      if (!c || !chave.current) return false;
      trocarNaHora(id, { ...c, linhas: remendarLinhas(c.linhas, id, campos) });
      return true;
    },
    [trocarNaHora]
  );

  const tirar = useCallback(
    (id: string): boolean => {
      const c = copia.current;
      if (!c || !chave.current) return false;
      trocarNaHora(id, { ...c, linhas: tirarLinha(c.linhas, id) });
      return true;
    },
    [trocarNaHora]
  );

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const { data } = await criarClienteNavegador().auth.getUser();
      const usuario = data?.user?.id;
      if (!vivo) return;
      if (!usuario) {
        setEstado((e) => ({ ...e, fase: "indisponivel" }));
        return;
      }
      chave.current = chaveDaCopia(def.prefixo, usuario);

      void apagarCopiasDeOutros(usuario);
      const guardada = await lerCopia<unknown>(chave.current);
      if (!vivo) return;
      const linhas = linhasDaGuardada<T>(guardada, def.versao);
      if (linhas) {
        const g = guardada as Partial<CopiaGuardada<T>>;
        publicar({ versao: def.versao, linhas, ate: g.ate ?? maisNovo(linhas), conferidaEm: g.conferidaEm ?? null, baixadaEm: g.baixadaEm ?? new Date().toISOString() }, null);
        void sincronizar();
      } else {
        setEstado((e) => ({ ...e, fase: "sem" }));
        if (automatico) window.setTimeout(() => vivo && void baixar(), esperaAntesDeBaixarMs);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [def, automatico, esperaAntesDeBaixarMs, baixar, sincronizar, publicar]);

  useEffect(() => {
    const aoVoltar = () => {
      if (document.visibilityState === "visible") void sincronizar();
    };
    const timer = window.setInterval(aoVoltar, SINCRONIZAR_A_CADA_MS);
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [sincronizar]);

  return { ...estado, baixar, sincronizar, remendar, tirar };
}
