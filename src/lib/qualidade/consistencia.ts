import {
  avaliarValor,
  specDoSlot,
  limitesPorSentido,
  type TesteComResultado,
} from "./avaliar";
import { normalizarNomeTeste } from "./graficos";
import type { EscalaEnsaio, TipoMedida, SentidoMelhor } from "./escala";

export type BuscarEscala = (nomeTeste: string) => EscalaEnsaio | null | undefined;

export const CORTE_HISTORICO = "2026-08-01T00:00:00-03:00";

export const CORTE_AVISOS = "2026-09-01T00:00:00-03:00";

export function laudosNoCorte<T extends { criado_em?: string | null }>(laudos: T[], corte: string | null = CORTE_AVISOS): T[] {
  if (!corte) return laudos;
  const limite = new Date(corte).getTime();
  return laudos.filter((l) => {
    const t = l.criado_em ? new Date(l.criado_em).getTime() : NaN;
    return Number.isFinite(t) && t >= limite;
  });
}

export type Gravidade = "alta" | "media" | "baixa";

export interface Ocorrencia {

  chave: string;

  onde: string;

  detalhe: string;

  quando?: string | null;

  medicoes?: MedicaoIlegivel[];
}

export interface MedicaoIlegivel {
  laudoId: string | null;
  numero: string | null;
  produto: string | null;
  familia: string | null;
  ensaio: string;

  slot: string | null;
  valor: string | number;
  spec: string;
  criadoEm: string | null;
  criadoPor: string | null;

  dataTexto: string | null;

  origem: "igual" | "diferente" | "sem-modelo" | null;

  specDoModelo: string | null;
}

export interface Achado {
  id: string;
  titulo: string;

  oQueE: string;

  porQueImporta: string;

  oQueFazer: string;
  gravidade: Gravidade;
  ocorrencias: Ocorrencia[];
}

export interface LaudoParaAnalise {

  id?: string | null;
  numero: string | null;
  produto?: string | null;
  criado_em?: string | null;
  testado?: boolean | null;
  testes: TesteComResultado[];

  familia?: string | null;
  op?: string | null;
  tipo_material?: string | null;
  criado_por?: string | null;
  data_texto?: string | null;
}

export interface ModeloParaAnalise {
  familia: string;
  testes: {
    nome?: string;
    especificacao?: string | null;
    especificacoesPorSlot?: Record<string, string>;
    subMedidas?: string[];
  }[];
}

export interface TipoParaAnalise {
  nome: string;
  ativo?: boolean | null;
  tipoMedida?: TipoMedida | null;
  sentidoMelhor?: SentidoMelhor | null;
}

export function escalaPorNome(tipos: (TipoParaAnalise & Partial<EscalaEnsaio>)[]): BuscarEscala {
  const mapa = new Map(tipos.map((t) => [normalizarNomeTeste(t.nome), t]));
  return (nome: string) => {
    const t = mapa.get(normalizarNomeTeste(nome));
    if (!t?.tipoMedida) return null;
    return {
      tipoMedida: t.tipoMedida,
      unidade: t.unidade ?? null,
      escalaValores: t.escalaValores ?? [],
      rotuloOk: t.rotuloOk ?? null,
      rotuloFalha: t.rotuloFalha ?? null,
      medeDirecoes: t.medeDirecoes ?? false,
      medePosicoes: t.medePosicoes ?? false,
      sentidoMelhor: t.sentidoMelhor,
    } as EscalaEnsaio;
  };
}

const NAO_SE_APLICA = /^(na|n\/a|n\.a\.?|não se aplica|nao se aplica|-|—|x|nt)$/i;

const vazio = (s: unknown) => {
  const v = String(s ?? "").trim();
  return v === "" || v === "-" || v === "—";
};

const preenchido = (v: unknown) =>
  v !== null && v !== undefined && String(v).trim() !== "";

function* medicoes(l: LaudoParaAnalise) {
  for (const t of l.testes ?? []) {
    const teste = { ...t, especificacao: t.especificacao ?? null };
    const pares: [string | undefined, unknown][] = t.subResultados
      ? Object.entries(t.subResultados)
      : [[undefined, t.resultado]];
    for (const [slot, valor] of pares) {
      if (!preenchido(valor)) continue;
      yield {
        nome: t.nome ?? "(sem nome)",
        slot,
        valor: valor as string | number,
        spec: specDoSlot(teste, slot),
      };
    }
  }
}

const rotuloLaudo = (l: LaudoParaAnalise) =>
  `Laudo ${l.numero ?? "?"}${l.produto ? ` · ${l.produto}` : ""}`;

export function specNaoInterpretada(
  laudos: LaudoParaAnalise[],
  escalaDe?: BuscarEscala,
  modelos?: ModeloParaAnalise[]
): Achado {
  const porSpec = new Map<string, { medicoes: MedicaoIlegivel[]; ensaios: Set<string> }>();
  const modeloPorFamilia = modelos
    ? new Map(modelos.map((m) => [String(m.familia ?? "").trim(), m.testes ?? []]))
    : null;

  const origemDaSpec = (
    l: LaudoParaAnalise,
    nome: string,
    slot: string | undefined,
    specDoLaudo: string
  ): Pick<MedicaoIlegivel, "origem" | "specDoModelo"> => {
    if (!modeloPorFamilia) return { origem: null, specDoModelo: null };
    const testes = modeloPorFamilia.get(String(l.familia ?? "").trim());
    const alvo = normalizarNomeTeste(nome);
    const t = testes?.find((x) => normalizarNomeTeste(x?.nome ?? "") === alvo);
    const doModelo = t
      ? specDoSlot({ especificacao: t.especificacao ?? null, especificacoesPorSlot: t.especificacoesPorSlot }, slot)
      : null;
    if (!doModelo || vazio(doModelo)) return { origem: "sem-modelo", specDoModelo: null };
    return {
      origem: doModelo.trim() === specDoLaudo.trim() ? "igual" : "diferente",
      specDoModelo: doModelo,
    };
  };

  for (const l of laudos) {
    if (l.testado === false) continue;
    for (const m of medicoes(l)) {
      if (vazio(m.spec)) continue;
      if (NAO_SE_APLICA.test(String(m.valor))) continue;
      if (avaliarValor(m.spec, m.valor, m.slot, escalaDe?.(m.nome), m.nome) !== null) continue;

      const chave = String(m.spec);
      if (!porSpec.has(chave)) porSpec.set(chave, { medicoes: [], ensaios: new Set() });
      const g = porSpec.get(chave)!;
      g.ensaios.add(m.nome);
      g.medicoes.push({
        laudoId: l.id ?? null,
        numero: l.numero ?? null,
        produto: l.produto ?? null,
        familia: l.familia ?? null,
        ensaio: m.nome,
        slot: m.slot ?? null,
        valor: m.valor,
        spec: chave,
        criadoEm: l.criado_em ?? null,
        criadoPor: l.criado_por ?? null,
        dataTexto: l.data_texto ?? null,
        ...origemDaSpec(l, m.nome, m.slot, chave),
      });
    }
  }

  const tempo = (iso: string | null) => {
    const t = iso ? new Date(iso).getTime() : NaN;
    return Number.isFinite(t) ? t : -Infinity;
  };

  const ocorrencias: Ocorrencia[] = [...porSpec]
    .sort((a, b) => b[1].medicoes.length - a[1].medicoes.length)
    .map(([spec, g]) => {

      const lista = [...g.medicoes].sort((a, b) => tempo(b.criadoEm) - tempo(a.criadoEm));
      return {
        chave: `spec:${spec}`,
        onde: `${lista.length} medições · ${[...g.ensaios].slice(0, 3).join(", ")}`,
        detalhe: spec,
        quando: lista[0]?.criadoEm ?? null,
        medicoes: lista,
      };
    });

  return {
    id: "spec-nao-interpretada",
    titulo: "Especificação que o sistema não consegue ler",
    oQueE:
      "A medição existe, a especificação está escrita, e mesmo assim não sai veredito.",
    porQueImporta:
      "Medição sem veredito não reprova. Ela some da conta e o laudo sai Aprovado sem ninguém ter olhado. É a falha que passou meses invisível.",
    oQueFazer:
      "Reescrever a especificação num formato que o sistema entende, ou avisar para ele aprender a ler este formato. Na Qualidade, a lista de especificações ilegíveis mostra cada laudo, com link, e onde corrigir.",
    gravidade: "alta",
    ocorrencias,
  };
}

export function semEspecificacao(
  laudos: LaudoParaAnalise[],
  corte = CORTE_HISTORICO
): Achado {
  const limite = new Date(corte).getTime();
  const ocorrencias: Ocorrencia[] = [];

  for (const l of laudos) {
    if (l.testado === false) continue;
    const criado = l.criado_em ? new Date(l.criado_em).getTime() : NaN;
    if (!Number.isFinite(criado) || criado < limite) continue;

    const faltando: string[] = [];
    for (const m of medicoes(l)) {
      if (!vazio(m.spec)) continue;
      if (NAO_SE_APLICA.test(String(m.valor))) continue;
      if (!faltando.includes(m.nome)) faltando.push(m.nome);
    }
    if (faltando.length === 0) continue;

    ocorrencias.push({
      chave: `sem-spec:${l.numero}`,
      onde: rotuloLaudo(l),
      detalhe: `${faltando.length} ensaio(s) sem especificação: ${faltando.join(", ")}`,
      quando: l.criado_em,
    });
  }

  return {
    id: "sem-especificacao",
    titulo: "Ensaio medido sem especificação (laudos novos)",
    oQueE:
      "O laboratório mediu, mas o ensaio não tem limite cadastrado: não há contra o que comparar.",
    porQueImporta:
      "Esse ensaio nunca vai poder reprovar. O trabalho de medir foi feito e o resultado não protege ninguém.",
    oQueFazer:
      "Cadastrar a especificação no modelo da família. O histórico importado do Excel fica de fora desta lista de propósito.",
    gravidade: "media",
    ocorrencias,
  };
}

export function desvioGrosseiro(
  laudos: LaudoParaAnalise[],
  escalaDe?: BuscarEscala,
  { minJulgados = 4, fracaoMinima = 0.5, fatorGrosseiro = 1.5 } = {}
): Achado {
  const ocorrencias: Ocorrencia[] = [];

  for (const l of laudos) {
    if (l.testado === false) continue;

    let julgados = 0;
    const reprovados: string[] = [];
    let temGrosseiro = false;

    for (const m of medicoes(l)) {
      if (vazio(m.spec) || NAO_SE_APLICA.test(String(m.valor))) continue;
      const veredito = avaliarValor(m.spec, m.valor, m.slot, escalaDe?.(m.nome), m.nome);
      if (veredito === null) continue;
      julgados++;
      if (veredito !== "reprovado") continue;

      reprovados.push(
        `${m.nome}: ${m.valor}${m.slot ? ` (${m.slot})` : ""} contra “${m.spec}”`
      );

      const num = Number(
        String(m.valor).replace(/\.(?=\d{3}\b)/g, "").replace(",", ".")
      );
      if (!Number.isFinite(num)) continue;
      const limites = limitesPorSentido(m.spec)?.map((x) => x.valor) ?? [];
      const numeros = limites.length
        ? limites
        : (String(m.spec).match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) =>
            Number(x.replace(",", "."))
          );
      const validos = numeros.filter((n) => Number.isFinite(n) && n !== 0);
      if (validos.length === 0) continue;
      if (num > Math.max(...validos) * fatorGrosseiro) temGrosseiro = true;
      if (num < Math.min(...validos) / fatorGrosseiro) temGrosseiro = true;
    }

    if (julgados < minJulgados) continue;
    if (reprovados.length / julgados < fracaoMinima) continue;
    if (!temGrosseiro) continue;

    ocorrencias.push({
      chave: `desvio:${l.numero}`,
      onde: rotuloLaudo(l),
      detalhe: `${reprovados.length} de ${julgados} medições reprovam · ${reprovados.slice(0, 4).join(" · ")}`,
      quando: l.criado_em,
    });
  }

  return {
    id: "desvio-grosseiro",
    titulo: "Laudo com várias medições absurdamente fora da faixa",
    oQueE:
      "Duas ou mais medições do mesmo laudo estão muito além do limite: não pouco fora, muito fora.",
    porQueImporta:
      "Quando várias fogem juntas, a causa provável é especificação de OUTRO produto no laudo, não produto ruim. Tratar como problema de processo custa investigação à toa.",
    oQueFazer:
      "Conferir se o modelo usado é o do produto certo (atenção a espessura e variante).",
    gravidade: "alta",
    ocorrencias,
  };
}

export function catalogoIncompleto(tipos: TipoParaAnalise[]): Achado {
  const ocorrencias = tipos
    .filter((t) => t.ativo !== false && !t.tipoMedida)
    .map((t) => ({
      chave: `tipo:${t.nome}`,
      onde: t.nome,
      detalhe: "sem tipo de medida declarado (número / escala / passa-não-passa)",
    }));

  return {
    id: "catalogo-incompleto",
    titulo: "Ensaio ativo sem declarar como é medido",
    oQueE: "O Catálogo não diz se o ensaio é número, escala ou passa/não-passa.",
    porQueImporta:
      "Sem isso o sistema não sabe que G5 é melhor que G3. Não há como comparar. O ensaio funciona como sempre funcionou, mas não ganha a leitura nova.",
    oQueFazer: "Abrir o ensaio no Catálogo e declarar o tipo de medida.",
    gravidade: "baixa",
    ocorrencias,
  };
}

const CINZA = /grau|escala de cinza|\bg\s?[1-5]\b/i;

export function specIncoerenteComEscala(
  modelos: ModeloParaAnalise[],
  tipos: TipoParaAnalise[]
): Achado {
  const porNome = new Map(tipos.map((t) => [normalizarNomeTeste(t.nome), t]));
  const ocorrencias: Ocorrencia[] = [];

  for (const m of modelos) {
    for (const t of m.testes ?? []) {
      if (!t?.nome) continue;
      const tipo = porNome.get(normalizarNomeTeste(t.nome));
      const spec = t.especificacao ?? "";
      if (!tipo || !spec) continue;

      if (tipo.tipoMedida === "binario" && CINZA.test(spec)) {
        ocorrencias.push({
          chave: `inc:${m.familia}:${t.nome}`,
          onde: `Modelo ${m.familia}`,
          detalhe: `${t.nome} é passa/não-passa, mas a especificação fala em escala de cinzas: “${spec}”`,
        });
      }

      if (tipo.tipoMedida === "numerico" && !/\d/.test(spec)) {
        ocorrencias.push({
          chave: `inc-num:${m.familia}:${t.nome}`,
          onde: `Modelo ${m.familia}`,
          detalhe: `${t.nome} é numérico, mas a especificação não tem número: “${spec}”`,
        });
      }
    }
  }

  return {
    id: "spec-incoerente",
    titulo: "Especificação que não combina com o tipo do ensaio",
    oQueE:
      "O modelo pede um tipo de resposta e a especificação descreve outro.",
    porQueImporta:
      "O laudo sai com um limite que não pode ser cobrado. Costuma ser herança de quando dois ensaios dividiam a mesma linha.",
    oQueFazer: "Corrigir a especificação do ensaio no modelo da família.",
    gravidade: "media",
    ocorrencias,
  };
}

export function semTipoDeMaterial(laudos: LaudoParaAnalise[]): Achado {
  const porFamilia = new Map<string, { n: number; exemplos: string[] }>();

  for (const l of laudos) {
    if (!preenchido(l.op)) continue;
    if (preenchido(l.tipo_material)) continue;

    const familia = String(l.familia ?? "").trim() || "(sem família)";
    if (!porFamilia.has(familia)) porFamilia.set(familia, { n: 0, exemplos: [] });
    const g = porFamilia.get(familia)!;
    g.n++;
    if (g.exemplos.length < 3 && l.numero) g.exemplos.push(l.numero);
  }

  const ocorrencias: Ocorrencia[] = [...porFamilia]
    .sort((a, b) => b[1].n - a[1].n)
    .map(([familia, g]) => ({
      chave: `sem-tipo:${familia}`,
      onde: familia,
      detalhe: `${g.n} laudo(s) com número de ordem e sem origem declarada${
        g.exemplos.length ? ` · ex.: ${g.exemplos.join(", ")}` : ""
      }`,
    }));

  return {
    id: "sem-tipo-material",
    titulo: "Laudo com número de ordem sem dizer se é OP ou PO",
    oQueE:
      "O laudo traz um número de ordem, mas não declara se o material foi produzido aqui ou comprado de fornecedor.",
    porQueImporta:
      "OP e PO são rastreadas em sistemas diferentes. Sem a origem, a tela não consegue nomear o número e mostra o rótulo neutro, e quem for buscar a ordem não sabe onde procurar.",
    oQueFazer:
      "Declarar o tipo de material nos laudos da família, começando pelas de cima, que concentram o volume. Uma família resolvida vale por dezenas de laudos.",
    gravidade: "baixa",
    ocorrencias,
  };
}

export function ensaioForaDoCatalogo(
  modelos: ModeloParaAnalise[],
  tipos: TipoParaAnalise[]
): Achado {
  const ativos = new Set(
    tipos.filter((t) => t.ativo !== false).map((t) => normalizarNomeTeste(t.nome))
  );
  const porNome = new Map<string, Set<string>>();

  for (const m of modelos)
    for (const t of m.testes ?? []) {
      if (!t?.nome) continue;
      const k = normalizarNomeTeste(t.nome);
      if (ativos.has(k)) continue;
      if (!porNome.has(t.nome)) porNome.set(t.nome, new Set());
      porNome.get(t.nome)!.add(m.familia);
    }

  const ocorrencias = [...porNome]
    .sort((a, b) => b[1].size - a[1].size)
    .map(([nome, familias]) => ({
      chave: `fora:${nome}`,
      onde: `${nome}`,
      detalhe: `usado em ${familias.size} modelo(s): ${[...familias].slice(0, 5).join(", ")}${familias.size > 5 ? "…" : ""}`,
    }));

  return {
    id: "ensaio-fora-catalogo",
    titulo: "Ensaio usado em modelo mas ausente do Catálogo",
    oQueE:
      "O modelo pede um ensaio cujo nome não existe entre os ensaios ativos do Catálogo.",
    porQueImporta:
      "Ensaio fora do Catálogo não tem escala declarada nem limite sugerido. Ele nunca vai ganhar leitura automática, e o nome tende a virar variante ('Friccção' com três C).",
    oQueFazer:
      "Cadastrar o ensaio no Catálogo, ou corrigir o nome no modelo para o nome que já existe.",
    gravidade: "baixa",
    ocorrencias,
  };
}

export function achadoSpecIlegivel(
  laudos: LaudoParaAnalise[],
  modelos: ModeloParaAnalise[],
  tipos: (TipoParaAnalise & Partial<EscalaEnsaio>)[],
  corte: string | null = CORTE_AVISOS
): Achado {
  return specNaoInterpretada(laudosNoCorte(laudos, corte), escalaPorNome(tipos), modelos);
}

export function analisar(
  laudos: LaudoParaAnalise[],
  modelos: ModeloParaAnalise[],
  tipos: (TipoParaAnalise & Partial<EscalaEnsaio>)[],

  corte: string | null = CORTE_AVISOS
): Achado[] {
  const ordem: Record<Gravidade, number> = { alta: 0, media: 1, baixa: 2 };
  const escalaDe = escalaPorNome(tipos);
  const recentes = laudosNoCorte(laudos, corte);
  return [
    achadoSpecIlegivel(laudos, modelos, tipos, corte),
    desvioGrosseiro(recentes, escalaDe),
    semEspecificacao(recentes),
    specIncoerenteComEscala(modelos, tipos),
    catalogoIncompleto(tipos),
    ensaioForaDoCatalogo(modelos, tipos),
    semTipoDeMaterial(recentes),
  ]
    .filter((a) => a.ocorrencias.length > 0)
    .sort((a, b) => ordem[a.gravidade] - ordem[b.gravidade]);
}

export function novasNosUltimosDias(a: Achado, dias: number, hoje = new Date()): number {
  const limite = hoje.getTime() - dias * 86_400_000;
  return a.ocorrencias.filter((o) => {
    if (!o.quando) return false;
    const t = new Date(o.quando).getTime();
    return Number.isFinite(t) && t >= limite;
  }).length;
}
