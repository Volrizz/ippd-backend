import { CreateWorkerDto } from './create-worker.dto';

export type WorkerStatus = 'online' | 'offline' | 'ocupado';

export class UpdateWorkerDto extends CreateWorkerDto {
  status: WorkerStatus;
  /** id da task que o worker está processando (null quando livre). */
  taskId: number | null;
}
