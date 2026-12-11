import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { erro: "O envio de fotos está desativado na versão de demonstração." },
    { status: 403 }
  );
}
