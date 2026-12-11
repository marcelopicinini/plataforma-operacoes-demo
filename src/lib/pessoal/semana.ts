import type { AvisoNaTela } from "../avisos/tipos";

export interface TarefaPessoal {
  id: string;
  titulo: string;
  nota: string | null;

  data: string | null;

  feita_em: string | null;
  origem_tabela: string | null;
  origem_id: string | null;
  criado_em: string;
}

export interface SemanaSeparada {
  atrasadas: TarefaPessoal[];
  hoje: TarefaPessoal[];
  semana: TarefaPessoal[];
  depois: TarefaPessoal[];
}

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

export function dataLocalISO(instante: Date, fuso = "America/Sao_Paulo"): string {
  if (!Number.isFinite(instante.getTime())) return "";

  return new Intl.DateTimeFormat("en-CA", {
    timeZone: fuso,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instante);
}

function diasEntre(a: string, b: string): number {
  if (!DATA_ISO.test(a) || !DATA_ISO.test(b)) return NaN;
  const ms = Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z");
  return Math.round(ms / 86400000);
}

export function fimDaSemana(hoje: string): string {
  const d = new Date(hoje + "T00:00:00Z");
  if (!Number.isFinite(d.getTime())) return hoje;

  const desdeSegunda = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() + (6 - desdeSegunda));
  return d.toISOString().slice(0, 10);
}

export function separarSemana(tarefas: TarefaPessoal[], hoje: string): SemanaSeparada {
  const limite = fimDaSemana(hoje);

  const faixas: SemanaSeparada = { atrasadas: [], hoje: [], semana: [], depois: [] };

  for (const t of tarefas) {
    const feita = t.feita_em != null;

    if (feita) {
      const diaFeita = dataLocalISO(new Date(t.feita_em as string));
      const idade = diasEntre(diaFeita, hoje);

      if (idade > 7) continue;
    }

    const dataValida = t.data != null && DATA_ISO.test(t.data);
    if (!dataValida) {
      faixas.depois.push(t);
    } else if ((t.data as string) < hoje) {
      (feita ? faixas.hoje : faixas.atrasadas).push(t);
    } else if (t.data === hoje) {
      faixas.hoje.push(t);
    } else if ((t.data as string) <= limite) {
      faixas.semana.push(t);
    } else {
      faixas.depois.push(t);
    }
  }

  const pendentesAntes = (a: TarefaPessoal, b: TarefaPessoal, ordem: number) => {
    const af = a.feita_em != null;
    const bf = b.feita_em != null;
    if (af !== bf) return af ? 1 : -1;
    if (af && bf) return (b.feita_em ?? "").localeCompare(a.feita_em ?? "");
    return ordem;
  };
  const porData = (a: TarefaPessoal, b: TarefaPessoal) =>
    (a.data ?? "").localeCompare(b.data ?? "") || a.criado_em.localeCompare(b.criado_em);
  const porCriacao = (a: TarefaPessoal, b: TarefaPessoal) =>
    a.criado_em.localeCompare(b.criado_em);

  faixas.atrasadas.sort(porData);
  faixas.hoje.sort((a, b) => pendentesAntes(a, b, porCriacao(a, b)));
  faixas.semana.sort((a, b) => pendentesAntes(a, b, porData(a, b)));

  faixas.depois.sort((a, b) => pendentesAntes(a, b, porCriacao(a, b)));

  return faixas;
}

export interface ChamadoParaBloco {
  id: string;
  estado: string;
  solicitante_usuario: string | null;
  local: string | null;
  descricao: string | null;
  aberto_em: string | null;
}

export interface ItemDaPlataforma {
  titulo: string;
  texto: string | null;

  caminho: string;
  origem: { tabela: string; id: string };

  avisoId?: string;

  saiAoLer?: boolean;
}

const ESTADO_CHAMADO: Record<string, string> = {
  aberto: "na fila",
  em_andamento: "em andamento",
  aguardando_peca: "aguardando peça",
  aguardando_fornecedor: "aguardando fornecedor",
};

const ESTADOS_ENCERRADOS = new Set(["concluido", "cancelado"]);

export function blocoDaPlataforma(
  avisos: AvisoNaTela[],
  chamados: ChamadoParaBloco[],
  meuId: string | null
): ItemDaPlataforma[] {
  const itens: ItemDaPlataforma[] = [];
  const vistos = new Set<string>();

  const sucessores = new Set(
    chamados
      .filter(
        (c) =>
          meuId != null &&
          c.solicitante_usuario === meuId &&
          !ESTADOS_ENCERRADOS.has(c.estado)
      )
      .map((c) => `manutencao_chamados:${c.id}`)
  );

  const naoLidos = avisos
    .filter((a) => !a.lido)
    .sort((a, b) => (b.criado_em ?? "").localeCompare(a.criado_em ?? ""));
  for (const a of naoLidos) {
    const origem =
      a.origem_tabela && a.origem_id
        ? { tabela: a.origem_tabela, id: a.origem_id }
        : { tabela: "aviso", id: a.id };
    const chave = `${origem.tabela}:${origem.id}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    itens.push({
      titulo: a.titulo,
      texto: a.texto,
      caminho: a.caminho ?? "/",
      origem,
      avisoId: a.id,
      saiAoLer: !sucessores.has(chave),
    });
  }

  const meus = chamados
    .filter(
      (c) =>
        meuId != null &&
        c.solicitante_usuario === meuId &&
        !ESTADOS_ENCERRADOS.has(c.estado)
    )
    .sort((a, b) => (b.aberto_em ?? "").localeCompare(a.aberto_em ?? ""));
  for (const c of meus) {
    const chave = `manutencao_chamados:${c.id}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    const texto = [c.descricao, c.local]
      .map((p) => (p ?? "").trim())
      .filter(Boolean)
      .join(" · ");
    itens.push({
      titulo: `Chamado ${ESTADO_CHAMADO[c.estado] ?? c.estado}`,
      texto: texto || null,
      caminho: "/manutencao",
      origem: { tabela: "manutencao_chamados", id: c.id },
    });
  }

  return itens;
}
