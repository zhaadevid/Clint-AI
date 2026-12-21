package id.biz.clintai.app.data.remote

import android.util.Base64
import id.biz.clintai.app.BuildConfig
import id.biz.clintai.app.core.util.ProviderCatalog
import id.biz.clintai.app.domain.model.AttachmentItem
import id.biz.clintai.app.domain.model.AuthUserSummary
import id.biz.clintai.app.domain.model.BillingOrder
import id.biz.clintai.app.domain.model.CallVoiceOption
import id.biz.clintai.app.domain.model.ChatMessage
import id.biz.clintai.app.domain.model.IdeTreeItem
import id.biz.clintai.app.domain.model.InstalledSkill
import id.biz.clintai.app.domain.model.McpPluginStatus
import id.biz.clintai.app.domain.model.MemoryEpisodeItem
import id.biz.clintai.app.domain.model.MemoryFactItem
import id.biz.clintai.app.domain.model.MemoryStats
import id.biz.clintai.app.domain.model.MemorySummaryResponse
import id.biz.clintai.app.domain.model.ModelOption
import id.biz.clintai.app.domain.model.PreviewResultData
import id.biz.clintai.app.domain.model.PromptAppType
import id.biz.clintai.app.domain.model.SubscriptionStatus
import id.biz.clintai.app.domain.model.ThinkingLevel
import id.biz.clintai.app.domain.model.WritingStyle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import okhttp3.Call
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

data class SseEvent(
    val type: String,
    val raw: JsonObject,
)

data class ApiCallResult<T>(
    val ok: Boolean,
    val data: T? = null,
    val error: String? = null,
    val statusCode: Int = 0,
    val retryAfterSeconds: Int? = null,
)

data class BillingStatusResponse(
    val order: BillingOrder?,
    val subscription: SubscriptionStatus?,
    val paid: Boolean = false,
    val cooldownSeconds: Int = 0,
    val message: String? = null,
)

data class TerminalResult(
    val stdout: String = "",
    val stderr: String = "",
    val exitCode: Int = 0,
)

data class LiveCallTurnResponse(
    val transcript: String = "",
    val replyText: String = "",
    val audioBytes: ByteArray? = null,
    val audioMimeType: String = "audio/mpeg",
    val error: String? = null,
)

/**
 * Full OkHttp REST & SSE client for the Clint AI Express backend.
 */
class ClintApiClient(
    private val tokenProvider: suspend () -> String?,
    private val baseUrl: String = BuildConfig.API_BASE_URL.trimEnd('/'),
) {
    val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        coerceInputValues = true
    }

    private val jsonMedia = "application/json; charset=utf-8".toMediaType()

    private val restClient = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .build()

    private val streamClient = OkHttpClient.Builder()
        .connectTimeout(25, TimeUnit.SECONDS)
        .readTimeout(0, TimeUnit.SECONDS) // Long-lived SSE
        .writeTimeout(60, TimeUnit.SECONDS)
        .build()

    private suspend fun authorizedRequest(
        path: String,
        method: String = "GET",
        bodyJson: JsonObject? = null,
        extraHeaders: Map<String, String> = emptyMap(),
    ): Request {
        val url = if (path.startsWith("http")) path else "$baseUrl$path"
        val builder = Request.Builder().url(url)
        val token = tokenProvider()
        if (!token.isNullOrBlank()) {
            builder.header("Authorization", "Bearer $token")
        }
        builder.header("Accept", "application/json")
        extraHeaders.forEach { (k, v) -> builder.header(k, v) }
        when (method.uppercase()) {
            "POST" -> builder.post((bodyJson?.toString() ?: "{}").toRequestBody(jsonMedia))
            "PATCH" -> builder.patch((bodyJson?.toString() ?: "{}").toRequestBody(jsonMedia))
            "PUT" -> builder.put((bodyJson?.toString() ?: "{}").toRequestBody(jsonMedia))
            "DELETE" -> {
                if (bodyJson != null) {
                    builder.delete(bodyJson.toString().toRequestBody(jsonMedia))
                } else {
                    builder.delete()
                }
            }
            else -> builder.get()
        }
        return builder.build()
    }

    private suspend fun executeJson(
        path: String,
        method: String = "GET",
        bodyJson: JsonObject? = null,
        extraHeaders: Map<String, String> = emptyMap(),
    ): ApiCallResult<JsonObject> = withContext(Dispatchers.IO) {
        runCatching {
            val req = authorizedRequest(path, method, bodyJson, extraHeaders)
            restClient.newCall(req).execute().use { resp ->
                val text = resp.body?.string().orEmpty()
                val obj = runCatching { json.parseToJsonElement(text).jsonObject }.getOrNull()
                if (!resp.isSuccessful) {
                    val errMsg = obj?.str("error") ?: obj?.str("message") ?: text.ifBlank { "HTTP ${resp.code}" }
                    val retryAfter = obj?.int("retryAfterSeconds")
                        ?: resp.header("Retry-After")?.toIntOrNull()
                    return@withContext ApiCallResult(
                        ok = false,
                        data = obj,
                        error = errMsg,
                        statusCode = resp.code,
                        retryAfterSeconds = retryAfter,
                    )
                }
                ApiCallResult(ok = true, data = obj ?: JsonObject(emptyMap()), statusCode = resp.code)
            }
        }.getOrElse { e ->
            ApiCallResult(ok = false, error = e.message ?: "Gagal terhubung ke server.")
        }
    }

    // ------------------------------------------------------------------
    // Auth
    // ------------------------------------------------------------------
    suspend fun syncAuthUser(user: AuthUserSummary?): ApiCallResult<SubscriptionStatus?> {
        val body = buildJsonObject {
            if (user != null) {
                put("uid", user.uid)
                put("email", user.email.orEmpty())
                put("displayName", user.displayName.orEmpty())
                put("photoURL", user.photoUrl.orEmpty())
            }
        }
        val res = executeJson("/api/auth/sync", "POST", body)
        if (!res.ok) return ApiCallResult(false, error = res.error, statusCode = res.statusCode)
        val sub = res.data?.obj("subscription")?.let(::parseSubscription)
        return ApiCallResult(true, data = sub)
    }

    // ------------------------------------------------------------------
    // Models & Billing
    // ------------------------------------------------------------------
    suspend fun fetchModels(): List<ModelOption> {
        val res = executeJson("/api/models")
        val arr = res.data?.arr("models") ?: return ProviderCatalog.defaultModels
        val parsed = arr.mapNotNull { el ->
            val o = el as? JsonObject ?: return@mapNotNull null
            val rawId = o.str("id") ?: return@mapNotNull null
            val normalizedId = ProviderCatalog.normalizeModelId(rawId)
            val agent = ProviderCatalog.agentById(normalizedId)
            ModelOption(
                id = agent.id,
                label = agent.name,
                provider = o.str("provider") ?: "xkiro",
                ownedBy = agent.id,
                vision = o.bool("vision") ?: (agent.id != "deepseek" && agent.id != "glm"),
                tools = o.bool("tools") ?: true,
                reasoning = o.bool("reasoning") ?: true,
                webSearch = o.bool("webSearch") ?: true,
                featured = true,
                requiresKey = o.bool("requiresKey") ?: false,
                available = o.bool("available") ?: true,
                locked = o.bool("locked") ?: agent.planRequired,
                description = agent.name,
            )
        }
        return if (parsed.isEmpty()) ProviderCatalog.defaultModels else parsed.distinctBy { it.id }
    }

    suspend fun fetchSubscription(): SubscriptionStatus? {
        val res = executeJson("/api/billing/subscription")
        val sub = res.data?.obj("subscription") ?: res.data ?: return null
        return parseSubscription(sub)
    }

    suspend fun createBillingOrder(paymentMethod: String = "Qris"): ApiCallResult<BillingOrder> {
        val res = executeJson(
            "/api/billing/orders",
            "POST",
            buildJsonObject {
                put("planId", "clint_pro_monthly")
                put("paymentMethod", paymentMethod)
            },
        )
        if (!res.ok) return ApiCallResult(false, error = res.error, statusCode = res.statusCode)
        val orderObj = res.data?.obj("order") ?: res.data ?: return ApiCallResult(false, error = "Respons order kosong.")
        return ApiCallResult(true, data = parseBillingOrder(orderObj))
    }

    suspend fun payBillingOrder(orderId: String): ApiCallResult<BillingOrder> {
        val res = executeJson("/api/billing/orders/${encode(orderId)}/pay", "POST", JsonObject(emptyMap()))
        if (!res.ok) return ApiCallResult(false, error = res.error, statusCode = res.statusCode)
        val orderObj = res.data?.obj("order") ?: res.data ?: return ApiCallResult(false, error = "QRIS belum tersedia.")
        return ApiCallResult(true, data = parseBillingOrder(orderObj))
    }

    suspend fun checkBillingOrderStatus(orderId: String): ApiCallResult<BillingStatusResponse> {
        val res = executeJson("/api/billing/orders/${encode(orderId)}/status")
        if (!res.ok) {
            return ApiCallResult(
                ok = false,
                error = res.error,
                statusCode = res.statusCode,
                retryAfterSeconds = res.retryAfterSeconds,
                data = BillingStatusResponse(
                    order = null,
                    subscription = null,
                    paid = false,
                    cooldownSeconds = res.retryAfterSeconds ?: 0,
                    message = res.error,
                ),
            )
        }
        val d = res.data ?: JsonObject(emptyMap())
        val order = d.obj("order")?.let(::parseBillingOrder)
        val sub = d.obj("subscription")?.let(::parseSubscription)
        val paid = d.bool("paid") ?: (order?.status == "paid" || order?.status == "success")
        return ApiCallResult(
            ok = true,
            data = BillingStatusResponse(
                order = order,
                subscription = sub,
                paid = paid,
                cooldownSeconds = d.int("retryAfterSeconds") ?: 0,
                message = d.str("message"),
            ),
        )
    }

    // ------------------------------------------------------------------
    // Chat & Task SSE Streaming
    // ------------------------------------------------------------------
    fun streamChat(
        conversationId: String,
        messages: List<ChatMessage>,
        model: String,
        thinkingLevel: ThinkingLevel,
        style: WritingStyle,
        customInstructions: String,
        deepResearch: Boolean,
        memoryEnabled: Boolean,
        memoryGroupId: String,
        onCallCreated: (Call) -> Unit,
        onEvent: (SseEvent) -> Unit,
        onError: (String) -> Unit,
        onComplete: () -> Unit,
    ) {
        val payload = buildJsonObject {
            put("conversationId", conversationId)
            put("model", ProviderCatalog.normalizeModelId(model))
            put("thinkingLevel", thinkingLevel.name.lowercase())
            put("style", style.apiValue)
            put("customInstructions", customInstructions)
            put("deepResearch", deepResearch)
            put("memoryEnabled", memoryEnabled)
            if (memoryGroupId.isNotBlank()) put("memoryGroupId", memoryGroupId)
            put("messages", buildJsonArray {
                messages.takeLast(24).forEach { m ->
                    add(buildJsonObject {
                        put("role", m.role)
                        put("content", m.content)
                        if (m.attachments.isNotEmpty()) {
                            put("attachments", encodeAttachments(m.attachments))
                        }
                    })
                }
            })
        }
        openSsePost("/api/chat", payload, onCallCreated, onEvent, onError, onComplete)
    }

    fun streamTask(
        conversationId: String,
        taskId: String,
        prompt: String,
        appType: PromptAppType,
        model: String,
        thinkingLevel: ThinkingLevel,
        style: WritingStyle,
        customInstructions: String,
        attachments: List<AttachmentItem>,
        history: List<ChatMessage>,
        phaseAction: String = "start",
        clarificationAnswers: Map<String, String> = emptyMap(),
        onCallCreated: (Call) -> Unit,
        onEvent: (SseEvent) -> Unit,
        onError: (String) -> Unit,
        onComplete: () -> Unit,
    ) {
        val payload = buildJsonObject {
            put("conversationId", conversationId)
            put("taskId", taskId)
            put("prompt", prompt)
            put("appType", appType.label)
            put("model", ProviderCatalog.normalizeModelId(model))
            put("thinkingLevel", thinkingLevel.name.lowercase())
            put("style", style.apiValue)
            put("customInstructions", customInstructions)
            put("phaseAction", phaseAction)
            if (clarificationAnswers.isNotEmpty()) {
                put("clarificationAnswers", buildJsonObject {
                    clarificationAnswers.forEach { (k, v) -> put(k, v) }
                })
            }
            if (attachments.isNotEmpty()) {
                put("attachments", encodeAttachments(attachments))
            }
            put("history", buildJsonArray {
                history.takeLast(12).forEach { m ->
                    add(buildJsonObject {
                        put("role", m.role)
                        put("content", m.content)
                    })
                }
            })
        }
        openSsePost("/api/task", payload, onCallCreated, onEvent, onError, onComplete)
    }

    suspend fun attachJobStream(
        jobId: String,
        onCallCreated: (Call) -> Unit,
        onEvent: (SseEvent) -> Unit,
        onError: (String) -> Unit,
        onComplete: () -> Unit,
    ) = withContext(Dispatchers.IO) {
        val req = authorizedRequest("/api/jobs/${encode(jobId)}/stream", "GET")
            .newBuilder()
            .header("Accept", "text/event-stream")
            .build()
        val call = streamClient.newCall(req)
        onCallCreated(call)
        readSseCall(call, onEvent, onError, onComplete)
    }

    suspend fun cancelJob(jobId: String) {
        executeJson("/api/jobs/${encode(jobId)}/cancel", "POST", JsonObject(emptyMap()))
    }

    private fun openSsePost(
        path: String,
        body: JsonObject,
        onCallCreated: (Call) -> Unit,
        onEvent: (SseEvent) -> Unit,
        onError: (String) -> Unit,
        onComplete: () -> Unit,
    ) {
        // Note: Caller invokes from IO dispatcher coroutine
        kotlinx.coroutines.runBlocking {
            val req = authorizedRequest(path, "POST", body)
                .newBuilder()
                .header("Accept", "text/event-stream")
                .build()
            val call = streamClient.newCall(req)
            onCallCreated(call)
            readSseCall(call, onEvent, onError, onComplete)
        }
    }

    private fun readSseCall(
        call: Call,
        onEvent: (SseEvent) -> Unit,
        onError: (String) -> Unit,
        onComplete: () -> Unit,
    ) {
        try {
            call.execute().use { resp ->
                if (!resp.isSuccessful) {
                    val body = resp.body?.string().orEmpty()
                    val msg = runCatching { json.parseToJsonElement(body).jsonObject.str("error") }.getOrNull()
                        ?: body.ifBlank { "HTTP ${resp.code}" }
                    onError(msg)
                    return
                }
                val stream = resp.body?.byteStream() ?: run {
                    onComplete()
                    return
                }
                val reader = BufferedReader(InputStreamReader(stream, Charsets.UTF_8))
                val dataBuffer = StringBuilder()
                var currentEventType: String? = null
                while (true) {
                    val line = reader.readLine() ?: break
                    when {
                        line.startsWith("event:") -> {
                            currentEventType = line.removePrefix("event:").trim()
                        }
                        line.startsWith("data:") -> {
                            val chunk = line.removePrefix("data:").trimStart()
                            if (dataBuffer.isNotEmpty()) dataBuffer.append('\n')
                            dataBuffer.append(chunk)
                        }
                        line.isEmpty() -> {
                            if (dataBuffer.isNotEmpty()) {
                                val rawText = dataBuffer.toString().trim()
                                dataBuffer.clear()
                                if (rawText == "[DONE]") {
                                    currentEventType = null
                                    break
                                }
                                runCatching {
                                    val obj = json.parseToJsonElement(rawText).jsonObject
                                    val evType = obj.str("type") ?: currentEventType ?: "message"
                                    onEvent(SseEvent(evType, obj))
                                }
                                currentEventType = null
                            }
                        }
                    }
                }
                if (dataBuffer.isNotEmpty()) {
                    val rawText = dataBuffer.toString().trim()
                    if (rawText != "[DONE]") {
                        runCatching {
                            val obj = json.parseToJsonElement(rawText).jsonObject
                            val evType = obj.str("type") ?: currentEventType ?: "message"
                            onEvent(SseEvent(evType, obj))
                        }
                    }
                }
                onComplete()
            }
        } catch (e: Exception) {
            if (!call.isCanceled()) {
                onError(e.message ?: "Koneksi streaming terputus.")
            } else {
                onComplete()
            }
        }
    }

    suspend fun generateTitle(prompt: String, reply: String, model: String): String? {
        val res = executeJson(
            "/api/title",
            "POST",
            buildJsonObject {
                put("message", prompt.take(400))
                put("reply", reply.take(400))
                put("model", ProviderCatalog.normalizeModelId(model))
            },
        )
        return res.data?.str("title")?.trim()?.ifEmpty { null }
    }

    suspend fun transcribeAudio(base64: String, mimeType: String): ApiCallResult<String> {
        val res = executeJson(
            "/api/transcribe",
            "POST",
            buildJsonObject {
                put("audio", base64)
                put("mimeType", mimeType)
            },
        )
        if (!res.ok) return ApiCallResult(false, error = res.error)
        return ApiCallResult(true, data = res.data?.str("text").orEmpty())
    }

    // ------------------------------------------------------------------
    // Workspace / Agent IDE
    // ------------------------------------------------------------------
    suspend fun fetchWorkspaceTree(taskId: String): List<IdeTreeItem> {
        val res = executeJson("/api/workspace/${encode(taskId)}/tree")
        val arr = res.data?.arr("items") ?: res.data?.arr("tree") ?: return emptyList()
        return arr.mapNotNull { el ->
            val o = el as? JsonObject ?: return@mapNotNull null
            val path = o.str("path") ?: return@mapNotNull null
            IdeTreeItem(
                path = path,
                type = o.str("type") ?: "file",
                size = o.long("size") ?: 0L,
                language = o.str("language") ?: guessLanguage(path),
            )
        }
    }

    suspend fun fetchWorkspaceFile(taskId: String, filePath: String): ApiCallResult<String> {
        val res = executeJson("/api/workspace/${encode(taskId)}/files?path=${encode(filePath)}")
        if (!res.ok) return ApiCallResult(false, error = res.error)
        return ApiCallResult(true, data = res.data?.str("content").orEmpty())
    }

    suspend fun saveWorkspaceFile(taskId: String, filePath: String, content: String): ApiCallResult<Unit> {
        val res = executeJson(
            "/api/workspace/${encode(taskId)}/files",
            "POST",
            buildJsonObject {
                put("path", filePath)
                put("content", content)
                put("type", "file")
            },
        )
        return if (res.ok) ApiCallResult(true, Unit) else ApiCallResult(false, error = res.error)
    }

    suspend fun createWorkspaceDir(taskId: String, dirPath: String): ApiCallResult<Unit> {
        val res = executeJson(
            "/api/workspace/${encode(taskId)}/files",
            "POST",
            buildJsonObject {
                put("path", dirPath)
                put("type", "dir")
            },
        )
        return if (res.ok) ApiCallResult(true, Unit) else ApiCallResult(false, error = res.error)
    }

    suspend fun renameWorkspaceFile(taskId: String, oldPath: String, newPath: String): ApiCallResult<Unit> {
        val res = executeJson(
            "/api/workspace/${encode(taskId)}/files/rename",
            "PATCH",
            buildJsonObject {
                put("oldPath", oldPath)
                put("newPath", newPath)
            },
        )
        return if (res.ok) ApiCallResult(true, Unit) else ApiCallResult(false, error = res.error)
    }

    suspend fun deleteWorkspaceFile(taskId: String, filePath: String): ApiCallResult<Unit> {
        val res = executeJson("/api/workspace/${encode(taskId)}/files?path=${encode(filePath)}", "DELETE")
        return if (res.ok) ApiCallResult(true, Unit) else ApiCallResult(false, error = res.error)
    }

    suspend fun runTerminalCommand(taskId: String, command: String): ApiCallResult<TerminalResult> {
        val res = executeJson(
            "/api/workspace/${encode(taskId)}/terminal",
            "POST",
            buildJsonObject { put("command", command) },
        )
        if (!res.ok) return ApiCallResult(false, error = res.error)
        val d = res.data ?: JsonObject(emptyMap())
        return ApiCallResult(
            true,
            TerminalResult(
                stdout = d.str("stdout").orEmpty(),
                stderr = d.str("stderr").orEmpty(),
                exitCode = d.int("exitCode") ?: 0,
            ),
        )
    }

    suspend fun runInlineAiEdit(
        filePath: String,
        code: String,
        instruction: String,
        model: String,
    ): ApiCallResult<String> {
        val res = executeJson(
            "/api/ide/inline-edit",
            "POST",
            buildJsonObject {
                put("filePath", filePath)
                put("code", code)
                put("instruction", instruction)
                put("model", ProviderCatalog.normalizeModelId(model))
            },
        )
        if (!res.ok) return ApiCallResult(false, error = res.error)
        val updated = res.data?.str("updatedCode") ?: res.data?.str("code") ?: res.data?.str("content")
        return if (!updated.isNullOrBlank()) {
            ApiCallResult(true, data = updated)
        } else {
            ApiCallResult(false, error = "Tidak ada perubahan kode dari AI.")
        }
    }

    suspend fun fetchPreviewResult(taskId: String, filePath: String?): ApiCallResult<PreviewResultData> {
        val res = executeJson(
            "/api/workspace/${encode(taskId)}/preview-result",
            "POST",
            buildJsonObject {
                if (!filePath.isNullOrBlank()) put("filePath", filePath)
            },
        )
        if (!res.ok) return ApiCallResult(false, error = res.error)
        val d = res.data ?: JsonObject(emptyMap())
        val lang = d.str("language") ?: guessLanguage(filePath.orEmpty())
        val isMobile = lang.lowercase() in setOf("dart", "flutter", "kotlin", "java", "swift")
        val stdout = d.str("stdout") ?: d.str("output").orEmpty()
        val stderr = d.str("stderr").orEmpty()
        val summary = d.str("summary") ?: d.str("title").orEmpty()
        return ApiCallResult(
            true,
            PreviewResultData(
                kind = when {
                    isMobile -> "mobile-ui"
                    d.str("mode") == "web" || lang == "html" -> "web-summary"
                    else -> "console"
                },
                languageLabel = lang.uppercase(),
                isMobileFrame = isMobile,
                stdout = stdout,
                stderr = stderr,
                exitCode = d.int("exitCode"),
                htmlPreviewTitle = d.str("title") ?: (filePath?.substringAfterLast('/') ?: "Pratinjau"),
                summary = summary,
            ),
        )
    }

    // ------------------------------------------------------------------
    // Memory & Skills
    // ------------------------------------------------------------------
    suspend fun fetchMemory(groupId: String = ""): MemorySummaryResponse {
        val q = if (groupId.isNotBlank()) "?groupId=${encode(groupId)}" else ""
        val res = executeJson("/api/memory$q")
        val d = res.data ?: return MemorySummaryResponse()
        val statsObj = d.obj("stats")
        val facts = d.arr("facts")?.mapNotNull { el ->
            val o = el as? JsonObject ?: return@mapNotNull null
            MemoryFactItem(
                id = o.str("id") ?: return@mapNotNull null,
                fact = o.str("fact").orEmpty(),
                source = o.str("source").orEmpty(),
                relation = o.str("relation").orEmpty(),
                target = o.str("target").orEmpty(),
                validAt = o.str("validAt").orEmpty(),
            )
        }.orEmpty()
        val episodes = d.arr("episodes")?.mapNotNull { el ->
            val o = el as? JsonObject ?: return@mapNotNull null
            MemoryEpisodeItem(
                id = o.str("id") ?: return@mapNotNull null,
                name = o.str("name").orEmpty(),
                preview = o.str("preview").orEmpty(),
                kind = o.str("kind") ?: "conversation",
                conversationId = o.str("conversationId"),
                updatedAt = o.str("updatedAt").orEmpty(),
            )
        }.orEmpty()
        return MemorySummaryResponse(
            stats = MemoryStats(
                facts = statsObj?.int("facts") ?: facts.size,
                episodes = statsObj?.int("episodes") ?: episodes.size,
            ),
            facts = facts,
            episodes = episodes,
        )
    }

    suspend fun deleteMemoryFact(id: String) = executeJson("/api/memory/fact/${encode(id)}", "DELETE")
    suspend fun deleteMemoryEpisode(id: String) = executeJson("/api/memory/episode/${encode(id)}", "DELETE")
    suspend fun clearAllMemory() = executeJson("/api/memory", "DELETE")

    suspend fun fetchSkills(): List<InstalledSkill> {
        val res = executeJson("/api/skills")
        val arr = res.data?.arr("skills") ?: return emptyList()
        return arr.mapNotNull { el ->
            val o = el as? JsonObject ?: return@mapNotNull null
            InstalledSkill(
                id = o.str("id") ?: return@mapNotNull null,
                name = o.str("name").orEmpty(),
                description = o.str("description").orEmpty(),
                category = o.str("category").orEmpty(),
                instructions = o.str("instructions"),
                installedAt = o.str("installedAt").orEmpty(),
                source = o.str("source") ?: "catalog",
                sourceUrl = o.str("sourceUrl"),
            )
        }
    }

    suspend fun installSkill(name: String, description: String, category: String, instructions: String): ApiCallResult<Unit> {
        val res = executeJson(
            "/api/skills/install",
            "POST",
            buildJsonObject {
                put("name", name)
                put("description", description)
                put("category", category)
                put("instructions", instructions)
            },
        )
        return if (res.ok) ApiCallResult(true, Unit) else ApiCallResult(false, error = res.error)
    }

    suspend fun deleteSkill(skillId: String) = executeJson("/api/skills/${encode(skillId)}", "DELETE")

    // ------------------------------------------------------------------
    // MCP Plugins
    // ------------------------------------------------------------------
    suspend fun fetchMcpPlugins(): List<McpPluginStatus> {
        val res = executeJson("/api/mcp/plugins")
        val arr = res.data?.arr("plugins") ?: return emptyList()
        return arr.mapNotNull { el ->
            val o = el as? JsonObject ?: return@mapNotNull null
            McpPluginStatus(
                id = o.str("id") ?: return@mapNotNull null,
                name = o.str("name").orEmpty(),
                mention = o.str("mention") ?: "@${o.str("id").orEmpty()}",
                searchAliases = o.arr("searchAliases")?.mapNotNull { it.jsonPrimitive.contentOrNull }.orEmpty(),
                category = o.str("category") ?: "@Productify",
                description = o.str("description").orEmpty(),
                authType = o.str("authType") ?: "oauth3p",
                oauthConfigured = o.bool("oauthConfigured") ?: false,
                connected = o.bool("connected") ?: false,
                accountLabel = o.str("accountLabel"),
                workspaceName = o.str("workspaceName"),
            )
        }
    }

    suspend fun getPluginOAuthUrl(pluginId: String): ApiCallResult<String> {
        val res = executeJson("/api/mcp/oauth/url/${encode(pluginId)}")
        val url = res.data?.str("url")
        return if (res.ok && !url.isNullOrBlank()) {
            ApiCallResult(true, data = url)
        } else {
            ApiCallResult(false, error = res.error ?: "OAuth plugin belum dikonfigurasi.")
        }
    }

    suspend fun disconnectPlugin(pluginId: String) =
        executeJson("/api/mcp/plugins/${encode(pluginId)}/disconnect", "POST", JsonObject(emptyMap()))

    suspend fun executeConfirmedMcp(pluginId: String, toolName: String, argsJson: String): ApiCallResult<String> {
        val parsedArgs = runCatching { json.parseToJsonElement(argsJson).jsonObject }.getOrDefault(JsonObject(emptyMap()))
        val res = executeJson(
            "/api/mcp/execute-confirmed",
            "POST",
            buildJsonObject {
                put("pluginId", pluginId)
                put("toolName", toolName)
                put("args", parsedArgs)
            },
        )
        return if (res.ok) {
            ApiCallResult(true, data = res.data?.str("result") ?: res.data?.toString().orEmpty())
        } else {
            ApiCallResult(false, error = res.error)
        }
    }

    // ------------------------------------------------------------------
    // Live Call
    // ------------------------------------------------------------------
    suspend fun fetchCallVoices(): List<CallVoiceOption> {
        val res = executeJson("/api/call/voices")
        val arr = res.data?.arr("voices") ?: return defaultCallVoices()
        val parsed = arr.mapNotNull { el ->
            val o = el as? JsonObject ?: return@mapNotNull null
            CallVoiceOption(
                id = o.str("id") ?: return@mapNotNull null,
                name = o.str("name").orEmpty(),
                gender = o.str("gender") ?: "female",
                tone = o.str("tone").orEmpty(),
                accent = o.str("accent").orEmpty(),
                sampleText = o.str("sampleText").orEmpty(),
            )
        }
        return parsed.ifEmpty { defaultCallVoices() }
    }

    suspend fun sendLiveCallTurn(
        audioBase64: String,
        mimeType: String,
        voiceId: String,
        mood: String,
        pace: String,
        engine: String,
        model: String,
        history: List<Pair<String, String>>,
    ): LiveCallTurnResponse {
        val res = executeJson(
            "/api/call/turn",
            "POST",
            buildJsonObject {
                put("audio", audioBase64)
                put("mimeType", mimeType)
                put("voiceId", voiceId)
                put("mood", mood)
                put("pace", pace)
                put("engine", engine)
                put("model", ProviderCatalog.normalizeModelId(model))
                put("history", buildJsonArray {
                    history.takeLast(8).forEach { (role, text) ->
                        add(buildJsonObject {
                            put("role", role)
                            put("content", text)
                        })
                    }
                })
            },
        )
        if (!res.ok) return LiveCallTurnResponse(error = res.error)
        val d = res.data ?: JsonObject(emptyMap())
        val audioB64 = d.str("audioBase64") ?: d.str("audio")
        val audioBytes = audioB64?.let { raw ->
            val clean = raw.substringAfter(",", raw)
            runCatching { Base64.decode(clean, Base64.DEFAULT) }.getOrNull()
        }
        return LiveCallTurnResponse(
            transcript = d.str("transcript") ?: d.str("userText").orEmpty(),
            replyText = d.str("reply") ?: d.str("text").orEmpty(),
            audioBytes = audioBytes,
            audioMimeType = d.str("audioMimeType") ?: d.str("mimeType") ?: "audio/mpeg",
        )
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------
    private fun encodeAttachments(items: List<AttachmentItem>): JsonArray = buildJsonArray {
        items.forEach { a ->
            add(buildJsonObject {
                put("id", a.id)
                put("name", a.name)
                put("mimeType", a.mimeType)
                put("size", a.size)
                put("data", a.data)
                put("isText", a.isText)
            })
        }
    }

    private fun parseSubscription(o: JsonObject): SubscriptionStatus = SubscriptionStatus(
        isPremium = o.bool("isPremium") ?: false,
        planId = o.str("planId"),
        activatedAt = o.long("activatedAt"),
        expiresAt = o.long("expiresAt"),
        remainingMs = o.long("remainingMs") ?: 0L,
        maxContextTokens = o.int("maxContextTokens") ?: if (o.bool("isPremium") == true) 3_000_000 else 1_000_000,
        geminiLocked = o.bool("geminiLocked") ?: (o.bool("isPremium") != true),
        paymentGatewayConfigured = o.bool("paymentGatewayConfigured") ?: true,
    )

    private fun parseBillingOrder(o: JsonObject): BillingOrder = BillingOrder(
        orderId = o.str("orderId") ?: o.str("id").orEmpty(),
        paymentMethod = o.str("paymentMethod") ?: "Qris",
        nominal = o.long("nominal") ?: 50_000L,
        adminFee = o.long("adminFee") ?: 0L,
        totalAmount = o.long("totalAmount") ?: o.long("nominal") ?: 50_000L,
        status = o.str("status") ?: "pending",
        providerTransactionId = o.str("providerTransactionId"),
        qrUrl = o.str("qrUrl"),
        qrisImage = o.str("qrisImage"),
        paymentUrl = o.str("paymentUrl"),
        createdAt = o.long("createdAt") ?: System.currentTimeMillis(),
        paidAt = o.long("paidAt"),
    )

    private fun defaultCallVoices(): List<CallVoiceOption> = listOf(
        CallVoiceOption("gadis", "Gadis", "female", "Hangat & Natural", "Indonesia"),
        CallVoiceOption("ardi", "Ardi", "male", "Tenang & Profesional", "Indonesia"),
        CallVoiceOption("nova", "Nova", "female", "Cepat & Energik", "Global"),
        CallVoiceOption("orion", "Orion", "male", "Dalam & Jelas", "Global"),
    )

    private fun guessLanguage(path: String): String {
        return when (path.substringAfterLast('.', "").lowercase()) {
            "kt", "kts" -> "kotlin"
            "java" -> "java"
            "dart" -> "dart"
            "cpp", "cc", "cxx", "hpp" -> "cpp"
            "c", "h" -> "c"
            "py" -> "python"
            "ts", "tsx" -> "typescript"
            "js", "jsx" -> "javascript"
            "html", "htm" -> "html"
            "css" -> "css"
            "json" -> "json"
            "xml" -> "xml"
            "yaml", "yml" -> "yaml"
            "md" -> "markdown"
            else -> "text"
        }
    }

    private fun encode(v: String): String = URLEncoder.encode(v, "UTF-8")
}

// Convenient safe JsonObject accessors shared by ViewModel SSE parser
fun JsonObject.str(key: String): String? {
    val el = this[key] ?: return null
    if (el is JsonNull) return null
    return (el as? JsonPrimitive)?.contentOrNull
}

fun JsonObject.bool(key: String): Boolean? {
    val el = this[key] ?: return null
    return (el as? JsonPrimitive)?.booleanOrNull
}

fun JsonObject.int(key: String): Int? {
    val el = this[key] ?: return null
    return (el as? JsonPrimitive)?.intOrNull
}

fun JsonObject.long(key: String): Long? {
    val el = this[key] ?: return null
    return (el as? JsonPrimitive)?.longOrNull
}

fun JsonObject.obj(key: String): JsonObject? {
    val el = this[key] ?: return null
    return el as? JsonObject
}

fun JsonObject.arr(key: String): JsonArray? {
    val el = this[key] ?: return null
    return el as? JsonArray
}
