package id.biz.clintai.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.biz.clintai.app.core.theme.ClintDisplayFont
import id.biz.clintai.app.core.theme.ClintThemeTokens
import id.biz.clintai.app.domain.model.AuthUserSummary
import id.biz.clintai.app.domain.model.InstalledSkill
import id.biz.clintai.app.domain.model.MemorySummaryResponse
import id.biz.clintai.app.domain.model.ReadingFont
import id.biz.clintai.app.domain.model.UserPreferences
import id.biz.clintai.app.domain.model.WritingStyle

@Composable
fun SettingsSheet(
    preferences: UserPreferences,
    user: AuthUserSummary?,
    isPremium: Boolean,
    memory: MemorySummaryResponse,
    skills: List<InstalledSkill>,
    onClose: () -> Unit,
    onUpdatePrefs: ((UserPreferences) -> UserPreferences) -> Unit,
    onRefreshMemory: () -> Unit,
    onDeleteFact: (String) -> Unit,
    onClearMemory: () -> Unit,
    onRefreshSkills: () -> Unit,
    onInstallSkill: (String, String, String, String) -> Unit,
    onDeleteSkill: (String) -> Unit,
    onOpenAuth: () -> Unit,
    onSignOut: () -> Unit,
    onOpenUpgrade: () -> Unit,
) {
    val colors = ClintThemeTokens.colors
    var tab by remember { mutableStateOf("general") }
    var skillName by remember { mutableStateOf("") }
    var skillDesc by remember { mutableStateOf("") }
    var skillInstr by remember { mutableStateOf("") }

    LaunchedEffect(tab) {
        if (tab == "memory") onRefreshMemory()
        if (tab == "skills") onRefreshSkills()
    }

    val tabs = listOf(
        "general" to "Umum",
        "memory" to "Memori",
        "skills" to "Skill",
        "voice" to "Suara",
        "account" to "Akun",
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bg)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Pengaturan", fontFamily = ClintDisplayFont, fontSize = 22.sp, color = colors.text)
            IconButton(onClick = onClose) {
                Icon(Icons.Rounded.Close, "Tutup", tint = colors.text)
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            tabs.forEach { (id, label) ->
                val active = tab == id
                Text(
                    text = label,
                    fontSize = 13.sp,
                    fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                    color = if (active) Color.White else colors.text,
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (active) colors.accent else colors.bubble)
                        .clickable { tab = id }
                        .padding(horizontal = 12.dp, vertical = 7.dp),
                )
            }
        }

        HorizontalDivider(color = colors.border, modifier = Modifier.padding(top = 8.dp))

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            when (tab) {
                "general" -> {
                    SettingRow(
                        title = "Tema Gelap",
                        subtitle = "Gunakan palet gelap hangat di seluruh aplikasi",
                        trailing = {
                            Switch(
                                checked = preferences.theme == "dark",
                                onCheckedChange = { dark -> onUpdatePrefs { it.copy(theme = if (dark) "dark" else "light") } },
                                colors = SwitchDefaults.colors(checkedTrackColor = colors.accent),
                            )
                        },
                    )

                    Text("Font Bacaan", fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold, color = colors.text)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        ReadingFont.entries.forEach { f ->
                            val active = preferences.readingFont == f
                            Text(
                                text = f.label,
                                fontSize = 13.sp,
                                color = if (active) Color.White else colors.text,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(if (active) colors.accent else colors.bubble)
                                    .clickable { onUpdatePrefs { it.copy(readingFont = f) } }
                                    .padding(horizontal = 14.dp, vertical = 8.dp),
                            )
                        }
                    }

                    Text("Gaya Penulisan", fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold, color = colors.text)
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        WritingStyle.entries.forEach { s ->
                            val active = preferences.defaultStyle == s
                            Text(
                                text = s.label,
                                fontSize = 13.sp,
                                color = if (active) Color.White else colors.text,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(if (active) colors.accent else colors.bubble)
                                    .clickable { onUpdatePrefs { it.copy(defaultStyle = s) } }
                                    .padding(horizontal = 12.dp, vertical = 8.dp),
                            )
                        }
                    }

                    OutlinedTextField(
                        value = preferences.customInstructions,
                        onValueChange = { txt -> onUpdatePrefs { it.copy(customInstructions = txt) } },
                        label = { Text("Instruksi Kustom") },
                        placeholder = { Text("Contoh: Selalu jawab dalam Bahasa Indonesia yang ringkas.") },
                        minLines = 3,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }

                "memory" -> {
                    SettingRow(
                        title = "Aktifkan Memori",
                        subtitle = "Simpan fakta penting lintas percakapan",
                        trailing = {
                            Switch(
                                checked = preferences.memoryEnabled,
                                onCheckedChange = { on -> onUpdatePrefs { it.copy(memoryEnabled = on) } },
                                colors = SwitchDefaults.colors(checkedTrackColor = colors.accent),
                            )
                        },
                    )
                    Text(
                        text = "${memory.stats.facts} fakta tersimpan · ${memory.stats.episodes} sesi",
                        fontSize = 12.5.sp,
                        color = colors.textMuted,
                    )
                    memory.facts.forEach { fact ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(colors.surface)
                                .border(0.8.dp, colors.border, RoundedCornerShape(12.dp))
                                .padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(fact.fact.ifBlank { "${fact.source} ${fact.relation} ${fact.target}" }, fontSize = 13.sp, color = colors.text, modifier = Modifier.weight(1f))
                            Icon(
                                Icons.Rounded.DeleteOutline,
                                "Hapus fakta",
                                tint = colors.danger,
                                modifier = Modifier.size(18.dp).clickable { onDeleteFact(fact.id) },
                            )
                        }
                    }
                    if (memory.facts.isNotEmpty()) {
                        OutlinedButton(onClick = onClearMemory, modifier = Modifier.fillMaxWidth()) {
                            Text("Hapus Semua Memori", color = colors.danger)
                        }
                    }
                }

                "skills" -> {
                    Text("Tambah Skill Kustom", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = colors.text)
                    OutlinedTextField(value = skillName, onValueChange = { skillName = it }, label = { Text("Nama skill") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = skillDesc, onValueChange = { skillDesc = it }, label = { Text("Deskripsi") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = skillInstr, onValueChange = { skillInstr = it }, label = { Text("Instruksi") }, minLines = 2, modifier = Modifier.fillMaxWidth())
                    Button(
                        onClick = {
                            if (skillName.isNotBlank()) {
                                onInstallSkill(skillName.trim(), skillDesc.trim(), "Custom", skillInstr.trim())
                                skillName = ""; skillDesc = ""; skillInstr = ""
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = Color.White),
                        modifier = Modifier.fillMaxWidth(),
                    ) { Text("Pasang Skill") }

                    HorizontalDivider(color = colors.border)
                    Text("Skill Terpasang (${skills.size})", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = colors.text)
                    skills.forEach { sk ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(colors.surface)
                                .border(0.8.dp, colors.border, RoundedCornerShape(12.dp))
                                .padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(sk.name, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold, color = colors.text)
                                Text(sk.description, fontSize = 12.sp, color = colors.textMuted)
                            }
                            Icon(
                                Icons.Rounded.DeleteOutline,
                                "Hapus skill",
                                tint = colors.danger,
                                modifier = Modifier.size(18.dp).clickable { onDeleteSkill(sk.id) },
                            )
                        }
                    }
                }

                "voice" -> {
                    Text("Kecepatan Bicara", fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold, color = colors.text)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("slow" to "Pelan", "normal" to "Normal", "fast" to "Cepat").forEach { (id, lbl) ->
                            val active = preferences.callPace == id
                            Text(
                                text = lbl,
                                fontSize = 13.sp,
                                color = if (active) Color.White else colors.text,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(if (active) colors.accent else colors.bubble)
                                    .clickable { onUpdatePrefs { it.copy(callPace = id) } }
                                    .padding(horizontal = 14.dp, vertical = 8.dp),
                            )
                        }
                    }
                    SettingRow(
                        title = "Denoise Mikrofon",
                        subtitle = "Redam kebisingan latar saat panggilan suara",
                        trailing = {
                            Switch(
                                checked = preferences.callDenoise,
                                onCheckedChange = { on -> onUpdatePrefs { it.copy(callDenoise = on) } },
                                colors = SwitchDefaults.colors(checkedTrackColor = colors.accent),
                            )
                        },
                    )
                }

                "account" -> {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(16.dp))
                            .background(colors.surface)
                            .border(0.8.dp, colors.border, RoundedCornerShape(16.dp))
                            .padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Text(
                            text = user?.displayName?.ifBlank { null } ?: "Mode Tamu",
                            fontSize = 16.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = colors.text,
                        )
                        Text(
                            text = user?.email ?: "Belum masuk akun",
                            fontSize = 13.sp,
                            color = colors.textMuted,
                        )
                        Text(
                            text = if (isPremium) "Status: Clint AI Plan Aktif" else "Status: Paket Gratis",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Medium,
                            color = if (isPremium) colors.success else colors.accentStrong,
                        )
                    }

                    if (!isPremium) {
                        Button(
                            onClick = onOpenUpgrade,
                            colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = Color.White),
                            modifier = Modifier.fillMaxWidth(),
                        ) { Text("Tingkatkan ke Clint AI Plan") }
                    }

                    if (user == null) {
                        OutlinedButton(onClick = onOpenAuth, modifier = Modifier.fillMaxWidth()) {
                            Text("Masuk / Daftar Akun", color = colors.text)
                        }
                    } else {
                        OutlinedButton(onClick = onSignOut, modifier = Modifier.fillMaxWidth()) {
                            Text("Keluar", color = colors.danger)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SettingRow(
    title: String,
    subtitle: String,
    trailing: @Composable () -> Unit,
) {
    val colors = ClintThemeTokens.colors
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(colors.surface)
            .border(0.8.dp, colors.border, RoundedCornerShape(14.dp))
            .padding(horizontal = 14.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 10.dp)) {
            Text(title, fontSize = 14.sp, fontWeight = FontWeight.Medium, color = colors.text)
            Text(subtitle, fontSize = 12.sp, color = colors.textMuted)
        }
        trailing()
    }
}
