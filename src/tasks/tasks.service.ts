import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { JsonFileStore } from '../common/json-file.store';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';

export interface Task {
  id: number;
  descricao: string;
  inicio: number;
  fim: number;
  status: string;
  resultado: number[] | null;
}

@Injectable()
export class TasksService {
  private readonly store = new JsonFileStore<Task>('tasks.json');

  async findAll(): Promise<Task[]> {
    return this.store.readAll();
  }

  async findOne(id: number): Promise<Task> {
    const tasks = await this.store.readAll();
    const task = tasks.find((t) => t.id === id);
    if (!task) {
      throw new NotFoundException(`Tarefa ${id} não encontrada`);
    }
    return task;
  }

  async create(dto: CreateTaskDto): Promise<Task> {
    this.validarBase(dto);
    return this.store.mutate((tasks) => {
      const novaTask: Task = {
        id: tasks.length ? Math.max(...tasks.map((t) => t.id)) + 1 : 1,
        descricao: dto.descricao,
        inicio: dto.inicio,
        fim: dto.fim,
        status: 'pendente',
        resultado: null,
      };
      tasks.push(novaTask);
      return novaTask;
    });
  }

  /** PUT: substitui todos os dados da tarefa (todos os campos são obrigatórios). */
  async update(id: number, dto: UpdateTaskDto): Promise<Task> {
    this.validarBase(dto);
    if (typeof dto.status !== 'string' || dto.resultado === undefined) {
      throw new BadRequestException(
        'PUT exige todos os campos: descricao, inicio, fim, status e resultado',
      );
    }
    return this.store.mutate((tasks) => {
      const index = this.indexOrFail(tasks, id);
      const atualizada: Task = {
        id,
        descricao: dto.descricao,
        inicio: dto.inicio,
        fim: dto.fim,
        status: dto.status,
        resultado: dto.resultado,
      };
      tasks[index] = atualizada;
      return atualizada;
    });
  }

  /** PATCH: altera apenas os campos enviados. */
  async patch(id: number, dto: Partial<UpdateTaskDto>): Promise<Task> {
    this.validarTipos(dto);
    return this.store.mutate((tasks) => {
      const index = this.indexOrFail(tasks, id);
      const atual = tasks[index];
      const atualizada: Task = {
        ...atual,
        ...this.somenteCamposDeTask(dto),
        id,
      };
      this.validarIntervalo(atualizada.inicio, atualizada.fim);
      tasks[index] = atualizada;
      return atualizada;
    });
  }

  async remove(id: number): Promise<void> {
    await this.store.mutate((tasks) => {
      const index = this.indexOrFail(tasks, id);
      tasks.splice(index, 1);
    });
  }

  private indexOrFail(tasks: Task[], id: number): number {
    const index = tasks.findIndex((t) => t.id === id);
    if (index === -1) {
      throw new NotFoundException(`Tarefa ${id} não encontrada`);
    }
    return index;
  }

  private validarBase(dto: CreateTaskDto): void {
    if (!dto || typeof dto.descricao !== 'string' || !dto.descricao.trim()) {
      throw new BadRequestException('descricao é obrigatória');
    }
    if (typeof dto.inicio !== 'number' || typeof dto.fim !== 'number') {
      throw new BadRequestException('inicio e fim devem ser números');
    }
    this.validarIntervalo(dto.inicio, dto.fim);
  }

  /** Confere o tipo apenas dos campos que vieram no body (usado no PATCH). */
  private validarTipos(dto: Partial<UpdateTaskDto>): void {
    if (!dto || Object.keys(this.somenteCamposDeTask(dto)).length === 0) {
      throw new BadRequestException('Nenhum campo válido para atualizar');
    }
    if (
      dto.descricao !== undefined &&
      (typeof dto.descricao !== 'string' || !dto.descricao.trim())
    ) {
      throw new BadRequestException('descricao deve ser um texto não vazio');
    }
    for (const campo of ['inicio', 'fim'] as const) {
      if (dto[campo] !== undefined && typeof dto[campo] !== 'number') {
        throw new BadRequestException(`${campo} deve ser um número`);
      }
    }
    if (dto.status !== undefined && typeof dto.status !== 'string') {
      throw new BadRequestException('status deve ser um texto');
    }
    if (
      dto.resultado !== undefined &&
      dto.resultado !== null &&
      !Array.isArray(dto.resultado)
    ) {
      throw new BadRequestException('resultado deve ser uma lista ou null');
    }
  }

  private validarIntervalo(inicio: number, fim: number): void {
    if (inicio > fim) {
      throw new BadRequestException('inicio não pode ser maior que fim');
    }
  }

  /** Evita que campos desconhecidos do body sejam gravados no JSON. */
  private somenteCamposDeTask(dto: Partial<UpdateTaskDto>): Partial<Task> {
    const campos: (keyof UpdateTaskDto)[] = [
      'descricao',
      'inicio',
      'fim',
      'status',
      'resultado',
    ];
    const resultado: Partial<Task> = {};
    for (const campo of campos) {
      if (dto?.[campo] !== undefined) {
        (resultado as Record<string, unknown>)[campo] = dto[campo];
      }
    }
    return resultado;
  }
}
