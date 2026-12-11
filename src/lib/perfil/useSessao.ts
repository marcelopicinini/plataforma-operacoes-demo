"use client";

import { useEffect, useState } from "react";
import { lerSessao, ouvirSessao, sessaoConhecida, type SessaoDaPlataforma } from "./sessaoDoNavegador";

export interface SessaoNaTela {
  sessao: SessaoDaPlataforma | null;
  carregado: boolean;
}

export function useSessao(): SessaoNaTela {
  const jaSabido = sessaoConhecida();
  const [sessao, setSessao] = useState<SessaoDaPlataforma | null>(jaSabido);
  const [carregado, setCarregado] = useState(jaSabido !== null);

  useEffect(() => {
    let vivo = true;
    const cancelar = ouvirSessao((s) => {
      if (!vivo) return;
      setSessao(s);
      setCarregado(true);
    });
    void lerSessao()
      .then((s) => {
        if (!vivo) return;
        setSessao(s);
        setCarregado(true);
      })
      .catch(() => {

        if (!vivo) return;
        setCarregado(true);
      });
    return () => {
      vivo = false;
      cancelar();
    };
  }, []);

  return { sessao, carregado };
}
