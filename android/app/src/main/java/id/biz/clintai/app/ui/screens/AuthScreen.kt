package id.biz.clintai.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.biz.clintai.app.core.theme.ClintDisplayFont
import id.biz.clintai.app.core.theme.ClintThemeTokens
import id.biz.clintai.app.ui.components.ClintLogo

@Composable
fun AuthScreen(
    loading: Boolean,
    error: String?,
    message: String?,
    firebaseConfigured: Boolean,
    onBack: () -> Unit,
    onSignIn: (String, String) -> Unit,
    onSignUp: (String, String, String) -> Unit,
    onGoogleSignIn: (android.content.Context, String) -> Unit,
    onResetPassword: (String) -> Unit,
    onOpenTerms: () -> Unit,
    onContinueAsGuest: () -> Unit,
) {
    val colors = ClintThemeTokens.colors
    val context = LocalContext.current
    var isSignUp by remember { mutableStateOf(false) }
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var acceptedTerms by remember { mutableStateOf(true) }

    val webClientId = remember(context) {
        val resId = context.resources.getIdentifier("default_web_client_id", "string", context.packageName)
        if (resId != 0) context.getString(resId) else ""
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bg)
            .statusBarsPadding()
            .navigationBarsPadding(),
        contentAlignment = Alignment.TopCenter,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 460.dp)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 22.dp, vertical = 18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onBack) {
                    Icon(Icons.Rounded.ArrowBack, "Kembali", tint = colors.text)
                }
                ClintLogo(size = 24.dp, wordmarkSizeSp = 17f)
                Spacer(modifier = Modifier.width(40.dp))
            }

            Spacer(modifier = Modifier.height(6.dp))

            Text(
                text = if (isSignUp) "Buat akun Clint AI" else "Masuk ke Clint AI",
                fontFamily = ClintDisplayFont,
                fontSize = 30.sp,
                color = colors.text,
            )
            Text(
                text = if (isSignUp) "Simpan percakapan, proyek kode, dan memori di semua perangkat." else "Lanjutkan proyek dan percakapan Anda bersama Clint AI.",
                fontSize = 14.sp,
                color = colors.textMuted,
            )

            if (!firebaseConfigured) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(colors.warningBg)
                        .border(0.8.dp, colors.warning.copy(alpha = 0.45f), RoundedCornerShape(12.dp))
                        .padding(12.dp),
                ) {
                    Text(
                        text = "Mode tamu aktif. Tambahkan file google-services.json ke folder app/ di Android Studio untuk mengaktifkan Firebase Auth.",
                        fontSize = 12.5.sp,
                        color = colors.text,
                    )
                }
            }

            // Login / Signup toggle tabs
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(colors.bubble)
                    .padding(4.dp),
            ) {
                listOf(false to "Masuk", true to "Daftar").forEach { (signupTab, label) ->
                    val active = isSignUp == signupTab
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(9.dp))
                            .background(if (active) colors.surface else Color.Transparent)
                            .clickable { isSignUp = signupTab }
                            .padding(vertical = 9.dp),
                    ) {
                        Text(
                            text = label,
                            fontSize = 13.5.sp,
                            fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                            color = if (active) colors.text else colors.textMuted,
                        )
                    }
                }
            }

            if (isSignUp) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Nama lengkap") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
            }

            OutlinedTextField(
                value = email,
                onValueChange = { email = it },
                label = { Text("Email") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )

            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Kata sandi") },
                singleLine = true,
                visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                trailingIcon = {
                    IconButton(onClick = { showPassword = !showPassword }) {
                        Icon(
                            imageVector = if (showPassword) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                            contentDescription = "Tampilkan sandi",
                            tint = colors.textMuted,
                        )
                    }
                },
                modifier = Modifier.fillMaxWidth(),
            )

            if (isSignUp) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Checkbox(
                        checked = acceptedTerms,
                        onCheckedChange = { acceptedTerms = it },
                        colors = CheckboxDefaults.colors(checkedColor = colors.accent),
                    )
                    Text(
                        text = "Saya menyetujui Ketentuan Layanan Clint AI",
                        fontSize = 12.5.sp,
                        color = colors.textMuted,
                        modifier = Modifier.clickable { onOpenTerms() },
                    )
                }
            } else {
                Text(
                    text = "Lupa kata sandi?",
                    fontSize = 12.5.sp,
                    color = colors.accentStrong,
                    fontWeight = FontWeight.Medium,
                    modifier = Modifier
                        .align(Alignment.End)
                        .clickable { onResetPassword(email) },
                )
            }

            if (!error.isNullOrBlank()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(colors.dangerBg)
                        .padding(10.dp),
                ) {
                    Text(text = error, fontSize = 12.5.sp, color = colors.danger)
                }
            }

            if (!message.isNullOrBlank()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(colors.successBg)
                        .padding(10.dp),
                ) {
                    Text(text = message, fontSize = 12.5.sp, color = colors.success)
                }
            }

            Button(
                onClick = {
                    if (isSignUp) {
                        if (acceptedTerms) onSignUp(name, email, password)
                    } else {
                        onSignIn(email, password)
                    }
                },
                enabled = !loading && email.isNotBlank() && password.length >= 6 && (!isSignUp || acceptedTerms),
                colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = Color.White),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp),
            ) {
                if (loading) {
                    CircularProgressIndicator(color = Color.White, modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                } else {
                    Text(
                        text = if (isSignUp) "Daftar Akun" else "Masuk",
                        fontSize = 14.5.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }

            OutlinedButton(
                onClick = { onGoogleSignIn(context, webClientId) },
                enabled = !loading,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp),
            ) {
                Text("Lanjutkan dengan Google", color = colors.text, fontSize = 14.sp, fontWeight = FontWeight.Medium)
            }

            Text(
                text = "Lanjutkan tanpa login (Mode Tamu)",
                fontSize = 13.sp,
                color = colors.textMuted,
                modifier = Modifier
                    .align(Alignment.CenterHorizontally)
                    .padding(top = 6.dp)
                    .clickable { onContinueAsGuest() },
            )
        }
    }
}
