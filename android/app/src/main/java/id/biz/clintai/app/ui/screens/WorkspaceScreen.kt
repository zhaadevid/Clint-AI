package id.biz.clintai.app.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.Menu
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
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
import id.biz.clintai.app.domain.model.PromptAppType
import id.biz.clintai.app.ui.components.AstroidIcon
import id.biz.clintai.app.ui.components.ComposerBar
import id.biz.clintai.app.ui.components.MessageList
import id.biz.clintai.app.ui.components.SidebarDrawerContent
import id.biz.clintai.app.ui.components.TaskBottomOverlay
import id.biz.clintai.app.ui.viewmodel.MainUiState
import kotlinx.coroutines.launch

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun WorkspaceScreen(
    state: MainUiState,
    onGoHome: () -> Unit,
    onNewChat: () -> Unit,
    onSelectConversation: (String) -> Unit,
    onRenameConversation: (String, String) -> Unit,
    onDeleteConversation: (String) -> Unit,
    onPromptChange: (String) -> Unit,
    onSelectModel: (String) -> Unit,
    onAppTypeChange: (PromptAppType) -> Unit,
    onToggleDeepResearch: () -> Unit,
    onPickFile: () -> Unit,
    onRemoveAttachment: (String) -> Unit,
    onStartVoice: () -> Unit,
    onStopVoice: () -> Unit,
    onCancelVoice: () -> Unit,
    onSend: (String?) -> Unit,
    onStopStream: () -> Unit,
    onEditMessage: (String, String) -> Unit,
    onRegenerate: (String) -> Unit,
    onFeedback: (String, String) -> Unit,
    onContinueMessage: (String) -> Unit,
    onSubmitClarification: (Map<String, String>) -> Unit,
    onOpenSettings: () -> Unit,
    onOpenPlugins: () -> Unit,
    onOpenUpgrade: () -> Unit,
    onOpenLiveCall: () -> Unit,
    onOpenIde: (String) -> Unit,
    onCloseIde: () -> Unit,
    onRefreshIde: () -> Unit,
    onOpenIdeFile: (String) -> Unit,
    onEditIdeContent: (String, String) -> Unit,
    onSaveIdeFile: (String) -> Unit,
    onCreateIdeItem: (String, Boolean) -> Unit,
    onDeleteIdeItem: (String) -> Unit,
    onRunTerminal: (String) -> Unit,
    onRunPreview: () -> Unit,
    onRunInlineAiEdit: (String) -> Unit,
) {
    val colors = ClintThemeTokens.colors
    val scope = rememberCoroutineScope()
    val drawerState = rememberDrawerState(DrawerValue.Closed)

    val activeConv = state.activeConversation
    val hasMessages = !activeConv?.messages.isNullOrEmpty()
    val waitingClarification = activeConv?.messages
        ?.lastOrNull { it.taskData?.clarification?.status == "waiting" }
        ?.taskData?.clarification

    val sidebarContent: @Composable () -> Unit = {
        SidebarDrawerContent(
            conversations = state.conversations,
            activeId = state.activeConversationId,
            streamingConvId = state.streamingConvId,
            user = state.user,
            isPremium = state.isPremium,
            onNewChat = {
                onNewChat()
                scope.launch { drawerState.close() }
            },
            onSelectConversation = {
                onSelectConversation(it)
                scope.launch { drawerState.close() }
            },
            onRenameConversation = onRenameConversation,
            onDeleteConversation = onDeleteConversation,
            onOpenSettings = {
                scope.launch { drawerState.close() }
                onOpenSettings()
            },
            onOpenUpgrade = {
                scope.launch { drawerState.close() }
                onOpenUpgrade()
            },
            onGoHome = {
                scope.launch { drawerState.close() }
                onGoHome()
            },
        )
    }

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bg)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        val isWide = maxWidth >= 840.dp
        val showSplitIde = isWide && state.ideOpenRequested && state.ideTaskId != null

        val mainPane: @Composable (Boolean) -> Unit = { showHamburger ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .imePadding(),
            ) {
                // Header: Hamburger + Upgrade pill + Live Call button (NO Agent IDE header button!)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 10.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (showHamburger) {
                        IconButton(onClick = { scope.launch { drawerState.open() } }) {
                            Icon(Icons.Rounded.Menu, "Menu", tint = colors.text)
                        }
                    } else {
                        Spacer(modifier = Modifier.width(8.dp))
                    }

                    // Center terracotta upgrade pill
                    if (!state.isPremium) {
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(colors.accent.copy(alpha = 0.16f))
                                .border(0.8.dp, colors.accent.copy(alpha = 0.4f), RoundedCornerShape(10.dp))
                                .clickable { onOpenUpgrade() }
                                .padding(horizontal = 12.dp, vertical = 6.dp),
                        ) {
                            Text(
                                text = "Tingkatkan",
                                fontSize = 12.5.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = colors.accentStrong,
                            )
                        }
                    } else {
                        Spacer(modifier = Modifier.width(4.dp))
                    }

                    IconButton(onClick = onOpenLiveCall) {
                        Icon(
                            imageVector = Icons.Rounded.GraphicEq,
                            contentDescription = "Panggilan Suara",
                            tint = colors.accent,
                        )
                    }
                }
                HorizontalDivider(color = colors.border.copy(alpha = 0.6f))

                if (!hasMessages) {
                    // Empty workspace greeting + Composer + starter chips
                    val starters = listOf(
                        "Buat landing page toko kopi",
                        "Bangun aplikasi Flutter kasir",
                        "Tulis program C++ sorting",
                        "Rancang API Kotlin Spring",
                    )
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        AstroidIcon(size = 42.dp, tint = colors.accent)
                        Spacer(modifier = Modifier.height(14.dp))
                        Text(
                            text = "Ada ide apa hari ini?",
                            fontFamily = ClintDisplayFont,
                            fontSize = 30.sp,
                            color = colors.text,
                            textAlign = TextAlign.Center,
                        )
                        Spacer(modifier = Modifier.height(22.dp))
                        ComposerBar(
                            value = state.promptDraft,
                            onValueChange = onPromptChange,
                            placeholder = "Tulis pesan atau deskripsi proyek...",
                            selectedModel = state.preferences.selectedModel,
                            isPremium = state.isPremium,
                            onSelectModel = onSelectModel,
                            onLockedModelClick = onOpenUpgrade,
                            appType = state.appType,
                            appTypeLocked = false,
                            onAppTypeChange = onAppTypeChange,
                            deepResearch = state.deepResearch,
                            onToggleDeepResearch = onToggleDeepResearch,
                            attachments = state.pendingAttachments,
                            onPickFile = onPickFile,
                            onRemoveAttachment = onRemoveAttachment,
                            onOpenPlugins = onOpenPlugins,
                            plugins = state.plugins,
                            contextUsage = state.contextUsage,
                            maxContextTokens = state.maxContextTokens,
                            liveDraftTokens = state.liveDraftTokens,
                            liveInputTokens = state.liveStreamUsage?.inputTokens ?: 0,
                            liveOutputTokens = state.liveStreamUsage?.outputTokens ?: 0,
                            liveReasoningTokens = state.liveStreamUsage?.reasoningTokens ?: 0,
                            remainingResetMs = state.remainingResetMs,
                            isStreaming = state.streamingConvId != null,
                            isRecording = state.isRecordingVoice,
                            recordingSeconds = state.recordingSeconds,
                            recordingLevels = state.recordingLevels,
                            onStartVoice = onStartVoice,
                            onStopVoice = onStopVoice,
                            onCancelVoice = onCancelVoice,
                            onSend = { onSend(null) },
                            onStopStream = onStopStream,
                            modifier = Modifier.widthIn(max = 680.dp),
                        )
                        Spacer(modifier = Modifier.height(14.dp))
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.widthIn(max = 680.dp),
                        ) {
                            starters.forEach { s ->
                                Text(
                                    text = s,
                                    fontSize = 12.5.sp,
                                    color = colors.text,
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(colors.surface)
                                        .border(0.8.dp, colors.border, RoundedCornerShape(10.dp))
                                        .clickable { onSend(s) }
                                        .padding(horizontal = 11.dp, vertical = 7.dp),
                                )
                            }
                        }
                    }
                } else {
                    // Active conversation
                    MessageList(
                        messages = activeConv?.messages.orEmpty(),
                        readingFont = state.preferences.readingFont,
                        onEditMessage = onEditMessage,
                        onRegenerate = onRegenerate,
                        onFeedback = onFeedback,
                        onContinueMessage = onContinueMessage,
                        onOpenWorkspaceIde = onOpenIde,
                        modifier = Modifier.weight(1f),
                    )

                    AnimatedVisibility(visible = waitingClarification != null) {
                        if (waitingClarification != null) {
                            TaskBottomOverlay(
                                request = waitingClarification,
                                onSubmit = onSubmitClarification,
                                onSkip = { onSubmitClarification(emptyMap()) },
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                            )
                        }
                    }

                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        ComposerBar(
                            value = state.promptDraft,
                            onValueChange = onPromptChange,
                            placeholder = "Balas Clint AI...",
                            selectedModel = state.preferences.selectedModel,
                            isPremium = state.isPremium,
                            onSelectModel = onSelectModel,
                            onLockedModelClick = onOpenUpgrade,
                            appType = activeConv?.appType ?: state.appType,
                            appTypeLocked = true,
                            onAppTypeChange = onAppTypeChange,
                            deepResearch = state.deepResearch,
                            onToggleDeepResearch = onToggleDeepResearch,
                            attachments = state.pendingAttachments,
                            onPickFile = onPickFile,
                            onRemoveAttachment = onRemoveAttachment,
                            onOpenPlugins = onOpenPlugins,
                            plugins = state.plugins,
                            contextUsage = state.contextUsage,
                            maxContextTokens = state.maxContextTokens,
                            liveDraftTokens = state.liveDraftTokens,
                            liveInputTokens = state.liveStreamUsage?.inputTokens ?: 0,
                            liveOutputTokens = state.liveStreamUsage?.outputTokens ?: 0,
                            liveReasoningTokens = state.liveStreamUsage?.reasoningTokens ?: 0,
                            remainingResetMs = state.remainingResetMs,
                            isStreaming = state.streamingConvId != null,
                            isRecording = state.isRecordingVoice,
                            recordingSeconds = state.recordingSeconds,
                            recordingLevels = state.recordingLevels,
                            onStartVoice = onStartVoice,
                            onStopVoice = onStopVoice,
                            onCancelVoice = onCancelVoice,
                            onSend = { onSend(null) },
                            onStopStream = onStopStream,
                            modifier = Modifier.widthIn(max = 720.dp),
                        )
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = "Clint AI dapat membuat kekeliruan. Periksa kembali informasi penting.",
                            fontSize = 10.5.sp,
                            color = colors.textMuted,
                            textAlign = TextAlign.Center,
                        )
                    }
                }
            }
        }

        if (isWide) {
            Row(modifier = Modifier.fillMaxSize()) {
                sidebarContent()
                VerticalDivider(color = colors.border)
                Box(modifier = Modifier.weight(1f).fillMaxHeight()) {
                    mainPane(false)
                }
                if (showSplitIde) {
                    VerticalDivider(color = colors.border)
                    AgentIdeScreen(
                        tree = state.ideTree,
                        activePath = state.ideActivePath,
                        docs = state.ideDocs,
                        consoleLogs = state.ideConsoleLogs,
                        previewResult = state.idePreviewResult,
                        loading = state.ideLoading,
                        aiEditLoading = state.ideAiEditLoading,
                        onClose = onCloseIde,
                        onRefresh = onRefreshIde,
                        onOpenFile = onOpenIdeFile,
                        onEditContent = onEditIdeContent,
                        onSaveFile = onSaveIdeFile,
                        onCreateItem = onCreateIdeItem,
                        onDeleteItem = onDeleteIdeItem,
                        onRunTerminal = onRunTerminal,
                        onRunPreview = onRunPreview,
                        onRunInlineAiEdit = onRunInlineAiEdit,
                        modifier = Modifier.weight(1f).fillMaxHeight(),
                    )
                }
            }
        } else {
            ModalNavigationDrawer(
                drawerState = drawerState,
                drawerContent = {
                    ModalDrawerSheet(
                        drawerContainerColor = colors.sidebar,
                        drawerContentColor = colors.text,
                    ) {
                        sidebarContent()
                    }
                },
            ) {
                mainPane(true)
            }
        }
    }
}
