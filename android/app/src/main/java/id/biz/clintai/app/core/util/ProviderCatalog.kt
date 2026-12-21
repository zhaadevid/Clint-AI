package id.biz.clintai.app.core.util

import androidx.annotation.DrawableRes
import id.biz.clintai.app.R
import id.biz.clintai.app.domain.model.ModelOption

data class ProviderAgentUi(
    val id: String,
    val name: String,
    val planRequired: Boolean,
    @DrawableRes val iconRes: Int,
)

object ProviderCatalog {
    // Only displays provider names and brand icons — never internal model IDs
    val agents: List<ProviderAgentUi> = listOf(
        ProviderAgentUi(
            id = "qwen",
            name = "Qwen",
            planRequired = false,
            iconRes = R.drawable.ic_provider_qwen,
        ),
        ProviderAgentUi(
            id = "gemini",
            name = "Gemini",
            planRequired = true,
            iconRes = R.drawable.ic_provider_gemini,
        ),
        ProviderAgentUi(
            id = "meta",
            name = "Meta",
            planRequired = false,
            iconRes = R.drawable.ic_provider_meta,
        ),
        ProviderAgentUi(
            id = "deepseek",
            name = "DeepSeek",
            planRequired = true,
            iconRes = R.drawable.ic_provider_deepseek,
        ),
        ProviderAgentUi(
            id = "glm",
            name = "GLM",
            planRequired = true,
            iconRes = R.drawable.ic_provider_glm,
        ),
    )

    val defaultModels: List<ModelOption> = agents.map { a ->
        ModelOption(
            id = a.id,
            label = a.name,
            provider = when (a.id) {
                "gemini" -> "built-in"
                "deepseek", "glm" -> "orcarouter"
                else -> "xkiro"
            },
            ownedBy = a.id,
            vision = a.id != "deepseek" && a.id != "glm",
            locked = a.planRequired,
            description = a.name,
        )
    }

    fun isPlanModelId(modelId: String?): Boolean {
        val lower = (modelId ?: "").trim().lowercase()
        return lower == "gemini" || lower.contains("gemini") ||
            lower.contains("helium") || lower.contains("hydrogen") ||
            lower == "deepseek" || lower.contains("deepseek") ||
            lower == "glm" || lower.contains("glm") || lower.contains("z-ai/")
    }

    fun normalizeModelId(raw: String?): String {
        val lower = (raw ?: "").trim().lowercase()
        return when {
            lower == "deepseek" || lower.contains("deepseek") -> "deepseek"
            lower == "glm" || lower.contains("glm") || lower.contains("z-ai/") -> "glm"
            lower == "gemini" || lower.contains("gemini") || lower.contains("helium") || lower.contains("hydrogen") -> "gemini"
            lower.contains("meta") || lower.contains("muse") || lower.contains("llama") -> "meta"
            else -> "qwen"
        }
    }

    fun agentById(modelId: String?): ProviderAgentUi {
        val id = normalizeModelId(modelId)
        return agents.firstOrNull { it.id == id } ?: agents.first()
    }
}
