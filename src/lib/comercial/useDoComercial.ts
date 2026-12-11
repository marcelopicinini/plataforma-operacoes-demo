"use client";

import { useCallback, useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { usePermissoes } from "@/lib/perfil/usePermissoes";
import { lerDoComercial, type DoComercial } from "./anotacoes";

export function useDoComercial() {
  const [dc, setDc] = useState<DoComercial | null>(null);
  const { podeEditar, carregado } = usePermissoes();
  const recarregar = useCallback(async () => {
    setDc(await lerDoComercial(criarClienteNavegador()));
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  return {
    dc,
    recarregar,
    podeEditar: carregado && (podeEditar("comercial.entregas") || podeEditar("comercial.expedicao")),
  };
}
