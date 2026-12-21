package id.biz.clintai.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AddComment
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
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
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.biz.clintai.app.core.theme.ClintSansFont
import id.biz.clintai.app.core.theme.ClintThemeTokens
import id.biz.clintai.app.domain.model.AuthUserSummary
import id.biz.clintai.app.domain.model.Conversation
import java.util.Calendar

@Composable
fun SidebarDrawerContent(
    conversations: List<Conversation>,
    activeId: String?,
    streamingConvId: String?,
    user: AuthUserSummary?,
    isPremium: Boolean,
    onNewChat: () -> Unit,
    onSelectConversation: (String) -> Unit,
    onRenameConversation: (String, String) -> Unit,
    onDeleteConversation: (String) -> Unit,
    onOpenSettings: () -> Unit,
    onOpenUpgrade: () -> Unit,
    onGoHome: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = ClintThemeTokens.colors
    var searchQuery by remember { mutableStateOf("") }
    var renamingId by remember { mutableStateOf<String?>(null) }
    var renameDraft by remember { mutableStateOf("") }

    val filtered = remember(conversations, searchQuery) {
        val q = searchQuery.trim().lowercase()
        if (q.isEmpty()) conversations
        else conversations.filter { it.title.lowercase().contains(q) }
    }

    val grouped = remember(filtered) { groupConversationsByDate(filtered) }

    Column(
        modifier = modifier
            .fillMaxHeight()
            .width(292.dp)
            .background(colors.sidebar)
            .padding(horizontal = 14.dp, vertical = 14.dp),
    ) {
        // Brand + New Chat
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            ClintLogo(
                size = 26.dp,
                wordmarkSizeSp = 17f,
                modifier = Modifier.clickable { onGoHome() },
            )
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier
                    .size(34.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(colors.bubble)
                    .clickable { onNewChat() },
            ) {
                Icon(
                    imageVector = Icons.Rounded.AddComment,
                    contentDescription = "Chat baru",
                    tint = colors.text,
                    modifier = Modifier.size(18.dp),
                )
            }
        }

        Spacer(modifier = Modifier.height(12.dp))

        // Search input
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(colors.surface)
                .border(0.8.dp, colors.border, RoundedCornerShape(12.dp))
                .padding(horizontal = 10.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Icon(Icons.Rounded.Search, null, tint = colors.textMuted, modifier = Modifier.size(16.dp))
            BasicTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                singleLine = true,
                textStyle = TextStyle(fontFamily = ClintSansFont, fontSize = 13.5.sp, color = colors.text),
                cursorBrush = SolidColor(colors.accent),
                modifier = Modifier.weight(1f),
                decorationBox = { inner ->
                    if (searchQuery.isEmpty()) {
                        Text("Cari percakapan...", fontSize = 13.sp, color = colors.textMuted)
                    }
                    inner()
                },
            )
        }

        Spacer(modifier = Modifier.height(12.dp))

        // Conversation list grouped by date
        LazyColumn(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(3.dp),
        ) {
            grouped.forEach { (label, items) ->
                item(key = "hdr_$label") {
                    Text(
                        text = label,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = colors.textMuted,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
                    )
                }
                items(items, key = { it.id }) { conv ->
                    val isSelected = conv.id == activeId
                    val isStreaming = conv.id == streamingConvId
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(if (isSelected) colors.hover else Color.Transparent)
                            .clickable { onSelectConversation(conv.id) }
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        if (isStreaming) {
                            Box(
                                modifier = Modifier
                                    .size(7.dp)
                                    .background(colors.accent, CircleShape),
                            )
                        }
                        if (renamingId == conv.id) {
                            BasicTextField(
                                value = renameDraft,
                                onValueChange = { renameDraft = it },
                                singleLine = true,
                                textStyle = TextStyle(fontSize = 13.5.sp, color = colors.text),
                                cursorBrush = SolidColor(colors.accent),
                                modifier = Modifier.weight(1f),
                            )
                            Text(
                                text = "OK",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = colors.accentStrong,
                                modifier = Modifier.clickable {
                                    onRenameConversation(conv.id, renameDraft.trim().ifBlank { conv.title })
                                    renamingId = null
                                },
                            )
                        } else {
                            Text(
                                text = conv.title,
                                fontSize = 13.5.sp,
                                fontWeight = if (isSelected) FontWeight.Medium else FontWeight.Normal,
                                color = colors.text,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f),
                            )
                            if (isSelected) {
                                Icon(
                                    imageVector = Icons.Rounded.Edit,
                                    contentDescription = "Ganti nama",
                                    tint = colors.textMuted,
                                    modifier = Modifier
                                        .size(15.dp)
                                        .clickable {
                                            renamingId = conv.id
                                            renameDraft = conv.title
                                        },
                                )
                                Icon(
                                    imageVector = Icons.Rounded.DeleteOutline,
                                    contentDescription = "Hapus",
                                    tint = colors.textMuted,
                                    modifier = Modifier
                                        .size(15.dp)
                                        .clickable { onDeleteConversation(conv.id) },
                                )
                            }
                        }
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(8.dp))
        HorizontalDivider(color = colors.border)
        Spacer(modifier = Modifier.height(8.dp))

        if (!isPremium) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(colors.accent.copy(alpha = 0.14f))
                    .clickable { onOpenUpgrade() }
                    .padding(horizontal = 12.dp, vertical = 9.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = "Tingkatkan ke Plan",
                    fontSize = 12.5.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = colors.accentStrong,
                )
                Text(
                    text = "50rb/bln",
                    fontSize = 11.5.sp,
                    color = colors.accentStrong,
                )
            }
            Spacer(modifier = Modifier.height(8.dp))
        }

        // User & Settings footer
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .clickable { onOpenSettings() }
                .padding(horizontal = 8.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier
                    .size(32.dp)
                    .clip(CircleShape)
                    .background(colors.accent),
            ) {
                Text(
                    text = (user?.displayName ?: user?.email ?: "P").take(1).uppercase(),
                    color = Color.White,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = user?.displayName?.ifBlank { null } ?: "Pengguna Clint",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Medium,
                    color = colors.text,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = if (isPremium) "Clint AI Plan" else "Paket Gratis",
                    fontSize = 11.sp,
                    color = colors.textMuted,
                )
            }
            Icon(
                imageVector = Icons.Rounded.Settings,
                contentDescription = "Pengaturan",
                tint = colors.textMuted,
                modifier = Modifier.size(18.dp),
            )
        }
    }
}

private fun groupConversationsByDate(list: List<Conversation>): List<Pair<String, List<Conversation>>> {
    val cal = Calendar.getInstance()
    cal.set(Calendar.HOUR_OF_DAY, 0)
    cal.set(Calendar.MINUTE, 0)
    cal.set(Calendar.SECOND, 0)
    cal.set(Calendar.MILLISECOND, 0)
    val startOfToday = cal.timeInMillis
    val startOfYesterday = startOfToday - 86_400_000L
    val startOfWeek = startOfToday - 7L * 86_400_000L

    val sorted = list.sortedByDescending { it.updatedAt }
    val buckets = linkedMapOf<String, MutableList<Conversation>>()
    sorted.forEach { conv ->
        val label = when {
            conv.updatedAt >= startOfToday -> "Hari ini"
            conv.updatedAt >= startOfYesterday -> "Kemarin"
            conv.updatedAt >= startOfWeek -> "7 hari terakhir"
            else -> "Sebelumnya"
        }
        buckets.getOrPut(label) { mutableListOf() }.add(conv)
    }
    return buckets.entries.map { it.key to it.value }
}
