package id.biz.clintai.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowBack
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.biz.clintai.app.core.theme.ClintDisplayFont
import id.biz.clintai.app.core.theme.ClintThemeTokens
import id.biz.clintai.app.ui.components.AstroidIcon

@Composable
fun UpgradePlanScreen(
    isPremium: Boolean,
    loading: Boolean,
    error: String?,
    onBack: () -> Unit,
    onContinueQris: () -> Unit,
) {
    val colors = ClintThemeTokens.colors

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bg)
            .statusBarsPadding()
            .navigationBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.Rounded.ArrowBack, "Kembali", tint = colors.text)
            }
            Text(
                text = "Tingkatkan",
                fontSize = 17.sp,
                fontWeight = FontWeight.SemiBold,
                color = colors.text,
            )
        }

        Spacer(modifier = Modifier.height(26.dp))

        AstroidIcon(size = 54.dp, tint = colors.accent)
        Spacer(modifier = Modifier.height(16.dp))

        Text(
            text = "Dapatkan Clint AI Plan",
            fontFamily = ClintDisplayFont,
            fontSize = 30.sp,
            color = colors.text,
            textAlign = TextAlign.Center,
        )
        Spacer(modifier = Modifier.height(8.dp))
        Text(
            text = "Buka seluruh provider AI unggulan dan kapasitas konteks lebih besar untuk proyek serius.",
            fontSize = 14.sp,
            color = colors.textMuted,
            textAlign = TextAlign.Center,
            modifier = Modifier.widthIn(max = 400.dp),
        )

        Spacer(modifier = Modifier.height(26.dp))

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 460.dp)
                .clip(RoundedCornerShape(22.dp))
                .background(colors.surface)
                .border(1.2.dp, colors.accent.copy(alpha = 0.55f), RoundedCornerShape(22.dp))
                .padding(22.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                text = "50.000 IDR / Bulan",
                fontFamily = ClintDisplayFont,
                fontSize = 28.sp,
                color = colors.text,
            )
            listOf(
                "Unlock Gemini, DeepSeek & GLM",
                "Context 3M token dengan reset otomatis 12 jam",
                "Agent IDE lengkap dengan Pratinjau Multi-Bahasa",
                "Live Call suara natural tanpa batas wajar",
            ).forEach { feature ->
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Icon(Icons.Rounded.CheckCircle, null, tint = colors.accent, modifier = Modifier.size(18.dp))
                    Text(feature, fontSize = 14.sp, color = colors.text)
                }
            }

            if (!error.isNullOrBlank()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(colors.dangerBg)
                        .padding(10.dp),
                ) {
                    Text(error, fontSize = 12.5.sp, color = colors.danger)
                }
            }

            Spacer(modifier = Modifier.height(6.dp))

            if (isPremium) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(colors.successBg)
                        .padding(vertical = 14.dp),
                ) {
                    Text(
                        text = "Clint AI Plan Aktif",
                        fontSize = 14.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = colors.success,
                    )
                }
            } else {
                Button(
                    onClick = onContinueQris,
                    enabled = !loading,
                    colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = Color.White),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp),
                ) {
                    if (loading) {
                        CircularProgressIndicator(color = Color.White, modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                    } else {
                        Text(
                            text = "Bayar dengan QRIS",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }
        }
    }
}
