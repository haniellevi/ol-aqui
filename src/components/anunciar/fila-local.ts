// Um registro por foto. Nunca persistir o endereço assinado nem o token de envio.
export type FotoLocal = {
  chave: string;
  usuario: string;
  vitrine: string;
  anuncio: string;
  iniciar: boolean;
  rascunho: boolean;
  ordem: number;
  arquivo: Blob;
  formato?: "webp" | "jpg";
  destino?: string;
  url?: string;
};

async function transacao<T>(modo: IDBTransactionMode, executar: (loja: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const banco = await new Promise<IDBDatabase>((resolve, reject) => {
    const abrir = indexedDB.open("mdr-fotos", 1);
    abrir.onupgradeneeded = () => {
      const loja = abrir.result.createObjectStore("fila", { keyPath: "chave" });
      loja.createIndex("usuario", "usuario");
    };
    abrir.onsuccess = () => resolve(abrir.result);
    abrir.onerror = () => reject(abrir.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = banco.transaction("fila", modo);
      tx.onabort = () => reject(tx.error);
      try {
        const pedido = executar(tx.objectStore("fila"));
        tx.oncomplete = () => resolve(pedido.result);
      } catch (erro) {
        tx.abort();
        reject(erro);
      }
    });
  } finally {
    banco.close();
  }
}

export function guardarFotos(fotos: FotoLocal[]) {
  return transacao("readwrite", (loja) => {
    const pedidos = fotos.map((foto) => loja.put(foto));
    return pedidos[pedidos.length - 1];
  });
}

export function apagarLocal(chave: string) {
  return transacao("readwrite", (loja) => loja.delete(chave));
}

export function lerFoto(chave: string) {
  return transacao<FotoLocal | undefined>("readonly", (loja) => loja.get(chave));
}

export async function pendentes(usuario: string) {
  const lista = await transacao<FotoLocal[]>("readonly", (loja) => loja.index("usuario").getAll(usuario));
  return lista.sort((a, b) => a.ordem - b.ordem);
}

export async function filaExclusiva<T>(anuncio: string, tarefa: () => Promise<T>): Promise<T> {
  return navigator.locks ? await navigator.locks.request("mdr:fotos:" + anuncio, tarefa) : tarefa();
}

export async function descartarFila(anuncio: string) {
  await filaExclusiva(anuncio, () => transacao("readwrite", (loja) => {
    const cursor = loja.openCursor();
    cursor.onsuccess = () => {
      const atual = cursor.result;
      if (!atual) return;
      if (atual.value.anuncio === anuncio) atual.delete();
      atual.continue();
    };
    return cursor;
  }));
}
