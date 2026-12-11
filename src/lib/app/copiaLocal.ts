"use client";

const BANCO = "operacoes-demo";
const LOJA = "copias";

function abrir(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve(null);
      const pedido = indexedDB.open(BANCO, 1);
      pedido.onupgradeneeded = () => {
        if (!pedido.result.objectStoreNames.contains(LOJA)) pedido.result.createObjectStore(LOJA);
      };
      pedido.onsuccess = () => resolve(pedido.result);
      pedido.onerror = () => resolve(null);
      pedido.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function lerCopia<T>(chave: string): Promise<T | null> {
  const db = await abrir();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const pedido = db.transaction(LOJA, "readonly").objectStore(LOJA).get(chave);
      pedido.onsuccess = () => resolve((pedido.result as T | undefined) ?? null);
      pedido.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function gravarCopia<T>(chave: string, valor: T): Promise<boolean> {
  const db = await abrir();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(LOJA, "readwrite");
      tx.objectStore(LOJA).put(valor, chave);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function apagarCopiasDeOutros(usuarioId: string): Promise<void> {
  const db = await abrir();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(LOJA, "readwrite");
      const loja = tx.objectStore(LOJA);
      const pedido = loja.getAllKeys();
      pedido.onsuccess = () => {
        for (const k of pedido.result) {
          const dono = String(k).split("|").pop();
          if (dono !== usuarioId) loja.delete(k);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function apagarCopiasLocais(): Promise<void> {
  const db = await abrir();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(LOJA, "readwrite");
      tx.objectStore(LOJA).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}
