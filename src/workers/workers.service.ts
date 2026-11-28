import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { JsonFileStore } from '../common/json-file.store';
import { CreateWorkerDto } from './dto/create-worker.dto';
import { UpdateWorkerDto, WorkerStatus } from './dto/update-worker.dto';

export interface Worker {
  id: number;
  nome: string;
  host: string;
  nucleos: number;
  status: WorkerStatus;
  taskId: number | null;
  criadoEm: string;
  atualizadoEm: string;
}

const STATUS_VALIDOS: WorkerStatus[] = ['online', 'offline', 'ocupado'];
const CAMPOS_EDITAVEIS: (keyof UpdateWorkerDto)[] = [
  'nome',
  'host',
  'nucleos',
  'status',
  'taskId',
];

@Injectable()
export class WorkersService {
  private readonly store = new JsonFileStore<Worker>('workers.json');

  async findAll(): Promise<Worker[]> {
    return this.store.readAll();
  }

  async findOne(id: number): Promise<Worker> {
    const workers = await this.store.readAll();
    const worker = workers.find((w) => w.id === id);
    if (!worker) {
      throw new NotFoundException(`Worker ${id} não encontrado`);
    }
    return worker;
  }

  async create(dto: CreateWorkerDto): Promise<Worker> {
    this.validarCampos(dto, ['nome', 'host', 'nucleos']);
    return this.store.mutate((workers) => {
      const agora = new Date().toISOString();
      const novo: Worker = {
        id: workers.length ? Math.max(...workers.map((w) => w.id)) + 1 : 1,
        nome: dto.nome,
        host: dto.host,
        nucleos: dto.nucleos,
        status: 'offline',
        taskId: null,
        criadoEm: agora,
        atualizadoEm: agora,
      };
      workers.push(novo);
      return novo;
    });
  }

  /** PUT: substitui todos os dados editáveis do worker. */
  async update(id: number, dto: UpdateWorkerDto): Promise<Worker> {
    this.validarCampos(dto, CAMPOS_EDITAVEIS);
    return this.store.mutate((workers) => {
      const index = this.indexOrFail(workers, id);
      const atualizado: Worker = {
        id,
        nome: dto.nome,
        host: dto.host,
        nucleos: dto.nucleos,
        status: dto.status,
        taskId: dto.taskId,
        criadoEm: workers[index].criadoEm,
        atualizadoEm: new Date().toISOString(),
      };
      workers[index] = atualizado;
      return atualizado;
    });
  }

  /** PATCH: altera somente os campos enviados. */
  async patch(id: number, dto: Partial<UpdateWorkerDto>): Promise<Worker> {
    const enviados = CAMPOS_EDITAVEIS.filter((c) => dto?.[c] !== undefined);
    if (enviados.length === 0) {
      throw new BadRequestException('Nenhum campo válido para atualizar');
    }
    this.validarCampos(dto, enviados);
    return this.store.mutate((workers) => {
      const index = this.indexOrFail(workers, id);
      const atualizado: Worker = { ...workers[index] };
      for (const campo of enviados) {
        (atualizado as unknown as Record<string, unknown>)[campo] = dto[campo];
      }
      atualizado.atualizadoEm = new Date().toISOString();
      workers[index] = atualizado;
      return atualizado;
    });
  }

  async remove(id: number): Promise<void> {
    await this.store.mutate((workers) => {
      const index = this.indexOrFail(workers, id);
      workers.splice(index, 1);
    });
  }

  private indexOrFail(workers: Worker[], id: number): number {
    const index = workers.findIndex((w) => w.id === id);
    if (index === -1) {
      throw new NotFoundException(`Worker ${id} não encontrado`);
    }
    return index;
  }

  /** Valida os campos indicados (todos obrigatórios nesse caso). */
  private validarCampos(
    dto: Partial<UpdateWorkerDto>,
    campos: (keyof UpdateWorkerDto)[],
  ): void {
    if (!dto) {
      throw new BadRequestException('Body vazio');
    }
    for (const campo of campos) {
      const valor = dto[campo];
      switch (campo) {
        case 'nome':
        case 'host':
          if (typeof valor !== 'string' || !valor.trim()) {
            throw new BadRequestException(`${campo} é obrigatório (texto)`);
          }
          break;
        case 'nucleos':
          if (!Number.isInteger(valor) || (valor as number) < 1) {
            throw new BadRequestException('nucleos deve ser um inteiro >= 1');
          }
          break;
        case 'status':
          if (!STATUS_VALIDOS.includes(valor as WorkerStatus)) {
            throw new BadRequestException(
              `status deve ser: ${STATUS_VALIDOS.join(', ')}`,
            );
          }
          break;
        case 'taskId':
          if (valor !== null && !Number.isInteger(valor)) {
            throw new BadRequestException('taskId deve ser inteiro ou null');
          }
          break;
      }
    }
  }
}
