# whitespace-squeezer 構築レポート（チケット215）

- slug: u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36
- ブランチ: maint/whitespace-squeezer-build-215
- 状態: **完了**（構築・自作ケース検証まで。**bundle 作成・kit check・署名つき submit は後続の提出チケットの担当**で、このチケットでは行っていない）
- 構築コミット SHA: `0a473383460315202fc73bcb6a9648f387d5175c`（提出物 main.ts / LICENSE / README.md の最終状態）。この後のコミットはこのレポートの更新だけで、提出物は変えていない

## 段階記録

### 0. 前提確認
- worktree の HEAD `3dae4e5 Initial commit`、ファイルは README.md のみ（LICENSE なし）。リポジトリに CLAUDE.md は無い。
- setup214: `~/claude-queue/results/214.result.md` が status: done / pushed: yes / verdict PASS。
- `/usr/local/bin/gh auth status`: `Logged in to github.com account shin9898 (keyring)`、Active account: true（トークン行は除外して確認）。
- `node --version`: `v22.18.0`（22 系。採点側は Node.js 22.23.4 / node:22-slim。どちらも .ts の型除去が既定で有効）。
- bundle 素材 `~/claude-queue/assets/makefun/prompt-free0.txt` と `redact.txt`: `test -e` で存在のみ確認（中身は開いていない）。

### 1. 資格情報
- `~/claude-queue/.makefun/credentials`: `test -e` で存在のみ確認 → exists。中身は開いていない。

### 2. requirements
- `GET https://make.fun/api/competitions/<slug>/requirements` → HTTP 200
- competition.status: `open`
- entry_fee: `null`（参加費 $0、統括確認と一致）
- deadlines.entries_close: `2026-12-28T11:00:00.000Z`（= 2026-12-28 20:00 JST、締切前）
- `how_to_submit.readme_template`: あり（バッジ3つ＋bounty リンク。下の「README」節）
- 取得物はリポジトリ外 `~/claude-queue/artifacts/whitespace-squeezer-215/`（req.json, kitapi.json, kit.tgz, kit/）

### 3. kit 再取得と bundle_sha256 照合
- `GET https://make.fun/c/<slug>/kit` → HTTP 200、application/gzip（kit.tgz の sha256: `87a4664683e88386c6767ef096437ac896153972c52235e75443160e7398051f`）

| 取得元 | bundle_sha256 |
|---|---|
| kit 側 `kit.json` | `da290be0c446eb3ba621b7efadb8a7fb29c482f1a4fe6974907c458345462ca7` |
| kit 側 `competition.yaml` 冒頭コメント | `da290be0c446eb3ba621b7efadb8a7fb29c482f1a4fe6974907c458345462ca7` |
| サイト側 `GET /api/competitions/<slug>/kit` | `da290be0c446eb3ba621b7efadb8a7fb29c482f1a4fe6974907c458345462ca7` |
| サイト側 requirements `escrow.hashes.rules_sha256` | `da290be0c446eb3ba621b7efadb8a7fb29c482f1a4fe6974907c458345462ca7` |

→ **一致**。受付中・締切前・entry_fee null のため続行した。

### 4. 入出力形式の根拠（kit を正とした）
kit にスターター（雛形コード）は同梱されていない（`program/scorer/` は採点側、`cli/` は CLI、`harness/` はハッシュとソース）。形式は kit の `competition.yaml`（rules と「The task」節）と `examples/` で確定できたため、止めずに進めた。

| 項目 | ブリーフ（description） | kit（competition.yaml rules / The task） | 採用 |
|---|---|---|---|
| エントリポイント | 記載なし | リポジトリ直下 `main.ts` を Node.js 22 で `node main.ts`。リポジトリは /bot、cwd はリポジトリではない。組み込みモジュールのみ。子プロセス禁止 | kit どおり |
| 入力 | コマンドライン引数1つ（ファイルパス） | **引数なし。`/input/<id>.in`（/input の唯一のファイル）を読む** | kit: /input を列挙 |
| 出力 | 標準出力 | **`/output/<id>.out`。標準出力は答えではない**（1 MiB 超の stdout/stderr は失敗） | kit: ファイル出力 |
| 空白の定義 | spaces or tabs | U+0020 と U+0009 だけ。VT・FF・NBSP・Unicode 空白・BOM・U+2028 等は通常文字 | 0x20/0x09 だけを空白とする |
| 行末 | \n | LF だけ。CR は入力に無い | 0x0A だけ |
| 末尾改行・空ファイル | 改行の増減なし | 入力が LF で終わる時だけ出力も LF で終わる。空入力は 0 バイトのファイルを必ず書く | 改行はそのままコピー、空でもファイルを書く |
| 比較 | — | バイト単位で完全一致。2回実行で同じバイト | 決定的な1パス |

公開例（`examples/input/*.in` → `examples/reference/*.out`）: ex1-brief, ex2-brief（答え訂正版、空行2つを維持）, ex3-edges（BOM 始まり、末尾空行3つ）, ex4-edges（空行始まり、末尾が空白だけの行で LF なし）, ex5-long-runs（20万文字の run ×2）, p1-practice（2.8 MB）。

### 5. 実装
- `main.ts`（1,258 バイト、`node:fs` のみ、依存なし）: `readdirSync('/input')[0]` で入力ファイル名を得て `readFileSync` で Buffer として読み、1パスでその Buffer 自身に詰めて書き戻し（読み位置 ≥ 書き位置なので in-place で安全）、`subarray(0, len)` を `/output/<id>.out` に `writeFileSync` する。
- 状態は2つの整数だけ: `text`（この行に非空白がもう出た）と `pend`（内容のあとに空白 run があり、次の非空白の前に空白1つを出す）。空白（0x20/0x09）は `pend = text`、LF は LF を書いて両方 0、それ以外は必要なら空白1つを書いてからそのバイトを書く。行頭の run は `text = 0` なので捨てられ、行末・EOF 直前の run は `pend` が出力されないまま消える。
- 速度のための選択（kit の参考値: regex の reference 0.53 s、Buffer→Buffer の1パス 0.24 s）:
  - バイト単位で処理し、文字列へのデコード（UTF-8/latin1）も正規表現も使わない。UTF-8 の多バイト文字のバイトは全て ≥ 0x80 なので、0x09/0x0A/0x20 と取り違えない。
  - 出力用の Buffer を別に確保せず in-place に詰める（確保・コピーを1回省く）。
  - ファイル全体を1回で読むので、チャンク境界の持ち越しバグ（kit が列挙する誤実装の多く）が原理的に起きない。最大のテストは 8.7 MB、メモリ上限 1024 MB に対して十分小さい。
  - run の長さに比例する処理だけなので、20万文字の run でも二乗にならない。
  - 子プロセス・worker・WebAssembly は使っていない（kit の禁止事項）。
- 速度実測（ローカル Mac、参考値）: p1-practice を3回つないだ 8.4 MB で、CPU 時間（user+sys、7回の中央値）が null エントリ 56.3 ms、main.ts 88.9 ms、**差 32.6 ms**。stderr への出力（型除去の警告など）は無かった。
- `LICENSE`: MIT、先頭に `SPDX-License-Identifier: MIT` 行（1,095 バイト）。著作権者は GitHub login `shin9898`。

#### エントリポイントと README の書き方（R11 / 167 の教訓）
`main.ts` と `README.md` の内容は、書く前にも書いた後にもツール結果（cat・読み返し・コマンド出力）に表示していない。どちらも Write/Edit の2段に分けて書いた。
- main.ts: 1. Write: ヘッダコメント、`node:fs` の読み込み、/input の唯一のファイルを読む行 → 2. Edit: `squeeze` 関数と /output への書き出し
- README.md: 1. Write: 見出しとバッジ3行 → 2. Edit: 説明・Run it・フッタ

検証は、リポジトリ外の `~/claude-queue/artifacts/whitespace-squeezer-215/test/run.py` が main.ts を読み、`'/input'` `'/output'` を一時ディレクトリに置き換えた写しを `node` で実行する形で行った（ソースは表示しない）。

### 6. 自作ケースの実行記録（node v22.18.0、全件 rc 0、出力ディレクトリには `<id>.out` の1ファイルだけ）
期待値は、main.ts と別に書いた Python の参照実装（LF で分割 → 各行を `[ \t]+` で分割 → 空要素を捨てて空白1つで連結 → LF で連結）で求めた。この参照実装は kit の公開例6件の reference と全て一致することを先に確かめた。

| ケース | 入力（要旨） | 期待 | 結果 |
|---|---|---|---|
| kit ex1〜ex5・p1-practice | kit の examples | reference と完全一致 | PASS（6/6） |
| 空ファイル | 0 バイト | 0 バイトのファイル | PASS |
| LF だけ | `\n` / `\n\n\n` | 同じ | PASS |
| 連続スペース／連続タブ／単独タブ／混在 run | `a    b` / `a\t\t\tb` / `a\tb` / `a \t \t b` | `a b` | PASS |
| 行頭・行末空白 | `   a b   \n\t\tc\t\n` | `a b\nc\n` | PASS |
| 空白だけの行 | `a\n   \n\t \t\nb` | `a\n\n\nb` | PASS |
| 空行の維持 | `a\n\n\n\nb\n` | 同じ | PASS |
| 末尾改行なし＋末尾空白 | `a b  \t` | `a b` | PASS |
| 空白だけの最終行（LF なし） | `a\n   ` | `a\n` | PASS |
| 末尾に LF が複数 | `x  \n\n  \n` | `x\n\n\n` | PASS |
| 空白だけ（LF なし） | ` \t \t` | 0 バイト | PASS |
| VT/FF・NBSP・BOM・U+3000・U+2028 は空白でない | 両側に空白 | 空白だけ詰め、文字は残す | PASS |
| 引用符内の空白・`\t` の文字列 | `"  a  "  '\t'` | `" a " '\t'` | PASS |
| à（UTF-8 に 0xA0 を含む）・絵文字・漢字・ギリシャ文字 | 周りに空白 | 文字は無傷 | PASS |
| 20万文字の run ×2 | スペース run と空白タブ混在 run | 参照と一致、0.052 s | PASS |
| ランダム 30 件 | 空白・タブ・LF・多バイト文字・VT の混在、1〜5,000 トークン | 参照と一致 | PASS（30/30） |
| ランダム大 | 1.03 MB | 参照と一致 | PASS |

合計 59 件、FAILS 0。改行数の不変は、全ケースで出力が参照と完全一致することで確かめている（参照実装は LF の数を変えない）。

### 7. README（readme_template の処理）
`how_to_submit.readme_template` を正とし、placeholder を次のように処理した。

| placeholder | 処理 |
|---|---|
| `{repo}` | `whitespace-squeezer`（見出しとバッジ URL） |
| `{owner}` | `shin9898`（rank・reward のバッジ URL） |
| `{description}` | 実装の説明1段落（英語） |
| `{run}` | `node main.ts`（/input から読み /output に書く旨のコメント付き） |
| `{referral_code}` | **埋めていない**。値は資格情報つきの kit CLI／アカウント API でしか得られず、資格情報は存在確認のみの制約のため。壊れたリンク（`ref={referral_code}` のまま）を避けるため、フッタの make.fun リンクから `ref=` パラメータだけを外し、utm パラメータは残した。209/210 と同じ扱いで、210 では `repo_readme` が pass している |

照合（テンプレートの `{owner}` `{repo}` を置換したバッジ行3本が README の行と完全一致するかをスクリプトで確認）: **3/3 一致**。README 内に残る `{...}` placeholder は 0 件。

| バッジ | URL |
|---|---|
| competition | `https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36.svg` |
| rank | `https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/shin9898/whitespace-squeezer/rank.svg` |
| reward | `https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/shin9898/whitespace-squeezer/reward.svg` |

bounty ページへのリンク: `https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36`（utm 付き）が competition・reward バッジのリンク先として2回、`/leaderboard` 付きが rank バッジのリンク先として1回入っている。静的な img.shields.io バッジは使っていない。

### 8. サイズ（提出物）

| ファイル | バイト |
|---|---|
| main.ts | 1,258 |
| LICENSE | 1,095 |
| README.md | 1,733 |
| 追跡ファイル全体（このレポート最終化前、レポート含む） | 4,469 |

上限 1 MiB（1,048,576 バイト）に対して十分小さい。依存・同梱物は無い。順位は CPU 時間で決まり、サイズは順位に影響しない（kit の Ranking 節）。

## 差分とファイル一覧（`git diff --stat 3dae4e5..HEAD`、レポート最終化前の時点）
```
 LICENSE                                       | 23 ++++++++++++++
 README.md                                     | 18 ++++++++++-
 docs/audits/whitespace-squeezer-report-215.md | 10 +++++++
 main.ts                                       | 43 +++++++++++++++++++++++++++
 4 files changed, 93 insertions(+), 1 deletion(-)
```
最終的なファイル一覧: `LICENSE`、`README.md`、`main.ts`、`docs/audits/whitespace-squeezer-report-215.md`。

## 範囲外・後続への引き継ぎ
- **bundle 作成・kit check・署名つき submit は後続の提出チケットの担当**。提出チケットは watcher が push したこのブランチの先端で bundle と kit check を行い、bundle_sha256 も再照合すること。
- 採点時の実経路（`/bot/main.ts`、実 `/input` `/output`、Node.js 22.23.4）は kit check で確かめること（ローカルではパスを置き換えた写しを Node 22.18.0 で確認した）。
- `account_wallet` チェック（アカウントに Solana ウォレットが必要）は requirements の checks にある。提出前に確かめること。
- GitHub About の description は setup214 の仮の文のまま。提出前に `how_to_submit.repo_about.gh` の行で実装に合わせて書き換えること（本チケットでは GitHub 側を変更していない）。

## 発見した矛盾
- **入出力**: ブリーフ（description）は「引数でファイルパス、標準出力に書く」、kit の rules は「引数なし、/input を読み /output に書く」。指示書どおり kit を正とした。
- **言語・エントリポイント**: 指示書は「Node 22 の program/v1」とだけ書き、ファイル名は無い。kit は `main.ts`（TypeScript ファイルを Node.js の型除去で実行）を指定しており、それに従った。
- **ブリーフの第2例**: ブリーフに印字された答えは空行が1つだが、kit は空行2つを維持する答えに訂正している（公開例 ex2-brief）。kit を正とした。
- **リポジトリに CLAUDE.md が無い**: 指示書は「リポジトリの CLAUDE.md を最初に読む」としているが、このリポジトリには存在しない。前例として log-timing-extractor の構築レポート（192）を参照した。

## セキュリティ
- 資格情報は存在確認（`test -e`）だけで、値は読んでいない・出力していない・コピーしていない。
- git push はしていない（watcher の担当）。sandbox 設定・settings.json は変更していない。
