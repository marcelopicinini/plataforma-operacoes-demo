"use client";

import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import Alternancia from "./Alternancia";

export default function GuardaTv({ maquina }: { maquina: string }) {
  const acesso = useAcessoDaTela("pcp.tv", ["admin"]);

  if (!acesso.carregado) {
    return (
      <div className="flex h-screen flex-1 items-center justify-center bg-slate-950 text-3xl text-slate-500">
        Carregando…
      </div>
    );
  }
  if (!acesso.podeVer) {
    return (
      <div className="flex h-screen flex-1 items-center justify-center bg-slate-950 px-10 text-center text-2xl text-slate-400">
        Esta conta não vê a Gestão à vista na planta. Peça ao administrador para pô-la no grupo do painel da planta.
      </div>
    );
  }

  return <Alternancia maquina={maquina} />;
}
