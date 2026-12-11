import { estaVivo, type ChamadoVivo } from "./chamadoVivo";
import { ehDoTecnico, ordenarPorUrgencia, pesoEstado, rankUrgencia } from "./minhasDemandas";
import { fimDoMes, situacaoPeloPrazo, type Situacao } from "./prazo";
import { inicioDoRegistro, preventivaPresumidaNoDia } from "./preventivaPresumida";
import { ehPreventiva } from "./tipo";

export interface ItemPendente {
  chamado: ChamadoVivo;
  preventiva: boolean;

  prazo: Situacao | null;
  atrasada: boolean;

  papel: "dono" | "apoio";
}

export interface MinhasPendencias {

  corretivas: ItemPendente[];

  preventivas: ItemPendente[];

  total: number;

  atrasadas: number;

  semNinguem: number;
}

function preventivaDoMesOuAtrasada(c: ChamadoVivo, agora: Date, inicio: Date): boolean {
  if (preventivaPresumidaNoDia(c.abertoEm, agora, inicio)) return false;
  if (!c.abertoEm) return true;
  const mesDela = c.abertoEm.getFullYear() * 12 + c.abertoEm.getMonth();
  return mesDela <= agora.getFullYear() * 12 + agora.getMonth();
}

export function montarPendencias(
  chamados: readonly ChamadoVivo[],
  tecnico: string | null,
  agora: Date,
  inicio: Date = inicioDoRegistro()
): MinhasPendencias {
  const vivos = chamados.filter(estaVivo);
  const semNinguem = vivos.filter((c) => !ehPreventiva(c.tipo) && !(c.tecnico ?? "").trim()).length;
  if (!tecnico || !tecnico.trim()) {
    return { corretivas: [], preventivas: [], total: 0, atrasadas: 0, semNinguem };
  }

  const item = (c: ChamadoVivo): ItemPendente => {
    const prazo = situacaoPeloPrazo({ tipo: c.tipo, urgencia: c.urgencia, abertura: c.abertoEm }, agora, inicio);
    const dono = ehDoTecnico({ ...c, tecnicosApoio: [] }, tecnico);
    return { chamado: c, preventiva: ehPreventiva(c.tipo), prazo, atrasada: prazo?.estado === "atrasado", papel: dono ? "dono" : "apoio" };
  };

  const meus = vivos.filter((c) => ehDoTecnico(c, tecnico));

  const corretivas = ordenarPorUrgencia(meus.filter((c) => !ehPreventiva(c.tipo)), agora)
    .map(item)
    .sort((a, b) => {
      const ua = rankUrgencia(a.chamado.urgencia);
      const ub = rankUrgencia(b.chamado.urgencia);
      if (ua !== ub) return ub - ua;
      return Number(b.atrasada) - Number(a.atrasada);
    });

  const vence = (i: ItemPendente) => (i.chamado.abertoEm ? fimDoMes(i.chamado.abertoEm).getTime() : Number.POSITIVE_INFINITY);
  const preventivas = meus
    .filter((c) => ehPreventiva(c.tipo) && preventivaDoMesOuAtrasada(c, agora, inicio))
    .map(item)
    .sort(
      (a, b) =>
        Number(b.atrasada) - Number(a.atrasada) ||
        vence(a) - vence(b) ||
        pesoEstado(a.chamado) - pesoEstado(b.chamado) ||
        a.chamado.local.localeCompare(b.chamado.local, "pt-BR")
    );

  const todas = [...corretivas, ...preventivas];
  return {
    corretivas,
    preventivas,
    total: todas.length,
    atrasadas: todas.filter((i) => i.atrasada).length,
    semNinguem,
  };
}

export function resumoDasPendencias(p: Pick<MinhasPendencias, "total" | "atrasadas">): string {
  return `${p.total} com você · ${p.atrasadas} atrasada${p.atrasadas === 1 ? "" : "s"}`;
}
