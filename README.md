# マエダ Alert（配布用ランチャー）

マエダ電気工事の防災・緊急連絡アプリ「マエダ Alert」を、ホーム画面アイコン付きで開くためのページです。
本体は Google Apps Script 上で動いています（このリポジトリは表紙とアイコンのみ）。

- 配布URL: `https://maeda-denki.github.io/maeda-alert/?u=個人キー`
- 仕組みは「マエダ Share Note」(kizuki) と同じ iframe 方式

## セキュリティ＝この中に秘密は無い（2026-09-22 記載）

- `index.html` の `FB_CONFIG.apiKey`（`AIza…`）は **Firebase の Web 用 API キー＝公開して使う前提の「識別子」** で、秘密鍵ではありません。Google 公式「Firebase 関連の API でのみ使用する場合は、コードに Firebase API キーを含めても問題ありません」（https://firebase.google.com/docs/projects/api-keys?hl=ja ）。
- ただし **Google Cloud 側で制限をかけて運用する**：アプリの制限＝HTTP リファラー `https://maeda-denki.github.io/*`／API の制限＝Firebase Installations API・FCM Registration API・Firebase Management API・Cloud Logging API（同ページ FAQ「制限付きの Firebase API キーで必要な API」）。
- `VAPID_KEY` はウェブプッシュの**公開鍵**（公開して使うもの）。GAS の URL も公開情報。
- **本当の秘密**（管理パス・FCM のサービスアカウント鍵。LINE をやめるまでは LINE のトークン・Webhook キーも）は GAS のスクリプトプロパティに置き、このリポジトリにも GAS 正本リポジトリにも入れない。
- 配布v10（2026-09-24）で、LINE の中で開く仕組み（LINE の部品の読み込み）をやめた。前に LINE へ流した古いリンクから来たときは、`index.html` の `boot()` が元の引数（`?cast=` など）を取り出して本体へ渡す。
- 配布v11（2026-12-05・点検の直し）で、通知（🔔）の橋渡しの受け口に番を置いた。返事をするのは、①このページがいちばん外側で開かれている、②送り元が、このページが開いた本体の枠（`#app`）かその中の枠、③送り元の origin が本体（`script.google.com`・`…googleusercontent.com`）の物、の 3 つがそろった時だけ。返事は `'*'` でなく、確かめた origin だけへ返す。前は、このページを開いたほかのサイトが、通知の許可の状態と通知の宛先を読めた（個人キーは前から渡していない）。確かめ方：`node --test test/*.test.cjs`（外へはつながない）。
- GitGuardian・GitHub secret scanning がこのキーを検出したら、「公開前提・制限済み」として閉じてよい（2026-09-21 GitGuardian 検出→本項を記載）。

