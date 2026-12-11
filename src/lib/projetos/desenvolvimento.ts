import { mediana } from "./analises";
import type { Ficha } from "./tipos";

export const chaveDaFamilia = (f: Ficha) => `${f.ficha}|${f.seq}`;

export function diasCorridos(de: string, ate: string): number {
  const a = new Date(`${de}T12:00:00`).getTime();
  const b = new Date(`${ate}T12:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return NaN;
  return Math.round((b - a) / 86_400_000);
}

export type Familia = {
  chave: string;
  ficha: number;
  seq: number;
  cliente: string;
  representante: string | null;

  versoes: Ficha[];

  integra: boolean;

  aprovada: Ficha | null;

  julgada: boolean;

  aberta: boolean;
};

const ABERTOS = new Set(["aguardando", "desenvolvendo", "aguardando_envio", "aguardando_retorno"]);

export function familias(todas: Ficha[], recorte?: Ficha[] | null): Familia[] {
  const porChave = new Map<string, Ficha[]>();
  for (const f of todas) {
    const k = chaveDaFamilia(f);
    if (!porChave.has(k)) porChave.set(k, []);
    porChave.get(k)!.push(f);
  }
  const escolhidas = recorte ? new Set(recorte.map(chaveDaFamilia)) : null;

  const saida: Familia[] = [];
  for (const [chave, lista] of porChave) {
    if (escolhidas && !escolhidas.has(chave)) continue;
    const versoes = [...lista].sort((a, b) => a.versao - b.versao);
    const base = versoes[0];
    saida.push({
      chave,
      ficha: base.ficha,
      seq: base.seq,
      cliente: (base.cliente || "(sem cliente)").trim(),
      representante: base.representante?.trim() || null,
      versoes,
      integra: base.versao === 1,
      aprovada: versoes.find((v) => v.estado === "aprovado") ?? null,
      julgada: versoes.some((v) => v.estado === "aprovado" || v.estado === "reprovado"),
      aberta: versoes.some((v) => ABERTOS.has(v.estado)),
    });
  }
  return saida;
}

export type LinhaAcerto = {

  rotulo: string;

  julgadas: number;

  dePrimeira: number;

  refeitas: number;

  perdidas: number;

  taxa: number | null;

  tentativasAteAprovar: number | null;
};

const rotuloDe = (f: Familia, campo: "cliente" | "representante") =>
  campo === "cliente" ? f.cliente : f.representante || "(sem representante)";

export const familiasJulgadas = (fams: Familia[]) => fams.filter((f) => f.integra && f.julgada);

export function acertoDePrimeira(
  fams: Familia[],
  campo: "cliente" | "representante"
): LinhaAcerto[] {
  const grupos = new Map<string, Familia[]>();
  for (const f of familiasJulgadas(fams)) {
    const r = rotuloDe(f, campo);
    if (!grupos.has(r)) grupos.set(r, []);
    grupos.get(r)!.push(f);
  }
  return [...grupos.entries()]
    .map(([rotulo, lista]) => {
      const dePrimeira = lista.filter((f) => f.aprovada?.versao === 1).length;
      const aprovadas = lista.filter((f) => f.aprovada !== null);
      return {
        rotulo,
        julgadas: lista.length,
        dePrimeira,
        refeitas: aprovadas.length - dePrimeira,
        perdidas: lista.length - aprovadas.length,
        taxa: lista.length > 0 ? dePrimeira / lista.length : null,
        tentativasAteAprovar: mediana(aprovadas.map((f) => f.aprovada!.versao)),
      };
    })
    .sort((a, b) => b.julgadas - a.julgadas);
}

export function acertoGeral(fams: Familia[]): LinhaAcerto {
  const [tudo] = acertoDePrimeira(
    fams.map((f) => ({ ...f, cliente: "geral" })),
    "cliente"
  );
  return tudo ?? { rotulo: "geral", julgadas: 0, dePrimeira: 0, refeitas: 0, perdidas: 0, taxa: null, tentativasAteAprovar: null };
}

export type TempoDaFamilia = {
  chave: string;
  cliente: string;
  representante: string | null;

  total: number;

  noEng: number | null;

  foraDoEng: number | null;

  tentativas: number;
};

export type ForaDaConta = {

  semVersao1: number;

  semDataDeAprovacao: number;

  dataImpossivel: number;

  dataNoFuturo: number;
};

export type TempoMedido = {
  linhas: TempoDaFamilia[];
  fora: ForaDaConta;

  semDecomposicao: number;
};

export function tempoDasFamilias(fams: Familia[], hoje?: string): TempoMedido {
  const linhas: TempoDaFamilia[] = [];
  const fora: ForaDaConta = { semVersao1: 0, semDataDeAprovacao: 0, dataImpossivel: 0, dataNoFuturo: 0 };
  let semDecomposicao = 0;

  for (const f of fams) {
    const ap = f.aprovada;
    if (!ap) continue;
    if (!f.integra) { fora.semVersao1++; continue; }
    if (!ap.retorno_em) { fora.semDataDeAprovacao++; continue; }
    if (hoje && ap.retorno_em > hoje) { fora.dataNoFuturo++; continue; }

    const ate = f.versoes.filter((v) => v.versao <= ap.versao);
    const inicio = ate.map((v) => v.entrada_em).sort()[0];
    const total = diasCorridos(inicio, ap.retorno_em);
    if (!Number.isFinite(total) || total < 0) { fora.dataImpossivel++; continue; }

    let noEng: number | null = 0;
    for (const v of ate) {
      if (!v.enviada_em) { noEng = null; break; }
      const d = diasCorridos(v.entrada_em, v.enviada_em);

      if (Number.isFinite(d) && d > 0) noEng += d;
    }

    if (noEng !== null && noEng > total) noEng = null;
    if (noEng === null) semDecomposicao++;

    linhas.push({
      chave: f.chave,
      cliente: f.cliente,
      representante: f.representante,
      total,
      noEng,
      foraDoEng: noEng === null ? null : total - noEng,
      tentativas: ap.versao,
    });
  }
  return { linhas, fora, semDecomposicao };
}

export type LinhaTempo = {
  rotulo: string;

  medidos: number;
  medianaTotal: number | null;

  p90Total: number | null;
  medianaNoEng: number | null;
  medianaForaDoEng: number | null;

  fatiaForaDoEng: number | null;

  tentativasMedianas: number | null;
};

export function tempoPorCampo(
  linhas: TempoDaFamilia[],
  campo: "cliente" | "representante"
): LinhaTempo[] {
  const grupos = new Map<string, TempoDaFamilia[]>();
  for (const l of linhas) {
    const r = campo === "cliente" ? l.cliente : l.representante || "(sem representante)";
    if (!grupos.has(r)) grupos.set(r, []);
    grupos.get(r)!.push(l);
  }
  return [...grupos.entries()]
    .map(([rotulo, lista]) => resumirTempo(rotulo, lista))
    .sort((a, b) => b.medidos - a.medidos);
}

export function resumirTempo(rotulo: string, lista: TempoDaFamilia[]): LinhaTempo {
  const totais = lista.map((l) => l.total).sort((a, b) => a - b);

  const fatias = lista
    .filter((l) => l.foraDoEng !== null && l.total > 0)
    .map((l) => l.foraDoEng! / l.total);
  return {
    rotulo,
    medidos: lista.length,
    medianaTotal: mediana(totais),
    p90Total: totais.length ? totais[Math.floor(0.9 * (totais.length - 1))] : null,
    medianaNoEng: mediana(lista.filter((l) => l.noEng !== null).map((l) => l.noEng!)),
    medianaForaDoEng: mediana(lista.filter((l) => l.foraDoEng !== null).map((l) => l.foraDoEng!)),
    fatiaForaDoEng: mediana(fatias),
    tentativasMedianas: mediana(lista.map((l) => l.tentativas)),
  };
}
