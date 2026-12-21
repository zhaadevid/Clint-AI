package id.biz.clintai.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import id.biz.clintai.app.core.theme.ClintTheme
import id.biz.clintai.app.ui.navigation.ClintNavHost
import id.biz.clintai.app.ui.viewmodel.MainViewModel

class MainActivity : ComponentActivity() {
    private val app by lazy { application as ClintApplication }
    private val viewModel by viewModels<MainViewModel> {
        MainViewModel.Factory(app.repository, app.voiceRecorder)
    }

    private var authCallbackTrigger by mutableIntStateOf(0)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        handleDeepLink(intent)

        setContent {
            val state by viewModel.state.collectAsState()
            ClintTheme(darkTheme = state.preferences.theme == "dark") {
                ClintNavHost(
                    viewModel = viewModel,
                    authCallbackTrigger = authCallbackTrigger,
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleDeepLink(intent)
    }

    private fun handleDeepLink(intent: Intent?) {
        val data = intent?.data ?: return
        val isCallback = (data.scheme == "clintai" && data.host == "auth" && data.path?.startsWith("/callback") == true) ||
            (data.scheme == "https" && data.host == "clintai.biz.id" && data.path?.startsWith("/auth/callback") == true)
        if (isCallback) {
            authCallbackTrigger++
        }
    }
}
