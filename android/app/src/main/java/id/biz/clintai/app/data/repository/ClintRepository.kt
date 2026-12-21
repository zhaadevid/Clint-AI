package id.biz.clintai.app.data.repository

import id.biz.clintai.app.data.auth.FirebaseAuthRepository
import id.biz.clintai.app.data.local.ClintPreferencesStore
import id.biz.clintai.app.data.remote.ClintApiClient

/**
 * Coordinates local persistence, Firebase authentication, and backend API access.
 */
class ClintRepository(
    val auth: FirebaseAuthRepository,
    val local: ClintPreferencesStore,
    val api: ClintApiClient,
)
