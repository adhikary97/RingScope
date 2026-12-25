# Getting the 32-byte auth key of your own ring

The ring only accepts auth handshakes whose CMAC is computed with **its own** personal key. That key is
negotiated on first pairing between the ring and the official Oura app and then stored **both in the
ring** and **in the app**. You cannot extract it from the ring — so it has to come from the app.

This is the only hard step at first setup. After that, never again.

## Why no iPhone tool

On iOS the key lives in the Oura app's keychain, isolated by the app sandbox. **Without a jailbreak, no
other app can read another app's keychain entries.** A tool that runs in normal iOS cannot, in principle,
read the key. That's why no iPhone-side extractor ships here.

## Recommended path: rooted Android emulator

No extra hardware needed; the extraction takes about an hour.

### What you need

- A Mac or PC
- An Android emulator image **with root** (many free and paid options; any AOSP-based image with root shell works)
- The official Oura app as APK (grab whatever version is current from an APK source of your choice; the
  recipient finds the current version fastest themselves)
- **Your ring, your Oura login credentials**

### Steps

1. **Start the emulator and root it** (many rooted AOSP images ship this way, some emulator products offer it as a
   switch).
2. **Get Bluetooth from the emulator to the ring**: on VirtualBox, pass a USB BT dongle through; on
   a Bluetooth-capable emulator or forward the host BT adapter. **Important**: the app must actually see and pair the
   ring — that pairing is the moment the auth key gets negotiated.
3. **Install the Oura app, log in, pair your ring** as usual.
4. Once the ring is shown as "connected" (firmware displayed, sync running), close the Oura app.
5. **Copy the app database via ADB root**:
   ```bash
   adb root
   adb pull /data/data/com.ouraring.oura /tmp/oura_app_data
   ```
   That folder holds several Realm files and XML preferences.
6. **Find the auth key**. Two candidate locations:
   - `/tmp/oura_app_data/shared_prefs/*.xml` — search for `authKey`, `deviceAuthKey`, `ring_key`,
     `accountManager`. The key is 32 bytes, usually hex- or base64-encoded.
   - `/tmp/oura_app_data/files/*.realm` — Realm database. Open it with the `realm-studio` CLI or a
     Realm reader in Python (`realm-object-server`, `realmdb`) and look for the `Device` class (field
     `auth_key` or similar). The field name shifts between app versions — so XML grep is the faster first
     attempt.
7. **Enter the key in the app**: In Ring Reader go to `Settings → Ring → Auth key`, paste 64 hex chars
   (32 bytes). Without it the ring refuses the connection.

### Verification

On the next sync the auth handshake in the sync log should read:

```
… AUTH OK ✅ — the ring accepts our key!
```

If instead you get "AUTH FAILED", the key is wrong or belongs to a different ring — extract again.

## Other paths

### 1. Real rooted Android device

If you already have a rooted Android phone: steps 3–7 above,
directly on the phone. **No security benefit over the emulator.**

### 2. Read an iPhone backup

If your iPhone makes encrypted iTunes backups (Finder → "Encrypt local backup"), the Oura app's keychain
comes along in the backup. With a backup reader like `iphone-backup-decrypt` (Python) and your backup
password you can extract the keychain store and find the `com.ouraring.oura` entry.

- Advantage: no root, no emulator, no second account.
- Disadvantage: tied to your backup password, many backup readers are cranky on newer iOS versions.

### 3. iPhone jailbreak

For the usual jailbreaks (unc0ver, checkra1n, palera1n) there's `keychain-dumper`. The key is on the
table in two minutes. But jailbreaks carry their own risks (security, warranty) — only if you're
familiar with them anyway.

### 4. BLE sniffing (does NOT work)

Tempting to sniff the first handshake with a BLE analyser and derive the key. That does **not** work:
what you see is a nonce and a CMAC. CMAC is a message-authentication-code — you cannot recover the key
from the output, otherwise CMAC would be broken. Waste of time.

## Can you ship a script for this?

In principle yes — a small Python script that pulls the relevant files after ADB root and finds the key
location automatically. Why it is **not** included here:

- The exact storage location and serialisation format of the key **change between Oura app versions**
  (Realm schema migration). A hard-coded script would break on the next Oura app update and leave the
  recipient in the dark.
- The XML-grep + hexdump route is so short (five lines of ADB) that an extra script saves little time.

If you want to, build your own extractor — the steps above are everything you need.
