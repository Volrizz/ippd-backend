<#
  Testa as rotas GET, POST, PUT, PATCH e DELETE de /tasks e /workers.

  Uso (com o servidor rodando em outro terminal: npm run start):
    .\scripts\testar-rotas.ps1                       # testa o CRUD e salva um snapshot
    .\scripts\testar-rotas.ps1 -Verificar            # após reiniciar o servidor, confere se os dados continuam lá
#>
param(
  [string]$BaseUrl = 'http://localhost:3000',
  [string]$Snapshot = (Join-Path $PSScriptRoot 'snapshot.json'),
  [switch]$Verificar
)

$ErrorActionPreference = 'Stop'
$script:falhas = 0

function Invoke-Api([string]$Metodo, [string]$Rota, $Body = $null) {
  $params = @{ Uri = "$BaseUrl$Rota"; Method = $Metodo; UseBasicParsing = $true }
  if ($null -ne $Body) {
    $params.ContentType = 'application/json; charset=utf-8'
    $params.Body = [System.Text.Encoding]::UTF8.GetBytes(($Body | ConvertTo-Json -Depth 5 -Compress))
  }
  try {
    $r = Invoke-WebRequest @params
    $conteudo = if ($r.Content) { [System.Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray()) } else { '' }
    return [pscustomobject]@{ Status = [int]$r.StatusCode; Raw = $conteudo; Body = if ($conteudo) { $conteudo | ConvertFrom-Json } else { $null } }
  } catch [System.Net.WebException] {
    $resp = $_.Exception.Response
    if ($null -eq $resp) { throw }
    return [pscustomobject]@{ Status = [int]$resp.StatusCode; Body = $null }
  }
}

function Confere([string]$Descricao, [bool]$Ok) {
  if ($Ok) { Write-Host "  [OK]    $Descricao" -ForegroundColor Green }
  else { Write-Host "  [FALHA] $Descricao" -ForegroundColor Red; $script:falhas++ }
}

if ($Verificar) {
  Write-Host "== Verificando persistência após reinício ==" -ForegroundColor Cyan
  # Compara o texto JSON exato devolvido pela API antes e depois do reinício.
  $esperado = Get-Content $Snapshot -Raw -Encoding UTF8 | ConvertFrom-Json
  $tasks = Invoke-Api GET '/tasks'
  $workers = Invoke-Api GET '/workers'
  Confere "GET /tasks igual ao snapshot salvo antes do reinício" ($tasks.Raw -ceq $esperado.tasks)
  Confere "GET /workers igual ao snapshot salvo antes do reinício" ($workers.Raw -ceq $esperado.workers)
  Write-Host "Tasks:   $(@($tasks.Body).Count) registro(s) -> $($tasks.Raw)"
  Write-Host "Workers: $(@($workers.Body).Count) registro(s) -> $($workers.Raw)"
  if ($script:falhas) { exit 1 } else { exit 0 }
}

# ---------------------------------------------------------------- TASKS
Write-Host "== /tasks ==" -ForegroundColor Cyan
$r = Invoke-Api POST '/tasks' @{ descricao = 'Somar primos'; inicio = 1; fim = 1000 }
Confere "POST /tasks cria tarefa (201)" ($r.Status -eq 201 -and $r.Body.status -eq 'pendente' -and $null -eq $r.Body.resultado)
$t1 = $r.Body.id
$r = Invoke-Api POST '/tasks' @{ descricao = 'Tarefa a remover'; inicio = 0; fim = 10 }
$t2 = $r.Body.id
Confere "POST /tasks inválido (inicio > fim) retorna 400" ((Invoke-Api POST '/tasks' @{ descricao = 'x'; inicio = 5; fim = 1 }).Status -eq 400)

$r = Invoke-Api GET '/tasks'
Confere "GET /tasks lista as tarefas" ($r.Status -eq 200 -and @($r.Body | Where-Object { $_.id -in $t1, $t2 }).Count -eq 2)
$r = Invoke-Api GET "/tasks/$t1"
Confere "GET /tasks/$t1 retorna a tarefa" ($r.Status -eq 200 -and $r.Body.descricao -eq 'Somar primos')
Confere "GET /tasks/99999 retorna 404" ((Invoke-Api GET '/tasks/99999').Status -eq 404)

$r = Invoke-Api PUT "/tasks/$t1" @{ descricao = 'Somar primos (1..2000)'; inicio = 1; fim = 2000; status = 'em_andamento'; resultado = $null }
Confere "PUT /tasks/$t1 substitui todos os campos" ($r.Status -eq 200 -and $r.Body.fim -eq 2000 -and $r.Body.status -eq 'em_andamento')
Confere "PUT /tasks/$t1 incompleto retorna 400" ((Invoke-Api PUT "/tasks/$t1" @{ descricao = 'só isso'; inicio = 1; fim = 2 }).Status -eq 400)

$r = Invoke-Api PATCH "/tasks/$t1" @{ status = 'concluida'; resultado = @(303) }
Confere "PATCH /tasks/$t1 altera só status/resultado" ($r.Status -eq 200 -and $r.Body.status -eq 'concluida' -and $r.Body.resultado[0] -eq 303 -and $r.Body.fim -eq 2000)

Confere "DELETE /tasks/$t2 retorna 204" ((Invoke-Api DELETE "/tasks/$t2").Status -eq 204)
Confere "GET /tasks/$t2 após DELETE retorna 404" ((Invoke-Api GET "/tasks/$t2").Status -eq 404)

# -------------------------------------------------------------- WORKERS
Write-Host "== /workers ==" -ForegroundColor Cyan
$r = Invoke-Api POST '/workers' @{ nome = 'Máquina 1'; host = '192.168.0.11'; nucleos = 8 }
Confere "POST /workers cria worker (201)" ($r.Status -eq 201 -and $r.Body.status -eq 'offline')
$w1 = $r.Body.id
$r = Invoke-Api POST '/workers' @{ nome = 'Máquina 2'; host = '192.168.0.12'; nucleos = 4 }
$w2 = $r.Body.id
Confere "POST /workers inválido (nucleos = 0) retorna 400" ((Invoke-Api POST '/workers' @{ nome = 'x'; host = 'y'; nucleos = 0 }).Status -eq 400)

$r = Invoke-Api GET '/workers'
Confere "GET /workers lista os workers" ($r.Status -eq 200 -and @($r.Body | Where-Object { $_.id -in $w1, $w2 }).Count -eq 2)
$r = Invoke-Api GET "/workers/$w1"
Confere "GET /workers/$w1 retorna o worker" ($r.Status -eq 200 -and $r.Body.nome -eq 'Máquina 1')
Confere "GET /workers/99999 retorna 404" ((Invoke-Api GET '/workers/99999').Status -eq 404)

$r = Invoke-Api PUT "/workers/$w1" @{ nome = 'Máquina 1 (GPU)'; host = '192.168.0.21'; nucleos = 16; status = 'online'; taskId = $null }
Confere "PUT /workers/$w1 substitui todos os campos" ($r.Status -eq 200 -and $r.Body.nucleos -eq 16 -and $r.Body.status -eq 'online')
Confere "PUT /workers/$w1 com status inválido retorna 400" ((Invoke-Api PUT "/workers/$w1" @{ nome = 'a'; host = 'b'; nucleos = 1; status = 'xyz'; taskId = $null }).Status -eq 400)

$r = Invoke-Api PATCH "/workers/$w1" @{ status = 'ocupado'; taskId = $t1 }
Confere "PATCH /workers/$w1 altera só status/taskId" ($r.Status -eq 200 -and $r.Body.status -eq 'ocupado' -and $r.Body.taskId -eq $t1 -and $r.Body.nucleos -eq 16)

Confere "DELETE /workers/$w2 retorna 204" ((Invoke-Api DELETE "/workers/$w2").Status -eq 204)
Confere "GET /workers/$w2 após DELETE retorna 404" ((Invoke-Api GET "/workers/$w2").Status -eq 404)

# ------------------------------------------------------------- SNAPSHOT
$snap = [pscustomobject]@{ tasks = (Invoke-Api GET '/tasks').Raw; workers = (Invoke-Api GET '/workers').Raw }
[System.IO.File]::WriteAllText($Snapshot, ($snap | ConvertTo-Json), (New-Object System.Text.UTF8Encoding $false))
Write-Host "Snapshot salvo em $Snapshot. Reinicie o servidor e rode com -Verificar."

if ($script:falhas) { Write-Host "$($script:falhas) teste(s) falharam" -ForegroundColor Red; exit 1 }
Write-Host "Todos os testes passaram" -ForegroundColor Green
