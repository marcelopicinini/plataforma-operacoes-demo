import GuardaTv from "@/components/tv/GuardaTv";

export default async function TvPage({
  params,
}: {
  params: Promise<{ maquina: string }>;
}) {
  const { maquina } = await params;
  return <GuardaTv maquina={decodeURIComponent(maquina)} />;
}
