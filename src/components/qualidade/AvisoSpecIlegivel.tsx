"use client";

import { usePermissoes } from "@/lib/perfil/usePermissoes";
import { useSpecIlegivel } from "@/lib/qualidade/useSpecIlegivel";
import { podeCorrigir, resumoDoAchado } from "@/lib/qualidade/specIlegivel";
import { botao, Chip, Secao } from "@/components/ui/base";

export default function AvisoSpecIlegivel() {
  const { carregado, podeEditar } = usePermissoes();
  const ligado = carregado && podeCorrigir(podeEditar);
  if (!ligado) return null;
  return <QuadroDoAviso />;
}

function QuadroDoAviso() {
  const { achado } = useSpecIlegivel(true);
  if (!achado) return null;
  const r = resumoDoAchado(achado, 7);
  if (r.medicoes === 0) return null;

  return (
    <div className="mb-6">
      <Secao
        titulo="Especificação que o sistema não consegue ler"
        explica="Medição sem veredito não reprova: o laudo sai Aprovado sem ninguém ter olhado. A lista mostra cada laudo que precisa de correção."
      >
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2 pt-2 text-sm text-slate-700 dark:text-slate-300">
          <p>
            <strong className="text-lg tabular-nums text-rose-700 dark:text-rose-400">{r.laudos.toLocaleString("pt-BR")}</strong>{" "}
            laudo(s) com medição sem veredito
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            {r.medicoes.toLocaleString("pt-BR")} medições em {r.grupos.toLocaleString("pt-BR")} especificação(ões) diferentes
          </p>
          {r.laudosRecentes > 0 && <Chip rotulo={`${r.laudosRecentes} laudo(s) nos últimos 7 dias`} tom="espera" />}
        </div>
      </Secao>
    </div>
  );
}
