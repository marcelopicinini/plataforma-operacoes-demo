"use client";

import Link from "next/link";

import { Carregando, ThOrdenavel } from "@/components/ui/base";
import { useEffect, useMemo, useState } from "react";
import {
  TIPOS_DE_LANCAMENTO,
  novaVersaoDe,
  novaSequenciaDe,
  proximaRepeticao,
  type TipoLancamento,
} from "@/lib/projetos/lancamento";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import CampoComSugestao from "@/components/ui/CampoComSugestao";
import CampoDeCadastro from "./CampoDeCadastro";
import { useClienteMarcas } from "@/lib/projetos/useClienteMarcas";
import Contador from "@/components/ui/Contador";
import { useProjetos } from "@/lib/projetos/useProjetos";
import { maisUsado, porUso, useVocabulario } from "@/lib/projetos/useVocabulario";
import { useCadastro } from "@/lib/projetos/useCadastro";
import { useDepara } from "@/lib/projetos/useDepara";
import { diasUteisEntre, hojeLocal } from "@/lib/projetos/fila";
import { dataBr } from "./comuns";
import { CANAIS, MOTIVOS, TAMANHOS_PROVA, nomeDaFicha, segmentoDoCanal } from "@/lib/projetos/tipos";
import { avisoDeVariante, fraseDoAviso, type FichaComVariante } from "@/lib/projetos/varianteRepetida";
import { ESTADO_DA_SOLICITACAO, camposDaFicha, type Solicitacao } from "@/lib/projetos/solicitacao";
import { clienteConhecido } from "@/lib/projetos/normalizar";
import { conferirDatasDaFicha, perguntaDaFicha } from "@/lib/projetos/conferirFicha";
import { usePergunta } from "@/components/ui/Pergunta";
import { lerSolicitacao, responderSolicitacao } from "@/lib/projetos/useSolicitacoes";
import Ordenavel from "@/components/ui/Ordenavel";
import ComboBox from "@/components/ui/ComboBox";

type LinhaDeVocabulario = { campo: string; valor: string; vezes: number };

function fichasParaLinhas(fichas: { [k: string]: unknown }[]): LinhaDeVocabulario[] {
  const campos = ["produto", "geometria", "familia_base", "marca", "canal_venda", "representante"];

  const cont = new Map<string, Map<string, number>>();
  for (const f of fichas) {
    for (const campo of campos) {
      const v = String(f[campo] ?? "").trim();
      if (!v) continue;
      const doCampo = cont.get(campo) ?? new Map<string, number>();
      doCampo.set(v, (doCampo.get(v) ?? 0) + 1);
      cont.set(campo, doCampo);
    }
  }
  return [...cont.entries()].flatMap(([campo, valores]) =>
    [...valores.entries()].map(([valor, vezes]) => ({ campo, valor, vezes }))
  );}

type FichaBase = {

  id?: string;
  ficha: number;
  versao: number;
  seq: number;
  estado: string;
  cliente: string;
  marca: string | null;
  representante: string | null;
  solicitante: string | null;
  canal_venda: string | null;
  produto: string | null;
  geometria: string | null;
  familia_base: string | null;

  base_tipo?: string | null;
  variante_base?: string | null;
  variante_comercial: string | null;
  dp: string | null;
  qtd_prancheta: number | null;
  qtd_provas: number | null;
  tamanho_provas: string | null;
};

type FichaPorNome = {
  ficha: number;
  cliente: string;
  variante_comercial: string;

  produtos: string[];
  linhas: number;
  ultimaEntrada: string;
};

export default function NovaFicha() {
  const acesso = useAcessoDaTela("projetos.ficha", ["admin"]);
  const vocab = useVocabulario();

  const cad = useCadastro();

  const solicitantesCadastrados = cad.listas.get("solicitante") ?? [];

  const clienteMarcas = useClienteMarcas();

  const depara = useDepara();
  function aplicarDepara(familia: string) {
    const r = depara.paraFamilia(familia);
    if (!r) return;
    if (r.geometria?.trim() && !geometria.trim()) setGeometria(r.geometria.trim());

  }
  const {
    fichas,
    clientes,
    carregado,
    tabelasExistem,
    cadastroOk,
    prazoDoCliente,
    calcularEntrega,
    proximaFicha,
    criar,
    feriados,

  } = useProjetos(vocab.disponivel ? "nenhuma" : "vocabulario");
  const router = useRouter();

  const [entrada, setEntrada] = useState(hojeLocal());
  const [cliente, setCliente] = useState("");
  const [dias, setDias] = useState(5);
  const [diasTocado, setDiasTocado] = useState(false);

  const [urgente, setUrgente] = useState(false);

  const [modoData, setModoData] = useState<"prazo" | "escolhida">("prazo");
  const [marca, setMarca] = useState("");

  const [marcaTocada, setMarcaTocada] = useState(false);
  const [canalTocado, setCanalTocado] = useState(false);
  const [representante, setRepresentante] = useState("");
  const [solicitante, setSolicitante] = useState("");

  const [canal, setCanal] = useState("");
  const [motivo, setMotivo] = useState<string>(MOTIVOS[0].rotulo);
  const [produto, setProduto] = useState("");
  const [geometria, setGeometria] = useState("");

  const [familiaBase, setFamiliaBase] = useState("");
  const [baseTipo, setBaseTipo] = useState("");
  const [varianteBase, setVarianteBase] = useState("");
  const [cor, setVariante] = useState("");
  const [dp, setDp] = useState("");

  const [pranchetas, setPranchetas] = useState("3");
  const [provas, setProvas] = useState("");
  const [tamanho, setTamanho] = useState<string>(TAMANHOS_PROVA[1]);

  const [pecas, setPecas] = useState("");

  const pecasGravados = pecas.trim() === "" ? null : Number(pecas.replace(",", "."));
  const [observacoes, setObservacoes] = useState("");

  const [projetosAchadas, setProjetosAchadas] = useState<FichaComVariante[]>([]);
  const [dataSolicitada, setDataSolicitada] = useState("");
  const [numeroManual, setNumeroManual] = useState("");
  const [versao, setVersao] = useState(1);
  const [seq, setSeq] = useState(10);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const termo = cor.trim();

    if (termo.length < 3) {
      setProjetosAchadas([]);
      return;
    }
    let vivo = true;

    const t = setTimeout(async () => {
      const supabase = criarClienteNavegador();
      const { data } = await supabase
        .from("projetos_ficha")
        .select("ficha, versao, seq, variante_comercial, cliente")
        .ilike("variante_comercial", `%${termo}%`)
        .limit(40);
      if (vivo) setProjetosAchadas((data ?? []) as FichaComVariante[]);
    }, 350);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [cor]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const aviso_variante = useMemo(() => avisoDeVariante(cor, projetosAchadas), [cor, projetosAchadas]);

  const [tipo, setTipo] = useState<TipoLancamento>("novo");
  const [fichaBusca, setFichaBusca] = useState("");
  const [buscando, setBuscando] = useState(false);

  const [encontradas, setEncontradas] = useState<FichaBase[] | null>(null);

  const [porNome, setPorNome] = useState<FichaPorNome[] | null>(null);
  const [baseEscolhida, setBaseEscolhida] = useState<FichaBase | null>(null);

  const [numeroRepeticao, setNumeroRepeticao] = useState<number | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const pergunta = usePergunta();
  const [pronto, setPronto] = useState<string | null>(null);

  const [fichaGravada, setFichaGravada] = useState<number | null>(null);

  const [solicitacao, setSolicitacao] = useState<Solicitacao | null>(null);
  const [solicitacaoAplicada, setSolicitacaoAplicada] = useState(false);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("solicitacao");
    if (!id) return;
    lerSolicitacao(criarClienteNavegador(), id).then((s) => {
      if (s) {
        setSolicitacao(s);

        if (s.estado !== "aberta") {
          setAviso(`Esta solicitação do representante já está "${ESTADO_DA_SOLICITACAO[s.estado]?.rotulo ?? s.estado}". Confira antes de cadastrar outra ficha a partir dela.`);
        }
      } else setAviso("Não achei a solicitação do representante indicada no endereço: cadastre a ficha normalmente.");
    });
  }, []);

  const [linhasDoCliente, setLinhasDoCliente] = useState<LinhaDeVocabulario[]>([]);

  const marcasDoCliente = useMemo(() => {
    const alvo = cliente.trim().toUpperCase();
    const c = clientes.find((x) => x.nome.trim().toUpperCase() === alvo);
    return (c ? (clienteMarcas.porCliente.get(c.id) ?? []) : []).map((l) => l.marca);
  }, [cliente, clientes, clienteMarcas.porCliente]);
  const marcasSugeridas = useMemo(() => {
    const doCadastro = cad.listas.get("marca") ?? [];
    const vistas = new Set(marcasDoCliente.map((m) => m.trim().toUpperCase()));
    return [...marcasDoCliente, ...doCadastro.filter((m) => !vistas.has(m.trim().toUpperCase()))];
  }, [marcasDoCliente, cad.listas]);

  const desativados = useMemo(
    () => new Set(clientes.filter((c) => c.ativo === false).map((c) => c.nome.trim().toUpperCase())),
    [clientes]
  );

  const sugestoes = useMemo(() => {
    type Campo = "produto" | "geometria" | "familia_base";

    const temCadastro = cad.tabelaExiste && cad.carregado && cad.itens.length > 0;
    const doCadastro = {
      produto: cad.listas.get("familia") ?? [],
      geometria: cad.listas.get("geometria") ?? [],
      familia_base: cad.listas.get("base") ?? [],
    };
    const daView = {
      produto: vocab.listas.produtos,
      geometria: vocab.listas.geometrias,
      familia_base: vocab.listas.bases,
    };
    const tirar = (f: (typeof fichas)[number], campo: Campo) => String(f[campo] ?? "").trim();
    const juntar = (campo: Campo) => {
      const todas = temCadastro
        ? doCadastro[campo]
        : vocab.disponivel
          ? daView[campo]
          : [...new Set(fichas.map((f) => tirar(f, campo)).filter(Boolean))].sort();

      const dele = porUso(linhasDoCliente, campo);
      if (dele.length === 0) return todas;
      const jaEstao = new Set(dele);
      return [...dele, ...todas.filter((v) => !jaEstao.has(v))];
    };
    return {
      produtos: juntar("produto"),
      geometrias: juntar("geometria"),
      bases: juntar("familia_base"),

      clientes: [
        ...new Set(
          [
            ...clientes.filter((c) => c.ativo !== false).map((c) => c.nome),
            ...(vocab.disponivel
              ? vocab.listas.clientes
              : fichas.map((f) => String(f.cliente ?? "").trim())),
          ].filter((n) => Boolean(n) && !desativados.has(n.trim().toUpperCase()))
        ),
      ].sort(),

      fonte: temCadastro ? ("cadastro" as const) : vocab.disponivel ? ("historico" as const) : ("fichas" as const),
    };
  }, [
    fichas,
    clientes,
    desativados,
    linhasDoCliente,
    vocab.disponivel,
    vocab.listas,
    cad.tabelaExiste,
    cad.carregado,
    cad.itens.length,
    cad.listas,
  ]);

  const entregaCalculada = useMemo(() => calcularEntrega(entrada, dias), [calcularEntrega, entrada, dias]);

  const dataDoCliente = modoData === "escolhida" && dataSolicitada ? dataSolicitada : entregaCalculada;

  const diferencaDias =
    modoData === "escolhida" && dataSolicitada ? diasUteisEntre(entregaCalculada, dataSolicitada, feriados) : 0;

  async function escolherCliente(nome: string) {
    setCliente(nome);
    const k = nome.trim().toUpperCase();
    if (!diasTocado) setDias(prazoDoCliente(nome));

    const daView = vocab.disponivel ? await vocab.doCliente(nome) : null;
    const linhas: LinhaDeVocabulario[] =
      daView ??
      (k
        ? fichasParaLinhas(
            fichas.filter((f) => String(f.cliente ?? "").trim().toUpperCase() === k)
          )
        : []);
    setLinhasDoCliente(linhas);

    const c = clientes.find((x) => x.nome.trim().toUpperCase() === k);
    if (!representante) {
      setRepresentante(c?.representante || maisUsado(linhas, "representante")?.valor || "");
    }

    if (!canalTocado) {
      const m = maisUsado(linhas, "canal_venda");

      if (m && (CANAIS as readonly string[]).includes(m.valor)) setCanal(m.valor);
    }

    if (!marcaTocada) {
      const vinculadas = c ? (clienteMarcas.porCliente.get(c.id) ?? []).map((l) => l.marca) : [];
      const cadastrada = c?.marca?.trim();
      if (vinculadas.length === 1) {
        setMarca(vinculadas[0]);
      } else if (vinculadas.length > 1) {
        setMarca("");
      } else if (cadastrada) {
        setMarca(cadastrada);
      } else {
        const m = maisUsado(linhas, "marca");
        setMarca(m?.unico ? m.valor : nome.trim());
      }
    }
  }

  async function buscarLinhasDaFicha(numero: number): Promise<FichaBase[] | null> {
    const supabase = criarClienteNavegador();
    const { data, error } = await supabase
      .from("projetos_ficha")
      .select(
        "id, ficha, versao, seq, estado, cliente, marca, representante, solicitante, canal_venda, produto, geometria, familia_base, base_tipo, variante_base, variante_comercial, dp, qtd_prancheta, qtd_provas, tamanho_provas"
      )
      .eq("ficha", numero)
      .order("seq")
      .order("versao");
    if (error) {
      setAviso(`Não consegui buscar a ficha: ${error.message}`);
      return null;
    }
    if (!data || data.length === 0) {
      setAviso(
        `A ficha ${numero} não existe na plataforma. Para desenvolvimento novo, use o tipo "Novo".`
      );
      return null;
    }
    return data as FichaBase[];
  }

  async function buscarFicha(alvo?: number) {
    const termo = fichaBusca.trim();
    const numero = alvo ?? (/^\d+$/.test(termo) ? Number(termo) : NaN);
    setAviso(null);
    setEncontradas(null);
    setBaseEscolhida(null);
    setPorNome(null);

    if (!Number.isFinite(numero)) {
      if (termo.length < 3) {
        setAviso("Digite o número da ficha, ou pelo menos 3 letras do nome da variante.");
        return;
      }
      setBuscando(true);
      const supabase = criarClienteNavegador();
      const { data, error } = await supabase
        .from("projetos_ficha")
        .select("ficha, cliente, variante_comercial, produto, entrada_em")
        .ilike("variante_comercial", `%${termo}%`)
        .order("ficha", { ascending: false })
        .limit(400);
      setBuscando(false);
      if (error) {
        setAviso(`Não consegui procurar a variante: ${error.message}`);
        return;
      }
      const grupos = new Map<number, FichaPorNome>();
      for (const l of (data ?? []) as { ficha: number; cliente: string; variante_comercial: string; produto: string | null; entrada_em: string }[]) {
        const g = grupos.get(l.ficha) ?? {
          ficha: l.ficha,
          cliente: l.cliente,
          variante_comercial: l.variante_comercial,
          produtos: [],
          linhas: 0,
          ultimaEntrada: l.entrada_em,
        };
        g.linhas++;
        if (l.produto && !g.produtos.includes(l.produto)) g.produtos.push(l.produto);
        if (l.entrada_em > g.ultimaEntrada) g.ultimaEntrada = l.entrada_em;
        grupos.set(l.ficha, g);
      }
      const lista = [...grupos.values()];
      if (lista.length === 0) {
        setAviso(`Nenhuma ficha tem uma variante com "${termo}". Para desenvolvimento novo, use o tipo "Novo".`);
        return;
      }
      setPorNome(lista);
      return;
    }

    if (numero <= 0) {
      setAviso("Digite o número da ficha que serve de base.");
      return;
    }
    setBuscando(true);
    const linhas = await buscarLinhasDaFicha(numero);
    setBuscando(false);
    if (!linhas) return;
    setFichaBusca(String(numero));
    setEncontradas(linhas);

    if (tipo === "sequencia") {
      const maisRecente = [...linhas].sort((a, b) => b.seq - a.seq || b.versao - a.versao)[0];
      escolherBase(maisRecente, linhas);
      return;
    }

    if (linhas.length === 1) escolherBase(linhas[0], linhas);
  }

  async function escolherBase(b: FichaBase, todas?: FichaBase[], qual: TipoLancamento = tipo) {
    setBaseEscolhida(b);
    const existentes = (todas ?? encontradas ?? []).map((e) => ({ versao: e.versao, seq: e.seq }));

    if (qual === "sequencia") {
      setVariante(b.variante_comercial ?? "");
      setNumeroManual(String(b.ficha));
      const id = novaSequenciaDe(existentes, b);
      setVersao(id.versao);
      setSeq(id.seq);
      return;
    }

    escolherCliente(b.cliente);
    setMarca(b.marca ?? "");
    setRepresentante(b.representante ?? "");
    setSolicitante(b.solicitante ?? "");
    setCanal(b.canal_venda ?? "");
    setProduto(b.produto ?? "");
    setGeometria(b.geometria ?? "");
    setFamiliaBase(b.familia_base ?? "");

    setBaseTipo(b.base_tipo ?? "");
    setVarianteBase(b.variante_base ?? "");
    setVariante(b.variante_comercial ?? "");
    setDp(b.dp ?? "");
    if (b.qtd_prancheta !== null) setPranchetas(String(b.qtd_prancheta));
    if (b.qtd_provas !== null) setProvas(String(b.qtd_provas));
    if (b.tamanho_provas) setTamanho(b.tamanho_provas);

    setNumeroManual(String(b.ficha));
    if (qual === "versao") {
      const id = novaVersaoDe(existentes, b);
      setVersao(id.versao);
      setSeq(id.seq);
      setMotivo("Redesenvolvimento");
    } else if (qual === "repeticao") {
      setVersao(b.versao);
      setSeq(b.seq);
      setMotivo("Repetição de produto");

      const supabase = criarClienteNavegador();
      const { data } = await supabase
        .from("projetos_repeticao")
        .select("numero")
        .eq("ficha", b.ficha)
        .eq("versao", b.versao)
        .eq("seq", b.seq);
      setNumeroRepeticao(proximaRepeticao(((data ?? []) as { numero: number }[]).map((r) => r.numero)));
    }
  }

  useEffect(() => {
    if (!solicitacao || solicitacaoAplicada || !carregado) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSolicitacaoAplicada(true);
    const c = camposDaFicha(solicitacao);
    (async () => {

      if (c.repetir) {
        const fr = c.repetir;
        setTipo("repeticao");
        setFichaBusca(String(fr.ficha));
        const linhas = await buscarLinhasDaFicha(fr.ficha);
        const b = linhas?.find((l) => l.versao === fr.versao && l.seq === fr.seq);
        if (linhas && b) {
          setEncontradas(linhas);
          await escolherBase(b, linhas, "repeticao");
        } else if (linhas) {
          setEncontradas(linhas);
          setAviso(`O representante pediu a repetição da ${nomeDaFicha(fr)}, e essa linha não existe na ficha ${fr.ficha}. Escolha a linha certa abaixo.`);
        }
      }
      if (solicitacao.origem === "nova_versao" && solicitacao.fichaBase) {
        const fb = solicitacao.fichaBase;
        setTipo("versao");
        setFichaBusca(String(fb.ficha));
        const linhas = await buscarLinhasDaFicha(fb.ficha);
        if (linhas) {
          const b = linhas.find((l) => l.versao === fb.versao && l.seq === fb.seq) ?? linhas[0];
          setEncontradas(linhas);
          await escolherBase(b, linhas, "versao");
        }
      }

      await escolherCliente(c.cliente);
      if (c.marca) {
        setMarcaTocada(true);
        setMarca(c.marca);
      }
      if (c.representante) setRepresentante(c.representante);
      if (c.solicitante) setSolicitante(c.solicitante);
      if (c.produto) setProduto(c.produto);
      if (c.geometria) setGeometria(c.geometria);
      if (c.familiaBase) setFamiliaBase(c.familiaBase);
      if (c.varianteBase) setVarianteBase(c.varianteBase);
      if (c.canal) {
        setCanalTocado(true);
        setCanal(c.canal);
      }
      if (c.pecas) setPecas(c.pecas);
      setVariante(c.cor);
      if (c.dp) setDp(c.dp);
      setPranchetas(c.pranchetas);
      if (c.provas) setProvas(c.provas);
      if (c.tamanho) setTamanho(c.tamanho);
      if (c.dataSolicitada) {
        setModoData("escolhida");
        setDataSolicitada(c.dataSolicitada);
      }
      setUrgente(c.urgente);
      if (solicitacao.origem === "nova_versao") {

        setObservacoes(c.observacoes);
      } else {
        const quem = solicitacao.representante ?? solicitacao.email ?? "";
        setObservacoes(
          [c.observacoes, `Solicitação do representante ${quem}${solicitacao.solicitante ? ` (no cliente: ${solicitacao.solicitante})` : ""}.`]
            .filter(Boolean)
            .join("\n")
        );
      }
    })();

  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solicitacao, solicitacaoAplicada, carregado]);

  if (!acesso.carregado || !carregado) {
    return <Carregando />;
  }
  if (!acesso.podeVer || !acesso.podeEditar) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        Cadastrar ficha de desenvolvimento é do comercial interno.
      </p>
    );
  }
  if (!tabelasExistem) {
    return (
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
        As tabelas do Engenharia de Variantes ainda não existem. Rode, no SQL Editor do Supabase,{" "}
        <code className="font-mono">63-engenharia-de-variantes.sql</code>.
      </p>
    );
  }

  const faltando = [

    !cadastroOk && "o cadastro de prazos/feriados não carregou (recarregue a página)",
    !cliente.trim() && "cliente",
    modoData === "escolhida" && !dataSolicitada && "a data que o cliente quer",
    !produto.trim() && "família",

    !geometria.trim() && "geometria",
    !cor.trim() && "variante comercial",
  ].filter(Boolean) as string[];

  async function salvar() {

    const datas = conferirDatasDaFicha(entrada, modoData === "escolhida" && dataSolicitada ? dataSolicitada : null, hojeLocal());
    if (datas.erros.length > 0) {
      setAviso(datas.erros.join(" "));
      return;
    }
    const avisos = [...datas.avisos];

    const quem = clienteConhecido(cliente, [...clientes.map((c) => c.nome), ...sugestoes.clientes]);
    const clienteFinal = quem.igual ?? cliente.trim();
    if (desativados.has(clienteFinal.trim().toUpperCase())) {
      avisos.push(`O cliente "${clienteFinal}" está desativado no Cadastro.`);
    }
    if (tipo !== "repeticao" && !quem.exato && !quem.igual && quem.parecidos.length > 0) {
      avisos.push(`O cliente "${cliente.trim()}" não está no cadastro e parece com ${quem.parecidos.join(", ")}. Gravar assim cria um cliente novo.`);
    }
    if (solicitacao && solicitacao.estado !== "aberta") {
      avisos.push(
        `A solicitação do representante já está "${ESTADO_DA_SOLICITACAO[solicitacao.estado]?.rotulo ?? solicitacao.estado}". Cadastrar de novo pode duplicar a ficha.`
      );
    }
    if (avisos.length > 0 && !(await pergunta.confirmar({ titulo: "Conferir a ficha", texto: perguntaDaFicha(avisos), sim: "Cadastrar assim" }))) return;

    if (pecas.trim() !== "" && !(pecasGravados !== null && pecasGravados >= 0)) {
      setAviso("As peças precisam ser um número (ex.: 1,5).");
      return;
    }

    if (tipo === "repeticao") {
      await salvarRepeticao();
      return;
    }
    setSalvando(true);
    setAviso(null);
    const r = await criar({
      cliente: clienteFinal,
      diasUteis: dias,
      entrada_em: entrada,
      data_solicitada: dataDoCliente,
      entrega_prevista: dataDoCliente,
      entrega_manual: modoData === "escolhida",
      urgente,
      marca: marca.trim() || null,
      representante: representante.trim() || null,
      solicitante: solicitante.trim() || null,
      canal_venda: canal || null,
      motivo,
      produto: produto.trim(),
      geometria: geometria.trim() || null,

      familia_base: familiaBase.trim() || null,
      base_tipo: baseTipo.trim() || null,
      variante_base: varianteBase.trim() || null,
      variante_comercial: cor.trim(),
      dp: dp.trim() || null,
      qtd_prancheta: pranchetas.trim() === "" ? null : Number(pranchetas),
      qtd_provas: provas.trim() === "" ? null : Number(provas),
      tamanho_provas: provas.trim() === "" ? null : tamanho,
      qtd_pecas: pecasGravados,
      observacoes: observacoes.trim() || null,
      ficha: tipo === "interna" || numeroManual.trim() === "" ? null : Number(numeroManual),
      versao,
      seq,
      serie: tipo === "interna" ? "interna" : "papel",
    });
    setSalvando(false);

    if (r.erro && r.ficha === undefined) {
      setAviso(r.erro);
      return;
    }
    if (r.erro) setAviso(r.erro);
    setFichaGravada(r.ficha ?? null);
    setPronto(nomeDaFicha({ ficha: r.ficha ?? 0, versao, seq }));

    if (solicitacao && r.id && solicitacao.estado === "aberta") {
      const e = await responderSolicitacao(criarClienteNavegador(), solicitacao.id, "atendida", {
        fichaId: r.id,
        resposta: `Ficha ${nomeDaFicha({ ficha: r.ficha ?? 0, versao, seq })}`,
      });
      if (e) setAviso(`A ficha gravou, mas a solicitação do representante não fechou: ${e}`);
      else setSolicitacao(null);
    }
  }

  async function salvarRepeticao() {
    if (!baseEscolhida) {
      setAviso("Busque a ficha e escolha qual linha vai ser repetida.");
      return;
    }
    setSalvando(true);
    setAviso(null);
    const supabase = criarClienteNavegador();
    const linha = {
      ficha: baseEscolhida.ficha,
      versao: baseEscolhida.versao,
      seq: baseEscolhida.seq,
      numero: numeroRepeticao ?? 1,
      entrada_em: entrada,
      entrega_prevista: dataDoCliente,
      qtd_prancheta: pranchetas.trim() === "" ? null : Number(pranchetas),
      qtd_provas: provas.trim() === "" ? null : Number(provas),
      tamanho_provas: provas.trim() === "" ? null : tamanho,
      observacoes: observacoes.trim() || null,

      ...(pecasGravados ? { qtd_pecas: pecasGravados } : {}),
    };

    const outroCliente = cliente.trim() !== "" && cliente.trim().toUpperCase() !== String(baseEscolhida.cliente ?? "").trim().toUpperCase();
    const doPedido = outroCliente
      ? {
          cliente: cliente.trim(),
          marca: marca.trim() || null,
          representante: representante.trim() || null,
          solicitante: solicitante.trim() || null,
          canal_venda: canal || null,
        }
      : {};
    let { error } = await supabase.from("projetos_repeticao").insert({ ...linha, ...doPedido });
    let semCliente = false;
    if (error && outroCliente && (error.code === "PGRST204" || error.code === "42703")) {

      ({ error } = await supabase.from("projetos_repeticao").insert(linha));
      semCliente = !error;
    }
    setSalvando(false);
    if (semCliente) setAviso(`A repetição gravou, mas com o cliente da ficha original (${baseEscolhida.cliente}): falta rodar a migração 251 para guardar ${cliente.trim()}.`);
    if (error) {
      setAviso(
        error.code === "23505"
          ? "Esta repetição já foi lançada — alguém registrou o mesmo número agora há pouco."
          : `Não gravou a repetição: ${error.message}`
      );
      return;
    }
    setPronto(
      `${nomeDaFicha(baseEscolhida)} — ${numeroRepeticao ?? 1}ª repetição`
    );

    if (solicitacao && solicitacao.estado === "aberta") {
      const e = await responderSolicitacao(criarClienteNavegador(), solicitacao.id, "atendida", {
        fichaId: baseEscolhida.id ?? null,
        resposta: `${numeroRepeticao ?? 1}ª repetição da ${nomeDaFicha(baseEscolhida)}`,
      });
      if (e) setAviso(`A repetição gravou, mas a solicitação do representante não fechou: ${e}`);
      else setSolicitacao(null);
    }
  }

  if (pronto) {
    return (
      <div className="space-y-4">

        {aviso && (
          <p className="rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            {aviso}
          </p>
        )}
        <p className="rounded-md bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:bg-teal-500/10 dark:text-teal-300">
          Ficha <strong className="font-mono">{pronto}</strong> cadastrada e já na fila do
          engenharia.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {

              setPronto(null);
              setVariante("");
              setDp("");

              setUrgente(false);
              setObservacoes("");
              setSeq(seq + 10);
              if (fichaGravada !== null) setNumeroManual(String(fichaGravada));
            }}
            className="rounded-md bg-teal-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-teal-700"
          >
            Cadastrar a próxima variante deste cliente (seq {seq + 10})
          </button>
          <button
            type="button"
            onClick={() => router.push("/desenvolvimento")}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-600 transition hover:border-teal-500 dark:border-slate-700 dark:text-slate-300"
          >
            Ver a fila
          </button>
        </div>
      </div>
    );
  }

  return (

    <div className="space-y-3">
      {pergunta.janela}
      {aviso && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          {aviso}
        </p>
      )}

      {solicitacao && solicitacao.origem === "nova_versao" && (
        <p className="rounded-md border border-violet-300 bg-violet-50 px-3 py-2 text-sm text-violet-900 dark:border-violet-800 dark:bg-violet-500/10 dark:text-violet-200">
          <strong>Nova versão</strong> da ficha{" "}
          <strong className="font-mono">{solicitacao.fichaBase ? nomeDaFicha(solicitacao.fichaBase) : "?"}</strong>, reprovada por{" "}
          {solicitacao.representante ?? solicitacao.email ?? "?"}. Tudo veio da ficha anterior: ajuste observação, fichas e peças (e o
          que mais mudou) e cadastre. A versão sobe sozinha e o sequencial não é consumido.
        </p>
      )}
      {solicitacao && solicitacao.origem !== "nova_versao" && (
        <p className="rounded-md border border-teal-300 bg-teal-50 px-3 py-2 text-sm text-teal-900 dark:border-teal-800 dark:bg-teal-500/10 dark:text-teal-200">
          Preenchida a partir da <strong>solicitação do representante {solicitacao.representante ?? solicitacao.email}</strong> para{" "}
          <strong>{solicitacao.cliente}</strong>
          {solicitacao.dataDesejada ? `, pedida para ${dataBr(solicitacao.dataDesejada)}` : ""}. Confira e complete família, geometria, liga e
          canal; ao cadastrar, a solicitação fecha como &ldquo;virou ficha&rdquo;.
        </p>
      )}

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/40">
          <div className="flex flex-wrap gap-1.5">
            {TIPOS_DE_LANCAMENTO.map((t) => (
              <button
                key={t.id}
                type="button"
                title={t.explica}
                onClick={() => {
                  setTipo(t.id);
                  setEncontradas(null);
                  setPorNome(null);
                  setBaseEscolhida(null);
                  setNumeroRepeticao(null);
                  if (t.id === "novo" || t.id === "interna") {
                    setNumeroManual("");
                    setVersao(1);
                    setSeq(10);
                  }

                  if (t.id === "interna") {
                    void escolherCliente("ENGENHARIA");
                    setMotivo("Teste de formulação");
                  }
                }}
                className={`rounded-md border px-2.5 py-1 text-xs transition ${
                  tipo === t.id
                    ? "border-teal-500 bg-teal-50 font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                    : "border-slate-300 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:text-slate-300"
                }`}
              >
                {t.rotulo}
              </button>
            ))}
          </div>

          <span className="ml-auto flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-[11px] uppercase tracking-wide text-slate-400">Vai nascer</span>
            <strong
              className="font-mono text-base text-slate-900 dark:text-slate-100"
              title={
                tipo === "novo"
                  ? "A plataforma numera sozinha, sempre acima da maior ficha existente. Versão 1."
                  : tipo === "interna"
                    ? "Sem ficha de perfil: a plataforma numera na série ENGENHARIA, na hora de gravar."
                    : tipo === "versao"
                    ? "A versão sobe sozinha, e a família continua a mesma da ficha liga."
                    : tipo === "sequencia"
                      ? "Outro material com a mesma variante: a família seguinte da ficha, sempre na versão 1."
                      : "A repetição mantém a identidade inteira e ganha um número próprio."
              }
            >
              {tipo === "novo"
                ? nomeDaFicha({ ficha: proximaFicha(), versao: 1, seq: 10 })
                : tipo === "interna"
                  ? "ENG-…/1-10"
                  : baseEscolhida
                  ? nomeDaFicha({ ficha: Number(numeroManual) || baseEscolhida.ficha, versao, seq })
                  : "escolha a ficha liga"}
            </strong>
            {tipo === "repeticao" && numeroRepeticao !== null && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">{numeroRepeticao}ª repetição</span>
            )}
          </span>
        </div>

        {tipo !== "novo" && tipo !== "interna" && (
          <div className="space-y-2 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {tipo === "sequencia" ? "Ficha da variante" : "Ficha de base"}
              </span>

              <input
                type="text"
                value={fichaBusca}
                onChange={(e) => setFichaBusca(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    buscarFicha();
                  }
                }}
                className={`${INPUT_CURTO} w-56 py-1`}
                placeholder="nº da ficha ou nome da variante"
                title="Digite o número da ficha (ex.: 5012) ou parte do nome da variante (ex.: CHERRY) e Enter."
              />
              <button
                type="button"
                onClick={() => void buscarFicha()}
                disabled={buscando}
                className="rounded-md bg-teal-600 px-3 py-1 text-xs font-medium text-white transition hover:bg-teal-700 disabled:opacity-40"
              >
                {buscando ? "…" : "buscar"}
              </button>
              {baseEscolhida && (
                <span className="text-xs text-teal-700 dark:text-teal-400">
                  {tipo === "sequencia" ? (
                    <>
                      variante <strong>{baseEscolhida.variante_comercial}</strong>, da ficha{" "}
                      <strong className="font-mono">{baseEscolhida.ficha}</strong>. A família, a geometria e a liga são
                      deste material novo: preencha abaixo.
                    </>
                  ) : (
                    <>
                      liga: <strong className="font-mono">{nomeDaFicha(baseEscolhida)}</strong>
                    </>
                  )}
                </span>
              )}
            </div>

            {porNome && !baseEscolhida && (
              <div className="overflow-hidden rounded-md border border-slate-200 dark:border-slate-800">
                <p className="border-b border-slate-200 px-3 py-1.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  {porNome.length === 1 ? "Uma ficha tem" : `${porNome.length} fichas têm`} uma variante com{" "}
                  <strong>&ldquo;{fichaBusca.trim()}&rdquo;</strong>. Escolha a que serve de base.
                </p>
                <Ordenavel linhas={porNome.slice(0, 40)} ordemNatural="da busca" valorDe={(g, c) => (c === "produto" ? g.produtos[0] ?? null : (g as unknown as Record<string, unknown>)[c])}>
                  {(o) => (
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">

                          <ThOrdenavel {...o.cabecalho("ficha")} className="px-3 py-1.5">Ficha</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("cliente", true)} className="px-3 py-1.5">Cliente</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("produto", true)} className="px-3 py-1.5">Família</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("variante_comercial", true)} className="px-3 py-1.5">Variante</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("ultimaEntrada")} className="px-3 py-1.5">Última entrada</ThOrdenavel>
                          <th className="px-3 py-1.5"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {o.linhas.map((g) => (
                          <tr key={g.ficha} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                            <td className="px-3 py-1.5 font-mono text-xs">{g.ficha}</td>
                            <td className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300">{g.cliente}</td>
                            <td className="px-3 py-1.5 text-xs text-slate-500" title={g.produtos.join(", ")}>
                              {g.produtos.slice(0, 3).join(", ")}
                              {g.produtos.length > 3 ? ` +${g.produtos.length - 3}` : ""}
                              <span className="text-slate-400"> · {g.linhas} {g.linhas === 1 ? "linha" : "linhas"}</span>
                            </td>
                            <td className="px-3 py-1.5">{g.variante_comercial}</td>
                            <td className="px-3 py-1.5 text-xs tabular-nums text-slate-400">{dataBr(g.ultimaEntrada)}</td>
                            <td className="px-3 py-1.5 text-right">
                              <button
                                type="button"
                                onClick={() => void buscarFicha(g.ficha)}
                                className="rounded border border-teal-400 px-2 py-0.5 text-xs text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-500/10"
                              >
                                escolher
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </Ordenavel>
                {porNome.length > 40 && (
                  <p className="px-3 py-1.5 text-xs text-amber-700 dark:text-amber-400">
                    Mostrando 40 de {porNome.length}. Escreva mais letras do nome para afinar.
                  </p>
                )}
              </div>
            )}

            {encontradas && encontradas.length > 1 && !baseEscolhida && tipo !== "sequencia" && (
              <div className="overflow-hidden rounded-md border border-slate-200 dark:border-slate-800">
                <Ordenavel linhas={encontradas} ordemNatural="da ficha" valorDe={(e, c) => (c === "versao" ? e.versao * 1000 + e.seq : (e as unknown as Record<string, unknown>)[c])}>
                  {(o) => (
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
                          <ThOrdenavel {...o.cabecalho("versao")} className="px-3 py-1.5">Versão/Seq</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("produto", true)} className="px-3 py-1.5">Família</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("variante_comercial", true)} className="px-3 py-1.5">Variante</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("estado", true)} className="px-3 py-1.5">Estado</ThOrdenavel>
                          <th className="px-3 py-1.5"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {o.linhas.map((e) => (
                          <tr key={`${e.versao}-${e.seq}`} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                            <td className="px-3 py-1.5 font-mono text-xs">
                              {e.versao}-{e.seq}
                            </td>
                            <td className="px-3 py-1.5 text-xs text-slate-500">{e.produto}</td>
                            <td className="px-3 py-1.5">{e.variante_comercial}</td>
                            <td className="px-3 py-1.5 text-xs text-slate-400">{e.estado}</td>
                            <td className="px-3 py-1.5 text-right">
                              <button
                                type="button"
                                onClick={() => escolherBase(e)}
                                className="rounded border border-teal-400 px-2 py-0.5 text-xs text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-500/10"
                              >
                                usar como liga
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </Ordenavel>
              </div>
            )}
          </div>
        )}

        <div className="grid gap-x-3 gap-y-2.5 px-4 py-3 sm:grid-cols-2 lg:grid-cols-12">
          <Campo className="lg:col-span-2" rotulo="Entrada" ajuda="quando chegou">
            <input type="date" value={entrada} onChange={(e) => setEntrada(e.target.value)} className={INPUT} />
          </Campo>

          <Campo className="lg:col-span-4" rotulo="Cliente" obrigatorio ajuda="preenche prazo, canal, marca e representante">
            <CampoComSugestao
              valor={cliente}
              onChange={escolherCliente}
              opcoes={sugestoes.clientes}
              placeholder="comece a digitar o cliente"
              vazio="Cliente novo. Escreva o nome e informe o prazo dele ao lado."
            />
          </Campo>

          <Campo className="lg:col-span-1" rotulo="Prazo" ajuda="dias úteis">
            <input
              type="number"
              min={0}
              max={60}
              value={dias}
              onChange={(e) => {
                setDias(Number(e.target.value) || 0);
                setDiasTocado(true);
              }}
              title="Dias ÚTEIS de processamento interno negociados com este cliente. Vem do cadastro e pode ser corrigido aqui."
              className={INPUT}
            />
          </Campo>

          <div className="min-w-0 sm:col-span-2 lg:col-span-5">
            <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
              O cliente quer em<span className="text-slate-400"> · pelo prazo dele ou uma data própria</span>
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setModoData("prazo")}
                title={`${dias} dia${dias === 1 ? "" : "s"} úte${dias === 1 ? "il" : "is"} a partir do dia seguinte à entrada, sem fim de semana e sem feriado cadastrado: o prazo comercial negociado com este cliente.`}
                className={`rounded-md border px-2.5 py-1.5 text-xs transition ${
                  modoData === "prazo"
                    ? "border-teal-500 bg-teal-50 font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                    : "border-slate-300 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:text-slate-300"
                }`}
              >
                prazo · <strong className="font-mono">{dataBr(entregaCalculada)}</strong>
              </button>
              <button
                type="button"
                onClick={() => setModoData("escolhida")}
                title="O cliente pediu uma data própria, em geral mais curta que o prazo negociado."
                className={`rounded-md border px-2.5 py-1.5 text-xs transition ${
                  modoData === "escolhida"
                    ? "border-teal-500 bg-teal-50 font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                    : "border-slate-300 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:text-slate-300"
                }`}
              >
                outra data
              </button>
              {modoData === "escolhida" && (
                <input
                  type="date"
                  value={dataSolicitada}
                  onChange={(e) => setDataSolicitada(e.target.value)}
                  className={`${INPUT_DATA} py-1`}
                  autoFocus
                />
              )}
              <label
                className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition ${
                  urgente
                    ? "border-rose-400 bg-rose-50 font-medium text-rose-700 dark:border-rose-700 dark:bg-rose-500/10 dark:text-rose-300"
                    : "border-slate-300 text-slate-500 hover:border-rose-300 dark:border-slate-700 dark:text-slate-400"
                }`}
                title="A ficha aparece marcada na Programação da engenharia e fica no topo da fila do comercial."
              >
                <input type="checkbox" checked={urgente} onChange={(e) => setUrgente(e.target.checked)} className="accent-rose-600" />
                urgente
              </label>
            </div>

            {modoData === "escolhida" && dataSolicitada && diferencaDias !== 0 && (
              <p className={`mt-1 text-[11px] ${diferencaDias < 0 ? "text-amber-700 dark:text-amber-400" : "text-slate-400"}`}>
                {diferencaDias < 0
                  ? `${-diferencaDias} dia${diferencaDias === -1 ? "" : "s"} úte${diferencaDias === -1 ? "il" : "is"} ANTES do prazo comercial (${dataBr(entregaCalculada)}): o cliente quer mais rápido do que o negociado.`
                  : `${diferencaDias} dia${diferencaDias === 1 ? "" : "s"} úte${diferencaDias === 1 ? "il" : "is"} depois do prazo comercial (${dataBr(entregaCalculada)}).`}
              </p>
            )}
          </div>

          <Campo className="lg:col-span-3" rotulo="Marca" ajuda="quando é de uma marca do cliente">
            <input
              value={marca}
              list="marcas-do-cliente"
              onChange={(e) => {
                setMarcaTocada(true);
                setMarca(e.target.value);
              }}
              className={INPUT}
            />

            <datalist id="marcas-do-cliente">
              {marcasSugeridas.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>

            {marcasDoCliente.length > 0 && (
              <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px]">
                <span className="text-slate-500 dark:text-slate-400">marcas de {cliente.trim()}:</span>
                {marcasDoCliente.map((m) => {
                  const ativa = marca.trim().toUpperCase() === m.trim().toUpperCase();
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMarcaTocada(true);
                        setMarca(m);
                      }}
                      className={`rounded border px-1.5 py-0.5 ${
                        ativa
                          ? "border-teal-500 bg-teal-50 text-teal-800 dark:border-teal-500/60 dark:bg-teal-500/15 dark:text-teal-200"
                          : "border-slate-300 text-slate-600 hover:border-teal-400 dark:border-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            )}
          </Campo>

          <Campo className="lg:col-span-3" rotulo="Representante">
            <CampoDeCadastro
              tipo="representante"
              rotulo="representante"
              valor={representante}
              onChange={setRepresentante}
              opcoes={cad.listas.get("representante") ?? []}
              placeholder="escolha ou cadastre"
              itens={cad.itens}
              podeCadastrar={acesso.podeEditar}
              onCriar={cad.criar}
              onReativar={cad.alternar}
            />
          </Campo>

          <Campo className="lg:col-span-3" rotulo="Solicitante" ajuda="quem, no cliente, pediu">
            <input
              value={solicitante}
              onChange={(e) => setSolicitante(e.target.value)}
              list="solicitantes-do-cliente"
              placeholder="nome da pessoa no cliente"
              className={INPUT}
            />
            <datalist id="solicitantes-do-cliente">
              {solicitantesCadastrados.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </Campo>

          <Campo className="lg:col-span-3" rotulo="Canal / unidade" ajuda="define o segmento">
            <ComboBox
              opcoes={[{ value: "", label: "(não informado)" }, ...CANAIS.map((c) => ({ value: c, label: `${c} · ${segmentoDoCanal(c)}` }))]}
              valor={canal}
              onChange={(v) => {
                setCanalTocado(true);
                setCanal(v);
              }}
            />
          </Campo>
        </div>

        <div className="border-t border-slate-200 px-4 py-3 dark:border-slate-800">

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-slate-500 dark:text-slate-400">Motivo</span>
            {MOTIVOS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMotivo(m.rotulo)}
                title={m.explica}
                className={`rounded-md border px-2.5 py-1 text-xs transition ${
                  motivo === m.rotulo
                    ? "border-teal-500 bg-teal-50 font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-400"
                    : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                {m.rotulo}
              </button>
            ))}
          </div>

          <div className="mt-2.5 grid gap-x-3 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-12">

            <Campo className="lg:col-span-3" rotulo="Família" obrigatorio ajuda="o que o esquema chama de produto">
              <CampoDeCadastro
                tipo="familia"
                rotulo="família"
                valor={produto}
                onChange={(v) => {
                  setProduto(v);

                  aplicarDepara(v);
                }}
                opcoes={sugestoes.produtos}
                placeholder="escolha ou escreva"
                itens={cad.itens}
                podeCadastrar={acesso.podeEditar}
                onCriar={cad.criar}
                onReativar={cad.alternar}
              />
            </Campo>
            <Campo className="lg:col-span-2" rotulo="Geometria" obrigatorio ajuda="perfil ou nenhum">
              <CampoDeCadastro
                tipo="geometria"
                rotulo="geometria"
                valor={geometria}
                onChange={setGeometria}
                opcoes={sugestoes.geometrias}
                placeholder="escolha ou escreva"
                itens={cad.itens}
                podeCadastrar={acesso.podeEditar}
                onCriar={cad.criar}
                onReativar={cad.alternar}
              />
            </Campo>

            <Campo className="lg:col-span-2" rotulo="Variante de base" ajuda="vazio = a engenharia define">
              <CampoDeCadastro
                tipo="variante_base"
                rotulo="variante de base"
                valor={varianteBase}
                onChange={setVarianteBase}
                opcoes={cad.listas.get("variante_base") ?? []}
                placeholder="a variante da base, se souber"
                itens={cad.itens}
                podeCadastrar={acesso.podeEditar}
                onCriar={cad.criar}
                onReativar={cad.alternar}
              />
            </Campo>
            <Campo className="lg:col-span-3" rotulo="Variante comercial" obrigatorio ajuda="o nome que vai na ficha e no pedido">

              <input value={cor} onChange={(e) => setVariante(e.target.value)} placeholder="o nome comercial da variante" className={INPUT} />
            </Campo>
            <Campo className="lg:col-span-2" rotulo="DP" ajuda="produto novo">
              <input value={dp} onChange={(e) => setDp(e.target.value)} placeholder="o código do DP, se houver" className={INPUT} />
            </Campo>

            {(fraseDoAviso(aviso_variante) || aviso_variante.parecidas.length > 0) && (
              <div className="sm:col-span-2 lg:col-span-12">
                {fraseDoAviso(aviso_variante) && (
                  <p className="rounded-md border border-amber-300 bg-amber-50 px-2 py-1.5 text-xs text-amber-900 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
                    <strong>{fraseDoAviso(aviso_variante)}</strong> {aviso_variante.exemplos.map((e) => nomeDaFicha(e)).join(", ")}. Se for a mesma variante,
                    considere lançar como nova versão ou nova família em vez de ficha nova.
                  </p>
                )}
                {aviso_variante.parecidas.length > 0 && (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Já existem, parecidas:{" "}
                    {aviso_variante.parecidas.map((c, i) => (
                      <span key={c}>
                        {i > 0 && " · "}
                        <button type="button" onClick={() => setVariante(c)} className="underline decoration-dotted hover:text-slate-800 dark:hover:text-slate-200">
                          {c}
                        </button>
                      </span>
                    ))}
                  </p>
                )}
              </div>
            )}

            <Campo className="lg:col-span-2" rotulo="Pranchetas" ajuda="normal 3">
              <Contador valor={pranchetas} onChange={setPranchetas} min={0} max={20} />
            </Campo>
            <Campo className="lg:col-span-2" rotulo="Peças">
              <Contador valor={provas} onChange={setProvas} min={0} max={50} />
            </Campo>

            <Campo className="lg:col-span-3" rotulo="Tamanho das peças">
              <div className={`flex gap-1.5 ${Number(provas) > 0 ? "" : "opacity-50"}`}>
                {TAMANHOS_PROVA.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTamanho(t)}
                    className={`rounded-md border px-2.5 py-1.5 text-xs transition ${
                      tamanho === t
                        ? "border-teal-500 bg-teal-50 font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-400"
                        : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    {t} cm
                  </button>
                ))}
              </div>
            </Campo>

            <Campo className="lg:col-span-2" rotulo="Peças" ajuda="peça piloto em quantidade">
              <input
                inputMode="decimal"
                value={pecas}
                onChange={(e) => setPecas(e.target.value.replace(/[^\d.,]/g, ""))}
                placeholder="em peças"
                className={INPUT}
              />
            </Campo>
            <Campo className="sm:col-span-2 lg:col-span-3" rotulo="Observações" ajuda="requisito do cliente, informação técnica">
              <textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} rows={2} className={INPUT} />
            </Campo>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/40">
          <button
            type="button"
            disabled={salvando || faltando.length > 0}
            onClick={salvar}
            className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-40"
          >
            {salvando ? "Gravando…" : "Cadastrar e mandar para a fila"}
          </button>
          {faltando.length > 0 && <span className="text-sm text-slate-500 dark:text-slate-400">falta preencher: {faltando.join(", ")}</span>}

          <span className="ml-auto text-right text-[11px] text-slate-400">
            {sugestoes.fonte === "cadastro" ? (
              <>
                As listas vêm do{" "}
                <Link href="/desenvolvimento/cadastro" className="underline decoration-dotted hover:text-teal-600">
                  Cadastro
                </Link>{" "}
                e mostram só o que está ligado — não achou? escreva assim mesmo.
                {linhasDoCliente.length > 0 && (
                  <>
                    {" "}
                    {cliente.trim()} já pediu {porUso(linhasDoCliente, "produto").length} produto
                    {porUso(linhasDoCliente, "produto").length === 1 ? "" : "s"}: eles vêm no topo.
                  </>
                )}
              </>
            ) : (
              <span className="text-amber-700 dark:text-amber-500">
                As listas ainda vêm do histórico bruto. Rodando <code className="font-mono">76-variantes-cadastro.sql</code> passam a vir do Cadastro.
              </span>
            )}
          </span>
        </div>
      </section>
    </div>
  );
}

const INPUT =
  "w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100";

const INPUT_CURTO = `${INPUT} max-w-[8rem]`;
const INPUT_DATA = `${INPUT} max-w-[11rem]`;

function Campo({
  rotulo,
  ajuda,
  obrigatorio,
  className,
  children,
}: {
  rotulo: string;
  ajuda?: string;
  obrigatorio?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`block min-w-0 ${className ?? ""}`}>
      <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
        {rotulo}
        {obrigatorio && <span className="text-rose-500"> *</span>}
        {ajuda && <span className="text-slate-400"> · {ajuda}</span>}
      </span>
      {children}
    </label>
  );
}
