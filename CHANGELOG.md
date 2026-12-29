# Changelog

## 0.5.0

- **破壊的変更（Android）**: 利用アプリは AGP 9.4.0 以上、Gradle 9.6.0 以上、Kotlin 2.5.0、compileSdk 37.2 が必要。本ライブラリの `compileSdk` も 37.2 に上げた。AGP 9.4.0 未満では構成時に「feedpulse-rn は AGP 9.4.0 以上が必要」で失敗する。RN 0.88 / 0.89 のテンプレート既定のままでは入らない。
- `pickTarget` が 10 分以内に決着しないときは `native_error` で失敗させ、選択中のロックを解除する。
- `configure` を差し替えた後に、古いクライアントが共有ストアの新しい config を巻き戻さないように修正。
- iOS: `generateAssertion` の一時的な失敗で保存済みの App Attest 鍵を破棄しない（`DCError.invalidKey` のときだけ再生成）。
- HTTP 429（`quota_exceeded` を除く）は応答本文の形式に関係なく `rate_limited` として再送する。
- iOS: UserDefaults 利用の Privacy Manifest（`PrivacyInfo.xcprivacy`、CA92.1）を pod に同梱。
- ネイティブ SDK の推奨版を iOS `Feedpulse` 0.4.0、Android `feedpulse-picker` 0.5.0 に更新（README / `android/build.gradle`）。
- 並行する `refreshConfig` で、後から完了した古い成功応答が、新しい要求の失敗状態（`isStale` / `lastError`）を消さないように修正。

## 0.4.0

- URL 形（`http(s)://`・`/` 始まり）の `target.screen` を 512 超で省かず、2048 まで切らずに送るように修正（サーバーのマスク後に 512 に切られる）。2048 を超えるときは `screen` だけを省く。ネイティブ SDK が切った `pickTarget` の `screen` オプションは、空白や制御文字を整えた後に切られた場合も含め、切る前の値に戻す。
- `feedpulse-react-native.podspec` の `Feedpulse` 依存の下限を `0.1.1` から `0.3.0` に変更。
- Android の依存を更新。`com.feedpulse:feedpulse-picker` を `0.1.1` から `0.4.0`、`com.google.android.play:integrity` を `1.5.0` から `1.6.0` に変更し、`compileSdkVersion` を 34 から 36 に変更。利用アプリも Kotlin 2.5.0 が必要（README の導入手順を参照）。
- `sanitizeTarget`（`submit` の `target` を含む）が、128 文字を超える `id` を持つ target を丸ごと捨てず、`id` だけを省いて `path` などを残すように修正（Web ウィジェットと同じ挙動）。
- リポジトリの移管に合わせ、`package.json` の `repository` と podspec の `homepage` / `source` を `stargazy-xyz/feedpulse-rn` に変更。

## 0.3.0

- 送信に `context.app`（`version` / `build` / `environment` / `sdk`）を載せる。iOS / Android のネイティブモジュールがアプリのバージョン・ビルドを読み、`configure` の `appVersion` / `appBuild` / `environment` で上書き・指定できる。`sdk` は常に `react-native`。
- `DEFAULT_RETRY_POLICY.maxRetries` を 3 から 2 に変更。送信は初回と合わせて最大 3 回試行する（iOS と同じ）。
- `validateFields` が `image` / `file` ブロックのアップロード ID（小文字 UUID の配列）の形式・重複・個数（`maxFiles`）を検証する（サーバーと同じ規則）。
- Android の Play Integrity の Cloud プロジェクト番号を、AndroidManifest の `<meta-data android:name="dev.feedpulse.CLOUD_PROJECT_NUMBER">` で指定できるようにした。
- `validateFields` / `submit` が、項目定義に無いキーをエラー（`invalid_fields`）にせず無視し、送信内容から除くように修正（サーバーと同じ挙動）。
- `short_text` / `long_text` の `maxLength` 省略時に既定上限（200 / 5000）を適用。`email` は `maxLength` を見ず、サーバーと同じく `invalid_email` で判定する。
- `pickTarget` の `screen` オプションも他の項目と同じサニタイズ（制御文字除去・trim・512 上限・http / https 以外の scheme 除外）を通す。
- `configure` が query / fragment を含む `baseUrl` を拒否する。
- `peerDependencies` に下限（`react >=18.2.0`、`react-native >=0.74.0`）を設定。
- `feedpulse-react-native.podspec` の `Feedpulse` 依存の下限を `0.1.1` に明記。
- Android の `pickTarget` が不正なオプション（`labelMaxLength` が数値以外・非整数、`screen` が文字列以外）で Promise を reject しないまま残る問題を修正。`invalid_options` で reject し、UI スレッド内・結果コールバック内の例外も `pick_failed` で reject する（JS 側では `native_error`）。
- `configure` の `baseUrl` 検証を修正。`http://localhost:80@attacker.example` のように URL の認証情報でローカルホスト判定を回避できた問題を、URL 全体の検証（認証情報・バックスラッシュ・空白・不正なポートの拒否）に変更。
- 開発用: lint を oxlint（型認識あり）に、TypeScript を 7 系に、Jest の変換を `@swc/jest` に更新（SDK の公開 API に変更なし）。
- `target.id` の上限を 200 から 128 に修正（feedpulse-web の `MAX_TARGET_ID` に合わせる。超過するとサーバーが target ごと捨てる）。

## 0.2.0

- SDK 本体を追加（ヘッドレス、UI なし）。`configure` / `identify` / `refreshConfig` / `submit`、`FeedpulseClient`。
- アプリ証明を追加。iOS は App Attest、Android は Play Integrity。既存のネイティブモジュール（`FeedpulsePicker`）に `environment` / `attest` / `commitAttestation` / `resetAttestation` / `storeRead` / `storeWrite` を追加。iOS / Android SDK の新 API には依存しない。Android は `com.google.android.play:integrity:1.5.0` に依存する。iOS は DeviceCheck / CryptoKit をリンクする。
- `POST /v1/native/challenge` → `POST /v1/native/session` でセッションを取得（900 秒。期限の 60 秒前に取り直し）。
- `GET /v1/config` の取得とローカル保存（iOS: UserDefaults、Android: SharedPreferences。失敗時は前回値、`isStale`）。
- 項目定義に基づくクライアント側の入力検証（`validateFields`）。
- `POST /v1/submit`: 冪等キー（SDK が生成）、再送（最大 3 回、指数バックオフ、429 は `Retry-After`）、`context.auto.target` / `context.custom` / `context.identity`。
- エラーを契約のエラーコードにマップした `FeedpulseError` を追加。
- 契約 fixture（feedpulse-web の `packages/shared/src/native/fixtures/contract.json`）を読む単体テストを追加。
- 既存の `pickTarget` / `cancelPickTarget` / `sanitizeTarget` は変更なし。
- 実機の App Attest / Play Integrity は未検証（ネイティブ実装は書いたが、実機・実サーバーでの疎通は手作業で確認が必要）。

## 0.1.0

- 該当箇所ピッカーのブリッジ（`pickTarget` / `cancelPickTarget`、target サニタイザ）を追加。
