# ==============================================================================
# PeakSneaker - Cong cu mo phong Webhook GHN (Forward-Only FSM, Local Demo)
#
# CACH DUNG NHANH:
#   1. Chuyen nhanh theo trang thai don hang (khuyen dung khi demo):
#        .\simulate-ghn-delivery.ps1 -GhnCode "LY6WEU" -TargetStatus "SHIPPING"
#        .\simulate-ghn-delivery.ps1 -GhnCode "LY6WEU" -TargetStatus "DELIVERED"
#        .\simulate-ghn-delivery.ps1 -GhnCode "LY6WEU" -TargetStatus "RETURNED"
#   2. Chuyen theo tung moc chi tiet GHN:
#        .\simulate-ghn-delivery.ps1 -GhnCode "LY6WEU" -TargetStatus "picked"
#        .\simulate-ghn-delivery.ps1 -GhnCode "LY6WEU" -TargetStatus "delivering"
#   3. Hoac chay menu tuong tac (sua san $GhnCode ben duoi neu muon):
#        .\simulate-ghn-delivery.ps1 -GhnCode "LY6WEU"
#
# QUY TAC AN TOAN (Forward-Only):
#   - Chi cho phep tien len, chan tuyet doi moi lenh lui trang thai (VD: DELIVERED -> SHIPPING).
#   - Sau khi dat DELIVERED, viec chot don sang COMPLETED thuc hien trong Admin (/admin/orders).
# ==============================================================================

param(
    [string]$GhnCode      = "LY6WEU",  # <-- Sua Ma van don GHN tai day (neu chay khong tham so)
    [string]$OrderCode    = "",        # <-- De trong de tu dong doc tu CSDL theo Ma van don GHN
    [string]$TargetStatus = "",        # <-- SHIPPING | DELIVERED | RETURNED | hoac moc GHN chi tiet
    [string]$BaseUrl      = "http://localhost:8080",
    [switch]$StepOnly                  # <-- Chi gui dung 1 su kien dich, khong gui moc trung gian
)

$ErrorActionPreference = "Stop"

# 1. Dinh nghia cay trang thai chi tien len (Forward-Only)
$HappyPath        = @("ready_to_pick", "picking", "picked", "transporting", "delivering", "delivered")
$ReturnPath       = @("delivery_fail", "waiting_to_return", "returning", "returned")
$TerminalStatuses = @("delivered", "returned", "cancel")

# Anh xa ten trang thai don hang than thien -> moc GHN tuong ung
$FriendlyAliases = @{
    "shipping"        = "delivering"
    "delivered"       = "delivered"
    "delivery_failed" = "delivery_fail"
    "failed"          = "delivery_fail"
    "returned"        = "returned"
}

$StatusMeta = @{
    "ready_to_pick"     = @{ Label = "Cho GHN lay hang";             Effect = "Order: PROCESSING" }
    "picking"           = @{ Label = "GHN dang lay hang";            Effect = "Order: PROCESSING" }
    "picked"            = @{ Label = "GHN da lay hang";              Effect = "Order -> SHIPPING" }
    "transporting"      = @{ Label = "Dang van chuyen trung chuyen"; Effect = "Order: SHIPPING" }
    "delivering"        = @{ Label = "Dang giao den nguoi nhan";     Effect = "Order: SHIPPING" }
    "delivered"         = @{ Label = "Giao hang thanh cong";         Effect = "Order -> DELIVERED (COD -> PAID)" }
    "delivery_fail"     = @{ Label = "Giao hang chua thanh cong";    Effect = "Order: SHIPPING" }
    "waiting_to_return" = @{ Label = "Cho hoan hang ve shop";        Effect = "Order: SHIPPING" }
    "returning"         = @{ Label = "Dang hoan hang ve shop";       Effect = "Order: SHIPPING" }
    "returned"          = @{ Label = "Shop da nhan lai hang hoan";   Effect = "Order -> CANCELLED + Hoan kho theo lo" }
}

function Get-WebhookSecret {
    $ghnConfigPath = Join-Path $PSScriptRoot "backend\src\main\resources\application-ghn.properties"
    if (-not (Test-Path $ghnConfigPath)) {
        throw "Khong tim thay file cau hinh: $ghnConfigPath"
    }
    $secretLine = Get-Content $ghnConfigPath | Where-Object { $_ -match '^ghn\.webhook\.secret=' } | Select-Object -First 1
    if (-not $secretLine) {
        throw "Khong tim thay ghn.webhook.secret trong application-ghn.properties"
    }
    return ($secretLine -split '=', 2)[1].Trim()
}

function Get-ShipmentState([string]$code) {
    $safeCode = $code.Replace("'", "''").Trim()
    $sql = "SELECT s.provider_status || '|' || COALESCE(s.client_order_code,'') || '|' || o.status || '|' || o.payment_status || '|' || COALESCE(to_char(s.last_event_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') || 'Z', '') FROM shipments s JOIN orders o ON o.id = s.order_id WHERE s.provider_order_code = '$safeCode' LIMIT 1;"
    $raw = docker exec peaksneaker_dev_db psql -U postgres -d peaksneaker_db -t -A -c $sql 2>$null
    if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($raw)) {
        return $null
    }
    $parts = ($raw.Trim()) -split '\|'
    return @{
        ProviderStatus = $parts[0].ToLower()
        OrderCode      = $parts[1]
        OrderStatus    = $parts[2]
        PaymentStatus  = $parts[3]
        LastEventAt    = if ($parts.Length -ge 5) { $parts[4] } else { "" }
    }
}

function Get-AllowedForwardTransitions([string]$currentStatus) {
    if ($TerminalStatuses -contains $currentStatus) {
        return @()
    }

    $allowed = New-Object System.Collections.Generic.List[string]
    $happyIdx = [Array]::IndexOf($HappyPath, $currentStatus)
    $returnIdx = [Array]::IndexOf($ReturnPath, $currentStatus)

    if ($happyIdx -ge 0) {
        for ($i = $happyIdx + 1; $i -lt $HappyPath.Length; $i++) {
            $allowed.Add($HappyPath[$i])
        }
        # Cho phep re sang nhanh giao that bai / hoan hang (script se tu di qua cac moc lay hang & phat hang truoc do)
        foreach ($r in $ReturnPath) {
            $allowed.Add($r)
        }
    } elseif ($returnIdx -ge 0) {
        for ($i = $returnIdx + 1; $i -lt $ReturnPath.Length; $i++) {
            $allowed.Add($ReturnPath[$i])
        }
    } else {
        foreach ($s in @("delivering", "delivered", "delivery_fail", "waiting_to_return", "returning", "returned")) {
            $allowed.Add($s)
        }
    }
    return $allowed.ToArray()
}

function Resolve-StepsToTarget([string]$currentStatus, [string]$targetStatus, [bool]$singleStepOnly) {
    if ($singleStepOnly) {
        return @($targetStatus)
    }

    $happyCur = [Array]::IndexOf($HappyPath, $currentStatus)
    $happyTgt = [Array]::IndexOf($HappyPath, $targetStatus)
    $retCur   = [Array]::IndexOf($ReturnPath, $currentStatus)
    $retTgt   = [Array]::IndexOf($ReturnPath, $targetStatus)

    if ($happyCur -ge 0 -and $happyTgt -gt $happyCur) {
        return $HappyPath[($happyCur + 1)..$happyTgt]
    }
    if ($retCur -ge 0 -and $retTgt -gt $retCur) {
        return $ReturnPath[($retCur + 1)..$retTgt]
    }
    if ($happyCur -ge 0 -and $retTgt -ge 0) {
        $steps = New-Object System.Collections.Generic.List[string]
        $deliverIdx = [Array]::IndexOf($HappyPath, "delivering")
        if ($happyCur -lt $deliverIdx) {
            for ($i = $happyCur + 1; $i -le $deliverIdx; $i++) { $steps.Add($HappyPath[$i]) }
        }
        for ($j = 0; $j -le $retTgt; $j++) { $steps.Add($ReturnPath[$j]) }
        return $steps.ToArray()
    }
    return @($targetStatus)
}

function Send-GhnWebhookSteps([string]$code, [string]$clientOrderCode, [string[]]$steps, [string]$secret, [string]$endpoint, [string]$lastEventAtIso) {
    $anchor = [DateTimeOffset]::UtcNow
    if (-not [string]::IsNullOrWhiteSpace($lastEventAtIso)) {
        $parsedLast = [DateTimeOffset]::MinValue
        if ([DateTimeOffset]::TryParse($lastEventAtIso, [ref]$parsedLast)) {
            $minNext = $parsedLast.AddSeconds(1)
            if ($minNext -gt $anchor) {
                $anchor = $minNext
            }
        }
    }
    $total = $steps.Length
    for ($idx = 0; $idx -lt $total; $idx++) {
        $st = $steps[$idx]
        $eventTime = $anchor.AddSeconds($idx).ToString("yyyy-MM-ddTHH:mm:ssZ")
        $payloadObj = @{
            OrderCode = $code
            Status    = $st
            Type      = "switch_status"
            Time      = $eventTime
            TotalFee  = 53900
        }
        if (-not [string]::IsNullOrWhiteSpace($clientOrderCode)) {
            $payloadObj.ClientOrderCode = $clientOrderCode
        }
        $body = $payloadObj | ConvertTo-Json -Compress
        $resp = Invoke-RestMethod -Method Post -Uri $endpoint `
            -Headers @{ "X-GHN-Webhook-Token" = $secret } `
            -ContentType "application/json" `
            -Body $body
        $label = if ($StatusMeta.ContainsKey($st)) { $StatusMeta[$st].Label } else { $st }
        Write-Host ("  [OK] {0,-18} ({1}) | applied={2}, duplicate={3}" -f $st, $label, $resp.data.applied, $resp.data.duplicate) -ForegroundColor Green
    }
}

# --- MAIN ---
if ([string]::IsNullOrWhiteSpace($GhnCode)) {
    $GhnCode = Read-Host "Nhap Ma van don GHN (VD: LY6WEU)"
}
$GhnCode = $GhnCode.Trim()
if ([string]::IsNullOrWhiteSpace($GhnCode)) {
    Write-Host "[LOI] Chua nhap Ma van don GHN." -ForegroundColor Red
    exit 1
}

$secret = Get-WebhookSecret
$endpoint = "$($BaseUrl.TrimEnd('/'))/api/v1/webhooks/ghn"

$state = Get-ShipmentState $GhnCode
if (-not $state) {
    Write-Host "[LOI] Khong tim thay van don GHN '$GhnCode' trong CSDL peaksneaker_dev_db." -ForegroundColor Red
    exit 1
}

if ([string]::IsNullOrWhiteSpace($OrderCode)) {
    $OrderCode = $state.OrderCode
}

# Che do CLI 1 lenh (-TargetStatus)
if (-not [string]::IsNullOrWhiteSpace($TargetStatus)) {
    $rawTarget = $TargetStatus.Trim().ToLower()
    if ($rawTarget -eq "completed") {
        Write-Host "[CHAN] Trang thai 'COMPLETED' (Hoan thanh) khong qua Webhook GHN. Hay vao Admin (/admin/orders) de xac nhan hoan thanh don." -ForegroundColor Yellow
        exit 1
    }

    $target = if ($FriendlyAliases.ContainsKey($rawTarget)) { $FriendlyAliases[$rawTarget] } else { $rawTarget }
    $allowed = Get-AllowedForwardTransitions $state.ProviderStatus

    if ($state.OrderStatus -eq "COMPLETED" -or $state.OrderStatus -eq "CANCELLED") {
        Write-Host ("[CHAN] Don hang '$OrderCode' da o trang thai ket thuc '$($state.OrderStatus)', khong the cap nhat qua Webhook GHN." ) -ForegroundColor Red
        exit 1
    }
    if ($state.ProviderStatus -eq "delivered") {
        Write-Host ("[CHAN] Van don '$GhnCode' da o trang thai 'DELIVERED' (Da giao hang). Khong the lui ve '$TargetStatus'!" ) -ForegroundColor Red
        Write-Host "=> Vui long vao trang Admin (/admin/orders) de chuyen tiep sang 'COMPLETED' (Hoan thanh)." -ForegroundColor Yellow
        exit 1
    }
    if ($allowed.Length -eq 0) {
        Write-Host ("[CHAN] Van don '$GhnCode' da o trang thai cuoi '$($state.ProviderStatus)', khong the chuyen tiep." ) -ForegroundColor Red
        exit 1
    }
    if ($allowed -notcontains $target) {
        Write-Host ("[CHAN] Khong the chuyen tu '$($state.ProviderStatus)' (Order: $($state.OrderStatus)) sang '$TargetStatus' (khong hop le hoac di lui!)." ) -ForegroundColor Red
        Write-Host ("Trang thai hop le co the tien len: $($allowed -join ', ')") -ForegroundColor Yellow
        exit 1
    }

    $steps = Resolve-StepsToTarget $state.ProviderStatus $target $StepOnly.IsPresent
    Write-Host ("Dang gui Webhook GHN cho van don {0} ({1}): {2} -> {3}..." -f $GhnCode, $OrderCode, $state.ProviderStatus, $target) -ForegroundColor Cyan
    Send-GhnWebhookSteps $GhnCode $OrderCode $steps $secret $endpoint $state.LastEventAt
    $updated = Get-ShipmentState $GhnCode
    Write-Host ("=> Trang thai moi: GHN=$($updated.ProviderStatus) | Order=$($updated.OrderStatus) | Payment=$($updated.PaymentStatus)") -ForegroundColor Cyan
    exit 0
}

# Che do menu tuong tac
while ($true) {
    $state = Get-ShipmentState $GhnCode
    $allowed = Get-AllowedForwardTransitions $state.ProviderStatus

    Write-Host ""
    Write-Host "============================================================" -ForegroundColor Cyan
    Write-Host " PeakSneaker GHN Webhook Simulator (Forward-Only FSM)" -ForegroundColor Cyan
    Write-Host "============================================================" -ForegroundColor Cyan
    Write-Host (" Van don GHN  : {0}  (Don: {1})" -f $GhnCode, $OrderCode)
    Write-Host (" Hien tai     : GHN={0} | Order={1} | Payment={2}" -f $state.ProviderStatus, $state.OrderStatus, $state.PaymentStatus) -ForegroundColor Yellow

    if ($state.ProviderStatus -eq "delivered") {
        Write-Host ""
        Write-Host "[HOAN TAT] Van don da o trang thai DELIVERED (Da giao hang)." -ForegroundColor Green
        Write-Host "=> Hay vao Admin (/admin/orders) de chuyen don sang COMPLETED (Hoan thanh)." -ForegroundColor Yellow
        break
    }
    if ($allowed.Length -eq 0) {
        Write-Host ""
        Write-Host "[HOAN TAT] Van don da o trang thai cuoi cung ('$($state.ProviderStatus)'). Khong the chuyen tiep." -ForegroundColor Green
        break
    }

    Write-Host ""
    Write-Host "Chon trang thai tiep theo (chi cho phep tien len):"
    for ($i = 0; $i -lt $allowed.Length; $i++) {
        $st = $allowed[$i]
        $meta = $StatusMeta[$st]
        Write-Host ("  [{0}] {1,-18} - {2} ({3})" -f ($i + 1), $st, $meta.Label, $meta.Effect)
    }
    Write-Host "  [0] Thoat"
    Write-Host ""

    $choice = (Read-Host "Nhap so lua chon").Trim()
    if ($choice -eq "0" -or [string]::IsNullOrWhiteSpace($choice)) {
        Write-Host "Da thoat." -ForegroundColor Gray
        break
    }

    $idxNum = 0
    if (-not [int]::TryParse($choice, [ref]$idxNum) -or $idxNum -lt 1 -or $idxNum -gt $allowed.Length) {
        Write-Host "[LOI] Lua chon khong hop le hoac khong duoc phep di lui. Vui long chon tu 1 den $($allowed.Length)." -ForegroundColor Red
        continue
    }

    $chosenTarget = $allowed[$idxNum - 1]
    $steps = Resolve-StepsToTarget $state.ProviderStatus $chosenTarget $StepOnly.IsPresent
    Write-Host ""
    Write-Host ("Dang tien trang thai: {0} -> {1} ..." -f $state.ProviderStatus, $chosenTarget) -ForegroundColor Cyan
    Send-GhnWebhookSteps $GhnCode $OrderCode $steps $secret $endpoint $state.LastEventAt
}
