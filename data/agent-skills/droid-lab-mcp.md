# Android Emulator Automation (DroidLab)

Enables AI-driven Android emulator lifecycle management and interactive mobile UI verification:
- `env_status` / `env_list` / `device_state`: check Android SDK, ADB, emulator processes, and AVD list
- `env_start` / `env_stop` / `reboot_emulator` / `adb_restart`: boot or recover Android emulator
- `system_images_list` / `list_devices` / `avd_create`: discover or provision AVDs
- `install_apk` / `open_app` / `close_app` / `app_list`: install and launch Android/Flutter APKs
- `screenshot` / `ui_dump` / `wait_for`: capture screen images and inspect native UI bounds
- `tap` / `swipe` / `scroll` / `text` / `key`: drive device UI interactions
- `logcat` / `shell`: inspect device runtime logs and properties
