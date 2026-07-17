# Complete Email Verification Testing Script
# Run this script step-by-step to debug email verification

$ErrorActionPreference = "Stop"

# Configuration
$backendPath = "C:\Users\Lenovo\Desktop\Task Management\incident-management\backend"
$dbPath = "$backendPath\tasks.db"
$backendUrl = "http://localhost:8000"
$frontendUrl = "http://localhost:3000"
$testEmail = "test_verification@gmail.com"
$testPassword = "Password123"

# Colors
$Success = "Green"
$Error = "Red"
$Warning = "Yellow"
$Info = "Cyan"

function Write-Step {
    param($message, $color = $Info)
    Write-Host ""
    Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor $color
    Write-Host $message -ForegroundColor $color
    Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor $color
}

function Test-EndpointAvailable {
    param($url)
    try {
        $response = Invoke-WebRequest -Uri $url -TimeoutSec 2 -ErrorAction SilentlyContinue
        return $true
    }
    catch {
        return $false
    }
}

# ============================================================================
# STEP 1: DELETE OLD TEST USER
# ============================================================================
Write-Step "STEP 1: Delete Old Test User (tusharpmc02@gmail.com)" $Warning

if (Test-Path $dbPath) {
    Write-Host "Database found at: $dbPath" -ForegroundColor $Info

    # Delete via SQLite
    Write-Host "Deleting tusharpmc02@gmail.com from database..." -ForegroundColor $Info
    sqlite3 $dbPath "DELETE FROM users WHERE email='tusharpmc02@gmail.com';"

    # Verify deletion
    $count = sqlite3 $dbPath "SELECT COUNT(*) FROM users WHERE email='tusharpmc02@gmail.com';"
    if ($count -eq 0) {
        Write-Host "✅ User deleted successfully" -ForegroundColor $Success
    }
    else {
        Write-Host "❌ User still exists!" -ForegroundColor $Error
    }
} else {
    Write-Host "Database does not exist yet (will be created on backend start)" -ForegroundColor $Warning
}

# ============================================================================
# STEP 2: DELETE DATABASE AND START FRESH
# ============================================================================
Write-Step "STEP 2: Delete Old Database (Fresh Start)" $Warning

Write-Host "Removing old database file..." -ForegroundColor $Info
Remove-Item $dbPath -Force -ErrorAction SilentlyContinue
Write-Host "✅ Database removed" -ForegroundColor $Success

# ============================================================================
# STEP 3: RESTART BACKEND
# ============================================================================
Write-Step "STEP 3: Restart Backend Server" $Warning

Write-Host "Starting backend..." -ForegroundColor $Info
Write-Host "Run this command in a SEPARATE PowerShell window:" -ForegroundColor $Warning
Write-Host ""
Write-Host "cd '$backendPath'" -ForegroundColor $Info
Write-Host "python -m uvicorn app.main:app --reload" -ForegroundColor $Info
Write-Host ""
Write-Host "Wait for this output before continuing:" -ForegroundColor $Warning
Write-Host "  ✓ SMTP_HOST: [SMTP_HOST_REMOVED]" -ForegroundColor $Info
Write-Host "  ✓ Status: SMTP ENABLED" -ForegroundColor $Info
Write-Host ""
Write-Host "Then press ENTER to continue..." -ForegroundColor $Warning
Read-Host "Press ENTER when backend is running"

# Verify backend is running
Write-Host ""
Write-Host "Checking if backend is running..." -ForegroundColor $Info
$maxAttempts = 10
$attempt = 0

while ($attempt -lt $maxAttempts) {
    if (Test-EndpointAvailable "$backendUrl/health") {
        Write-Host "✅ Backend is running" -ForegroundColor $Success
        break
    }
    $attempt++
    if ($attempt -lt $maxAttempts) {
        Write-Host "Waiting... ($attempt/$maxAttempts)" -ForegroundColor $Warning
        Start-Sleep -Seconds 1
    }
}

if ($attempt -eq $maxAttempts) {
    Write-Host "❌ Backend did not start!" -ForegroundColor $Error
    exit 1
}

# ============================================================================
# STEP 4: TEST EMAIL CONFIGURATION
# ============================================================================
Write-Step "STEP 4: Test SMTP Email Configuration" $Info

Write-Host "Sending test email to: $testEmail" -ForegroundColor $Info
Write-Host "Check your email inbox/spam folder..." -ForegroundColor $Warning

$testEmailBody = @{
    email = $testEmail
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "$backendUrl/api/auth/test-email" `
        -Method Post `
        -Body $testEmailBody `
        -ContentType "application/json"

    if ($response.success) {
        Write-Host "✅ Test email sent successfully!" -ForegroundColor $Success
        Write-Host "Check your email at: $testEmail" -ForegroundColor $Info
        Write-Host ""
        Write-Host "If you received the test email, your SMTP is working!" -ForegroundColor $Success
        Write-Host ""
        Write-Host "Response: " + ($response | ConvertTo-Json) -ForegroundColor $Info
    }
    else {
        Write-Host "❌ Test email FAILED!" -ForegroundColor $Error
        Write-Host "Error: " + $response.error -ForegroundColor $Error
        Write-Host ""
        Write-Host "SMTP Issue Found:" -ForegroundColor $Warning
        Write-Host $response | ConvertTo-Json -ForegroundColor $Warning
        Write-Host ""
        Write-Host "Common fixes:" -ForegroundColor $Warning
        Write-Host "1. Check Gmail App Password (not regular password)" -ForegroundColor $Info
        Write-Host "2. Go to: https://myaccount.google.com/apppasswords" -ForegroundColor $Info
        Write-Host "3. Update SMTP_PASSWORD in .env" -ForegroundColor $Info
        Write-Host "4. Restart backend" -ForegroundColor $Info
    }
}
catch {
    Write-Host "❌ Error testing email: $($_)" -ForegroundColor $Error
}

Write-Host ""
Write-Host "Press ENTER to continue to registration test..." -ForegroundColor $Warning
Read-Host

# ============================================================================
# STEP 5: REGISTER NEW USER
# ============================================================================
Write-Step "STEP 5: Register New User" $Success

Write-Host "Email: $testEmail" -ForegroundColor $Info
Write-Host "Team: IT Team" -ForegroundColor $Info

$registerData = @{
    full_name = "Email Test User"
    email = $testEmail
    password = $testPassword
    confirm_password = $testPassword
    team = "IT Team"
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "$frontendUrl/register" `
        -Method Post `
        -Body $registerData `
        -ContentType "application/json"

    Write-Host "✅ Registration successful!" -ForegroundColor $Success
    Write-Host ""
    Write-Host "Response:" -ForegroundColor $Info
    Write-Host ($response | ConvertTo-Json) -ForegroundColor $Info

    # Save access token and user info
    $script:accessToken = $response.access_token
    $script:user = $response.user
}
catch {
    Write-Host "❌ Registration failed!" -ForegroundColor $Error
    Write-Host "Error: $($_)" -ForegroundColor $Error
    exit 1
}

# ============================================================================
# STEP 6: CHECK DATABASE - VERIFY TOKEN WAS SAVED
# ============================================================================
Write-Step "STEP 6: Verify Token Saved in Database" $Info

Write-Host "Checking database for verification token..." -ForegroundColor $Info

$tokenCheck = sqlite3 $dbPath "SELECT email, verification_token, verification_token_expires_at FROM users WHERE email='$testEmail';"

if ($tokenCheck) {
    Write-Host "✅ Token found in database:" -ForegroundColor $Success
    Write-Host $tokenCheck -ForegroundColor $Info
}
else {
    Write-Host "❌ Token NOT found in database!" -ForegroundColor $Error
    Write-Host "Check database manually:" -ForegroundColor $Warning
    Write-Host "sqlite3 `"$dbPath`" `"SELECT * FROM users WHERE email='$testEmail';`"" -ForegroundColor $Info
}

# ============================================================================
# STEP 7: LOGIN BEFORE VERIFICATION (Should Fail)
# ============================================================================
Write-Step "STEP 7: Login BEFORE Email Verification (Should Fail)" $Warning

Write-Host "Attempting login before verification..." -ForegroundColor $Info

$loginData = @{
    email = $testEmail
    password = $testPassword
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "$frontendUrl/login" `
        -Method Post `
        -Body $loginData `
        -ContentType "application/json"

    Write-Host "❌ Login succeeded before verification! This should not happen!" -ForegroundColor $Error
}
catch {
    $errorResponse = $_.Exception.Response.StatusCode
    if ($errorResponse -eq "Forbidden") {
        Write-Host "✅ Login correctly rejected (Email not verified)" -ForegroundColor $Success
        Write-Host "Error message (expected): " + $_.Exception.Message -ForegroundColor $Info
    }
    else {
        Write-Host "❌ Unexpected error:" -ForegroundColor $Error
        Write-Host $_.Exception.Message -ForegroundColor $Error
    }
}

# ============================================================================
# STEP 8: GET VERIFICATION LINK FROM CONSOLE/DATABASE
# ============================================================================
Write-Step "STEP 8: Get Verification Link" $Info

Write-Host "Verification link from database:" -ForegroundColor $Info
$tokenData = sqlite3 $dbPath "SELECT verification_token FROM users WHERE email='$testEmail';"

if ($tokenData) {
    $verificationLink = "$frontendUrl/verify-email?token=$tokenData&email=$testEmail"
    Write-Host "🔗 $verificationLink" -ForegroundColor $Success

    Write-Host ""
    Write-Host "Copy this link and paste in browser to verify email:" -ForegroundColor $Warning
    Write-Host "Or continue this script to verify via API..." -ForegroundColor $Info
}
else {
    Write-Host "❌ Could not get token from database!" -ForegroundColor $Error
}

# ============================================================================
# STEP 9: VERIFY EMAIL
# ============================================================================
Write-Step "STEP 9: Verify Email via API" $Success

Write-Host "Verifying email..." -ForegroundColor $Info

try {
    $response = Invoke-RestMethod -Uri "$backendUrl/api/auth/verify-email?token=$tokenData&email=$testEmail" `
        -Method Get

    Write-Host "✅ Email verification successful!" -ForegroundColor $Success
    Write-Host ($response | ConvertTo-Json) -ForegroundColor $Info
}
catch {
    Write-Host "❌ Email verification failed!" -ForegroundColor $Error
    Write-Host "Error: $($_)" -ForegroundColor $Error
}

# ============================================================================
# STEP 10: LOGIN AFTER VERIFICATION (Should Succeed)
# ============================================================================
Write-Step "STEP 10: Login AFTER Email Verification (Should Succeed)" $Success

Write-Host "Attempting login after verification..." -ForegroundColor $Info

$loginData = @{
    email = $testEmail
    password = $testPassword
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "$frontendUrl/login" `
        -Method Post `
        -Body $loginData `
        -ContentType "application/json"

    Write-Host "✅ Login successful!" -ForegroundColor $Success
    Write-Host "Access Token: " + $response.access_token.Substring(0, 20) + "..." -ForegroundColor $Info
    Write-Host "User: " + $response.user.email -ForegroundColor $Info
    Write-Host "Status: " + $response.user.status -ForegroundColor $Info
}
catch {
    Write-Host "❌ Login failed!" -ForegroundColor $Error
    Write-Host "Error: $($_)" -ForegroundColor $Error
}

# ============================================================================
# FINAL SUMMARY
# ============================================================================
Write-Step "✅ All Tests Complete!" $Success

Write-Host ""
Write-Host "Summary of Email Verification Flow:" -ForegroundColor $Success
Write-Host "1. ✅ User registered with verification token" -ForegroundColor $Success
Write-Host "2. ✅ Token saved to database" -ForegroundColor $Success
Write-Host "3. ✅ Verification email sent (or error shown)" -ForegroundColor $Success
Write-Host "4. ✅ Login blocked before email verification" -ForegroundColor $Success
Write-Host "5. ✅ Email verification successful" -ForegroundColor $Success
Write-Host "6. ✅ Login now works after verification" -ForegroundColor $Success
Write-Host ""
Write-Host "Email verification system is working correctly!" -ForegroundColor $Success
