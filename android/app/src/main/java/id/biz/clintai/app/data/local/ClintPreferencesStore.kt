package id.biz.clintai.app.data.local

import android.content.Context
import id.biz.clintai.app.core.util.ContextLimitUtils
import id.biz.clintai.app.domain.model.ContextUsageState
import id.biz.clintai.app.domain.model.Conversation
import id.biz.clintai.app.domain.model.UserPreferences
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.File

@Serializable
data class PendingJobRecord(
    val jobId: String,
    val conversationId: String,
    val assistantMessageId: String,
    val mode: String = "chat",
    val startedAt: Long = System.currentTimeMillis(),
)

/**
 * Stores per-account conversations, preferences, context token usage, and active jobs
 * as JSON files in app-private internal storage.
 */
class ClintPreferencesStore(private val context: Context) {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        coerceInputValues = true
    }

    private fun scopeKey(uid: String?): String {
        val clean = uid?.trim()?.replace(Regex("[^a-zA-Z0-9_-]"), "_")
        return if (clean.isNullOrEmpty()) "guest" else clean
    }

    private fun storeFile(name: String, uid: String?): File {
        val dir = File(context.filesDir, "clint_store_${scopeKey(uid)}")
        if (!dir.exists()) dir.mkdirs()
        return File(dir, "$name.json")
    }

    suspend fun loadConversations(uid: String?): List<Conversation> = withContext(Dispatchers.IO) {
        val file = storeFile("conversations", uid)
        if (!file.exists()) return@withContext emptyList()
        runCatching {
            json.decodeFromString<List<Conversation>>(file.readText())
                .map { conv ->
                    conv.copy(
                        messages = conv.messages.map { m ->
                            if (m.isStreaming) m.copy(isStreaming = false) else m
                        }
                    )
                }
        }.getOrDefault(emptyList())
    }

    suspend fun saveConversations(uid: String?, conversations: List<Conversation>) = withContext(Dispatchers.IO) {
        runCatching {
            val file = storeFile("conversations", uid)
            file.writeText(json.encodeToString(conversations.take(100)))
        }
    }

    suspend fun loadPreferences(uid: String?): UserPreferences = withContext(Dispatchers.IO) {
        val file = storeFile("preferences", uid)
        if (!file.exists()) return@withContext UserPreferences()
        runCatching {
            json.decodeFromString<UserPreferences>(file.readText())
        }.getOrDefault(UserPreferences())
    }

    suspend fun savePreferences(uid: String?, prefs: UserPreferences) = withContext(Dispatchers.IO) {
        runCatching {
            val file = storeFile("preferences", uid)
            file.writeText(json.encodeToString(prefs))
        }
    }

    suspend fun loadContextUsage(uid: String?): ContextUsageState = withContext(Dispatchers.IO) {
        val file = storeFile("context_usage", uid)
        if (!file.exists()) return@withContext ContextUsageState()
        runCatching {
            val decoded = json.decodeFromString<ContextUsageState>(file.readText())
            ContextLimitUtils.resetIfExpired(decoded)
        }.getOrDefault(ContextUsageState())
    }

    suspend fun saveContextUsage(uid: String?, usage: ContextUsageState) = withContext(Dispatchers.IO) {
        runCatching {
            val file = storeFile("context_usage", uid)
            file.writeText(json.encodeToString(usage))
        }
    }

    suspend fun loadActiveId(uid: String?): String? = withContext(Dispatchers.IO) {
        val file = storeFile("active_id", uid)
        if (!file.exists()) return@withContext null
        file.readText().trim().ifEmpty { null }
    }

    suspend fun saveActiveId(uid: String?, activeId: String?) = withContext(Dispatchers.IO) {
        runCatching {
            val file = storeFile("active_id", uid)
            file.writeText(activeId.orEmpty())
        }
    }

    suspend fun loadPendingJob(uid: String?): PendingJobRecord? = withContext(Dispatchers.IO) {
        val file = storeFile("pending_job", uid)
        if (!file.exists()) return@withContext null
        runCatching {
            json.decodeFromString<PendingJobRecord>(file.readText())
        }.getOrNull()
    }

    suspend fun savePendingJob(uid: String?, job: PendingJobRecord?) = withContext(Dispatchers.IO) {
        runCatching {
            val file = storeFile("pending_job", uid)
            if (job == null) {
                if (file.exists()) file.delete()
            } else {
                file.writeText(json.encodeToString(job))
            }
        }
    }
}
