import { identidadeDaOp } from "./identidade";
import { ehRevisaoFinal } from "./roteiro";

const PREPARO = new Set(["CTPM", "CTIN3"]);

export interface EtapaFeita {
  seq: number;
  centro: string;
  maquina: string;

  ultimaFoto: string;
}

export interface FotoDeMaquina {
  referencia: string;
  centro: string;
  descricao: string;
  itens: readonly { op: string; seq: string | number }[];
}

const seqDe = (s: unknown): number | null => {
  const n = Number(String(s ?? "").replace(/\D/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};

const foraDoRoteiro = (centro: string, descricao: string) => ehRevisaoFinal(centro) || ehRevisaoFinal(descricao) || PREPARO.has(centro);

export function etapasFeitas(fotos: readonly FotoDeMaquina[], hoje: readonly Omit<FotoDeMaquina, "referencia">[]): Map<string, EtapaFeita[]> {
  const deHoje = new Map<string, Set<number>>();
  for (const m of hoje) {
    for (const it of m.itens) {
      const seq = seqDe(it.seq);
      if (seq === null) continue;
      const id = identidadeDaOp(it.op);
      if (!deHoje.has(id)) deHoje.set(id, new Set());
      deHoje.get(id)!.add(seq);
    }
  }
  const porOp = new Map<string, Map<string, EtapaFeita>>();
  for (const f of fotos) {
    if (foraDoRoteiro(f.centro, f.descricao)) continue;
    const ref = String(f.referencia).slice(0, 10);
    for (const it of f.itens) {
      const seq = seqDe(it.seq);
      if (seq === null) continue;
      const id = identidadeDaOp(it.op);
      const atuais = deHoje.get(id);
      if (!atuais || atuais.has(seq)) continue;
      const etapas = porOp.get(id) ?? new Map<string, EtapaFeita>();
      const chave = `${seq}|${f.centro}`;
      const ja = etapas.get(chave);
      if (!ja || ja.ultimaFoto < ref) etapas.set(chave, { seq, centro: f.centro, maquina: f.descricao, ultimaFoto: ref });
      porOp.set(id, etapas);
    }
  }
  const saida = new Map<string, EtapaFeita[]>();
  for (const [id, etapas] of porOp) saida.set(id, [...etapas.values()].sort((a, b) => a.seq - b.seq || (a.ultimaFoto < b.ultimaFoto ? -1 : 1)));
  return saida;
}

export function anteriorFeitaNa(etapas: readonly EtapaFeita[] | undefined, seq: number): EtapaFeita | null {
  let melhor: EtapaFeita | null = null;
  for (const e of etapas ?? []) {
    if (e.seq >= seq) continue;
    if (!melhor || e.seq > melhor.seq || (e.seq === melhor.seq && e.ultimaFoto > melhor.ultimaFoto)) melhor = e;
  }
  return melhor;
}
