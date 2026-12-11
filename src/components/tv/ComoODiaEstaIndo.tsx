"use client";

import type { IndicadorDoDia } from "@/lib/mes/hoje";
import type { LeituraDoMes } from "@/lib/mes/useDiaDoMes";
import { contraMeta, metaDeVelocidade } from "@/lib/mes/contraMeta";

const TOM = {
  melhor: { texto: "text-teal-300", barra: "bg-teal-400", palavra: "acima", seta: "▲" },
  na_meta: { texto: "text-slate-100", barra: "bg-slate-500", palavra: "na meta", seta: "=" },
  pior: { texto: "text-amber-300", barra: "bg-amber-400", palavra: "abaixo", seta: "▼" },
  sem_base: { texto: "text-slate-500", barra: "bg-slate-700", palavra: "sem base", seta: "" },
} as const;

const nf = (n: number, casas = 0) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

function idadeFalavel(minutos: number): string {
  if (minutos < 90) return `${minutos} minutos`;
  if (minutos < 48 * 60) return `${Math.round(minutos / 60)} horas`;
  return `${Math.round(minutos / (24 * 60))} dias`;
}

function ParHojeMeta({
  hoje,
  meta,
  tomTexto,
}: {
  hoje: string;
  meta: string | null;
  tomTexto: string;
}) {
  return (
    <div className="mt-1 flex items-stretch">
      <div className="pr-5">
        <p className="text-sm font-semibold uppercase tracking-widest text-slate-500">hoje</p>

        <p className={`font-mono text-5xl font-bold tabular-nums 2xl:text-6xl ${tomTexto}`}>
          {hoje}
        </p>
      </div>
      {meta !== null && (
        <div className="border-l border-slate-800 pl-5">
          <p className="text-sm font-semibold uppercase tracking-widest text-teal-600">meta</p>
          <p className="font-mono text-5xl font-bold tabular-nums text-teal-400 2xl:text-6xl">
            {meta}
          </p>
        </div>
      )}
    </div>
  );
}

function Cartao({
  titulo,
  tom,
  children,
}: {
  titulo: string;
  tom: (typeof TOM)[keyof typeof TOM];
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
      <div className={`h-1.5 w-full ${tom.barra}`} />
      <div className="flex flex-1 flex-col justify-between p-5">
        <p className="text-lg font-medium uppercase tracking-wide text-slate-400">{titulo}</p>
        {children}
      </div>
    </div>
  );
}

function Bloco({
  titulo,
  indicador,
  formatar,
  menorEhMelhor,
  meta,
  nota,
  avisoSemMeta,
}: {
  titulo: string;
  indicador: IndicadorDoDia;
  formatar: (n: number) => string;

  menorEhMelhor: boolean;
  meta?: number | null;
  nota?: string;

  avisoSemMeta?: string;
}) {
  const v = indicador.real === null ? null : contraMeta(indicador.real, meta, menorEhMelhor, formatar);

  const tom = v ? TOM[v.situacao] : TOM.sem_base;

  return (
    <Cartao titulo={titulo} tom={tom}>
      {indicador.real === null ? (
        <p className="mt-2 text-3xl font-semibold text-slate-500">ainda sem apontamento hoje</p>
      ) : (
        <>
          <ParHojeMeta
            hoje={formatar(indicador.real)}
            meta={meta === null || meta === undefined ? null : formatar(meta)}
            tomTexto={v ? tom.texto : "text-slate-100"}
          />
          <div className="mt-1">
            {v ? (
              <p className={`text-lg font-semibold ${tom.texto}`}>
                {tom.seta} {v.frase}
              </p>
            ) : (
              avisoSemMeta && <p className="text-lg text-amber-300">{avisoSemMeta}</p>
            )}
            {nota && <p className="text-base text-slate-500">{nota}</p>}
          </div>
        </>
      )}
    </Cartao>
  );
}

function BlocoContagem({
  titulo,
  real,
  meta,
  nota,
}: {
  titulo: string;
  real: number;
  meta?: number | null;
  nota: string;
}) {
  return (
    <Cartao titulo={titulo} tom={TOM.na_meta}>
      <ParHojeMeta
        hoje={nf(real)}
        meta={meta === null || meta === undefined ? null : nf(meta)}
        tomTexto="text-slate-100"
      />
      <p className="mt-1 text-base text-slate-500">{nota}</p>
    </Cartao>
  );
}

export type MetasDaTv = {

  setupOp?: number | null;

  paradaTotalOp?: number | null;

  velocidadeCadastrada?: number | null;

  opsDoDia?: number | null;

  pecasDoDia?: number | null;

  pecasPrevistosAgora?: number | null;
};

export default function ComoODiaEstaIndo({
  leitura,
  metas = {},
}: {
  leitura: LeituraDoMes;
  metas?: MetasDaTv;
}) {

  if (leitura === null) return null;

  const { dados, minutosDaColeta } = leitura;

  if (dados.semMes) {
    return (
      <p className="text-xl text-slate-600">
        Esta máquina não tem apontamento automático do MES: o ritmo do dia só é
        medido na Linha Alfa e na Linha Beta.
      </p>
    );
  }

  if (!dados.ok || !dados.painel) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-950 p-5">
        <p className="text-2xl text-slate-500">
          Sem leitura do apontamento: {dados.mensagem ?? "a coleta não respondeu"}
        </p>
      </div>
    );
  }

  const p = dados.painel;

  const coletaVelha = minutosDaColeta !== null && minutosDaColeta > 60;

  if (dados.fonte === "sensor") {
    const sensorCalado = minutosDaColeta === null || minutosDaColeta > 10;
    return (
      <div className="space-y-3">
        {sensorCalado && (
          <p className="rounded-lg bg-rose-600 px-4 py-2 text-xl font-bold text-white">
            {minutosDaColeta === null
              ? "O SENSOR DA MÁQUINA AINDA NÃO RESPONDEU. Os números abaixo não são de agora."
              : `SENSOR SEM RESPONDER HÁ ${idadeFalavel(minutosDaColeta).toUpperCase()}: confira o aparelho e o computador da coleta.`}
          </p>
        )}
        <div className="grid grid-cols-3 gap-4">
          <Bloco
            titulo="Tempo produzindo"
            indicador={p.ocupacao}
            formatar={(n) => `${nf(n * 100)}%`}
            menorEhMelhor={false}
            nota={
              p.minutosLigadoHoje > 0
                ? `produziu ${nf(p.minutosProduzindoHoje)} dos ${nf(p.minutosLigadoHoje)} min ligada`
                : "máquina não ligou hoje"
            }
          />
          <BlocoContagem titulo="Setup e paradas (min)" real={p.paradaMinHoje} nota={`dos quais ${nf(p.setupMinHoje)} min de setup`} />
          <BlocoContagem titulo="Produzindo hoje (min)" real={p.minutosProduzindoHoje} nota="máquina em operação" />
        </div>
        <p className="text-lg text-slate-500">medido pelo sensor da plataforma: ligada e em operação</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {(coletaVelha || minutosDaColeta === null) && (
        <p className="rounded-lg bg-amber-500 px-4 py-2 text-xl font-bold text-amber-950">
          {minutosDaColeta === null
            ? "APONTAMENTO NUNCA COLETADO. Os números abaixo podem estar velhos."
            : `ÚLTIMA COLETA HÁ ${idadeFalavel(minutosDaColeta).toUpperCase()}: o computador que coleta pode estar desligado.`}
        </p>
      )}

      <div className="grid grid-cols-3 gap-4">
        <Bloco
          titulo="Velocidade pç/min"
          indicador={p.velocidade}
          formatar={(n) => nf(n, 1)}
          menorEhMelhor={false}
          meta={metaDeVelocidade(p.padraoDoMix, metas.velocidadeCadastrada)}
          avisoSemMeta="nenhum item de hoje tem velocidade cadastrada"
          nota={
            p.padraoDoMix !== null
              ? "meta = cadastro do produto que rodou hoje"
              : "nenhum item de hoje tem cadastro: meta da aba Metas de tempo"
          }
        />
        <Bloco
          titulo="Setup por OP"
          indicador={p.setupPorOp}
          formatar={(n) => `${nf(n)} min`}
          menorEhMelhor
          meta={metas.setupOp}
          avisoSemMeta="falta o tempo-meta: aba Metas de tempo"
          nota={`${nf(p.setupMinHoje)} min apontados hoje`}
        />

        <Bloco
          titulo="Parada total por OP"
          indicador={p.paradaTotalPorOp}
          formatar={(n) => `${nf(n)} min`}
          menorEhMelhor
          meta={metas.paradaTotalOp}
          avisoSemMeta="falta o tempo-meta: aba Metas de tempo"
          nota={`inclui o setup · ${nf(p.paradaMinHoje)} min apontados hoje`}
        />

        <Bloco
          titulo="Tempo produzindo"
          indicador={p.ocupacao}
          formatar={(n) => `${nf(n * 100)}%`}
          menorEhMelhor={false}
          nota={
            p.minutosLigadoHoje > 0
              ? `produziu ${nf(p.minutosProduzindoHoje)} dos ${nf(p.minutosLigadoHoje)} min ligados`
              : "máquina não ligou hoje"
          }
        />

        <BlocoContagem
          titulo="OPs no dia"
          real={p.ops}
          meta={metas.opsDoDia}
          nota={`${nf(p.opsComMetro)} com peça apontado · meta da programação`}
        />

        <BlocoContagem
          titulo="Peças hoje"
          real={p.pecas}
          meta={metas.pecasDoDia}
          nota={
            metas.pecasPrevistosAgora !== null && metas.pecasPrevistosAgora !== undefined
              ? `previsto para esta hora: ${nf(metas.pecasPrevistosAgora)} pç`
              : "meta do dia inteiro"
          }
        />
      </div>
    </div>
  );
}
