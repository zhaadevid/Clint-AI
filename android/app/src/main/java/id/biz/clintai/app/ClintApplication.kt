package id.biz.clintai.app

import android.app.Application
import com.google.firebase.FirebaseApp
import id.biz.clintai.app.data.auth.FirebaseAuthRepository
import id.biz.clintai.app.data.local.ClintPreferencesStore
import id.biz.clintai.app.data.media.VoiceRecorderManager
import id.biz.clintai.app.data.remote.ClintApiClient
import id.biz.clintai.app.data.repository.ClintRepository

class ClintApplication : Application() {
    lateinit var repository: ClintRepository
        private set
    lateinit var voiceRecorder: VoiceRecorderManager
        private set

    override fun onCreate() {
        super.onCreate()
        // Initializes Firebase automatically if app/google-services.json is present
        runCatching { FirebaseApp.initializeApp(this) }

        val authRepo = FirebaseAuthRepository(this)
        val localStore = ClintPreferencesStore(this)
        val apiClient = ClintApiClient(tokenProvider = { authRepo.getIdToken(false) })
        repository = ClintRepository(authRepo, localStore, apiClient)
        voiceRecorder = VoiceRecorderManager(this)
    }
}
