package id.biz.clintai.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Code
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material.icons.rounded.PhoneAndroid
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.biz.clintai.app.core.theme.ClintDisplayFont
import id.biz.clintai.app.core.theme.ClintSansFont
import id.biz.clintai.app.core.theme.ClintThemeTokens
import id.biz.clintai.app.ui.components.AnimatedCloudsBackground
import id.biz.clintai.app.ui.components.ClintLogo
import id.biz.clintai.app.ui.components.HorizontalModelSwitcher

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LandingScreen(
    promptDraft: String,
    selectedModel: String,
    isDarkTheme: Boolean,
    isAuthenticated: Boolean,
    isPremium: Boolean,
    onPromptChange: (String) -> Unit,
    onSelectModel: (String) -> Unit,
    onToggleTheme: () -> Unit,
    onOpenAuth: () -> Unit,
    onOpenWorkspace: () -> Unit,
    onSendPrompt: (String) -> Unit,
    onOpenUpgrade: () -> Unit,
    onOpenBlog: () -> Unit,
    onOpenPrivacy: () -> Unit,
    onOpenTerms: () -> Unit,
) {
    val colors = ClintThemeTokens.colors
    val starters = listOf(
        "Bangun landing page SaaS modern",
        "Buat aplikasi kasir Flutter",
        "Rancang REST API Kotlin",
        "Jelaskan arsitektur Clean Code",
    )

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bg),
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState()),
        ) {
            // Hero section with animated clouds
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(620.dp),
            ) {
                AnimatedCloudsBackground()

                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .statusBarsPadding()
                        .padding(horizontal = 20.dp, vertical = 14.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    // Header
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .widthIn(max = 960.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        ClintLogo(size = 28.dp, wordmarkSizeSp = 19f)
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Box(
                                contentAlignment = Alignment.Center,
                                modifier = Modifier
                                    .size(36.dp)
                                    .clip(CircleShape)
                                    .background(colors.surface.copy(alpha = 0.78f))
                                    .border(0.8.dp, colors.border, CircleShape)
                                    .clickable { onToggleTheme() },
                            ) {
                                Icon(
                                    imageVector = if (isDarkTheme) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                                    contentDescription = "Ganti tema",
                                    tint = colors.text,
                                    modifier = Modifier.size(18.dp),
                                )
                            }
                            Button(
                                onClick = { if (isAuthenticated) onOpenWorkspace() else onOpenAuth() },
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = colors.accent,
                                    contentColor = Color.White,
                                ),
                                shape = RoundedCornerShape(12.dp),
                            ) {
                                Text(
                                    text = if (isAuthenticated) "Buka Workspace" else "Masuk",
                                    fontSize = 13.5.sp,
                                    fontWeight = FontWeight.SemiBold,
                                )
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(64.dp))

                    // Hero Headline
                    Text(
                        text = "Rancang, bangun, dan\npratinjau ide bersama Clint AI",
                        fontFamily = ClintDisplayFont,
                        fontSize = 36.sp,
                        lineHeight = 42.sp,
                        color = colors.text,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.widthIn(max = 680.dp),
                    )
                    Spacer(modifier = Modifier.height(14.dp))
                    Text(
                        text = "Asisten AI ruang kerja untuk web app, aplikasi mobile, kode multi-bahasa, riset mendalam, dan panggilan suara natural.",
                        fontFamily = ClintSansFont,
                        fontSize = 15.sp,
                        lineHeight = 22.sp,
                        color = colors.textMuted,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.widthIn(max = 520.dp),
                    )

                    Spacer(modifier = Modifier.height(28.dp))

                    // Interactive hero prompt card
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .widthIn(max = 640.dp)
                            .clip(RoundedCornerShape(22.dp))
                            .background(colors.surface)
                            .border(1.dp, colors.border, RoundedCornerShape(22.dp))
                            .padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        HorizontalModelSwitcher(
                            selectedModel = selectedModel,
                            isPremium = isPremium,
                            onSelect = onSelectModel,
                            onLockedClick = onOpenUpgrade,
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.Bottom,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            BasicTextField(
                                value = promptDraft,
                                onValueChange = onPromptChange,
                                textStyle = TextStyle(fontFamily = ClintSansFont, fontSize = 15.sp, color = colors.text),
                                cursorBrush = SolidColor(colors.accent),
                                maxLines = 4,
                                modifier = Modifier
                                    .weight(1f)
                                    .padding(vertical = 8.dp, horizontal = 4.dp),
                                decorationBox = { inner ->
                                    if (promptDraft.isEmpty()) {
                                        Text(
                                            "Apa yang ingin Anda bangun hari ini?",
                                            fontSize = 15.sp,
                                            color = colors.textMuted,
                                        )
                                    }
                                    inner()
                                },
                            )
                            Box(
                                contentAlignment = Alignment.Center,
                                modifier = Modifier
                                    .size(38.dp)
                                    .clip(CircleShape)
                                    .background(colors.accent)
                                    .clickable {
                                        val txt = promptDraft.ifBlank { starters.first() }
                                        onSendPrompt(txt)
                                    },
                            ) {
                                Icon(Icons.Rounded.ArrowUpward, "Mulai", tint = Color.White, modifier = Modifier.size(20.dp))
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(16.dp))

                    // Starter chips
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.widthIn(max = 640.dp),
                    ) {
                        starters.forEach { prompt ->
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(colors.surface.copy(alpha = 0.85f))
                                    .border(0.8.dp, colors.border, RoundedCornerShape(10.dp))
                                    .clickable { onSendPrompt(prompt) }
                                    .padding(horizontal = 12.dp, vertical = 7.dp),
                            ) {
                                Text(text = prompt, fontSize = 12.5.sp, color = colors.text)
                            }
                        }
                    }
                }
            }

            // Features section
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 28.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Text(
                    text = "Satu ruang kerja terpadu",
                    fontFamily = ClintDisplayFont,
                    fontSize = 26.sp,
                    color = colors.text,
                    textAlign = TextAlign.Center,
                )
                Spacer(modifier = Modifier.height(4.dp))
                FeatureCard(
                    icon = Icons.Rounded.Code,
                    title = "Editor Kode & Terminal",
                    desc = "Kelola folder bersarang, edit kode langsung, jalankan perintah terminal, dan gunakan inline AI edit.",
                )
                FeatureCard(
                    icon = Icons.Rounded.PhoneAndroid,
                    title = "Pratinjau Hasil Multi-Bahasa",
                    desc = "Lihat hasil eksekusi dan simulasi UI untuk Flutter, Kotlin, Java, C++, C, Python, dan Web.",
                )
                FeatureCard(
                    icon = Icons.Rounded.GraphicEq,
                    title = "Panggilan Suara Langsung",
                    desc = "Diskusi ide secara real-time dengan orb interaktif dan pilihan karakter suara natural.",
                )
                FeatureCard(
                    icon = Icons.Rounded.AutoAwesome,
                    title = "Memori, Skill & Plugin @mention",
                    desc = "Hubungkan produktivitas Anda dengan alur kerja memori jangka panjang dan plugin OAuth.",
                )

                Spacer(modifier = Modifier.height(18.dp))

                // Pricing Card
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .widthIn(max = 520.dp)
                        .clip(RoundedCornerShape(22.dp))
                        .background(colors.surface)
                        .border(1.2.dp, colors.accent.copy(alpha = 0.55f), RoundedCornerShape(22.dp))
                        .padding(22.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Text(
                        text = "Clint AI Plan",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = colors.accentStrong,
                    )
                    Text(
                        text = "50.000 IDR / Bulan",
                        fontFamily = ClintDisplayFont,
                        fontSize = 30.sp,
                        color = colors.text,
                    )
                    Spacer(modifier = Modifier.height(2.dp))
                    listOf(
                        "Unlock Gemini, DeepSeek & GLM",
                        "Context 3M token dengan reset otomatis 12 jam",
                        "Akses prioritas Live Call & Agent IDE penuh",
                        "Pembayaran QRIS instan & aman",
                    ).forEach { feat ->
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(Icons.Rounded.Check, null, tint = colors.accent, modifier = Modifier.size(16.dp))
                            Text(feat, fontSize = 13.5.sp, color = colors.text)
                        }
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    Button(
                        onClick = onOpenUpgrade,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = colors.accent,
                            contentColor = Color.White,
                        ),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp),
                    ) {
                        Text("Tingkatkan Sekarang", fontSize = 14.5.sp, fontWeight = FontWeight.SemiBold)
                    }
                }

                Spacer(modifier = Modifier.height(28.dp))
                HorizontalDivider(color = colors.border)
                Spacer(modifier = Modifier.height(14.dp))

                // Footer links
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .navigationBarsPadding()
                        .padding(bottom = 16.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                        Text("Blog", fontSize = 13.sp, color = colors.textMuted, modifier = Modifier.clickable { onOpenBlog() })
                        Text("Kebijakan Privasi", fontSize = 13.sp, color = colors.textMuted, modifier = Modifier.clickable { onOpenPrivacy() })
                        Text("Ketentuan Layanan", fontSize = 13.sp, color = colors.textMuted, modifier = Modifier.clickable { onOpenTerms() })
                    }
                    Text(
                        text = "© 2026 Clint AI · clintai.biz.id",
                        fontSize = 12.sp,
                        color = colors.textMuted.copy(alpha = 0.8f),
                    )
                }
            }
        }
    }
}

@Composable
private fun FeatureCard(
    icon: ImageVector,
    title: String,
    desc: String,
) {
    val colors = ClintThemeTokens.colors
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .widthIn(max = 520.dp)
            .clip(RoundedCornerShape(16.dp))
            .background(colors.surface)
            .border(0.8.dp, colors.border, RoundedCornerShape(16.dp))
            .padding(16.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier
                .size(40.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(colors.accent.copy(alpha = 0.14f)),
        ) {
            Icon(icon, null, tint = colors.accentStrong, modifier = Modifier.size(20.dp))
        }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(title, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = colors.text)
            Text(desc, fontSize = 13.sp, lineHeight = 19.sp, color = colors.textMuted)
        }
    }
}
