"use client";

import { useEffect, useState } from "react";
import type { CorpoEtapasFeitas } from "@/app/api/pcp/etapas-feitas/route";
import type { EtapaFeita } from "./etapaFeita";

const VAZIO: ReadonlyMap<string, EtapaFeita[]> = new Map();

export function useEtapasFeitas(): ReadonlyMap<string, EtapaFeita[]> {
  const [porOp, setPorOp] = useState<ReadonlyMap<string, EtapaFeita[]>>(VAZIO);
  useEffect(() => {
    let vivo = true;
    fetch("/api/pcp/etapas-feitas", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<CorpoEtapasFeitas>) : null))
      .then((c) => {
        if (vivo && c?.ok) setPorOp(new Map(Object.entries(c.porOp)));
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);
  return porOp;
}
