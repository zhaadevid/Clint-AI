package id.biz.clintai.app.ui.screens

import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Extension
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.biz.clintai.app.core.theme.ClintDisplayFont
import id.biz.clintai.app.core.theme.ClintThemeTokens
import id.biz.clintai.app.domain.model.McpPluginStatus
import kotlinx.coroutines.launch

/**
 * Plugin marketplace using Chrome Custom Tabs OAuth only (no manual token inputs).
 */
@Composable
fun PluginMarketplaceSheet(
    plugins: List<McpPluginStatus>,
    onClose: () -> Unit,
    onRefresh: () -> Unit,
    onGetOAuthUrl: suspend (String) -> String?,
    onDisconnect: (String) -> Unit,
    onInsertMention: (String) -> Unit,
) {
    val colors = ClintThemeTokens.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var query by remember { mutableStateOf("") }

    LaunchedEffect(Unit) { onRefresh() }

    val filtered = remember(plugins, query) {
        val q = query.trim().lowercase()
        if (q.isEmpty()) plugins
        else plugins.filter {
            it.name.lowercase().contains(q) ||
                it.mention.lowercase().contains(q) ||
                it.description.lowercase().contains(q)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bg)
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 16.dp, vertical = 10.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Plugin & Integrasi", fontFamily = ClintDisplayFont, fontSize = 22.sp, color = colors.text)
            IconButton(onClick = onClose) {
                Icon(Icons.Rounded.Close, "Tutup", tint = colors.text)
            }
        }

        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            leadingIcon = { Icon(Icons.Rounded.Search, null, tint = colors.textMuted) },
            placeholder = { Text("Cari plugin...") },
            singleLine = true,
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 8.dp),
        )

        LazyColumn(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            items(filtered, key = { it.id }) { plugin ->
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(colors.surface)
                        .border(0.8.dp, colors.border, RoundedCornerShape(16.dp))
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Icon(Icons.Rounded.Extension, null, tint = colors.mentionBlue, modifier = Modifier.size(22.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(plugin.name, fontSize = 14.5.sp, fontWeight = FontWeight.SemiBold, color = colors.text)
                            Text(plugin.mention, fontSize = 12.sp, color = colors.mentionBlue)
                        }
                        if (plugin.connected) {
                            Text(
                                text = "Terhubung",
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Medium,
                                color = colors.success,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(colors.successBg)
                                    .padding(horizontal = 8.dp, vertical = 3.dp),
                            )
                        }
                    }
                    if (plugin.description.isNotBlank()) {
                        Text(plugin.description, fontSize = 12.5.sp, color = colors.textMuted)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (plugin.connected) {
                            Button(
                                onClick = {
                                    onInsertMention(plugin.mention)
                                    onClose()
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = Color.White),
                                modifier = Modifier.weight(1f),
                            ) { Text("Gunakan ${plugin.mention}", fontSize = 12.5.sp) }
                            OutlinedButton(onClick = { onDisconnect(plugin.id) }) {
                                Text("Putuskan", fontSize = 12.5.sp, color = colors.danger)
                            }
                        } else {
                            Button(
                                onClick = {
                                    scope.launch {
                                        val url = onGetOAuthUrl(plugin.id)
                                        if (!url.isNullOrBlank()) {
                                            CustomTabsIntent.Builder().build().launchUrl(context, Uri.parse(url))
                                        }
                                    }
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = Color.White),
                                modifier = Modifier.fillMaxWidth(),
                            ) { Text("Hubungkan via OAuth", fontSize = 13.sp, fontWeight = FontWeight.SemiBold) }
                        }
                    }
                }
            }
            item { Spacer(modifier = Modifier.height(16.dp)) }
        }
    }
}
