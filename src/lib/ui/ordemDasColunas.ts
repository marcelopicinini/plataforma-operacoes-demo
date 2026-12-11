"use client";

import { useCallback, useEffect, useState } from "react";

const PREFIXO = "colunas:";

export function ordemValida(gravada: readonly string[], canonica: readonly string[]): string[] {
  const existem = new Set(canonica);
  const vistas = new Set<string>();
  const saida: string[] = [];
  for (const id of gravada) {
    if (!existem.has(id) || vistas.has(id)) continue;
    vistas.add(id);
    saida.push(id);
  }

  for (let i = 0; i < canonica.length; i++) {
    const id = canonica[i];
    if (vistas.has(id)) continue;
    const antes = canonica.slice(0, i).filter((x) => vistas.has(x));
    const ancora = antes.length > 0 ? antes[antes.length - 1] : null;
    const onde = ancora === null ? 0 : saida.indexOf(ancora) + 1;
    saida.splice(onde, 0, id);
    vistas.add(id);
  }
  return saida;
}

export function mover(ordem: readonly string[], id: string, passo: -1 | 1): string[] {
  const i = ordem.indexOf(id);
  const j = i + passo;
  if (i < 0 || j < 0 || j >= ordem.length) return [...ordem];
  const nova = [...ordem];
  [nova[i], nova[j]] = [nova[j], nova[i]];
  return nova;
}

function ler(chave: string): string[] | null {
  try {
    const cru = window.localStorage.getItem(PREFIXO + chave);
    if (!cru) return null;
    const lista: unknown = JSON.parse(cru);
    return Array.isArray(lista) ? lista.filter((x): x is string => typeof x === "string") : null;
  } catch {
    return null;
  }
}

function gravar(chave: string, ordem: readonly string[]): void {
  try {
    window.localStorage.setItem(PREFIXO + chave, JSON.stringify(ordem));
  } catch {

  }
}

function apagar(chave: string): void {
  try {
    window.localStorage.removeItem(PREFIXO + chave);
  } catch {

  }
}

export interface OrdemDasColunas {

  ordem: string[];

  mudar: (id: string, passo: -1 | 1) => void;

  reiniciar: () => void;

  personalizada: boolean;
}

export function useOrdemDasColunas(chave: string, canonica: readonly string[]): OrdemDasColunas {

  const [ordem, setOrdem] = useState<string[]>(() => [...canonica]);

  const [tocado, setTocado] = useState(false);
  const assinatura = canonica.join("|");

  /* eslint-disable react-hooks/set-state-in-effect */
  /* eslint-enable react-hooks/set-state-in-effect */
  useEffect(() => {
    const gravada = ler(chave);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrdem(gravada === null ? assinatura.split("|") : ordemValida(gravada, assinatura.split("|")));
  }, [chave, assinatura]);

  useEffect(() => {
    if (tocado) gravar(chave, ordem);
  }, [tocado, ordem, chave]);

  const mudar = useCallback((id: string, passo: -1 | 1) => {
    setTocado(true);
    setOrdem((atual) => mover(atual, id, passo));
  }, []);

  const reiniciar = useCallback(() => {
    apagar(chave);
    setTocado(false);
    setOrdem(assinatura.split("|"));
  }, [chave, assinatura]);

  return { ordem, mudar, reiniciar, personalizada: ordem.join("|") !== assinatura };
}
