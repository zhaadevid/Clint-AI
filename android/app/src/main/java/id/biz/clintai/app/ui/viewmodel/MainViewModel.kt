package id.biz.clintai.app.ui.viewmodel

import android.content.Context
import android.net.Uri
import android.util.Base64
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import id.biz.clintai.app.core.util.ContextLimitUtils
import id.biz.clintai.app.core.util.IntentClassifier
import id.biz.clintai.app.core.util.ProviderCatalog
import id.biz.clintai.app.data.local.PendingJobRecord
import id.biz.clintai.app.data.media.VoiceRecorderManager
import id.biz.clintai.app.data.remote.SseEvent
import id.biz.clintai.app.data.remote.arr
import id.biz.clintai.app.data.remote.bool
import id.biz.clintai.app.data.remote.int
import id.biz.clintai.app.data.remote.long
import id.biz.clintai.app.data.remote.obj
import id.biz.clintai.app.data.remote.str
import id.biz.clintai.app.data.repository.ClintRepository
import id.biz.clintai.app.domain.model.AttachmentItem
import id.biz.clintai.app.domain.model.AuthUserSummary
import id.biz.clintai.app.domain.model.BillingOrder
import id.biz.clintai.app.domain.model.CallTranscriptEntry
import id.biz.clintai.app.domain.model.CallVoiceOption
import id.biz.clintai.app.domain.model.ChatMessage
import id.biz.clintai.app.domain.model.ClarificationQuestion
import id.biz.clintai.app.domain.model.ClarificationRequest
import id.biz.clintai.app.domain.model.ConsoleEntry
import id.biz.clintai.app.domain.model.ContextUsageState
import id.biz.clintai.app.domain.model.Conversation
import id.biz.clintai.app.domain.model.FinalTaskReport
import id.biz.clintai.app.domain.model.IdeFileDoc
import id.biz.clintai.app.domain.model.IdeTreeItem
import id.biz.clintai.app.domain.model.InstalledSkill
import id.biz.clintai.app.domain.model.LimitNotice
import id.biz.clintai.app.domain.model.LiveStreamUsage
import id.biz.clintai.app.domain.model.McpConfirmationRequest
import id.biz.clintai.app.domain.model.McpPluginStatus
import id.biz.clintai.app.domain.model.MemorySummaryResponse
import id.biz.clintai.app.domain.model.ModelOption
import id.biz.clintai.app.domain.model.PreviewResultData
import id.biz.clintai.app.domain.model.PromptAppType
import id.biz.clintai.app.domain.model.ReadingFont
import id.biz.clintai.app.domain.model.SearchActivity
import id.biz.clintai.app.domain.model.SearchSource
import id.biz.clintai.app.domain.model.SubscriptionStatus
import id.biz.clintai.app.domain.model.TaskExecutionData
import id.biz.clintai.app.domain.model.TaskPlan
import id.biz.clintai.app.domain.model.TaskPlanStep
import id.biz.clintai.app.domain.model.ThinkingLevel
import id.biz.clintai.app.domain.model.UserPreferences
import id.biz.clintai.app.domain.model.VerificationCheck
import id.biz.clintai.app.domain.model.VerificationResult
import id.biz.clintai.app.domain.model.WorkspaceFileInfo
import id.biz.clintai.app.domain.model.WorkspaceMode
import id.biz.clintai.app.domain.model.WritingStyle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.Call
import java.util.UUID

data class MainUiState(
    val user: AuthUserSummary? = null,
    val authLoading: Boolean = false,
    val authError: String? = null,
    val authMessage: String? = null,
    val firebaseConfigured: Boolean = false,

    val preferences: UserPreferences = UserPreferences(),
    val subscription: SubscriptionStatus = SubscriptionStatus(),
    val models: List<ModelOption> = ProviderCatalog.defaultModels,

    val conversations: List<Conversation> = emptyList(),
    val activeConversationId: String? = null,
    val promptDraft: String = "",
    val appType: PromptAppType = PromptAppType.WEB_APP,
    val deepResearch: Boolean = false,
    val pendingAttachments: List<AttachmentItem> = emptyList(),

    val streamingConvId: String? = null,
    val contextUsage: ContextUsageState = ContextUsageState(),
    val liveStreamUsage: LiveStreamUsage? = null,
    val remainingResetMs: Long = 0L,

    val isRecordingVoice: Boolean = false,
    val recordingSeconds: Int = 0,
    val recordingLevels: List<Float> = List(20) { 0.1f },

    // Billing
    val activeOrder: BillingOrder? = null,
    val billingLoading: Boolean = false,
    val billingError: String? = null,
    val billingMessage: String? = null,
    val billingCooldownSec: Int = 0,

    // Memory & Skills & Plugins
    val memorySummary: MemorySummaryResponse = MemorySummaryResponse(),
    val installedSkills: List<InstalledSkill> = emptyList(),
    val plugins: List<McpPluginStatus> = emptyList(),
    val pendingMcpConfirmation: McpConfirmationRequest? = null,

    // Agent IDE
    val ideTaskId: String? = null,
    val ideOpenRequested: Boolean = false,
    val ideTree: List<IdeTreeItem> = emptyList(),
    val ideActivePath: String? = null,
    val ideDocs: Map<String, IdeFileDoc> = emptyMap(),
    val ideConsoleLogs: List<ConsoleEntry> = emptyList(),
    val idePreviewResult: PreviewResultData? = null,
    val ideLoading: Boolean = false,
    val ideAiEditLoading: Boolean = false,

    // Live Call
    val callVoices: List<CallVoiceOption> = emptyList(),
    val callStatus: String = "Siap berbicara",
    val callIsListening: Boolean = false,
    val callIsSpeaking: Boolean = false,
    val callIsProcessing: Boolean = false,
    val callMuted: Boolean = false,
    val callAmplitude: Float = 0.08f,
    val callTranscripts: List<CallTranscriptEntry> = emptyList(),

    // UI overlays & snackbar
    val toastMessage: String? = null,
) {
    val activeConversation: Conversation?
        get() = conversations.firstOrNull { it.id == activeConversationId }

    val isPremium: Boolean
        get() = subscription.isPremium

    val maxContextTokens: Int
        get() = if (subscription.isPremium) {
            ContextLimitUtils.PREMIUM_MAX_CONTEXT_TOKENS
        } else {
            ContextLimitUtils.MAX_CONTEXT_TOKENS
        }

    val liveDraftTokens: Int
        get() = ContextLimitUtils.estimateTokens(promptDraft)
}

class MainViewModel(
    private val repository: ClintRepository,
    private val voiceRecorder: VoiceRecorderManager,
) : ViewModel() {

    private val _state = MutableStateFlow(
        MainUiState(firebaseConfigured = repository.auth.isConfigured)
    )
    val state: StateFlow<MainUiState> = _state.asStateFlow()

    private var activeSseCall: Call? = null
    private var voicePollJob: Job? = null
    private var cooldownJob: Job? = null
    private var streamAccumulatedInput = 0
    private var streamAccumulatedOutput = 0
    private var streamAccumulatedReasoning = 0
    private var callTurnJob: Job? = null

    init {
        viewModelScope.launch {
            loadAccountData(repository.auth.currentUser)
            repository.auth.observeAuthState().collect { user ->
                val prevUid = _state.value.user?.uid
                if (user?.uid != prevUid) {
                    loadAccountData(user)
                }
            }
        }
        startContextResetTicker()
    }

    private fun startContextResetTicker() {
        viewModelScope.launch {
            while (isActive) {
                val now = System.currentTimeMillis()
                val cur = _state.value
                val resetUsage = ContextLimitUtils.resetIfExpired(cur.contextUsage, now)
                val limited = ContextLimitUtils.isLimitReached(resetUsage, now, cur.maxContextTokens)
                val remaining = if (limited) ContextLimitUtils.getRemainingResetMs(resetUsage, now) else 0L
                if (resetUsage != cur.contextUsage || remaining != cur.remainingResetMs) {
                    _state.update { it.copy(contextUsage = resetUsage, remainingResetMs = remaining) }
                    if (resetUsage != cur.contextUsage) {
                        repository.local.saveContextUsage(cur.user?.uid, resetUsage)
                    }
                }
                delay(1000L)
            }
        }
    }

    private suspend fun loadAccountData(user: AuthUserSummary?) {
        val uid = user?.uid
        val prefs = repository.local.loadPreferences(uid)
        val convs = repository.local.loadConversations(uid)
        val activeId = repository.local.loadActiveId(uid)?.takeIf { id -> convs.any { it.id == id } }
            ?: convs.firstOrNull()?.id
        val usage = repository.local.loadContextUsage(uid)

        _state.update {
            it.copy(
                user = user,
                preferences = prefs,
                conversations = convs,
                activeConversationId = activeId,
                contextUsage = usage,
                firebaseConfigured = repository.auth.isConfigured,
            )
        }

        // Sync remote data in background
        launchRemoteRefresh(user)
        reattachPendingJobIfAny(uid)
    }

    private fun launchRemoteRefresh(user: AuthUserSummary?) {
        viewModelScope.launch {
            if (user != null) {
                val synced = repository.api.syncAuthUser(user)
                if (synced.ok && synced.data != null) {
                    _state.update { it.copy(subscription = synced.data) }
                }
            }
            val models = repository.api.fetchModels()
            val sub = repository.api.fetchSubscription() ?: _state.value.subscription
            val plugins = repository.api.fetchMcpPlugins()
            val voices = repository.api.fetchCallVoices()
            _state.update { s ->
                val safeSelected = if (ProviderCatalog.isPlanModelId(s.preferences.selectedModel) && !sub.isPremium) {
                    "qwen"
                } else {
                    s.preferences.selectedModel
                }
                s.copy(
                    models = models,
                    subscription = sub,
                    plugins = plugins,
                    callVoices = voices,
                    preferences = s.preferences.copy(selectedModel = safeSelected),
                )
            }
        }
    }

    private fun reattachPendingJobIfAny(uid: String?) {
        viewModelScope.launch {
            val pending = repository.local.loadPendingJob(uid) ?: return@launch
            if (System.currentTimeMillis() - pending.startedAt > 15 * 60 * 1000L) {
                repository.local.savePendingJob(uid, null)
                return@launch
            }
            _state.update { it.copy(streamingConvId = pending.conversationId) }
            repository.api.attachJobStream(
                jobId = pending.jobId,
                onCallCreated = { activeSseCall = it },
                onEvent = { ev -> handleSseEvent(pending.conversationId, pending.assistantMessageId, ev) },
                onError = { finalizeStream(pending.conversationId, pending.assistantMessageId, it) },
                onComplete = { finalizeStream(pending.conversationId, pending.assistantMessageId, null) },
            )
        }
    }

    // ------------------------------------------------------------------
    // Auth Actions
    // ------------------------------------------------------------------
    fun clearAuthFeedback() {
        _state.update { it.copy(authError = null, authMessage = null) }
    }

    fun signInWithEmail(email: String, password: String, onSuccess: () -> Unit) {
        viewModelScope.launch {
            _state.update { it.copy(authLoading = true, authError = null, authMessage = null) }
            val res = repository.auth.signInWithEmail(email, password)
            res.onSuccess { user ->
                _state.update { it.copy(authLoading = false, user = user) }
                onSuccess()
            }.onFailure { err ->
                _state.update { it.copy(authLoading = false, authError = err.message) }
            }
        }
    }

    fun signUpWithEmail(name: String, email: String, password: String, onSuccess: () -> Unit) {
        viewModelScope.launch {
            _state.update { it.copy(authLoading = true, authError = null, authMessage = null) }
            val res = repository.auth.signUpWithEmail(name, email, password)
            res.onSuccess { user ->
                _state.update { it.copy(authLoading = false, user = user) }
                onSuccess()
            }.onFailure { err ->
                _state.update { it.copy(authLoading = false, authError = err.message) }
            }
        }
    }

    fun signInWithGoogle(activityContext: Context, webClientId: String, onSuccess: () -> Unit) {
        viewModelScope.launch {
            _state.update { it.copy(authLoading = true, authError = null, authMessage = null) }
            val res = repository.auth.signInWithGoogle(activityContext, webClientId)
            res.onSuccess { user ->
                _state.update { it.copy(authLoading = false, user = user) }
                onSuccess()
            }.onFailure { err ->
                _state.update { it.copy(authLoading = false, authError = err.message) }
            }
        }
    }

    fun resetPassword(email: String) {
        if (email.isBlank()) {
            _state.update { it.copy(authError = "Masukkan email terlebih dahulu.") }
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(authLoading = true, authError = null, authMessage = null) }
            repository.auth.sendPasswordReset(email)
                .onSuccess {
                    _state.update {
                        it.copy(authLoading = false, authMessage = "Tautan reset password telah dikirim ke email Anda.")
                    }
                }
                .onFailure { err ->
                    _state.update { it.copy(authLoading = false, authError = err.message) }
                }
        }
    }

    fun signOut(onDone: () -> Unit = {}) {
        stopStreaming()
        repository.auth.signOut()
        _state.update { it.copy(user = null, subscription = SubscriptionStatus()) }
        onDone()
    }

    // ------------------------------------------------------------------
    // Preferences
    // ------------------------------------------------------------------
    fun updatePreferences(transform: (UserPreferences) -> UserPreferences) {
        val next = transform(_state.value.preferences)
        _state.update { it.copy(preferences = next) }
        viewModelScope.launch {
            repository.local.savePreferences(_state.value.user?.uid, next)
        }
    }

    fun toggleTheme() {
        updatePreferences { it.copy(theme = if (it.theme == "dark") "light" else "dark") }
    }

    fun selectModel(modelId: String) {
        val normalized = ProviderCatalog.normalizeModelId(modelId)
        if (ProviderCatalog.isPlanModelId(normalized) && !_state.value.isPremium) {
            showToast("Model ini tersedia di Clint AI Plan.")
            return
        }
        updatePreferences { it.copy(selectedModel = normalized) }
    }

    fun setPromptDraft(text: String) {
        _state.update { it.copy(promptDraft = text) }
    }

    fun setAppType(type: PromptAppType) {
        _state.update { it.copy(appType = type) }
    }

    fun toggleDeepResearch() {
        _state.update { it.copy(deepResearch = !it.deepResearch) }
    }

    fun showToast(msg: String?) {
        _state.update { it.copy(toastMessage = msg) }
    }

    // ------------------------------------------------------------------
    // Attachments
    // ------------------------------------------------------------------
    fun addAttachmentFromUri(context: Context, uri: Uri) {
        viewModelScope.launch(Dispatchers.IO) {
            runCatching {
                val cr = context.contentResolver
                val mime = cr.getType(uri) ?: "application/octet-stream"
                var name = "lampiran"
                cr.query(uri, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                    if (c.moveToFirst()) name = c.getString(0) ?: name
                }
                val bytes = cr.openInputStream(uri)?.use { it.readBytes() } ?: return@launch
                if (bytes.size > 6 * 1024 * 1024) {
                    showToast("Ukuran file maksimal 6 MB.")
                    return@launch
                }
                val isText = mime.startsWith("text/") || name.endsWith(".md") || name.endsWith(".json") ||
                    name.endsWith(".kt") || name.endsWith(".dart") || name.endsWith(".ts") || name.endsWith(".js")
                val data = if (isText) {
                    String(bytes, Charsets.UTF_8)
                } else {
                    "data:$mime;base64,${Base64.encodeToString(bytes, Base64.NO_WRAP)}"
                }
                val item = AttachmentItem(
                    id = UUID.randomUUID().toString(),
                    name = name,
                    mimeType = mime,
                    size = bytes.size.toLong(),
                    data = data,
                    isText = isText,
                )
                _state.update { it.copy(pendingAttachments = it.pendingAttachments + item) }
            }.onFailure {
                showToast("Gagal membaca file lampiran.")
            }
        }
    }

    fun removeAttachment(id: String) {
        _state.update { it.copy(pendingAttachments = it.pendingAttachments.filterNot { a -> a.id == id }) }
    }

    // ------------------------------------------------------------------
    // Voice Prompt Recording
    // ------------------------------------------------------------------
    fun startVoiceRecording() {
        voiceRecorder.startRecording().onSuccess {
            _state.update {
                it.copy(isRecordingVoice = true, recordingSeconds = 0, recordingLevels = List(20) { 0.12f })
            }
            voicePollJob?.cancel()
            voicePollJob = viewModelScope.launch {
                val start = System.currentTimeMillis()
                while (isActive && voiceRecorder.isRecording) {
                    val lvl = voiceRecorder.pollAmplitudeNormalized()
                    val sec = ((System.currentTimeMillis() - start) / 1000L).toInt()
                    _state.update {
                        it.copy(
                            recordingSeconds = sec,
                            recordingLevels = (it.recordingLevels + lvl).takeLast(24),
                        )
                    }
                    delay(120L)
                }
            }
        }.onFailure {
            showToast("Izin mikrofon diperlukan untuk merekam suara.")
        }
    }

    fun cancelVoiceRecording() {
        voicePollJob?.cancel()
        voiceRecorder.cancelRecording()
        _state.update { it.copy(isRecordingVoice = false, recordingSeconds = 0) }
    }

    fun stopAndTranscribeVoice() {
        voicePollJob?.cancel()
        viewModelScope.launch {
            _state.update { it.copy(isRecordingVoice = false, recordingSeconds = 0) }
            val encoded = voiceRecorder.stopAndEncodeBase64()
            encoded.onSuccess { (b64, mime) ->
                showToast("Mengubah suara ke teks...")
                val res = repository.api.transcribeAudio(b64, mime)
                if (res.ok && !res.data.isNullOrBlank()) {
                    _state.update { s ->
                        val next = if (s.promptDraft.isBlank()) res.data else "${s.promptDraft} ${res.data}"
                        s.copy(promptDraft = next, toastMessage = null)
                    }
                } else {
                    showToast(res.error ?: "Gagal mentranskripsi suara.")
                }
            }.onFailure {
                showToast(it.message ?: "Rekaman gagal diproses.")
            }
        }
    }

    // ------------------------------------------------------------------
    // Conversations CRUD
    // ------------------------------------------------------------------
    fun createNewChat() {
        _state.update {
            it.copy(
                activeConversationId = null,
                promptDraft = "",
                pendingAttachments = emptyList(),
                ideTaskId = null,
                ideOpenRequested = false,
            )
        }
        viewModelScope.launch { repository.local.saveActiveId(_state.value.user?.uid, null) }
    }

    fun selectConversation(id: String) {
        val conv = _state.value.conversations.firstOrNull { it.id == id } ?: return
        val lastTaskId = conv.messages.lastOrNull { !it.taskData?.taskId.isNullOrBlank() }?.taskData?.taskId
        _state.update {
            it.copy(
                activeConversationId = id,
                appType = conv.appType,
                ideTaskId = lastTaskId,
            )
        }
        viewModelScope.launch { repository.local.saveActiveId(_state.value.user?.uid, id) }
    }

    fun renameConversation(id: String, newTitle: String) {
        updateConversation(id) { it.copy(title = newTitle.trim().ifBlank { it.title }, updatedAt = System.currentTimeMillis()) }
    }

    fun deleteConversation(id: String) {
        val next = _state.value.conversations.filterNot { it.id == id }
        val nextActive = if (_state.value.activeConversationId == id) next.firstOrNull()?.id else _state.value.activeConversationId
        _state.update { it.copy(conversations = next, activeConversationId = nextActive) }
        persistConversations()
        viewModelScope.launch { repository.local.saveActiveId(_state.value.user?.uid, nextActive) }
    }

    private fun updateConversation(id: String, transform: (Conversation) -> Conversation) {
        _state.update { s ->
            s.copy(conversations = s.conversations.map { if (it.id == id) transform(it) else it })
        }
        persistConversations()
    }

    private fun updateMessage(convId: String, msgId: String, transform: (ChatMessage) -> ChatMessage) {
        _state.update { s ->
            s.copy(
                conversations = s.conversations.map { conv ->
                    if (conv.id != convId) conv
                    else conv.copy(
                        messages = conv.messages.map { m -> if (m.id == msgId) transform(m) else m },
                        updatedAt = System.currentTimeMillis(),
                    )
                }
            )
        }
    }

    private fun persistConversations() {
        val uid = _state.value.user?.uid
        val snapshot = _state.value.conversations
        viewModelScope.launch { repository.local.saveConversations(uid, snapshot) }
    }

    // ------------------------------------------------------------------
    // Send Prompt (Chat / Task SSE)
    // ------------------------------------------------------------------
    fun sendPrompt(overridePrompt: String? = null) {
        val cur = _state.value
        val text = (overridePrompt ?: cur.promptDraft).trim()
        val atts = cur.pendingAttachments
        if (text.isEmpty() && atts.isEmpty()) return

        if (ContextLimitUtils.isLimitReached(cur.contextUsage, maxTokens = cur.maxContextTokens)) {
            showToast(ContextLimitUtils.formatLimitWaitMessage(cur.remainingResetMs))
            return
        }
        if (cur.streamingConvId != null) return

        val existingConv = cur.activeConversation
        val convId = existingConv?.id ?: "conv_${UUID.randomUUID().toString().take(12)}"
        val hasExistingProject = existingConv?.messages?.any {
            (it.taskData?.workspaceFiles?.isNotEmpty() == true)
        } == true
        val mode = IntentClassifier.classify(text, hasExistingProject = hasExistingProject)

        val userMsg = ChatMessage(
            id = "u_${UUID.randomUUID().toString().take(8)}",
            role = "user",
            content = text,
            attachments = atts,
        )
        val assistantMsgId = "a_${UUID.randomUUID().toString().take(8)}"
        val taskId = if (mode == WorkspaceMode.TASK) {
            existingConv?.messages?.lastOrNull { !it.taskData?.taskId.isNullOrBlank() }?.taskData?.taskId
                ?: "task_${UUID.randomUUID().toString().take(10)}"
        } else null

        val assistantMsg = ChatMessage(
            id = assistantMsgId,
            role = "assistant",
            isStreaming = true,
            taskData = taskId?.let { TaskExecutionData(taskId = it, phase = "analyzing", appType = cur.appType) },
        )

        val newConv = if (existingConv == null) {
            Conversation(
                id = convId,
                title = text.take(42).ifBlank { "Percakapan baru" },
                mode = mode,
                appType = cur.appType,
                messages = listOf(userMsg, assistantMsg),
                thinkingLevel = cur.preferences.defaultThinkingLevel,
                style = cur.preferences.defaultStyle,
            )
        } else {
            existingConv.copy(
                mode = mode,
                messages = existingConv.messages + listOf(userMsg, assistantMsg),
                updatedAt = System.currentTimeMillis(),
            )
        }

        val updatedList = if (existingConv == null) {
            listOf(newConv) + cur.conversations
        } else {
            cur.conversations.map { if (it.id == convId) newConv else it }
        }

        val estInput = ContextLimitUtils.estimateTokens(text)
        streamAccumulatedInput = estInput
        streamAccumulatedOutput = 0
        streamAccumulatedReasoning = 0

        _state.update {
            it.copy(
                conversations = updatedList,
                activeConversationId = convId,
                promptDraft = "",
                pendingAttachments = emptyList(),
                streamingConvId = convId,
                liveStreamUsage = LiveStreamUsage(convId, inputTokens = estInput),
            )
        }
        persistConversations()

        startStream(
            conv = newConv,
            prompt = text,
            attachments = atts,
            assistantMsgId = assistantMsgId,
            taskId = taskId,
            mode = mode,
            phaseAction = "start",
            clarificationAnswers = emptyMap(),
        )
    }

    fun submitClarification(answers: Map<String, String>) {
        val conv = _state.value.activeConversation ?: return
        val lastWithClar = conv.messages.lastOrNull { it.taskData?.clarification?.status == "waiting" } ?: return
        val taskId = lastWithClar.taskData?.taskId ?: return
        val prompt = conv.messages.lastOrNull { it.role == "user" }?.content.orEmpty()

        updateMessage(conv.id, lastWithClar.id) { m ->
            m.copy(
                taskData = m.taskData?.copy(
                    clarification = m.taskData.clarification?.copy(status = "answered", answers = answers)
                )
            )
        }

        val nextMsgId = "a_${UUID.randomUUID().toString().take(8)}"
        val nextAssistant = ChatMessage(
            id = nextMsgId,
            role = "assistant",
            isStreaming = true,
            taskData = TaskExecutionData(taskId = taskId, phase = "executing", appType = conv.appType),
        )
        updateConversation(conv.id) { it.copy(messages = it.messages + nextAssistant) }
        _state.update { it.copy(streamingConvId = conv.id) }

        startStream(
            conv = conv,
            prompt = prompt,
            attachments = emptyList(),
            assistantMsgId = nextMsgId,
            taskId = taskId,
            mode = WorkspaceMode.TASK,
            phaseAction = "clarify_answer",
            clarificationAnswers = answers,
        )
    }

    fun editUserMessage(messageId: String, newText: String) {
        val conv = _state.value.activeConversation ?: return
        val idx = conv.messages.indexOfFirst { it.id == messageId }
        if (idx < 0) return
        val kept = conv.messages.take(idx)
        updateConversation(conv.id) { it.copy(messages = kept) }
        sendPrompt(newText)
    }

    fun regenerateMessage(assistantMessageId: String) {
        val conv = _state.value.activeConversation ?: return
        val idx = conv.messages.indexOfFirst { it.id == assistantMessageId }
        if (idx <= 0) return
        val lastUser = conv.messages.take(idx).lastOrNull { it.role == "user" } ?: return
        val kept = conv.messages.take(idx - 1)
        updateConversation(conv.id) { it.copy(messages = kept) }
        sendPrompt(lastUser.content)
    }

    fun continueMessage(assistantMessageId: String) {
        sendPrompt("Lanjutkan jawaban sebelumnya dari bagian terakhir.")
    }

    fun setMessageFeedback(messageId: String, value: String) {
        val convId = _state.value.activeConversationId ?: return
        updateMessage(convId, messageId) { m ->
            m.copy(feedback = if (m.feedback == value) null else value)
        }
        persistConversations()
    }

    private fun startStream(
        conv: Conversation,
        prompt: String,
        attachments: List<AttachmentItem>,
        assistantMsgId: String,
        taskId: String?,
        mode: WorkspaceMode,
        phaseAction: String,
        clarificationAnswers: Map<String, String>,
    ) {
        val prefs = _state.value.preferences
        val history = conv.messages.filterNot { it.id == assistantMsgId }

        viewModelScope.launch(Dispatchers.IO) {
            if (mode == WorkspaceMode.TASK && taskId != null) {
                repository.api.streamTask(
                    conversationId = conv.id,
                    taskId = taskId,
                    prompt = prompt,
                    appType = conv.appType,
                    model = prefs.selectedModel,
                    thinkingLevel = conv.thinkingLevel,
                    style = conv.style,
                    customInstructions = prefs.customInstructions,
                    attachments = attachments,
                    history = history,
                    phaseAction = phaseAction,
                    clarificationAnswers = clarificationAnswers,
                    onCallCreated = { activeSseCall = it },
                    onEvent = { ev -> handleSseEvent(conv.id, assistantMsgId, ev) },
                    onError = { err -> finalizeStream(conv.id, assistantMsgId, err) },
                    onComplete = { finalizeStream(conv.id, assistantMsgId, null) },
                )
            } else {
                repository.api.streamChat(
                    conversationId = conv.id,
                    messages = history,
                    model = prefs.selectedModel,
                    thinkingLevel = conv.thinkingLevel,
                    style = prefs.styleOrDefault(conv.style),
                    customInstructions = prefs.customInstructions,
                    deepResearch = _state.value.deepResearch,
                    memoryEnabled = prefs.memoryEnabled,
                    memoryGroupId = prefs.memoryGroupId,
                    onCallCreated = { activeSseCall = it },
                    onEvent = { ev -> handleSseEvent(conv.id, assistantMsgId, ev) },
                    onError = { err -> finalizeStream(conv.id, assistantMsgId, err) },
                    onComplete = { finalizeStream(conv.id, assistantMsgId, null) },
                )
            }
        }
    }

    private fun UserPreferences.styleOrDefault(s: WritingStyle): WritingStyle = s

    private fun handleSseEvent(convId: String, msgId: String, ev: SseEvent) {
        val o = ev.raw
        when (ev.type) {
            "job" -> {
                val jobId = o.str("jobId") ?: return
                viewModelScope.launch {
                    repository.local.savePendingJob(
                        _state.value.user?.uid,
                        PendingJobRecord(jobId, convId, msgId),
                    )
                }
            }
            "delta", "text", "token" -> {
                val chunk = o.str("text") ?: o.str("delta") ?: o.str("content").orEmpty()
                if (chunk.isNotEmpty()) {
                    streamAccumulatedOutput += ContextLimitUtils.estimateTokens(chunk)
                    updateMessage(convId, msgId) { it.copy(content = it.content + chunk) }
                    _state.update {
                        it.copy(
                            liveStreamUsage = LiveStreamUsage(
                                convId = convId,
                                inputTokens = streamAccumulatedInput,
                                outputTokens = streamAccumulatedOutput,
                                reasoningTokens = streamAccumulatedReasoning,
                            )
                        )
                    }
                }
            }
            "thought", "reasoning" -> {
                val chunk = o.str("text") ?: o.str("delta") ?: o.str("thought").orEmpty()
                if (chunk.isNotEmpty()) {
                    streamAccumulatedReasoning += ContextLimitUtils.estimateTokens(chunk)
                    updateMessage(convId, msgId) {
                        it.copy(thought = (it.thought.orEmpty()) + chunk)
                    }
                    _state.update {
                        it.copy(
                            liveStreamUsage = LiveStreamUsage(
                                convId = convId,
                                inputTokens = streamAccumulatedInput,
                                outputTokens = streamAccumulatedOutput,
                                reasoningTokens = streamAccumulatedReasoning,
                            )
                        )
                    }
                }
            }
            "activity" -> {
                val id = o.str("id") ?: UUID.randomUUID().toString()
                val sources = o.arr("sources")?.mapNotNull { el ->
                    val so = el as? JsonObject ?: return@mapNotNull null
                    SearchSource(so.str("title").orEmpty(), so.str("url").orEmpty())
                }.orEmpty()
                val act = SearchActivity(
                    id = id,
                    kind = o.str("kind") ?: "search",
                    label = o.str("label").orEmpty(),
                    status = o.str("status") ?: "running",
                    sources = sources,
                    toolName = o.str("toolName"),
                )
                updateMessage(convId, msgId) { m ->
                    val existing = m.activities.indexOfFirst { it.id == id }
                    val updated = if (existing >= 0) {
                        m.activities.toMutableList().apply { set(existing, act) }
                    } else m.activities + act
                    m.copy(activities = updated)
                }
            }
            "limit_notice", "rate_limit" -> {
                val resetAt = o.long("resetAt") ?: (System.currentTimeMillis() + 12L * 3600L * 1000L)
                val updatedUsage = ContextLimitUtils.applyExternalLock(_state.value.contextUsage, resetAt)
                _state.update { it.copy(contextUsage = updatedUsage) }
                updateMessage(convId, msgId) { it.copy(limitNotice = LimitNotice(resetAt), isStreaming = false) }
            }
            "mcp_confirm" -> {
                val req = McpConfirmationRequest(
                    id = o.str("id") ?: UUID.randomUUID().toString(),
                    pluginId = o.str("pluginId").orEmpty(),
                    pluginName = o.str("pluginName").orEmpty(),
                    toolName = o.str("toolName").orEmpty(),
                    title = o.str("title").orEmpty(),
                    description = o.str("description").orEmpty(),
                    argsJson = o.obj("args")?.toString() ?: "{}",
                )
                _state.update { it.copy(pendingMcpConfirmation = req) }
            }
            "task_event" -> handleTaskEvent(convId, msgId, o)
            "error" -> {
                val msg = o.str("error") ?: o.str("message") ?: "Terjadi kesalahan."
                updateMessage(convId, msgId) { it.copy(isError = true, streamError = msg) }
            }
            "done" -> finalizeStream(convId, msgId, null)
        }
    }

    private fun handleTaskEvent(convId: String, msgId: String, o: JsonObject) {
        val kind = o.str("kind") ?: o.str("event").orEmpty()
        updateMessage(convId, msgId) { m ->
            val td = m.taskData ?: TaskExecutionData(taskId = o.str("taskId").orEmpty())
            val nextTd = when (kind) {
                "plan" -> {
                    val po = o.obj("plan") ?: o
                    val steps = po.arr("steps")?.mapNotNull { el ->
                        val so = el as? JsonObject ?: return@mapNotNull null
                        TaskPlanStep(
                            id = so.str("id") ?: UUID.randomUUID().toString(),
                            title = so.str("title").orEmpty(),
                            status = so.str("status") ?: "pending",
                            note = so.str("note"),
                        )
                    }.orEmpty()
                    td.copy(plan = TaskPlan(po.str("id").orEmpty(), po.str("title").orEmpty(), po.str("goal").orEmpty(), steps = steps))
                }
                "step" -> {
                    val stepId = o.str("stepId") ?: return@updateMessage m
                    val status = o.str("status") ?: "running"
                    val updatedSteps = td.plan?.steps?.map {
                        if (it.id == stepId) it.copy(status = status, note = o.str("note") ?: it.note) else it
                    }.orEmpty()
                    td.copy(plan = td.plan?.copy(steps = updatedSteps))
                }
                "clarification" -> {
                    val co = o.obj("clarification") ?: o
                    val qs = co.arr("questions")?.mapNotNull { el ->
                        val qo = el as? JsonObject ?: return@mapNotNull null
                        ClarificationQuestion(
                            id = qo.str("id") ?: UUID.randomUUID().toString(),
                            question = qo.str("question").orEmpty(),
                            options = qo.arr("options")?.mapNotNull { it.jsonPrimitive.contentOrNull }.orEmpty(),
                            allowCustom = qo.bool("allowCustom") ?: true,
                        )
                    }.orEmpty()
                    td.copy(
                        clarification = ClarificationRequest(
                            id = co.str("id") ?: UUID.randomUUID().toString(),
                            title = co.str("title").orEmpty(),
                            context = co.str("context"),
                            questions = qs,
                            status = "waiting",
                        )
                    )
                }
                "file", "workspace_file" -> {
                    val path = o.str("path") ?: return@updateMessage m
                    val info = WorkspaceFileInfo(path = path, size = o.long("size") ?: 0L, language = o.str("language") ?: "text")
                    val files = (td.workspaceFiles.filterNot { it.path == path }) + info
                    // Auto-open Agent IDE on tablet/desktop when AI starts creating files
                    if (td.taskId.isNotBlank()) {
                        _state.update { s ->
                            s.copy(ideTaskId = td.taskId, ideOpenRequested = true)
                        }
                        refreshIdeTree(td.taskId)
                    }
                    td.copy(workspaceFiles = files)
                }
                "verification" -> {
                    val vo = o.obj("verification") ?: o
                    val checks = vo.arr("checks")?.mapNotNull { el ->
                        val co = el as? JsonObject ?: return@mapNotNull null
                        VerificationCheck(co.str("name").orEmpty(), co.bool("passed") ?: false, co.str("detail").orEmpty())
                    }.orEmpty()
                    td.copy(
                        verification = VerificationResult(
                            passed = vo.bool("passed") ?: false,
                            summary = vo.str("summary").orEmpty(),
                            checks = checks,
                        )
                    )
                }
                "report", "final_report" -> {
                    val ro = o.obj("report") ?: o
                    td.copy(
                        finalReport = FinalTaskReport(
                            title = ro.str("title").orEmpty(),
                            summary = ro.str("summary").orEmpty(),
                            projectSlug = ro.str("projectSlug"),
                            projectUrl = ro.str("projectUrl"),
                            previewPath = ro.str("previewPath"),
                        )
                    )
                }
                else -> td
            }
            m.copy(taskData = nextTd)
        }
    }

    private fun finalizeStream(convId: String, msgId: String, error: String?) {
        activeSseCall = null
        val cur = _state.value
        val nextUsage = ContextLimitUtils.applyDelta(
            cur.contextUsage,
            inputDelta = streamAccumulatedInput,
            outputDelta = streamAccumulatedOutput,
            reasoningDelta = streamAccumulatedReasoning,
            maxTokens = cur.maxContextTokens,
        )
        streamAccumulatedInput = 0
        streamAccumulatedOutput = 0
        streamAccumulatedReasoning = 0

        updateMessage(convId, msgId) { m ->
            m.copy(
                isStreaming = false,
                isError = if (!error.isNullOrBlank()) true else m.isError,
                streamError = error ?: m.streamError,
            )
        }
        _state.update {
            it.copy(
                streamingConvId = null,
                liveStreamUsage = null,
                contextUsage = nextUsage,
            )
        }
        persistConversations()
        viewModelScope.launch {
            repository.local.saveContextUsage(cur.user?.uid, nextUsage)
            repository.local.savePendingJob(cur.user?.uid, null)
            // Auto-title on first turn
            val conv = _state.value.conversations.firstOrNull { it.id == convId }
            if (conv != null && conv.messages.size <= 2) {
                val uText = conv.messages.firstOrNull { it.role == "user" }?.content.orEmpty()
                val aText = conv.messages.firstOrNull { it.role == "assistant" }?.content.orEmpty()
                val title = repository.api.generateTitle(uText, aText, cur.preferences.selectedModel)
                if (!title.isNullOrBlank()) renameConversation(convId, title)
            }
        }
    }

    fun stopStreaming() {
        val call = activeSseCall
        activeSseCall = null
        call?.cancel()
        val convId = _state.value.streamingConvId ?: return
        val lastMsg = _state.value.conversations.firstOrNull { it.id == convId }?.messages?.lastOrNull()
        if (lastMsg != null && lastMsg.isStreaming) {
            finalizeStream(convId, lastMsg.id, null)
        } else {
            _state.update { it.copy(streamingConvId = null, liveStreamUsage = null) }
        }
    }

    // ------------------------------------------------------------------
    // Billing / QRIS
    // ------------------------------------------------------------------
    fun createQrisOrder(onCreated: () -> Unit) {
        viewModelScope.launch {
            _state.update { it.copy(billingLoading = true, billingError = null, billingMessage = null) }
            val res = repository.api.createBillingOrder("Qris")
            if (!res.ok || res.data == null) {
                _state.update { it.copy(billingLoading = false, billingError = res.error ?: "Gagal membuat pesanan.") }
                return@launch
            }
            val order = res.data
            _state.update { it.copy(activeOrder = order) }
            val paidRes = repository.api.payBillingOrder(order.orderId)
            val finalOrder = paidRes.data ?: order
            _state.update {
                it.copy(
                    billingLoading = false,
                    activeOrder = finalOrder,
                    billingError = if (!paidRes.ok) paidRes.error else null,
                )
            }
            onCreated()
        }
    }

    fun checkOrderStatus() {
        val orderId = _state.value.activeOrder?.orderId ?: return
        if (_state.value.billingCooldownSec > 0) return
        viewModelScope.launch {
            _state.update { it.copy(billingLoading = true, billingError = null, billingMessage = null) }
            val res = repository.api.checkBillingOrderStatus(orderId)
            val cd = res.retryAfterSeconds ?: res.data?.cooldownSeconds ?: 12
            startBillingCooldown(cd.coerceAtLeast(8))
            if (res.ok && res.data != null) {
                val d = res.data
                _state.update { s ->
                    s.copy(
                        billingLoading = false,
                        activeOrder = d.order ?: s.activeOrder,
                        subscription = d.subscription ?: s.subscription,
                        billingMessage = if (d.paid) "Pembayaran berhasil! Clint AI Plan aktif." else (d.message ?: "Menunggu pembayaran QRIS..."),
                    )
                }
            } else {
                _state.update {
                    it.copy(
                        billingLoading = false,
                        billingError = res.error ?: "Terlalu sering cek status. Coba lagi sebentar.",
                    )
                }
            }
        }
    }

    private fun startBillingCooldown(seconds: Int) {
        cooldownJob?.cancel()
        _state.update { it.copy(billingCooldownSec = seconds) }
        cooldownJob = viewModelScope.launch {
            var left = seconds
            while (left > 0 && isActive) {
                delay(1000L)
                left--
                _state.update { it.copy(billingCooldownSec = left) }
            }
        }
    }

    // ------------------------------------------------------------------
    // Memory, Skills & MCP Plugins
    // ------------------------------------------------------------------
    fun refreshMemory() {
        viewModelScope.launch {
            val mem = repository.api.fetchMemory(_state.value.preferences.memoryGroupId)
            _state.update { it.copy(memorySummary = mem) }
        }
    }

    fun deleteMemoryFact(id: String) {
        viewModelScope.launch {
            repository.api.deleteMemoryFact(id)
            refreshMemory()
        }
    }

    fun deleteMemoryEpisode(id: String) {
        viewModelScope.launch {
            repository.api.deleteMemoryEpisode(id)
            refreshMemory()
        }
    }

    fun clearAllMemory() {
        viewModelScope.launch {
            repository.api.clearAllMemory()
            refreshMemory()
        }
    }

    fun refreshSkills() {
        viewModelScope.launch {
            _state.update { it.copy(installedSkills = repository.api.fetchSkills()) }
        }
    }

    fun installSkill(name: String, description: String, category: String, instructions: String) {
        viewModelScope.launch {
            val res = repository.api.installSkill(name, description, category, instructions)
            if (res.ok) refreshSkills() else showToast(res.error ?: "Gagal memasang skill.")
        }
    }

    fun deleteSkill(skillId: String) {
        viewModelScope.launch {
            repository.api.deleteSkill(skillId)
            refreshSkills()
        }
    }

    fun refreshPlugins() {
        viewModelScope.launch {
            _state.update { it.copy(plugins = repository.api.fetchMcpPlugins()) }
        }
    }

    suspend fun getPluginOAuthUrl(pluginId: String): String? {
        val res = repository.api.getPluginOAuthUrl(pluginId)
        if (!res.ok) showToast(res.error ?: "OAuth plugin belum siap.")
        return res.data
    }

    fun disconnectPlugin(pluginId: String) {
        viewModelScope.launch {
            repository.api.disconnectPlugin(pluginId)
            refreshPlugins()
        }
    }

    fun resolveMcpConfirmation(confirmed: Boolean) {
        val req = _state.value.pendingMcpConfirmation ?: return
        _state.update { it.copy(pendingMcpConfirmation = null) }
        if (confirmed) {
            viewModelScope.launch {
                val res = repository.api.executeConfirmedMcp(req.pluginId, req.toolName, req.argsJson)
                showToast(if (res.ok) "Aksi ${req.pluginName} selesai." else (res.error ?: "Aksi gagal."))
            }
        }
    }

    // ------------------------------------------------------------------
    // Agent IDE
    // ------------------------------------------------------------------
    fun openIde(taskId: String) {
        _state.update { it.copy(ideTaskId = taskId, ideOpenRequested = true) }
        refreshIdeTree(taskId)
    }

    fun closeIde() {
        _state.update { it.copy(ideOpenRequested = false) }
    }

    fun refreshIdeTree(taskId: String? = _state.value.ideTaskId) {
        val id = taskId ?: return
        viewModelScope.launch {
            _state.update { it.copy(ideLoading = true) }
            val tree = repository.api.fetchWorkspaceTree(id)
            val firstFile = tree.firstOrNull { it.type == "file" }?.path
            _state.update { it.copy(ideTree = tree, ideLoading = false) }
            if (_state.value.ideActivePath == null && firstFile != null) {
                openIdeFile(firstFile)
            }
        }
    }

    fun openIdeFile(path: String) {
        val taskId = _state.value.ideTaskId ?: return
        val existing = _state.value.ideDocs[path]
        _state.update { it.copy(ideActivePath = path) }
        if (existing != null && !existing.loading) return

        viewModelScope.launch {
            val loadingDoc = IdeFileDoc(path = path, loading = true)
            _state.update { it.copy(ideDocs = it.ideDocs + (path to loadingDoc)) }
            val res = repository.api.fetchWorkspaceFile(taskId, path)
            val content = res.data.orEmpty()
            val lang = _state.value.ideTree.firstOrNull { it.path == path }?.language ?: "text"
            _state.update {
                it.copy(
                    ideDocs = it.ideDocs + (path to IdeFileDoc(path, content, content, lang, false, false))
                )
            }
        }
    }

    fun updateIdeFileContent(path: String, newContent: String) {
        val doc = _state.value.ideDocs[path] ?: return
        _state.update {
            it.copy(ideDocs = it.ideDocs + (path to doc.copy(content = newContent, dirty = newContent != doc.baselineContent)))
        }
    }

    fun saveIdeFile(path: String) {
        val taskId = _state.value.ideTaskId ?: return
        val doc = _state.value.ideDocs[path] ?: return
        viewModelScope.launch {
            val res = repository.api.saveWorkspaceFile(taskId, path, doc.content)
            if (res.ok) {
                _state.update {
                    it.copy(ideDocs = it.ideDocs + (path to doc.copy(baselineContent = doc.content, dirty = false)))
                }
                appendConsole("log", "Disimpan: $path")
            } else {
                appendConsole("error", "Gagal simpan $path: ${res.error}")
            }
        }
    }

    fun createIdeFile(path: String, isDir: Boolean = false) {
        val taskId = _state.value.ideTaskId ?: return
        viewModelScope.launch {
            val res = if (isDir) repository.api.createWorkspaceDir(taskId, path)
            else repository.api.saveWorkspaceFile(taskId, path, "")
            if (res.ok) refreshIdeTree(taskId) else showToast(res.error ?: "Gagal membuat item.")
        }
    }

    fun renameIdeFile(oldPath: String, newPath: String) {
        val taskId = _state.value.ideTaskId ?: return
        viewModelScope.launch {
            val res = repository.api.renameWorkspaceFile(taskId, oldPath, newPath)
            if (res.ok) refreshIdeTree(taskId) else showToast(res.error ?: "Gagal mengganti nama.")
        }
    }

    fun deleteIdeFile(path: String) {
        val taskId = _state.value.ideTaskId ?: return
        viewModelScope.launch {
            val res = repository.api.deleteWorkspaceFile(taskId, path)
            if (res.ok) {
                _state.update {
                    it.copy(
                        ideDocs = it.ideDocs - path,
                        ideActivePath = if (it.ideActivePath == path) null else it.ideActivePath,
                    )
                }
                refreshIdeTree(taskId)
            } else showToast(res.error ?: "Gagal menghapus file.")
        }
    }

    fun runIdeTerminal(command: String) {
        val taskId = _state.value.ideTaskId ?: return
        if (command.isBlank()) return
        appendConsole("cmd", "$ $command")
        viewModelScope.launch {
            val res = repository.api.runTerminalCommand(taskId, command)
            if (res.ok && res.data != null) {
                if (res.data.stdout.isNotBlank()) appendConsole("log", res.data.stdout)
                if (res.data.stderr.isNotBlank()) appendConsole("error", res.data.stderr)
            } else {
                appendConsole("error", res.error ?: "Perintah gagal dijalankan.")
            }
        }
    }

    fun runIdePreview() {
        val taskId = _state.value.ideTaskId ?: return
        val filePath = _state.value.ideActivePath
        viewModelScope.launch {
            _state.update { it.copy(ideLoading = true) }
            val res = repository.api.fetchPreviewResult(taskId, filePath)
            if (res.ok && res.data != null) {
                _state.update { it.copy(idePreviewResult = res.data, ideLoading = false) }
            } else {
                _state.update { it.copy(ideLoading = false) }
                appendConsole("error", res.error ?: "Gagal memuat pratinjau hasil.")
            }
        }
    }

    fun runInlineAiEdit(instruction: String) {
        val path = _state.value.ideActivePath ?: return
        val doc = _state.value.ideDocs[path] ?: return
        viewModelScope.launch {
            _state.update { it.copy(ideAiEditLoading = true) }
            val res = repository.api.runInlineAiEdit(path, doc.content, instruction, _state.value.preferences.selectedModel)
            _state.update { it.copy(ideAiEditLoading = false) }
            if (res.ok && res.data != null) {
                updateIdeFileContent(path, res.data)
                appendConsole("log", "AI Edit diterapkan pada $path")
            } else {
                showToast(res.error ?: "Inline edit gagal.")
            }
        }
    }

    private fun appendConsole(level: String, message: String) {
        _state.update {
            it.copy(
                ideConsoleLogs = (it.ideConsoleLogs + ConsoleEntry(UUID.randomUUID().toString(), level, message)).takeLast(120)
            )
        }
    }

    // ------------------------------------------------------------------
    // Live Call (Voice-only)
    // ------------------------------------------------------------------
    fun toggleLiveCallMic() {
        if (_state.value.callIsListening) {
            finishLiveCallTurn()
        } else {
            startLiveCallListening()
        }
    }

    private fun startLiveCallListening() {
        voiceRecorder.stopPlayback()
        voiceRecorder.startRecording().onSuccess {
            _state.update {
                it.copy(callIsListening = true, callIsSpeaking = false, callStatus = "Mendengarkan...")
            }
            voicePollJob?.cancel()
            voicePollJob = viewModelScope.launch {
                while (isActive && voiceRecorder.isRecording) {
                    val lvl = voiceRecorder.pollAmplitudeNormalized()
                    _state.update { it.copy(callAmplitude = lvl) }
                    delay(90L)
                }
            }
        }.onFailure {
            showToast("Izin mikrofon diperlukan untuk Live Call.")
        }
    }

    private fun finishLiveCallTurn() {
        voicePollJob?.cancel()
        _state.update {
            it.copy(callIsListening = false, callIsProcessing = true, callStatus = "Memproses jawaban...", callAmplitude = 0.14f)
        }
        callTurnJob?.cancel()
        callTurnJob = viewModelScope.launch {
            val encoded = voiceRecorder.stopAndEncodeBase64()
            encoded.onSuccess { (b64, mime) ->
                val prefs = _state.value.preferences
                val history = _state.value.callTranscripts.map { it.role to it.text }
                val res = repository.api.sendLiveCallTurn(
                    audioBase64 = b64,
                    mimeType = mime,
                    voiceId = prefs.callVoiceId,
                    mood = prefs.callMood,
                    pace = prefs.callPace,
                    engine = prefs.callVoiceEngine,
                    model = prefs.selectedModel,
                    history = history,
                )
                if (res.error != null) {
                    _state.update { it.copy(callIsProcessing = false, callStatus = res.error) }
                    return@launch
                }
                val entries = buildList {
                    if (res.transcript.isNotBlank()) add(CallTranscriptEntry(UUID.randomUUID().toString(), "user", res.transcript))
                    if (res.replyText.isNotBlank()) add(CallTranscriptEntry(UUID.randomUUID().toString(), "assistant", res.replyText))
                }
                _state.update {
                    it.copy(
                        callIsProcessing = false,
                        callTranscripts = it.callTranscripts + entries,
                    )
                }
                if (res.audioBytes != null) {
                    _state.update { it.copy(callIsSpeaking = true, callStatus = "Sedang berbicara...", callAmplitude = 0.45f) }
                    voiceRecorder.playAudioBytes(res.audioBytes, res.audioMimeType) {
                        _state.update { it.copy(callIsSpeaking = false, callStatus = "Ketuk mikrofon untuk bicara", callAmplitude = 0.08f) }
                    }
                } else {
                    _state.update { it.copy(callStatus = "Ketuk mikrofon untuk bicara", callAmplitude = 0.08f) }
                }
            }.onFailure {
                _state.update { it.copy(callIsProcessing = false, callStatus = "Ketuk mikrofon untuk bicara") }
            }
        }
    }

    fun toggleCallMute() {
        val next = !_state.value.callMuted
        if (next && _state.value.callIsListening) {
            voicePollJob?.cancel()
            voiceRecorder.cancelRecording()
        }
        _state.update { it.copy(callMuted = next, callIsListening = if (next) false else it.callIsListening) }
    }

    fun interruptLiveCall() {
        callTurnJob?.cancel()
        voiceRecorder.stopPlayback()
        _state.update { it.copy(callIsSpeaking = false, callIsProcessing = false, callStatus = "Dihentikan. Ketuk untuk bicara.") }
    }

    fun endLiveCall() {
        callTurnJob?.cancel()
        voicePollJob?.cancel()
        voiceRecorder.release()
        _state.update {
            it.copy(callIsListening = false, callIsSpeaking = false, callIsProcessing = false, callStatus = "Siap berbicara")
        }
    }

    override fun onCleared() {
        activeSseCall?.cancel()
        voiceRecorder.release()
        super.onCleared()
    }

    class Factory(
        private val repository: ClintRepository,
        private val voiceRecorder: VoiceRecorderManager,
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return MainViewModel(repository, voiceRecorder) as T
        }
    }
}
