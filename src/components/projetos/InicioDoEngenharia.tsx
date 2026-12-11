"use client";

import CartaoDeAtalho from "@/components/layout/CartaoDeAtalho";
import { GRADE } from "@/components/layout/Pagina";
import ResumoDoEngenharia from "@/components/projetos/ResumoDoEngenharia";
import { usePermissoes } from "@/lib/perfil/usePermissoes";
import { filtrarPorAcesso } from "@/lib/perfil/visibilidade";
import { recursoIdPorCaminho } from "@/lib/perfil/catalogo";
import { ATALHOS_DO_ENGENHARIA, GRUPOS_DO_INICIO } from "@/lib/projetos/inicioDoEngenharia";

export default function InicioDoEngenharia() {
  const { carregado, podeVer } = usePermissoes();
  const cartoes = filtrarPorAcesso(ATALHOS_DO_ENGENHARIA, {
    carregado,
    podeVer,
    recursoDe: (a) => recursoIdPorCaminho(a.caminho),
  });

  return (
    <>

      <ResumoDoEngenharia />

      {GRUPOS_DO_INICIO.map((g) => {
        const doGrupo = cartoes.filter((a) => a.grupo === g.id);
        if (doGrupo.length === 0) return null;
        return (
          <section key={g.id} className="mt-5 first:mt-0">
            <header className="mb-2">
              <h2 className="text-sm font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-300">{g.titulo}</h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{g.explica}</p>
            </header>
            <div className={GRADE.atalhos}>
              {doGrupo.map((a) => (
                <CartaoDeAtalho key={a.caminho} caminho={a.caminho} titulo={a.titulo} descricao={a.descricao} />
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
