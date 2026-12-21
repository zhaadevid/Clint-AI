package id.biz.clintai.app.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Code
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.OpenInNew
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.ThumbDown
import androidx.compose.material.icons.rounded.ThumbUp
import androidx.compose.material3.Icon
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
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.biz.clintai.app.core.theme.ClintSansFont
import id.biz.clintai.app.core.theme.ClintSerifFont
import id.biz.clintai.app.core.theme.ClintThemeTokens
import id.biz.clintai.app.core.util.ContextLimitUtils
import id.biz.clintai.app.domain.model.ChatMessage
import id.biz.clintai.app.domain.model.ReadingFont
import id.biz.clintai.app.domain.model.SearchActivity
import id.biz.clintai.app.domain.model.TaskExecutionData
import kotlinx.coroutines.delay

@Composable
fun MessageList(
    messages: List<ChatMessage>,
    readingFont: ReadingFont,
    onEditMessage: (messageId: String, newText: String) -> Unit,
    onRegenerate: (messageId: String) -> Unit,
    onFeedback: (messageId: String, value: String) -> Unit,
    onContinueMessage: (messageId: String) -> Unit,
    onOpenWorkspaceIde: (taskId: String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val listState = rememberLazyListState()
    val fontFamily = if (readingFont == ReadingFont.SERIF) ClintSerifFont else ClintSansFont

    LaunchedEffect(messages.size, messages.lastOrNull()?.content?.length) {
        if (messages.isNotEmpty()) {
            listState.scrollToItem(messages.lastIndex)
        }
    }

    LazyColumn(
        state = listState,
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp),
    ) {
        items(messages, key = { it.id }) { message ->
            if (message.role == "user") {
                UserMessageBubble(
                    message = message,
                    onEdit = { onEditMessage(message.id, it) },
                )
            } else {
                AssistantMessageItem(
                    message = message,
                    fontFamily = fontFamily,
                    onRegenerate = { onRegenerate(message.id) },
                    onFeedback = { onFeedback(message.id, it) },
                    onContinue = { onContinueMessage(message.id) },
                    onOpenIde = { taskId -> onOpenWorkspaceIde(taskId) },
                )
            }
        }
    }
}

@Composable
private fun UserMessageBubble(
    message: ChatMessage,
    onEdit: (String) -> Unit,
) {
    val colors = ClintThemeTokens.colors
    var editing by remember { mutableStateOf(false) }
    var draft by remember(message.content) { mutableStateOf(message.content) }

    Column(
        modifier = Modifier.fillMaxWidth(),
        horizontalAlignment = Alignment.End,
    ) {
        Box(
            modifier = Modifier
                .widthIn(max = 320.dp)
                .clip(RoundedCornerShape(18.dp, 18.dp, 6.dp, 18.dp))
                .background(colors.bubble)
                .border(0.8.dp, colors.border.copy(alpha = 0.7f), RoundedCornerShape(18.dp, 18.dp, 6.dp, 18.dp))
                .padding(horizontal = 14.dp, vertical = 10.dp),
        ) {
            if (editing) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    BasicTextField(
                        value = draft,
                        onValueChange = { draft = it },
                        textStyle = TextStyle(fontFamily = ClintSansFont, fontSize = 15.sp, color = colors.text),
                        cursorBrush = SolidColor(colors.accent),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "Batal",
                            fontSize = 12.sp,
                            color = colors.textMuted,
                            modifier = Modifier.clickable {
                                draft = message.content
                                editing = false
                            },
                        )
                        Text(
                            text = "Simpan",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = colors.accentStrong,
                            modifier = Modifier.clickable {
                                editing = false
                                if (draft.isNotBlank()) onEdit(draft)
                            },
                        )
                    }
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (message.attachments.isNotEmpty()) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            message.attachments.forEach { att ->
                                Text(
                                    text = att.name.take(18),
                                    fontSize = 11.sp,
                                    color = colors.textMuted,
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(6.dp))
                                        .background(colors.surface)
                                        .padding(horizontal = 6.dp, vertical = 3.dp),
                                )
                            }
                        }
                    }
                    Text(
                        text = message.content,
                        fontFamily = ClintSansFont,
                        fontSize = 15.sp,
                        lineHeight = 22.sp,
                        color = colors.text,
                    )
                }
            }
        }
        if (!editing) {
            Row(
                modifier = Modifier
                    .padding(top = 3.dp, end = 4.dp)
                    .clickable { editing = true },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(
                    imageVector = Icons.Rounded.Edit,
                    contentDescription = "Edit pesan",
                    tint = colors.textMuted,
                    modifier = Modifier.size(12.dp),
                )
                Spacer(modifier = Modifier.width(3.dp))
                Text(text = "Edit", fontSize = 11.sp, color = colors.textMuted)
            }
        }
    }
}

@Composable
private fun AssistantMessageItem(
    message: ChatMessage,
    fontFamily: androidx.compose.ui.text.font.FontFamily,
    onRegenerate: () -> Unit,
    onFeedback: (String) -> Unit,
    onContinue: () -> Unit,
    onOpenIde: (String) -> Unit,
) {
    val colors = ClintThemeTokens.colors
    val clipboard = LocalClipboardManager.current
    var copied by remember { mutableStateOf(false) }

    LaunchedEffect(copied) {
        if (copied) {
            delay(1800)
            copied = false
        }
    }

    Column(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        // Collapsible thought block
        if (!message.thought.isNullOrBlank()) {
            ThoughtBlock(
                thought = message.thought,
                isStreaming = message.isStreaming,
                durationMs = message.thinkingDurationMs,
            )
        }

        // Activities / web search panel
        if (message.activities.isNotEmpty()) {
            WebSearchActivityPanel(activities = message.activities)
        }

        // Task agent plan / verification / report cards
        if (message.taskData != null) {
            TaskAgentCards(
                taskData = message.taskData,
                onOpenIde = onOpenIde,
            )
        }

        // Limit notice bubble (replaces full-screen rate limit page)
        if (message.limitNotice != null) {
            val remaining = (message.limitNotice.resetAt - System.currentTimeMillis()).coerceAtLeast(0L)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(colors.warningBg)
                    .border(1.dp, colors.warning.copy(alpha = 0.4f), RoundedCornerShape(14.dp))
                    .padding(12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Icon(Icons.Rounded.Schedule, null, tint = colors.warning, modifier = Modifier.size(18.dp))
                Text(
                    text = ContextLimitUtils.formatLimitWaitMessage(remaining),
                    fontSize = 13.sp,
                    color = colors.text,
                    lineHeight = 19.sp,
                )
            }
        }

        // Body content or streaming indicator
        if (message.content.isNotBlank()) {
            MarkdownText(markdown = message.content, fontFamily = fontFamily)
        } else if (message.isStreaming && message.limitNotice == null) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.padding(vertical = 4.dp),
            ) {
                TriDotLoader()
                ShimmerText(text = if (message.taskData != null) "Sedang mengerjakan proyek..." else "Sedang berpikir...")
            }
        }

        // Stream error notice
        if (message.isError && !message.streamError.isNullOrBlank()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(colors.dangerBg)
                    .padding(10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(Icons.Rounded.ErrorOutline, null, tint = colors.danger, modifier = Modifier.size(16.dp))
                Text(text = message.streamError, fontSize = 12.5.sp, color = colors.danger)
            }
        }

        // Action row (Copy, Regenerate, Feedback, Continue)
        if (!message.isStreaming && message.content.isNotBlank()) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(14.dp),
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.padding(top = 2.dp),
            ) {
                Icon(
                    imageVector = if (copied) Icons.Rounded.Check else Icons.Rounded.ContentCopy,
                    contentDescription = "Salin",
                    tint = if (copied) colors.success else colors.textMuted,
                    modifier = Modifier
                        .size(16.dp)
                        .clickable {
                            clipboard.setText(AnnotatedString(message.content))
                            copied = true
                        },
                )
                Icon(
                    imageVector = Icons.Rounded.Refresh,
                    contentDescription = "Ulangi",
                    tint = colors.textMuted,
                    modifier = Modifier
                        .size(16.dp)
                        .clickable { onRegenerate() },
                )
                Icon(
                    imageVector = Icons.Rounded.ThumbUp,
                    contentDescription = "Suka",
                    tint = if (message.feedback == "up") colors.success else colors.textMuted,
                    modifier = Modifier
                        .size(15.dp)
                        .clickable { onFeedback("up") },
                )
                Icon(
                    imageVector = Icons.Rounded.ThumbDown,
                    contentDescription = "Kurang cocok",
                    tint = if (message.feedback == "down") colors.danger else colors.textMuted,
                    modifier = Modifier
                        .size(15.dp)
                        .clickable { onFeedback("down") },
                )
                if (message.content.length > 600) {
                    Text(
                        text = "Lanjutkan",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium,
                        color = colors.accentStrong,
                        modifier = Modifier.clickable { onContinue() },
                    )
                }
            }
        }
    }
}

@Composable
private fun ThoughtBlock(
    thought: String,
    isStreaming: Boolean,
    durationMs: Long?,
) {
    val colors = ClintThemeTokens.colors
    var expanded by remember { mutableStateOf(false) }
    val seconds = durationMs?.let { "${(it / 1000.0).let { s -> String.format("%.1f", s) }}d" }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(colors.bubble.copy(alpha = 0.55f))
            .border(0.8.dp, colors.border, RoundedCornerShape(12.dp))
            .padding(horizontal = 12.dp, vertical = 8.dp),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clickable { expanded = !expanded },
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Icon(Icons.Rounded.AutoAwesome, null, tint = colors.accent, modifier = Modifier.size(14.dp))
                Text(
                    text = when {
                        isStreaming -> "Proses berpikir..."
                        seconds != null -> "Berpikir selama $seconds"
                        else -> "Proses berpikir"
                    },
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    color = colors.textMuted,
                )
            }
            Icon(
                imageVector = if (expanded) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                contentDescription = null,
                tint = colors.textMuted,
                modifier = Modifier.size(16.dp),
            )
        }
        AnimatedVisibility(visible = expanded) {
            Text(
                text = thought,
                fontSize = 12.5.sp,
                lineHeight = 18.sp,
                color = colors.textMuted,
                modifier = Modifier.padding(top = 8.dp),
            )
        }
    }
}

@Composable
private fun WebSearchActivityPanel(activities: List<SearchActivity>) {
    val colors = ClintThemeTokens.colors
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(colors.surface)
            .border(0.8.dp, colors.border, RoundedCornerShape(12.dp))
            .padding(10.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        activities.take(6).forEach { act ->
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(7.dp)
                        .background(
                            if (act.status == "done") colors.success else colors.accent,
                            CircleShape,
                        ),
                )
                Text(
                    text = act.label.ifBlank { act.toolName ?: "Aktivitas" },
                    fontSize = 12.sp,
                    color = colors.textMuted,
                )
            }
        }
    }
}

@Composable
private fun TaskAgentCards(
    taskData: TaskExecutionData,
    onOpenIde: (String) -> Unit,
) {
    val colors = ClintThemeTokens.colors
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        // Plan card
        val plan = taskData.plan
        if (plan != null && plan.steps.isNotEmpty()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(colors.surface)
                    .border(1.dp, colors.border, RoundedCornerShape(14.dp))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text(
                    text = plan.title.ifBlank { "Rencana Pengerjaan" },
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = colors.text,
                )
                plan.steps.forEach { step ->
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(
                            imageVector = if (step.status == "done" || step.status == "completed") {
                                Icons.Rounded.CheckCircle
                            } else {
                                Icons.Rounded.Schedule
                            },
                            contentDescription = null,
                            tint = if (step.status == "done" || step.status == "completed") colors.success else colors.textMuted,
                            modifier = Modifier.size(14.dp),
                        )
                        Text(
                            text = step.title,
                            fontSize = 12.5.sp,
                            color = colors.text,
                        )
                    }
                }
            }
        }

        // Open IDE / Preview shortcut when workspace files exist
        if (taskData.workspaceFiles.isNotEmpty() && taskData.taskId.isNotBlank()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(colors.accent.copy(alpha = 0.12f))
                    .border(1.dp, colors.accent.copy(alpha = 0.35f), RoundedCornerShape(12.dp))
                    .clickable { onOpenIde(taskData.taskId) }
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(Icons.Rounded.Code, null, tint = colors.accentStrong, modifier = Modifier.size(17.dp))
                    Column {
                        Text(
                            text = "Editor & Pratinjau Proyek",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = colors.text,
                        )
                        Text(
                            text = "${taskData.workspaceFiles.size} file siap dibuka",
                            fontSize = 11.5.sp,
                            color = colors.textMuted,
                        )
                    }
                }
                Icon(Icons.Rounded.OpenInNew, null, tint = colors.accentStrong, modifier = Modifier.size(16.dp))
            }
        }

        // Verification card
        val v = taskData.verification
        if (v != null && v.summary.isNotBlank()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(if (v.passed) colors.successBg else colors.warningBg)
                    .padding(10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(
                    imageVector = if (v.passed) Icons.Rounded.CheckCircle else Icons.Rounded.ErrorOutline,
                    contentDescription = null,
                    tint = if (v.passed) colors.success else colors.warning,
                    modifier = Modifier.size(16.dp),
                )
                Text(text = v.summary, fontSize = 12.sp, color = colors.text)
            }
        }

        // Final report summary
        val report = taskData.finalReport
        if (report != null && report.summary.isNotBlank()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(colors.surface)
                    .border(1.dp, colors.border, RoundedCornerShape(14.dp))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text(
                    text = report.title.ifBlank { "Ringkasan Hasil" },
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = colors.text,
                )
                Text(
                    text = report.summary,
                    fontSize = 12.5.sp,
                    lineHeight = 18.sp,
                    color = colors.textMuted,
                )
            }
        }
    }
}
