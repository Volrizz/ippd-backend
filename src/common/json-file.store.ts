import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/**
 * Armazenamento simples em arquivo JSON (fora de src/, em data/).
 *
 * As operações de escrita são enfileiradas em uma "fila de promessas"
 * (writeQueue) para que duas requisições simultâneas não leiam o mesmo
 * estado e uma sobrescreva a alteração da outra.
 */
export class JsonFileStore<T> {
  private readonly filePath: string;
  private writeQueue: Promise<unknown> = Promise.resolve();

  constructor(fileName: string) {
    this.filePath = join(process.cwd(), 'data', fileName);
  }

  async readAll(): Promise<T[]> {
    try {
      const content = await readFile(this.filePath, 'utf-8');
      return content.trim() ? (JSON.parse(content) as T[]) : [];
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return [];
      }
      throw err;
    }
  }

  /**
   * Lê os itens, aplica a alteração e salva, tudo dentro da fila.
   * Retorna o valor devolvido pela função `change`.
   */
  mutate<R>(change: (items: T[]) => R | Promise<R>): Promise<R> {
    const job = this.writeQueue.then(async () => {
      const items = await this.readAll();
      const result = await change(items);
      await this.saveAll(items);
      return result;
    });
    // Mesmo que um job falhe, a fila continua funcionando para os próximos.
    this.writeQueue = job.catch(() => undefined);
    return job;
  }

  private async saveAll(items: T[]): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    // Escreve em um arquivo temporário e renomeia: evita deixar o JSON
    // corrompido se o servidor cair no meio da escrita.
    const tmp = `${this.filePath}.tmp`;
    await writeFile(tmp, JSON.stringify(items, null, 2), 'utf-8');
    await rename(tmp, this.filePath);
  }
}
