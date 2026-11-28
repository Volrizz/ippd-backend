# Backend NestJS — Tasks e Workers

Atividade prática de **Introdução ao Processamento Paralelo e Distribuído** (UFPel / LUPS) — parte 1: Backend.

API REST em NestJS com dois módulos, ambos com GET, POST, PUT, PATCH e DELETE e
persistência em arquivo JSON (pasta `data/`, fora de `src/`):

| Módulo    | Rota base  | Arquivo de dados    | Descrição |
|-----------|------------|---------------------|-----------|
| Tasks     | `/tasks`   | `data/tasks.json`   | Tarefas com um intervalo `[inicio, fim]` a ser processado |
| Workers   | `/workers` | `data/workers.json` | Máquinas worker que recebem intervalos do servidor coordenador |

O segundo módulo (**Workers**) foi escolhido para combinar com a arquitetura
coordenador/workers vista em aula: o servidor NestJS guarda as tarefas e as
máquinas que podem processá-las (`taskId` indica qual tarefa o worker está executando).

## Como rodar

Requisitos: Node.js 20+ e npm.

```bash
npm install
npm run start        # ou: npm run start:dev (recarrega ao salvar)
```

O servidor sobe em `http://localhost:3000`. O CORS está habilitado para a parte de frontend.

## Rotas

### Tasks

| Método | Rota          | Body (JSON) | Resposta |
|--------|---------------|-------------|----------|
| GET    | `/tasks`      | —           | 200, lista de tarefas |
| GET    | `/tasks/:id`  | —           | 200 ou 404 |
| POST   | `/tasks`      | `{ "descricao": "Somar primos", "inicio": 1, "fim": 1000 }` | 201, tarefa criada com `status: "pendente"` e `resultado: null` |
| PUT    | `/tasks/:id`  | todos os campos: `descricao, inicio, fim, status, resultado` | 200, 400 se faltar campo, 404 |
| PATCH  | `/tasks/:id`  | apenas os campos a alterar, ex. `{ "status": "concluida", "resultado": [303] }` | 200, 400, 404 |
| DELETE | `/tasks/:id`  | —           | 204 ou 404 |

### Workers

| Método | Rota            | Body (JSON) | Resposta |
|--------|-----------------|-------------|----------|
| GET    | `/workers`      | —           | 200, lista de workers |
| GET    | `/workers/:id`  | —           | 200 ou 404 |
| POST   | `/workers`      | `{ "nome": "Máquina 1", "host": "192.168.0.11", "nucleos": 8 }` | 201, worker criado com `status: "offline"` e `taskId: null` |
| PUT    | `/workers/:id`  | todos os campos: `nome, host, nucleos, status, taskId` | 200, 400, 404 |
| PATCH  | `/workers/:id`  | apenas os campos a alterar, ex. `{ "status": "ocupado", "taskId": 1 }` | 200, 400, 404 |
| DELETE | `/workers/:id`  | —           | 204 ou 404 |

`status` do worker: `online`, `offline` ou `ocupado`. `nucleos` precisa ser inteiro maior ou igual a 1.

## Estrutura

```
data/                      # "banco de dados" em JSON
  tasks.json
  workers.json
src/
  common/json-file.store.ts  # leitura/escrita do JSON, com fila de escrita
  tasks/                     # controller, service, module e DTOs de Tasks
  workers/                   # controller, service, module e DTOs de Workers
scripts/testar-rotas.ps1     # teste automatizado das rotas e da persistência
```

### Persistência

`JsonFileStore` (em `src/common`) é usado pelos dois services:

- cada alteração (POST/PUT/PATCH/DELETE) lê o arquivo, modifica a lista e grava de volta;
- as alterações passam por uma **fila de escrita** (`writeQueue`), uma cadeia de Promises. Assim, duas
  requisições simultâneas não leem o mesmo estado e uma não apaga a mudança da outra (condição de corrida);
- a gravação é feita num arquivo `.tmp` que depois é renomeado, para o JSON não ficar corrompido se o processo cair no meio da escrita.

## Testes

As rotas podem ser testadas no Insomnia / ReqBin ou com o script PowerShell incluído:

```powershell
# terminal 1
npm run start

# terminal 2: testa todas as rotas (sucesso e erro) e salva um snapshot dos dados
.\scripts\testar-rotas.ps1

# reinicie o servidor no terminal 1 (Ctrl+C e npm run start) e depois:
.\scripts\testar-rotas.ps1 -Verificar
```

Resultado obtido:

```
== /tasks ==
  [OK]    POST /tasks cria tarefa (201)
  [OK]    POST /tasks inválido (inicio > fim) retorna 400
  [OK]    GET /tasks lista as tarefas
  [OK]    GET /tasks/1 retorna a tarefa
  [OK]    GET /tasks/99999 retorna 404
  [OK]    PUT /tasks/1 substitui todos os campos
  [OK]    PUT /tasks/1 incompleto retorna 400
  [OK]    PATCH /tasks/1 altera só status/resultado
  [OK]    DELETE /tasks/2 retorna 204
  [OK]    GET /tasks/2 após DELETE retorna 404
== /workers ==
  [OK]    POST /workers cria worker (201)
  [OK]    POST /workers inválido (nucleos = 0) retorna 400
  [OK]    GET /workers lista os workers
  [OK]    GET /workers/1 retorna o worker
  [OK]    GET /workers/99999 retorna 404
  [OK]    PUT /workers/1 substitui todos os campos
  [OK]    PUT /workers/1 com status inválido retorna 400
  [OK]    PATCH /workers/1 altera só status/taskId
  [OK]    DELETE /workers/2 retorna 204
  [OK]    GET /workers/2 após DELETE retorna 404
Todos os testes passaram

# após reiniciar o servidor (novo processo):
== Verificando persistência após reinício ==
  [OK]    GET /tasks igual ao snapshot salvo antes do reinício
  [OK]    GET /workers igual ao snapshot salvo antes do reinício
```

Os arquivos `data/tasks.json` e `data/workers.json` do repositório guardam os dados que sobraram desse teste.

## Observação sobre a versão

O projeto foi criado com `@nestjs/cli@11` (`npx @nestjs/cli@11 new backend`) porque o CLI 12 exige
Node 22+, e a máquina usada tinha Node 20.
