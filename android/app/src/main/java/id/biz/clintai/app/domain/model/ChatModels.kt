package id.biz.clintai.app.domain.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
enum class ThinkingLevel {
    @SerialName("minimal") MINIMAL,
    @SerialName("low") LOW,
    @SerialName("medium") MEDIUM,
    @SerialName("high") HIGH,
}

@Serializable
enum class WritingStyle(val apiValue: String, val label: String) {
    @SerialName("normal") NORMAL("normal", "Normal"),
    @SerialName("concise") CONCISE("concise", "Ringkas"),
    @SerialName("formal") FORMAL("formal", "Formal"),
    @SerialName("explanatory") EXPLANATORY("explanatory", "Penjelasan"),
}

@Serializable
enum class ReadingFont(val apiValue: String, val label: String) {
    @SerialName("serif") SERIF("serif", "Serif"),
    @SerialName("sans") SANS("sans", "Sans"),
}

@Serializable
enum class WorkspaceMode(val apiValue: String) {
    @SerialName("chat") CHAT("chat"),
    @SerialName("task") TASK("task"),
}

@Serializable
enum class PromptAppType(val label: String) {
    @SerialName("Web App") WEB_APP("Web App"),
    @SerialName("Mobile App") MOBILE_APP("Mobile App"),
}

@Serializable
data class ModelOption(
    val id: String,
    val label: String,
    val provider: String = "xkiro",
    val ownedBy: String = "",
    val vision: Boolean = true,
    val tools: Boolean = true,
    val reasoning: Boolean = true,
    val webSearch: Boolean = true,
    val featured: Boolean = true,
    val requiresKey: Boolean = false,
    val available: Boolean = true,
    val locked: Boolean = false,
    val description: String = "",
)

@Serializable
data class SubscriptionStatus(
    val isPremium: Boolean = false,
    val planId: String? = null,
    val activatedAt: Long? = null,
    val expiresAt: Long? = null,
    val remainingMs: Long = 0L,
    val maxContextTokens: Int = 1_000_000,
    val geminiLocked: Boolean = true,
    val paymentGatewayConfigured: Boolean = false,
)

@Serializable
data class BillingOrder(
    val orderId: String = "",
    val paymentMethod: String = "Qris",
    val nominal: Long = 50_000L,
    val adminFee: Long = 0L,
    val totalAmount: Long = 50_000L,
    val status: String = "pending",
    val providerTransactionId: String? = null,
    val qrUrl: String? = null,
    val qrisImage: String? = null,
    val paymentUrl: String? = null,
    val createdAt: Long = System.currentTimeMillis(),
    val paidAt: Long? = null,
)

@Serializable
data class AttachmentItem(
    val id: String,
    val name: String,
    val mimeType: String,
    val size: Long = 0L,
    val data: String,
    val isText: Boolean = false,
)

@Serializable
data class SearchSource(
    val title: String = "",
    val url: String = "",
)

@Serializable
data class SearchActivity(
    val id: String,
    val kind: String = "search",
    val label: String = "",
    val status: String = "running",
    val queries: List<String> = emptyList(),
    val sources: List<SearchSource> = emptyList(),
    val detail: String? = null,
    val toolName: String? = null,
    val durationMs: Long? = null,
)

@Serializable
data class TaskPlanStep(
    val id: String,
    val title: String = "",
    val description: String? = null,
    val toolOrSkill: String? = null,
    val status: String = "pending",
    val note: String? = null,
)

@Serializable
data class TaskPlan(
    val id: String = "",
    val title: String = "",
    val goal: String = "",
    val estimatedComplexity: String? = null,
    val steps: List<TaskPlanStep> = emptyList(),
    val createdAt: Long = System.currentTimeMillis(),
)

@Serializable
data class ClarificationQuestion(
    val id: String,
    val question: String,
    val options: List<String> = emptyList(),
    val allowCustom: Boolean = true,
)

@Serializable
data class ClarificationRequest(
    val id: String,
    val title: String = "",
    val context: String? = null,
    val questions: List<ClarificationQuestion> = emptyList(),
    val status: String = "waiting",
    val answers: Map<String, String> = emptyMap(),
)

@Serializable
data class InstalledSkill(
    val id: String,
    val name: String,
    val description: String = "",
    val category: String = "",
    val instructions: String? = null,
    val installedAt: String = "",
    val source: String = "catalog",
    val sourceUrl: String? = null,
)

@Serializable
data class WorkspaceFileInfo(
    val path: String,
    val size: Long = 0L,
    val language: String = "text",
    val updatedAt: String = "",
)

@Serializable
data class VerificationCheck(
    val name: String,
    val passed: Boolean,
    val detail: String = "",
)

@Serializable
data class VerificationResult(
    val passed: Boolean = false,
    val summary: String = "",
    val checks: List<VerificationCheck> = emptyList(),
    val checkedAt: Long = System.currentTimeMillis(),
)

@Serializable
data class FinalTaskReport(
    val title: String = "",
    val summary: String = "",
    val deliverables: List<String> = emptyList(),
    val toolsUsed: List<String> = emptyList(),
    val skillsUsed: List<String> = emptyList(),
    val verificationPassed: Boolean = false,
    val verificationSummary: String = "",
    val projectSlug: String? = null,
    val projectUrl: String? = null,
    val previewPath: String? = null,
    val nextSteps: List<String> = emptyList(),
)

@Serializable
data class TaskExecutionData(
    val taskId: String = "",
    val phase: String = "analyzing",
    val plan: TaskPlan? = null,
    val clarification: ClarificationRequest? = null,
    val installedSkills: List<InstalledSkill> = emptyList(),
    val workspaceFiles: List<WorkspaceFileInfo> = emptyList(),
    val previewEntryPath: String? = null,
    val projectSlug: String? = null,
    val projectUrl: String? = null,
    val previewPath: String? = null,
    val appType: PromptAppType? = null,
    val verification: VerificationResult? = null,
    val finalReport: FinalTaskReport? = null,
)

@Serializable
data class LimitNotice(
    val resetAt: Long,
)

@Serializable
data class ChatMessage(
    val id: String,
    val role: String,
    val content: String = "",
    val thought: String? = null,
    val thinkingDurationMs: Long? = null,
    val activities: List<SearchActivity> = emptyList(),
    val attachments: List<AttachmentItem> = emptyList(),
    val interactionId: String? = null,
    val interactionModel: String? = null,
    val createdAt: Long = System.currentTimeMillis(),
    val isStreaming: Boolean = false,
    val isError: Boolean = false,
    val streamError: String? = null,
    val limitNotice: LimitNotice? = null,
    val feedback: String? = null,
    val taskData: TaskExecutionData? = null,
)

@Serializable
data class Conversation(
    val id: String,
    val title: String = "Percakapan baru",
    val mode: WorkspaceMode = WorkspaceMode.TASK,
    val appType: PromptAppType = PromptAppType.WEB_APP,
    val messages: List<ChatMessage> = emptyList(),
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis(),
    val thinkingLevel: ThinkingLevel = ThinkingLevel.MINIMAL,
    val style: WritingStyle = WritingStyle.NORMAL,
)

@Serializable
data class UserPreferences(
    val theme: String = "light",
    val readingFont: ReadingFont = ReadingFont.SERIF,
    val customInstructions: String = "",
    val userName: String = "Pengguna",
    val defaultThinkingLevel: ThinkingLevel = ThinkingLevel.MINIMAL,
    val defaultStyle: WritingStyle = WritingStyle.NORMAL,
    val selectedModel: String = "qwen",
    val memoryEnabled: Boolean = true,
    val memoryGroupId: String = "",
    val callVoiceId: String = "gadis",
    val callPace: String = "normal",
    val callVoiceProvider: String = "voxcpm",
    val callVoiceEngine: String = "auto",
    val callMood: String = "auto",
    val callCustomStyle: String = "",
    val callCfgValue: Float = 2.0f,
    val callDenoise: Boolean = false,
)

@Serializable
data class ContextUsageState(
    val windowStart: Long = System.currentTimeMillis(),
    val inputTokens: Int = 0,
    val outputTokens: Int = 0,
    val reasoningTokens: Int = 0,
    val cachedInputTokens: Int = 0,
    val lockedUntil: Long? = null,
)

data class LiveStreamUsage(
    val convId: String,
    val inputTokens: Int = 0,
    val outputTokens: Int = 0,
    val reasoningTokens: Int = 0,
)

@Serializable
data class MemoryFactItem(
    val id: String,
    val fact: String = "",
    val source: String = "",
    val relation: String = "",
    val target: String = "",
    val validAt: String = "",
)

@Serializable
data class MemoryEpisodeItem(
    val id: String,
    val name: String = "",
    val preview: String = "",
    val kind: String = "conversation",
    val conversationId: String? = null,
    val updatedAt: String = "",
)

@Serializable
data class MemoryStats(
    val facts: Int = 0,
    val episodes: Int = 0,
)

@Serializable
data class MemorySummaryResponse(
    val stats: MemoryStats = MemoryStats(),
    val facts: List<MemoryFactItem> = emptyList(),
    val episodes: List<MemoryEpisodeItem> = emptyList(),
)

@Serializable
data class McpToolDescriptor(
    val name: String,
    val title: String = "",
    val description: String = "",
    val readOnly: Boolean = true,
)

@Serializable
data class McpPluginStatus(
    val id: String,
    val name: String,
    val mention: String,
    val searchAliases: List<String> = emptyList(),
    val category: String = "@Productify",
    val description: String = "",
    val authType: String = "oauth3p",
    val tools: List<McpToolDescriptor> = emptyList(),
    val oauthConfigured: Boolean = false,
    val connected: Boolean = false,
    val accountLabel: String? = null,
    val workspaceName: String? = null,
)

@Serializable
data class McpConfirmationRequest(
    val id: String,
    val pluginId: String,
    val pluginName: String,
    val toolName: String,
    val title: String = "",
    val description: String = "",
    val argsJson: String = "{}",
)

@Serializable
data class CallVoiceOption(
    val id: String,
    val name: String,
    val gender: String = "female",
    val tone: String = "",
    val accent: String = "",
    val sampleText: String = "",
)

@Serializable
data class CallTranscriptEntry(
    val id: String,
    val role: String,
    val text: String,
    val createdAt: Long = System.currentTimeMillis(),
)

@Serializable
data class AuthUserSummary(
    val uid: String,
    val email: String? = null,
    val displayName: String? = null,
    val photoUrl: String? = null,
)

data class IdeTreeItem(
    val path: String,
    val type: String, // "file" or "dir"
    val size: Long = 0L,
    val language: String = "text",
)

data class IdeFileDoc(
    val path: String,
    val content: String = "",
    val baselineContent: String = "",
    val language: String = "text",
    val dirty: Boolean = false,
    val loading: Boolean = false,
)

data class ConsoleEntry(
    val id: String,
    val level: String = "log",
    val message: String,
    val timestamp: Long = System.currentTimeMillis(),
)

data class PreviewResultData(
    val kind: String = "console", // "console", "mobile-ui", "web-summary"
    val languageLabel: String = "",
    val isMobileFrame: Boolean = false,
    val stdout: String = "",
    val stderr: String = "",
    val exitCode: Int? = null,
    val htmlPreviewTitle: String = "",
    val summary: String = "",
)

data class BlogPostSection(
    val heading: String,
    val body: List<String>,
    val bullets: List<String> = emptyList(),
)

data class BlogTimelineItem(
    val step: String,
    val detail: String,
)

data class BlogPost(
    val slug: String,
    val category: String,
    val publishedAt: String,
    val readTime: String,
    val author: String,
    val title: String,
    val summary: String,
    val aboutLabel: String,
    val incidentTimeline: List<BlogTimelineItem>,
    val sections: List<BlogPostSection>,
)
