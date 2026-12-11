"use client";

import { useEffect, useState } from "react";
import { estadoDoCorpo } from "@/lib/cache/estado";
import { telaVisivel } from "@/lib/app/telaVisivel";
import { dataHoraBr } from "@/lib/formato";

const ESPERA_MS = 20_000;
const MAXIMO_DE_REPEDIDOS = 3;

export default function EstadoDoErp({
  corpo,
  recarregar,
  className = "",
}: {

  corpo: unknown;

  recarregar?: () => void;
  className?: string;
}) {
  const estado = estadoDoCorpo(corpo);
  const atualizando = Boolean(estado?.atualizando);
  const retrato = estado?.lidoEm ?? null;
  const [contagem, setContagem] = useState<{ retrato: string | null; n: number }>({ retrato: null, n: 0 });
  const repedidos = contagem.retrato === retrato ? contagem.n : 0;

  useEffect(() => {
    if (!atualizando || !recarregar || repedidos >= MAXIMO_DE_REPEDIDOS) return;
    const t = setTimeout(() => {
      setContagem((c) => (c.retrato === retrato ? { retrato, n: c.n + 1 } : { retrato, n: 1 }));

      if (telaVisivel()) recarregar();
    }, ESPERA_MS);
    return () => clearTimeout(t);
  }, [atualizando, recarregar, repedidos, retrato]);

  if (!estado || (!estado.atualizando && !estado.aviso && !estado.deLeituraAnterior)) return null;

  const ultima = `última atualização em ${dataHoraBr(estado.lidoEm, "data desconhecida").replace(", ", " às ")}`;

  if (estado.deLeituraAnterior) {
    return (
      <span className={`text-amber-700 dark:text-amber-400 ${className}`} title={estado.aviso ? `Motivo: ${estado.aviso}` : "A consulta mudou de versão e ainda não foi relida de dentro da fábrica."}>
        ERP não atualizado; {ultima}. Campos novos podem aparecer em branco.
      </span>
    );
  }

  if (estado.aviso) {
    return (
      <span className={`text-amber-700 dark:text-amber-400 ${className}`} title={`Motivo: ${estado.aviso}`}>
        ERP não atualizado; {ultima}.
      </span>
    );
  }
  const demorando = Boolean(recarregar) && repedidos >= MAXIMO_DE_REPEDIDOS;
  return (
    <span className={`text-slate-400 ${className}`}>
      atualizando pelo ERP ao fundo…{demorando ? " (está demorando; recarregue a página daqui a pouco)" : ""}
    </span>
  );
}
