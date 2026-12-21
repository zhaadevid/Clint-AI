package id.biz.clintai.app.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.AttachFile
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Extension
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.PhoneAndroid
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.TravelExplore
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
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
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.biz.clintai.app.core.theme.ClintSansFont
import id.biz.clintai.app.core.theme.ClintThemeTokens
import id.biz.clintai.app.core.util.ContextLimitUtils
import id.biz.clintai.app.domain.model.AttachmentItem
import id.biz.clintai.app.domain.model.ContextUsageState
import id.biz.clintai.app.domain.model.McpPluginStatus
import id.biz.clintai.app.domain.model.PromptAppType

@Composable
fun ComposerBar(
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
    selectedModel: String,
    isPremium: Boolean,
    onSelectModel: (String) -> Unit,
    onLockedModelClick: () -> Unit,
    appType: PromptAppType,
    appTypeLocked: Boolean,
    onAppTypeChange: (PromptAppType) -> Unit,
    deepResearch: Boolean,
    onToggleDeepResearch: () -> Unit,
    attachments: List<AttachmentItem>,
    onPickFile: () -> Unit,
    onRemoveAttachment: (String) -> Unit,
    onOpenPlugins: () -> Unit,
    plugins: List<McpPluginStatus>,
    contextUsage: ContextUsageState,
    maxContextTokens: Int,
    liveDraftTokens: Int,
    liveInputTokens: Int,
    liveOutputTokens: Int,
    liveReasoningTokens: Int,
    remainingResetMs: Long,
    isStreaming: Boolean,
    isRecording: Boolean,
    recordingSeconds: Int,
    recordingLevels: List<Float>,
    onStartVoice: () -> Unit,
    onStopVoice: () -> Unit,
    onCancelVoice: () -> Unit,
    onSend: () -> Unit,
    onStopStream: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = ClintThemeTokens.colors
    var plusMenuOpen by remember { mutableStateOf(false) }

    val isLimited = ContextLimitUtils.isLimitReached(contextUsage, maxTokens = maxContextTokens)
    val canSend = (value.isNotBlank() || attachments.isNotEmpty()) && !isLimited && !isStreaming

    // Detect active @mention query
    val mentionQuery = remember(value) {
        val m = Regex("(?:^|\\s)@([a-zA-Z0-9_-]*)$").find(value)
        m?.groupValues?.getOrNull(1)?.lowercase()
    }
    val mentionMatches = remember(mentionQuery, plugins) {
        if (mentionQuery == null) emptyList()
        else plugins.filter {
            mentionQuery.isEmpty() ||
                it.name.lowercase().contains(mentionQuery) ||
                it.mention.lowercase().contains(mentionQuery) ||
                it.searchAliases.any { a -> a.lowercase().contains(mentionQuery) }
        }.take(5)
    }

    val mentionHighlight = remember(colors.mentionBlue) {
        VisualTransformation { text ->
            val builder = AnnotatedString.Builder(text.text)
            Regex("@[a-zA-Z0-9_-]+").findAll(text.text).forEach { m ->
                builder.addStyle(
                    SpanStyle(color = colors.mentionBlue, fontWeight = FontWeight.Medium),
                    m.range.first,
                    m.range.last + 1,
                )
            }
            TransformedText(builder.toAnnotatedString(), OffsetMapping.Identity)
        }
    }

    Column(modifier = modifier.fillMaxWidth()) {
        // @plugin autocomplete popup
        AnimatedVisibility(visible = mentionMatches.isNotEmpty()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 6.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(colors.surface)
                    .border(1.dp, colors.border, RoundedCornerShape(14.dp))
                    .padding(6.dp),
            ) {
                mentionMatches.forEach { plugin ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .clickable {
                                val next = value.replace(
                                    Regex("@[a-zA-Z0-9_-]*$"),
                                    "${plugin.mention} ",
                                )
                                onValueChange(next)
                            }
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Extension,
                            contentDescription = null,
                            tint = colors.mentionBlue,
                            modifier = Modifier.size(16.dp),
                        )
                        Text(
                            text = plugin.mention,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = colors.mentionBlue,
                        )
                        Text(
                            text = plugin.name,
                            fontSize = 12.5.sp,
                            color = colors.textMuted,
                            maxLines = 1,
                        )
                    }
                }
            }
        }

        // Main rounded composer card
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(22.dp))
                .background(colors.surface)
                .border(1.dp, colors.border, RoundedCornerShape(22.dp))
                .padding(horizontal = 12.dp, vertical = 10.dp),
        ) {
            // Attachment strip
            if (attachments.isNotEmpty()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState())
                        .padding(bottom = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    attachments.forEach { att ->
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(colors.bubble)
                                .border(0.8.dp, colors.border, RoundedCornerShape(8.dp))
                                .padding(horizontal = 8.dp, vertical = 5.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.AttachFile,
                                contentDescription = null,
                                tint = colors.textMuted,
                                modifier = Modifier.size(13.dp),
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                text = att.name.take(22),
                                fontSize = 12.sp,
                                color = colors.text,
                                maxLines = 1,
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            Icon(
                                imageVector = Icons.Rounded.Close,
                                contentDescription = "Hapus lampiran",
                                tint = colors.textMuted,
                                modifier = Modifier
                                    .size(14.dp)
                                    .clickable { onRemoveAttachment(att.id) },
                            )
                        }
                    }
                }
            }

            // Provider switcher row
            HorizontalModelSwitcher(
                selectedModel = selectedModel,
                isPremium = isPremium,
                onSelect = onSelectModel,
                onLockedClick = onLockedModelClick,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 8.dp),
            )

            // Active voice recorder bar OR text input
            if (isRecording) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(colors.bubble)
                        .padding(horizontal = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(8.dp)
                            .background(colors.danger, CircleShape),
                    )
                    Text(
                        text = String.format("%d:%02d", recordingSeconds / 60, recordingSeconds % 60),
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.Medium,
                        color = colors.text,
                    )
                    Row(
                        modifier = Modifier.weight(1f),
                        horizontalArrangement = Arrangement.spacedBy(2.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        recordingLevels.takeLast(24).forEach { lvl ->
                            Box(
                                modifier = Modifier
                                    .width(3.dp)
                                    .height((6 + lvl * 22).dp)
                                    .clip(RoundedCornerShape(2.dp))
                                    .background(colors.accent),
                            )
                        }
                    }
                    Icon(
                        imageVector = Icons.Rounded.Close,
                        contentDescription = "Batal rekam",
                        tint = colors.textMuted,
                        modifier = Modifier
                            .size(22.dp)
                            .clickable { onCancelVoice() },
                    )
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier
                            .size(30.dp)
                            .clip(CircleShape)
                            .background(colors.accent)
                            .clickable { onStopVoice() },
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Check,
                            contentDescription = "Kirim suara",
                            tint = Color.White,
                            modifier = Modifier.size(16.dp),
                        )
                    }
                }
            } else {
                BasicTextField(
                    value = value,
                    onValueChange = onValueChange,
                    textStyle = TextStyle(
                        fontFamily = ClintSansFont,
                        fontSize = 15.sp,
                        lineHeight = 22.sp,
                        color = colors.text,
                    ),
                    cursorBrush = SolidColor(colors.accent),
                    visualTransformation = mentionHighlight,
                    maxLines = 6,
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 44.dp, max = 148.dp)
                        .padding(horizontal = 4.dp, vertical = 4.dp),
                    decorationBox = { inner ->
                        if (value.isEmpty()) {
                            Text(
                                text = if (isLimited) "Batas konteks tercapai..." else placeholder,
                                fontSize = 15.sp,
                                color = colors.textMuted,
                            )
                        }
                        inner()
                    },
                )
            }

            if (deepResearch) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier
                        .padding(top = 4.dp, bottom = 2.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(colors.accent.copy(alpha = 0.14f))
                        .clickable { onToggleDeepResearch() }
                        .padding(horizontal = 8.dp, vertical = 3.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.TravelExplore,
                        contentDescription = null,
                        tint = colors.accentStrong,
                        modifier = Modifier.size(13.dp),
                    )
                    Spacer(modifier = Modifier.width(4.dp))
                    Text(
                        text = "Deep Research aktif",
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Medium,
                        color = colors.accentStrong,
                    )
                    Spacer(modifier = Modifier.width(4.dp))
                    Icon(
                        imageVector = Icons.Rounded.Close,
                        contentDescription = "Nonaktifkan",
                        tint = colors.accentStrong,
                        modifier = Modifier.size(12.dp),
                    )
                }
            }

            Spacer(modifier = Modifier.height(6.dp))

            // Bottom toolbar: +, Web/Mobile toggle, Context ring, Mic, Send/Stop
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Box {
                        Box(
                            contentAlignment = Alignment.Center,
                            modifier = Modifier
                                .size(32.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(colors.bubble.copy(alpha = 0.7f))
                                .clickable { plusMenuOpen = true },
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Add,
                                contentDescription = "Tambah",
                                tint = colors.text,
                                modifier = Modifier.size(18.dp),
                            )
                        }
                        DropdownMenu(
                            expanded = plusMenuOpen,
                            onDismissRequest = { plusMenuOpen = false },
                            modifier = Modifier.background(colors.surface),
                        ) {
                            DropdownMenuItem(
                                text = { Text("Lampirkan File", color = colors.text) },
                                leadingIcon = {
                                    Icon(Icons.Rounded.AttachFile, null, tint = colors.textMuted)
                                },
                                onClick = {
                                    plusMenuOpen = false
                                    onPickFile()
                                },
                            )
                            DropdownMenuItem(
                                text = {
                                    Text(
                                        if (deepResearch) "Matikan Deep Research" else "Deep Research",
                                        color = colors.text,
                                    )
                                },
                                leadingIcon = {
                                    Icon(Icons.Rounded.TravelExplore, null, tint = colors.accent)
                                },
                                onClick = {
                                    plusMenuOpen = false
                                    onToggleDeepResearch()
                                },
                            )
                            DropdownMenuItem(
                                text = { Text("Plugin (@mention)", color = colors.text) },
                                leadingIcon = {
                                    Icon(Icons.Rounded.Extension, null, tint = colors.mentionBlue)
                                },
                                onClick = {
                                    plusMenuOpen = false
                                    onOpenPlugins()
                                },
                            )
                        }
                    }

                    // Animated Web App / Mobile App toggle
                    AppTypeToggle(
                        selected = appType,
                        locked = appTypeLocked,
                        onSelect = onAppTypeChange,
                    )
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    ContextLimitMenu(
                        usage = contextUsage,
                        maxTokens = maxContextTokens,
                        liveDraftTokens = liveDraftTokens,
                        liveInputTokens = liveInputTokens,
                        liveOutputTokens = liveOutputTokens,
                        liveReasoningTokens = liveReasoningTokens,
                        remainingResetMs = remainingResetMs,
                    )

                    if (!isRecording && !isStreaming) {
                        Box(
                            contentAlignment = Alignment.Center,
                            modifier = Modifier
                                .size(32.dp)
                                .clip(CircleShape)
                                .clickable { onStartVoice() },
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Mic,
                                contentDescription = "Rekam suara",
                                tint = colors.textMuted,
                                modifier = Modifier.size(19.dp),
                            )
                        }
                    }

                    val sendBg by animateColorAsState(
                        targetValue = when {
                            isStreaming -> colors.text
                            canSend -> colors.accent
                            else -> colors.bubble
                        },
                        label = "sendBg",
                    )
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier
                            .size(34.dp)
                            .clip(CircleShape)
                            .background(sendBg)
                            .clickable(enabled = isStreaming || canSend) {
                                if (isStreaming) onStopStream() else onSend()
                            },
                    ) {
                        Icon(
                            imageVector = if (isStreaming) Icons.Rounded.Stop else Icons.Rounded.ArrowUpward,
                            contentDescription = if (isStreaming) "Hentikan" else "Kirim",
                            tint = if (isStreaming) colors.bg else if (canSend) Color.White else colors.textMuted,
                            modifier = Modifier.size(18.dp),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun AppTypeToggle(
    selected: PromptAppType,
    locked: Boolean,
    onSelect: (PromptAppType) -> Unit,
) {
    val colors = ClintThemeTokens.colors
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(10.dp))
            .background(colors.bubble)
            .border(0.8.dp, colors.border, RoundedCornerShape(10.dp))
            .padding(2.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        PromptAppType.entries.forEach { option ->
            val active = selected == option
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .background(if (active) colors.surface else Color.Transparent)
                    .clickable(enabled = !locked) { onSelect(option) }
                    .padding(horizontal = 7.dp, vertical = 4.dp),
            ) {
                Icon(
                    imageVector = if (option == PromptAppType.WEB_APP) Icons.Rounded.Language else Icons.Rounded.PhoneAndroid,
                    contentDescription = option.label,
                    tint = if (active) colors.accentStrong else colors.textMuted,
                    modifier = Modifier.size(13.dp),
                )
                Spacer(modifier = Modifier.width(3.dp))
                Text(
                    text = if (option == PromptAppType.WEB_APP) "Web" else "Mobile",
                    fontSize = 11.sp,
                    fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                    color = if (active) colors.text else colors.textMuted,
                )
            }
        }
    }
}
