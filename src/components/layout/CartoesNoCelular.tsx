"use client";

import { useEffect } from "react";
import { ligarCartoesNoCelular } from "@/lib/tabela/cartoes";

export default function CartoesNoCelular() {
  useEffect(() => ligarCartoesNoCelular(), []);
  return null;
}
