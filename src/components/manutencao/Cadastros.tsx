"use client";

import { Carregando } from "@/components/ui/base";
import { useState } from "react";
import { EH_ADMIN_OU_GESTOR, usePapel } from "@/lib/perfil/usePapel";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import CadastroTecnicos from "./CadastroTecnicos";
import CadastroEquipamentos from "./CadastroEquipamentos";

type Aba = "tecnicos" | "equipamentos";

export default function Cadastros() {
  const { carregado } = usePapel();
  const acesso = useAcessoDaTela("manutencao.cadastros", EH_ADMIN_OU_GESTOR);
  const [aba, setAba] = useState<Aba>("tecnicos");

  if (!carregado) {
    return <Carregando />;
  }

  if (!acesso.podeVer) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        Os cadastros são de administrador e gestor.
      </p>
    );
  }

  const abas: { id: Aba; rotulo: string; sub: string }[] = [
    { id: "tecnicos", rotulo: "Técnicos", sub: "quem está na equipe hoje" },
    { id: "equipamentos", rotulo: "Equipamentos", sub: "as máquinas e seus apelidos" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {abas.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => setAba(a.id)}
            aria-pressed={aba === a.id}
            className={`rounded-lg border px-4 py-2 text-left transition ${
              aba === a.id
                ? "border-teal-500 bg-teal-50 dark:bg-teal-500/10"
                : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950"
            }`}
          >
            <span
              className={`block text-sm font-medium ${
                aba === a.id
                  ? "text-teal-700 dark:text-teal-300"
                  : "text-slate-700 dark:text-slate-200"
              }`}
            >
              {a.rotulo}
            </span>
            <span className="block text-xs text-slate-400">{a.sub}</span>
          </button>
        ))}
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        {aba === "tecnicos" ? (
          <CadastroTecnicos />
        ) : (

          <CadastroEquipamentos />
        )}
      </section>
    </div>
  );
}
