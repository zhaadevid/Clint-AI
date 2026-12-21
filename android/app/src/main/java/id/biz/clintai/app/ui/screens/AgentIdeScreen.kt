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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoFixHigh
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Code
import androidx.compose.material.icons.rounded.CreateNewFolder
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Folder
import androidx.compose.material.icons.rounded.NoteAdd
import androidx.compose.material.icons.rounded.PhoneAndroid
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Save
import androidx.compose.material.icons.rounded.Send
import androidx.compose.material.icons.rounded.Terminal
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.biz.clintai.app.core.theme.ClintMonoFont
import id.biz.clintai.app.core.theme.ClintThemeTokens
import id.biz.clintai.app.core.util.IntentClassifier
import id.biz.clintai.app.domain.model.ConsoleEntry
import id.biz.clintai.app.domain.model.IdeFileDoc
import id.biz.clintai.app.domain.model.IdeTreeItem
import id.biz.clintai.app.domain.model.PreviewResultData

@Composable
fun AgentIdeScreen(
    tree: List<IdeTreeItem>,
    activePath: String?,
    docs: Map<String, IdeFileDoc>,
    consoleLogs: List<ConsoleEntry>,
    previewResult: PreviewResultData?,
    loading: Boolean,
    aiEditLoading: Boolean,
    onClose: () -> Unit,
    onRefresh: () -> Unit,
    onOpenFile: (String) -> Unit,
    onEditContent: (String, String) -> Unit,
    onSaveFile: (String) -> Unit,
    onCreateItem: (String, Boolean) -> Unit,
    onDeleteItem: (String) -> Unit,
    onRunTerminal: (String) -> Unit,
    onRunPreview: () -> Unit,
    onRunInlineAiEdit: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = ClintThemeTokens.colors
    var activeTab by remember { mutableStateOf("preview") } // "files", "code", "preview", "terminal"
    var terminalInput by remember { mutableStateOf("") }
    var showNewItemDialog by remember { mutableStateOf<Boolean?>(null) } // true = dir, false = file
    var newItemPath by remember { mutableStateOf("") }
    var showAiEditDialog by remember { mutableStateOf(false) }
    var aiEditPrompt by remember { mutableStateOf("") }

    val activeDoc = activePath?.let { docs[it] }

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(colors.bg),
    ) {
        // IDE Header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(colors.sidebar)
                .padding(horizontal = 10.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                modifier = Modifier.horizontalScroll(rememberScrollState()),
            ) {
                IdeTabChip("Pratinjau", Icons.Rounded.Visibility, activeTab == "preview") {
                    activeTab = "preview"
                    onRunPreview()
                }
                IdeTabChip("Kode", Icons.Rounded.Code, activeTab == "code") { activeTab = "code" }
                IdeTabChip("Berkas", Icons.Rounded.Folder, activeTab == "files") { activeTab = "files" }
                IdeTabChip("Terminal", Icons.Rounded.Terminal, activeTab == "terminal") { activeTab = "terminal" }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onRefresh, modifier = Modifier.size(32.dp)) {
                    Icon(Icons.Rounded.Refresh, "Muat ulang", tint = colors.textMuted, modifier = Modifier.size(18.dp))
                }
                IconButton(onClick = onClose, modifier = Modifier.size(32.dp)) {
                    Icon(Icons.Rounded.Close, "Tutup", tint = colors.textMuted, modifier = Modifier.size(18.dp))
                }
            }
        }
        HorizontalDivider(color = colors.border)

        when (activeTab) {
            "files" -> {
                Column(modifier = Modifier.fillMaxSize().padding(12.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "File Explorer (${tree.size})",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = colors.text,
                        )
                        Row {
                            IconButton(onClick = { showNewItemDialog = false }) {
                                Icon(Icons.Rounded.NoteAdd, "File baru", tint = colors.accent, modifier = Modifier.size(19.dp))
                            }
                            IconButton(onClick = { showNewItemDialog = true }) {
                                Icon(Icons.Rounded.CreateNewFolder, "Folder baru", tint = colors.accent, modifier = Modifier.size(19.dp))
                            }
                        }
                    }
                    Spacer(modifier = Modifier.height(6.dp))
                    if (tree.isEmpty()) {
                        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            Text(
                                text = if (loading) "Memuat berkas..." else "Belum ada berkas di proyek ini.",
                                fontSize = 13.sp,
                                color = colors.textMuted,
                            )
                        }
                    } else {
                        LazyColumn(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            items(tree, key = { "${it.type}_${it.path}" }) { item ->
                                val depth = item.path.count { it == '/' }
                                val isSelected = item.path == activePath
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(if (isSelected) colors.hover else Color.Transparent)
                                        .clickable {
                                            if (item.type == "file") {
                                                onOpenFile(item.path)
                                                activeTab = "code"
                                            }
                                        }
                                        .padding(start = (8 + depth * 14).dp, end = 8.dp, top = 7.dp, bottom = 7.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    Icon(
                                        imageVector = if (item.type == "dir") Icons.Rounded.Folder else Icons.Rounded.Description,
                                        contentDescription = null,
                                        tint = if (item.type == "dir") colors.accent else colors.textMuted,
                                        modifier = Modifier.size(16.dp),
                                    )
                                    Text(
                                        text = item.path.substringAfterLast('/'),
                                        fontSize = 13.sp,
                                        color = colors.text,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f),
                                    )
                                    Icon(
                                        imageVector = Icons.Rounded.DeleteOutline,
                                        contentDescription = "Hapus",
                                        tint = colors.textMuted,
                                        modifier = Modifier
                                            .size(15.dp)
                                            .clickable { onDeleteItem(item.path) },
                                    )
                                }
                            }
                        }
                    }
                }
            }

            "code" -> {
                Column(modifier = Modifier.fillMaxSize()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(colors.surface)
                            .padding(horizontal = 12.dp, vertical = 6.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = (activePath ?: "Pilih berkas").substringAfterLast('/') +
                                if (activeDoc?.dirty == true) " •" else "",
                            fontFamily = ClintMonoFont,
                            fontSize = 12.sp,
                            color = colors.text,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f),
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            if (activePath != null) {
                                IconButton(
                                    onClick = { showAiEditDialog = true },
                                    enabled = !aiEditLoading,
                                    modifier = Modifier.size(32.dp),
                                ) {
                                    if (aiEditLoading) {
                                        CircularProgressIndicator(modifier = Modifier.size(15.dp), strokeWidth = 2.dp, color = colors.accent)
                                    } else {
                                        Icon(Icons.Rounded.AutoFixHigh, "AI Edit", tint = colors.accent, modifier = Modifier.size(18.dp))
                                    }
                                }
                                IconButton(
                                    onClick = { onSaveFile(activePath) },
                                    modifier = Modifier.size(32.dp),
                                ) {
                                    Icon(
                                        Icons.Rounded.Save,
                                        "Simpan",
                                        tint = if (activeDoc?.dirty == true) colors.accent else colors.textMuted,
                                        modifier = Modifier.size(18.dp),
                                    )
                                }
                            }
                        }
                    }
                    HorizontalDivider(color = colors.border)
                    if (activeDoc == null || activeDoc.loading) {
                        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            Text(
                                text = if (activeDoc?.loading == true) "Membuka berkas..." else "Pilih berkas dari tab Berkas.",
                                fontSize = 13.sp,
                                color = colors.textMuted,
                            )
                        }
                    } else {
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .background(if (colors.isDark) colors.sidebar else colors.surface)
                                .verticalScroll(rememberScrollState())
                                .horizontalScroll(rememberScrollState())
                                .padding(12.dp),
                        ) {
                            BasicTextField(
                                value = activeDoc.content,
                                onValueChange = { onEditContent(activeDoc.path, it) },
                                textStyle = TextStyle(
                                    fontFamily = ClintMonoFont,
                                    fontSize = 12.5.sp,
                                    lineHeight = 19.sp,
                                    color = colors.text,
                                ),
                                cursorBrush = SolidColor(colors.accent),
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }
                }
            }

            "terminal" -> {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color(0xFF161614))
                        .padding(12.dp),
                ) {
                    LazyColumn(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        if (consoleLogs.isEmpty()) {
                            item {
                                Text(
                                    text = "Console siap. Jalankan perintah build atau uji coba.",
                                    fontFamily = ClintMonoFont,
                                    fontSize = 12.sp,
                                    color = Color(0xFF9E9C95),
                                )
                            }
                        }
                        items(consoleLogs, key = { it.id }) { log ->
                            Text(
                                text = log.message,
                                fontFamily = ClintMonoFont,
                                fontSize = 12.sp,
                                lineHeight = 17.sp,
                                color = when (log.level) {
                                    "error" -> Color(0xFFF87171)
                                    "cmd" -> Color(0xFFD97757)
                                    else -> Color(0xFFECEAE4)
                                },
                            )
                        }
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color(0xFF262624))
                            .padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("$ ", fontFamily = ClintMonoFont, fontSize = 13.sp, color = Color(0xFFD97757))
                        BasicTextField(
                            value = terminalInput,
                            onValueChange = { terminalInput = it },
                            singleLine = true,
                            textStyle = TextStyle(fontFamily = ClintMonoFont, fontSize = 13.sp, color = Color.White),
                            cursorBrush = SolidColor(Color(0xFFD97757)),
                            modifier = Modifier.weight(1f),
                        )
                        IconButton(
                            onClick = {
                                onRunTerminal(terminalInput)
                                terminalInput = ""
                            },
                            modifier = Modifier.size(30.dp),
                        ) {
                            Icon(Icons.Rounded.Send, "Jalankan", tint = Color(0xFFD97757), modifier = Modifier.size(16.dp))
                        }
                    }
                }
            }

            else -> {
                // Result Preview (supports Flutter/Kotlin/Java/C++/C/Python/Web)
                val isMobileProject = tree.any { IntentClassifier.isMobileWorkspaceFilePath(it.path) } ||
                    previewResult?.isMobileFrame == true

                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState())
                        .padding(16.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = if (isMobileProject) "Pratinjau Hasil Mobile" else "Pratinjau Hasil Proyek",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = colors.text,
                        )
                        Button(
                            onClick = onRunPreview,
                            enabled = !loading,
                            colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = Color.White),
                            shape = RoundedCornerShape(10.dp),
                        ) {
                            if (loading) {
                                CircularProgressIndicator(color = Color.White, modifier = Modifier.size(14.dp), strokeWidth = 2.dp)
                            } else {
                                Icon(Icons.Rounded.PlayArrow, null, modifier = Modifier.size(16.dp))
                            }
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Jalankan", fontSize = 12.5.sp)
                        }
                    }

                    if (isMobileProject) {
                        // Smartphone frame preview matching web screenshot design
                        Column(
                            modifier = Modifier
                                .width(276.dp)
                                .clip(RoundedCornerShape(32.dp))
                                .background(Color(0xFF1A1918))
                                .border(2.5.dp, Color(0xFF3E3E3A), RoundedCornerShape(32.dp))
                                .padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            // Notch bar
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text("09:41", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
                                Box(
                                    modifier = Modifier
                                        .width(64.dp)
                                        .height(16.dp)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(Color.Black),
                                )
                                Icon(Icons.Rounded.PhoneAndroid, null, tint = Color(0xFF9E9C95), modifier = Modifier.size(13.dp))
                            }
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(18.dp))
                                    .background(Color(0xFF262624))
                                    .padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Text(
                                    text = previewResult?.htmlPreviewTitle?.ifBlank { "Aplikasi Mobile" } ?: "Pratinjau Aplikasi",
                                    fontSize = 16.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = Color.White,
                                )
                                Text(
                                    text = "${previewResult?.languageLabel?.ifBlank { "Flutter · Kotlin" } ?: "Flutter · Kotlin"} · ${tree.count { it.type == "file" }} berkas",
                                    fontSize = 11.5.sp,
                                    color = Color(0xFF9E9C95),
                                )
                                HorizontalDivider(color = Color(0xFF3E3E3A))
                                val outText = previewResult?.stdout?.ifBlank { null }
                                    ?: previewResult?.summary?.ifBlank { null }
                                    ?: "Tekan Jalankan untuk meninjau hasil build & output aplikasi Anda."
                                Text(
                                    text = outText,
                                    fontFamily = ClintMonoFont,
                                    fontSize = 11.5.sp,
                                    lineHeight = 17.sp,
                                    color = Color(0xFFECEAE4),
                                )
                                if (!previewResult?.stderr.isNullOrBlank()) {
                                    Text(
                                        text = previewResult?.stderr.orEmpty(),
                                        fontFamily = ClintMonoFont,
                                        fontSize = 11.sp,
                                        color = Color(0xFFF87171),
                                    )
                                }
                            }
                        }
                    } else {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .background(colors.surface)
                                .border(1.dp, colors.border, RoundedCornerShape(14.dp))
                                .padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Text(
                                text = previewResult?.htmlPreviewTitle?.ifBlank { "Hasil Eksekusi" } ?: "Hasil Eksekusi",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = colors.text,
                            )
                            Text(
                                text = previewResult?.stdout?.ifBlank { null }
                                    ?: previewResult?.summary?.ifBlank { null }
                                    ?: "Tekan Jalankan untuk menampilkan hasil proyek (Web, C++, C, Java, Kotlin, Flutter, Python).",
                                fontFamily = ClintMonoFont,
                                fontSize = 12.5.sp,
                                lineHeight = 19.sp,
                                color = colors.text,
                            )
                            if (!previewResult?.stderr.isNullOrBlank()) {
                                Text(
                                    text = previewResult?.stderr.orEmpty(),
                                    fontFamily = ClintMonoFont,
                                    fontSize = 12.sp,
                                    color = colors.danger,
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    if (showNewItemDialog != null) {
        val isDir = showNewItemDialog == true
        AlertDialog(
            onDismissRequest = { showNewItemDialog = null },
            containerColor = colors.surface,
            title = { Text(if (isDir) "Folder Baru" else "Berkas Baru", color = colors.text) },
            text = {
                OutlinedTextField(
                    value = newItemPath,
                    onValueChange = { newItemPath = it },
                    placeholder = { Text(if (isDir) "lib/widgets" else "lib/main.dart") },
                    singleLine = true,
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (newItemPath.isNotBlank()) onCreateItem(newItemPath.trim(), isDir)
                        newItemPath = ""
                        showNewItemDialog = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = Color.White),
                ) { Text("Buat") }
            },
            dismissButton = {
                TextButton(onClick = { showNewItemDialog = null }) { Text("Batal", color = colors.textMuted) }
            },
        )
    }

    if (showAiEditDialog) {
        AlertDialog(
            onDismissRequest = { showAiEditDialog = false },
            containerColor = colors.surface,
            title = { Text("Inline AI Edit", color = colors.text) },
            text = {
                OutlinedTextField(
                    value = aiEditPrompt,
                    onValueChange = { aiEditPrompt = it },
                    placeholder = { Text("Contoh: Tambahkan validasi input & komentar") },
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (aiEditPrompt.isNotBlank()) onRunInlineAiEdit(aiEditPrompt.trim())
                        aiEditPrompt = ""
                        showAiEditDialog = false
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = Color.White),
                ) { Text("Terapkan") }
            },
            dismissButton = {
                TextButton(onClick = { showAiEditDialog = false }) { Text("Batal", color = colors.textMuted) }
            },
        )
    }
}

@Composable
private fun IdeTabChip(
    label: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    selected: Boolean,
    onClick: () -> Unit,
) {
    val colors = ClintThemeTokens.colors
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        modifier = Modifier
            .clip(RoundedCornerShape(8.dp))
            .background(if (selected) colors.surface else Color.Transparent)
            .border(0.8.dp, if (selected) colors.border else Color.Transparent, RoundedCornerShape(8.dp))
            .clickable { onClick() }
            .padding(horizontal = 9.dp, vertical = 5.dp),
    ) {
        Icon(icon, null, tint = if (selected) colors.accentStrong else colors.textMuted, modifier = Modifier.size(14.dp))
        Text(
            text = label,
            fontSize = 12.sp,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
            color = if (selected) colors.text else colors.textMuted,
        )
    }
}
