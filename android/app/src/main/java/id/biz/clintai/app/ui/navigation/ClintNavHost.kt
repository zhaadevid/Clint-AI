package id.biz.clintai.app.ui.navigation

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import id.biz.clintai.app.core.theme.ClintThemeTokens
import id.biz.clintai.app.data.content.BlogRepository
import id.biz.clintai.app.ui.components.McpConfirmationDialog
import id.biz.clintai.app.ui.screens.AgentIdeScreen
import id.biz.clintai.app.ui.screens.AuthScreen
import id.biz.clintai.app.ui.screens.BillingCheckoutScreen
import id.biz.clintai.app.ui.screens.BlogDetailScreen
import id.biz.clintai.app.ui.screens.BlogIndexScreen
import id.biz.clintai.app.ui.screens.LandingScreen
import id.biz.clintai.app.ui.screens.LiveCallScreen
import id.biz.clintai.app.ui.screens.PluginMarketplaceSheet
import id.biz.clintai.app.ui.screens.PrivacyPolicyScreen
import id.biz.clintai.app.ui.screens.SettingsSheet
import id.biz.clintai.app.ui.screens.TermsOfServiceScreen
import id.biz.clintai.app.ui.screens.UpgradePlanScreen
import id.biz.clintai.app.ui.screens.WorkspaceScreen
import id.biz.clintai.app.ui.viewmodel.MainViewModel
import kotlinx.coroutines.delay

object ClintRoutes {
    const val LANDING = "landing"
    const val AUTH = "auth"
    const val WORKSPACE = "workspace"
    const val UPGRADE = "upgrade"
    const val CHECKOUT = "checkout"
    const val BLOG = "blog"
    const val BLOG_DETAIL = "blog/{slug}"
    const val PRIVACY = "privacy"
    const val TERMS = "terms"
}

@Composable
fun ClintNavHost(
    viewModel: MainViewModel,
    authCallbackTrigger: Int = 0,
) {
    val navController = rememberNavController()
    val state by viewModel.state.collectAsState()
    val context = LocalContext.current
    val colors = ClintThemeTokens.colors

    var showSettings by remember { mutableStateOf(false) }
    var showPlugins by remember { mutableStateOf(false) }
    var showLiveCall by remember { mutableStateOf(false) }
    var showCompactIde by remember { mutableStateOf(false) }
    var pendingAudioAction by remember { mutableStateOf<String?>(null) } // "voice" or "call"

    // Refresh plugins when OAuth Chrome Custom Tab returns via deep link
    LaunchedEffect(authCallbackTrigger) {
        if (authCallbackTrigger > 0) {
            viewModel.refreshPlugins()
            viewModel.showToast("Koneksi OAuth diperbarui.")
        }
    }

    // Auto-dismiss toast pill
    LaunchedEffect(state.toastMessage) {
        if (state.toastMessage != null) {
            delay(2800L)
            viewModel.showToast(null)
        }
    }

    val filePicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument(),
    ) { uri ->
        if (uri != null) viewModel.addAttachmentFromUri(context, uri)
    }

    val micPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { granted ->
        if (granted) {
            when (pendingAudioAction) {
                "voice" -> viewModel.startVoiceRecording()
                "call" -> showLiveCall = true
            }
        } else {
            viewModel.showToast("Izin mikrofon ditolak.")
        }
        pendingAudioAction = null
    }

    fun requestMicThen(action: String) {
        val granted = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED
        if (granted) {
            if (action == "voice") viewModel.startVoiceRecording() else showLiveCall = true
        } else {
            pendingAudioAction = action
            micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
        }
    }

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val isWide = maxWidth >= 840.dp

        NavHost(
            navController = navController,
            startDestination = ClintRoutes.LANDING,
        ) {
            composable(ClintRoutes.LANDING) {
                LandingScreen(
                    promptDraft = state.promptDraft,
                    selectedModel = state.preferences.selectedModel,
                    isDarkTheme = state.preferences.theme == "dark",
                    isAuthenticated = state.user != null,
                    isPremium = state.isPremium,
                    onPromptChange = viewModel::setPromptDraft,
                    onSelectModel = viewModel::selectModel,
                    onToggleTheme = viewModel::toggleTheme,
                    onOpenAuth = { navController.navigate(ClintRoutes.AUTH) },
                    onOpenWorkspace = { navController.navigate(ClintRoutes.WORKSPACE) },
                    onSendPrompt = { txt ->
                        navController.navigate(ClintRoutes.WORKSPACE)
                        viewModel.sendPrompt(txt)
                    },
                    onOpenUpgrade = { navController.navigate(ClintRoutes.UPGRADE) },
                    onOpenBlog = { navController.navigate(ClintRoutes.BLOG) },
                    onOpenPrivacy = { navController.navigate(ClintRoutes.PRIVACY) },
                    onOpenTerms = { navController.navigate(ClintRoutes.TERMS) },
                )
            }

            composable(ClintRoutes.AUTH) {
                AuthScreen(
                    loading = state.authLoading,
                    error = state.authError,
                    message = state.authMessage,
                    firebaseConfigured = state.firebaseConfigured,
                    onBack = { navController.popBackStack() },
                    onSignIn = { email, pwd ->
                        viewModel.signInWithEmail(email, pwd) {
                            navController.navigate(ClintRoutes.WORKSPACE) {
                                popUpTo(ClintRoutes.AUTH) { inclusive = true }
                            }
                        }
                    },
                    onSignUp = { name, email, pwd ->
                        viewModel.signUpWithEmail(name, email, pwd) {
                            navController.navigate(ClintRoutes.WORKSPACE) {
                                popUpTo(ClintRoutes.AUTH) { inclusive = true }
                            }
                        }
                    },
                    onGoogleSignIn = { actCtx, clientId ->
                        viewModel.signInWithGoogle(actCtx, clientId) {
                            navController.navigate(ClintRoutes.WORKSPACE) {
                                popUpTo(ClintRoutes.AUTH) { inclusive = true }
                            }
                        }
                    },
                    onResetPassword = viewModel::resetPassword,
                    onOpenTerms = { navController.navigate(ClintRoutes.TERMS) },
                    onContinueAsGuest = {
                        navController.navigate(ClintRoutes.WORKSPACE) {
                            popUpTo(ClintRoutes.AUTH) { inclusive = true }
                        }
                    },
                )
            }

            composable(ClintRoutes.WORKSPACE) {
                WorkspaceScreen(
                    state = state,
                    onGoHome = {
                        navController.navigate(ClintRoutes.LANDING) {
                            launchSingleTop = true
                        }
                    },
                    onNewChat = viewModel::createNewChat,
                    onSelectConversation = viewModel::selectConversation,
                    onRenameConversation = viewModel::renameConversation,
                    onDeleteConversation = viewModel::deleteConversation,
                    onPromptChange = viewModel::setPromptDraft,
                    onSelectModel = viewModel::selectModel,
                    onAppTypeChange = viewModel::setAppType,
                    onToggleDeepResearch = viewModel::toggleDeepResearch,
                    onPickFile = { filePicker.launch(arrayOf("*/*")) },
                    onRemoveAttachment = viewModel::removeAttachment,
                    onStartVoice = { requestMicThen("voice") },
                    onStopVoice = viewModel::stopAndTranscribeVoice,
                    onCancelVoice = viewModel::cancelVoiceRecording,
                    onSend = viewModel::sendPrompt,
                    onStopStream = viewModel::stopStreaming,
                    onEditMessage = viewModel::editUserMessage,
                    onRegenerate = viewModel::regenerateMessage,
                    onFeedback = viewModel::setMessageFeedback,
                    onContinueMessage = viewModel::continueMessage,
                    onSubmitClarification = viewModel::submitClarification,
                    onOpenSettings = { showSettings = true },
                    onOpenPlugins = { showPlugins = true },
                    onOpenUpgrade = { navController.navigate(ClintRoutes.UPGRADE) },
                    onOpenLiveCall = { requestMicThen("call") },
                    onOpenIde = { taskId ->
                        viewModel.openIde(taskId)
                        if (!isWide) showCompactIde = true
                    },
                    onCloseIde = {
                        showCompactIde = false
                        viewModel.closeIde()
                    },
                    onRefreshIde = { viewModel.refreshIdeTree() },
                    onOpenIdeFile = viewModel::openIdeFile,
                    onEditIdeContent = viewModel::updateIdeFileContent,
                    onSaveIdeFile = viewModel::saveIdeFile,
                    onCreateIdeItem = viewModel::createIdeFile,
                    onDeleteIdeItem = viewModel::deleteIdeFile,
                    onRunTerminal = viewModel::runIdeTerminal,
                    onRunPreview = viewModel::runIdePreview,
                    onRunInlineAiEdit = viewModel::runInlineAiEdit,
                )
            }

            composable(ClintRoutes.UPGRADE) {
                UpgradePlanScreen(
                    isPremium = state.isPremium,
                    loading = state.billingLoading,
                    error = state.billingError,
                    onBack = { navController.popBackStack() },
                    onContinueQris = {
                        viewModel.createQrisOrder {
                            navController.navigate(ClintRoutes.CHECKOUT)
                        }
                    },
                )
            }

            composable(ClintRoutes.CHECKOUT) {
                BillingCheckoutScreen(
                    order = state.activeOrder,
                    isPremium = state.isPremium,
                    loading = state.billingLoading,
                    cooldownSec = state.billingCooldownSec,
                    error = state.billingError,
                    message = state.billingMessage,
                    onBack = { navController.popBackStack() },
                    onCheckStatus = viewModel::checkOrderStatus,
                    onDone = {
                        navController.navigate(ClintRoutes.WORKSPACE) {
                            popUpTo(ClintRoutes.UPGRADE) { inclusive = true }
                        }
                    },
                )
            }

            composable(ClintRoutes.BLOG) {
                BlogIndexScreen(
                    onBack = { navController.popBackStack() },
                    onOpenPost = { slug -> navController.navigate("blog/$slug") },
                )
            }

            composable(
                route = ClintRoutes.BLOG_DETAIL,
                arguments = listOf(navArgument("slug") { type = NavType.StringType }),
            ) { entry ->
                val slug = entry.arguments?.getString("slug").orEmpty()
                BlogDetailScreen(
                    post = BlogRepository.findBySlug(slug),
                    onBack = { navController.popBackStack() },
                )
            }

            composable(ClintRoutes.PRIVACY) {
                PrivacyPolicyScreen(onBack = { navController.popBackStack() })
            }

            composable(ClintRoutes.TERMS) {
                TermsOfServiceScreen(onBack = { navController.popBackStack() })
            }
        }

        // Full-screen modals
        AnimatedVisibility(visible = showSettings, enter = fadeIn(), exit = fadeOut()) {
            SettingsSheet(
                preferences = state.preferences,
                user = state.user,
                isPremium = state.isPremium,
                memory = state.memorySummary,
                skills = state.installedSkills,
                onClose = { showSettings = false },
                onUpdatePrefs = viewModel::updatePreferences,
                onRefreshMemory = viewModel::refreshMemory,
                onDeleteFact = viewModel::deleteMemoryFact,
                onClearMemory = viewModel::clearAllMemory,
                onRefreshSkills = viewModel::refreshSkills,
                onInstallSkill = viewModel::installSkill,
                onDeleteSkill = viewModel::deleteSkill,
                onOpenAuth = {
                    showSettings = false
                    navController.navigate(ClintRoutes.AUTH)
                },
                onSignOut = {
                    showSettings = false
                    viewModel.signOut()
                },
                onOpenUpgrade = {
                    showSettings = false
                    navController.navigate(ClintRoutes.UPGRADE)
                },
            )
        }

        AnimatedVisibility(visible = showPlugins, enter = fadeIn(), exit = fadeOut()) {
            PluginMarketplaceSheet(
                plugins = state.plugins,
                onClose = { showPlugins = false },
                onRefresh = viewModel::refreshPlugins,
                onGetOAuthUrl = viewModel::getPluginOAuthUrl,
                onDisconnect = viewModel::disconnectPlugin,
                onInsertMention = { mention ->
                    val cur = state.promptDraft
                    val next = if (cur.isBlank()) "$mention " else "$cur $mention "
                    viewModel.setPromptDraft(next)
                },
            )
        }

        AnimatedVisibility(visible = showLiveCall, enter = fadeIn(), exit = fadeOut()) {
            LiveCallScreen(
                status = state.callStatus,
                isListening = state.callIsListening,
                isSpeaking = state.callIsSpeaking,
                isProcessing = state.callIsProcessing,
                isMuted = state.callMuted,
                amplitude = state.callAmplitude,
                voices = state.callVoices,
                selectedVoiceId = state.preferences.callVoiceId,
                selectedMood = state.preferences.callMood,
                transcripts = state.callTranscripts,
                onSelectVoice = { id -> viewModel.updatePreferences { it.copy(callVoiceId = id) } },
                onSelectMood = { mood -> viewModel.updatePreferences { it.copy(callMood = mood) } },
                onToggleMic = viewModel::toggleLiveCallMic,
                onToggleMute = viewModel::toggleCallMute,
                onInterrupt = viewModel::interruptLiveCall,
                onEndCall = {
                    viewModel.endLiveCall()
                    showLiveCall = false
                },
            )
        }

        AnimatedVisibility(visible = showCompactIde && !isWide, enter = fadeIn(), exit = fadeOut()) {
            AgentIdeScreen(
                tree = state.ideTree,
                activePath = state.ideActivePath,
                docs = state.ideDocs,
                consoleLogs = state.ideConsoleLogs,
                previewResult = state.idePreviewResult,
                loading = state.ideLoading,
                aiEditLoading = state.ideAiEditLoading,
                onClose = {
                    showCompactIde = false
                    viewModel.closeIde()
                },
                onRefresh = { viewModel.refreshIdeTree() },
                onOpenFile = viewModel::openIdeFile,
                onEditContent = viewModel::updateIdeFileContent,
                onSaveFile = viewModel::saveIdeFile,
                onCreateItem = viewModel::createIdeFile,
                onDeleteItem = viewModel::deleteIdeFile,
                onRunTerminal = viewModel::runIdeTerminal,
                onRunPreview = viewModel::runIdePreview,
                onRunInlineAiEdit = viewModel::runInlineAiEdit,
            )
        }

        // MCP action confirmation dialog
        val mcpReq = state.pendingMcpConfirmation
        if (mcpReq != null) {
            McpConfirmationDialog(
                request = mcpReq,
                onConfirm = { viewModel.resolveMcpConfirmation(true) },
                onCancel = { viewModel.resolveMcpConfirmation(false) },
            )
        }

        // Floating feedback toast
        AnimatedVisibility(
            visible = state.toastMessage != null,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = 86.dp, start = 20.dp, end = 20.dp),
            enter = fadeIn(),
            exit = fadeOut(),
        ) {
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(12.dp))
                    .background(colors.text)
                    .padding(horizontal = 14.dp, vertical = 9.dp),
            ) {
                Text(
                    text = state.toastMessage.orEmpty(),
                    fontSize = 12.5.sp,
                    fontWeight = FontWeight.Medium,
                    color = colors.bg,
                )
            }
        }
    }
}
