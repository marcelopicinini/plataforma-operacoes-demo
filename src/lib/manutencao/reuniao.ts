import type { ChamadoVivo } from "./chamadoVivo";
import { estaVivo, pesoUrgencia, diasAberto, nomesDoChamado } from "./chamadoVivo";
import { naturezaDaDemanda, type Natureza } from "./natureza";
import { inicioDoRegistro, preventivaPresumidaNoDia } from "./preventivaPresumida";
import { ehPreventiva } from "./tipo";

export const DIAS_PARA_ENVELHECER = 7;

export type BlocoDaPauta = "sem_dono" | "urgente_parado" | "envelhecido";

export const ROTULO_DO_BLOCO: Record<BlocoDaPauta, string> = {
  sem_dono: "Sem dono",
  urgente_parado: "Urgente e parado",
  envelhecido: "Envelhecendo",
};

export const PORQUE_DO_BLOCO: Record<BlocoDaPauta, string> = {
  sem_dono:
    "Ninguém foi designado. Enquanto não tem dono não há a quem cobrar — e chamado sem dono não atrasa, ele desaparece.",
  urgente_parado:
    "Urgência alta ou máquina parada, e ninguém começou. É a fila que a produção está esperando.",
  envelhecido: `Aberto há mais de ${DIAS_PARA_ENVELHECER} dias e ainda não concluído. Entrou antes da reunião passada.`,
};

export interface ItemDaPauta {
  chamado: ChamadoVivo;
  bloco: BlocoDaPauta;
  natureza: Natureza;

  dias: number | null;
}

export interface Pauta {
  blocos: { bloco: BlocoDaPauta; rotulo: string; porque: string; itens: ItemDaPauta[] }[];

  emDia: number;
  total: number;
}

export function montarPauta(chamados: readonly ChamadoVivo[], agora: Date): Pauta {

  const vivos = chamados.filter((c) => estaVivo(c) && !ehPreventiva(c.tipo));
  const itens = new Map<BlocoDaPauta, ItemDaPauta[]>([
    ["sem_dono", []],
    ["urgente_parado", []],
    ["envelhecido", []],
  ]);

  for (const c of vivos) {
    const dias = diasAberto(c, agora);
    const natureza = naturezaDaDemanda(c.tipo);
    const semDono = !String(c.tecnico ?? "").trim();

    const naoComecou = c.estado === "aberto";
    const urgente = pesoUrgencia(c.urgencia) >= pesoUrgencia("Alta");

    if (semDono) itens.get("sem_dono")!.push({ chamado: c, bloco: "sem_dono", natureza, dias });
    else if (urgente && naoComecou)
      itens.get("urgente_parado")!.push({ chamado: c, bloco: "urgente_parado", natureza, dias });
    else if (dias !== null && dias > DIAS_PARA_ENVELHECER)
      itens.get("envelhecido")!.push({ chamado: c, bloco: "envelhecido", natureza, dias });
  }

  const ordenar = (a: ItemDaPauta, b: ItemDaPauta) => {
    const u = pesoUrgencia(b.chamado.urgencia) - pesoUrgencia(a.chamado.urgencia);
    if (u !== 0) return u;
    return (b.dias ?? -1) - (a.dias ?? -1);
  };

  const blocos = (["sem_dono", "urgente_parado", "envelhecido"] as BlocoDaPauta[]).map((b) => ({
    bloco: b,
    rotulo: ROTULO_DO_BLOCO[b],
    porque: PORQUE_DO_BLOCO[b],
    itens: itens.get(b)!.sort(ordenar),
  }));

  const naPauta = blocos.reduce((s, b) => s + b.itens.length, 0);
  return { blocos, emDia: vivos.length - naPauta, total: vivos.length };
}

export function cargaPorTecnico(
  chamados: readonly ChamadoVivo[]
): { tecnico: string; abertos: number; emAndamento: number; urgentes: number }[] {
  const m = new Map<string, { abertos: number; emAndamento: number; urgentes: number }>();
  for (const c of chamados.filter(estaVivo)) {

    for (const nome of nomesDoChamado(c)) {
      const a = m.get(nome) ?? { abertos: 0, emAndamento: 0, urgentes: 0 };
      if (c.estado === "aberto") a.abertos += 1;
      else a.emAndamento += 1;
      if (pesoUrgencia(c.urgencia) >= pesoUrgencia("Alta")) a.urgentes += 1;
      m.set(nome, a);
    }
  }
  return [...m.entries()]
    .map(([tecnico, a]) => ({ tecnico, ...a }))
    .sort((x, y) => y.abertos + y.emAndamento - (x.abertos + x.emAndamento));
}

export interface ResumoPreventivas {

  feitas: number;

  pendentes: number;

  doMes: number;

  percentual: number | null;

  diasRestantes: number;

  atrasadasDeMesesAnteriores: ChamadoVivo[];

  retroagidasNaImportacao: ChamadoVivo[];

  anterioresAoRegistro: ChamadoVivo[];
}

export function resumoPreventivas(
  chamados: readonly ChamadoVivo[],
  agora: Date,
  inicio: Date = inicioDoRegistro()
): ResumoPreventivas {
  const inicioDoMes = new Date(agora.getFullYear(), agora.getMonth(), 1);
  const inicioDoProximo = new Date(agora.getFullYear(), agora.getMonth() + 1, 1);

  const preventivas = chamados.filter((c) => ehPreventiva(c.tipo));
  const doMes = preventivas.filter(
    (c) => c.abertoEm !== null && c.abertoEm >= inicioDoMes && c.abertoEm < inicioDoProximo
  );

  const feitas = doMes.filter((c) => c.estado === "concluido").length;
  const pendentes = doMes.filter(estaVivo).length;

  const deMesesAnteriores = preventivas
    .filter((c) => estaVivo(c) && c.abertoEm !== null && c.abertoEm < inicioDoMes)
    .sort((a, b) => (a.abertoEm?.getTime() ?? 0) - (b.abertoEm?.getTime() ?? 0));

  const semChance = (c: ChamadoVivo): boolean => {
    if (!c.criadoEm || !c.abertoEm) return false;
    const fimDoMesDela = new Date(c.abertoEm.getFullYear(), c.abertoEm.getMonth() + 1, 0, 23, 59, 59);
    return c.criadoEm > fimDoMesDela;
  };

  const antesDoRegistro = (c: ChamadoVivo) => preventivaPresumidaNoDia(c.abertoEm, agora, inicio);
  const anterioresAoRegistro = deMesesAnteriores.filter(antesDoRegistro);
  const depoisDoRegistro = deMesesAnteriores.filter((c) => !antesDoRegistro(c));
  const retroagidasNaImportacao = depoisDoRegistro.filter(semChance);
  const atrasadasDeMesesAnteriores = depoisDoRegistro.filter((c) => !semChance(c));

  const total = feitas + pendentes;
  const fimDoMes = new Date(agora.getFullYear(), agora.getMonth() + 1, 0);
  const diasRestantes = Math.max(
    0,
    Math.ceil((fimDoMes.getTime() - agora.getTime()) / 86_400_000) + 1
  );

  return {
    feitas,
    pendentes,
    doMes: total,
    percentual: total > 0 ? feitas / total : null,
    diasRestantes,
    atrasadasDeMesesAnteriores,
    retroagidasNaImportacao,
    anterioresAoRegistro,
  };
}
