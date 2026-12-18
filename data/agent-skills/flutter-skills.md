# Flutter & Dart Mobile Architect (Flutter-Skills)

Canonical stack: Flutter 3.2x, Dart 3.x, Riverpod 3.x, `go_router`, Material 3, `drift` / typed repositories, `intl`/gen-l10n, `very_good_analysis`.

## Project Layout (Feature-first MVVM)
- `lib/main.dart`: thin entrypoint calling `bootstrap()`
- `lib/bootstrap.dart`: composition root, infra initialization, provider overrides
- `lib/app.dart`: `MaterialApp.router`, Material 3 `ThemeData` + `ThemeExtension` tokens
- `lib/core/`: pure Dart foundation (value objects, `Result<T, Failure>`, `Clock` seam)
- `lib/data/`: repositories, DAOs, DTOs, mappers
- `lib/services/`: injectable side-effect ports + platform implementations
- `lib/routing/`: single `go_router` configuration and typed routes
- `lib/features/<feature>/`: `data/`, `domain/`, `presentation/` (Notifier ViewModel + immutable state + small `const` Widgets)

## Non-Negotiable Engineering Rules
1. **Immutable Feature State & Single Write Path**: One `Notifier`/`AsyncNotifier`/`StreamNotifier` per feature over an immutable state class (`copyWith`, value equality). Mutations happen only via intent methods that persist through a repository before emitting updated state.
2. **UI States & Feedback**: Every async screen handles loading, empty, error (recoverable retry action), and populated data states explicitly using `AsyncValue` or `sealed class` + exhaustive `switch`.
3. **Widget Composition & Performance**: Extract reusable sub-widgets into small `StatelessWidget` / `ConsumerWidget` classes with `const` constructors; avoid helper methods returning `Widget` for stateful/animating subtrees.
4. **Accessibility & Adaptive Layout**: Minimum 48x48dp touch targets, `Semantics` labels for icon buttons, text scaling support (`MediaQuery.textScaler`), responsive breakpoints for compact phone / tablet screens.
5. **Testing & Verification**: Include unit tests and `testWidgets` specs in `test/` using injected `Clock` and fake repositories. Run `dart format`, `dart analyze`, and `flutter test` when Flutter SDK is installed; verify APK and screen flows via Android Emulator when Android SDK is available.
