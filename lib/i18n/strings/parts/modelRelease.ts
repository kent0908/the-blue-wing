/** Model release copy, shared by visible pages and answer schemas. */
const rows: readonly (readonly [string, string, string])[] = [
  ["從一個動作試拍。","Start with a single movement.","ひとつの動きで試し撮り。"],
  ["選 480p 試拍，確認節奏後可改用 720p 或 1080p。指定 4–30 秒，輸入文字、設定首尾幀，或加入最多 10 張參考圖。","Test timing at 480p, then choose 720p or 1080p. Set 4–30 seconds and write a prompt, set the first and last frames, or add up to 10 reference images.","480p で動きを確認し、720p または 1080p で仕上げます。4～30 秒を指定し、テキスト、開始・終了フレーム、または最大 10 枚の参照画像を使います。"],
  ["先試節奏，再補聲音。","Try the timing, then add sound.","テンポを決めてから音を加える。"],
  ["貼上參考圖，待 SIRAYA 登錄後再生成。支援 480p、720p、1080p 及 MP4、MOV。可單獨參照音訊。加入參照影片時請用自動秒數。","Paste an image and wait for SIRAYA registration. Choose 480p, 720p or 1080p and MP4 or MOV. Audio can be the only reference. Use automatic duration with video references.","画像を貼り付け、SIRAYA への登録後に生成します。480p・720p・1080p、MP4・MOV に対応。音声だけでも参照できます。参照動画がある場合は秒数を自動にしてください。"],
  ["混合參照最多 20 個，圖片 10 張、影片 5 段、音訊 5 段。首尾幀模式只用兩張圖片。","Use up to 20 references, with limits of 10 images, 5 videos and 5 audio clips. First and last frame mode takes two images only.","参照は合計 20 件までで、画像 10 枚、動画 5 本、音声 5 本が上限です。開始・終了フレーム指定では画像 2 枚のみ使用します。"],
  ["4K 輸出","4K output","4K 出力"],
  ["依用量計費","Usage-based pricing","従量課金"],
  ["把風留在畫面裡。","Let the wind linger.","風の余韻を残す。"],
  ["用 4K 拍一個慢推鏡頭。先寫光線落在哪裡，再寫衣角、樹葉或水面怎麼動。","Try a slow push in 4K. Place the light, then describe a moving hem, a leaf or a ripple.","4Kで静かに寄るショット。光の位置を決め、裾や葉、水面の動きを描きます。"],
  ["先定好第一幀與最後一幀。","Set the opening and closing frames.","始まりと終わりの絵を決める。"],
  ["用兩張圖安排動作的起點和落點，寫清楚中間的步伐與環境聲。此模式固定有聲。","Use two stills to mark the start and finish. Describe footsteps and room tone. Audio is always on.","2枚の画像で始点と終点を指定し、足取りや環境音を書きます。音声は常に生成されます。"],
  ["讓每張參考圖各司其職。","Give each reference a role.","参照画像ごとに役割を決める。"],
  ["用 @Image1 指定人物，@Image2 指定場景，再交代人物從哪裡入鏡。","Use @Image1 for the character and @Image2 for the location. Say where the character enters the frame.","@Image1で人物、@Image2で背景を指定し、人物がどこから入るかを書きます。"],
  ["把一個動作拍清楚。","Follow one gesture.","ひとつの動作を追う。"],
  ["上傳一張首幀，指定人物的動作、視線和鏡頭的移動方向。","Start with a still. Describe the movement, gaze and camera direction.","開始画像を追加し、人物の動きと視線、カメラの方向を指定します。"],
  ["從一張圖開始。","Begin with one image.","一枚の絵から始める。"],
  ["放入參考圖，先列出要保留的特徵，再指定要改的光線、配色或文字。","Add a reference. List the details to keep, then specify changes to light, color or type.","参照画像を追加し、残す特徴と変更する光、色、文字を指定します。"],
  ["沿著頁面安排閱讀順序。","Plan the scroll.","縦長の画面に流れを作る。"],
  ["用網頁長圖模式，從上到下列出主視覺、商品細節和結尾文字。","In webpage mode, describe the hero, product details and closing line from top to bottom.","ウェブページ形式で、メイン画像、商品詳細、締めの言葉を上から順に指定します。"],
  ["圖片構圖","Image composition","構図の検討"],
  ["影片剪輯","Video editing","動画編集"],
  ["角色動作","Character movement","人物の動き"],
  ["影片參照","Video references","動画参照"],
  ["用 4K 拍出單鏡頭的細節。","Direct a detailed shot in 4K.","4Kでワンカットの細部を描く。"],
  ["選擇 720p、1080p 或 4K，指定 4–30 秒。先寫主體動作，再指定運鏡。可搭配首尾幀、混合參考、影片編輯或延伸。","Choose 720p, 1080p or 4K and 4–30 seconds. Describe the action before the camera move. Use keyframes, mixed references, editing or extension.","720p・1080p・4K、4〜30秒に対応。動作、カメラワークの順で指示し、開始・終了フレーム、複数素材、動画編集や延長を使えます。"],
  ["高解析度品牌主視覺","High-resolution brand films","高精細なブランド映像"],
  ["480p 草稿","480p drafts","480pの下書き"],
  ["可以帶多少參考素材？","How many references can I use?","参照素材はいくつ使えますか？"],
  ["工作室暫設上限為 9 張圖片、3 段影片和 3 段音訊，合計 15 個。","The studio currently allows 9 images, 3 videos and 3 audio files, 15 in total.","スタジオでは現在、画像9点・動画3本・音声3点、合計15点までです。"],
  ["用首尾幀安排有聲長鏡頭。","Stage a continuous shot with native sound.","開始・終了フレームで音付きの長回しを設計。"],
  ["Kling 4.5 Preview 提供 3–45 秒、480p 或 1080p。輸入文字，或上傳首幀與可選的尾幀。使用圖片時由畫面決定比例。","Kling 4.5 Preview supports 3–45 seconds at 480p or 1080p. Enter text or add a first frame and an optional last frame. Frames set the aspect ratio.","Kling 4.5 Preview は3〜45秒、480pと1080pに対応。テキストまたは開始フレームを指定し、終了フレームを追加できます。画像使用時の比率は素材に従います。"],
  ["動作與環境音同步","Action with ambient sound","動きと環境音の同期"],
  ["靜音輸出或影片參照","Silent output or video references","無音出力や動画参照"],
  ["可以關掉原生音訊嗎？","Can I disable sound?","音声をオフにできますか？"],
  ["這個預覽版固定生成聲音。需要靜音時，可在剪輯時移除音軌。","This preview always generates audio. Remove the track during editing for a silent cut.","このプレビュー版は常に音声を生成します。無音にするには編集時に音声を削除してください。"],
  ["用圖片、影片與音訊編排一個鏡頭。","Compose one shot with images, video and sound.","画像・動画・音声で一つのショットを構成。"],
  ["透過 SIRAYA 單次生成 1080p 影片。指定 4–30 秒或自動時長。選擇首尾幀或混合參考，並用 @Image1 指向第一張參考圖。","Generate one 1080p clip via SIRAYA. Choose 4–30 seconds or automatic timing. Use frames or mixed references. Refer to the first image with @Image1.","SIRAYAで1080pの動画を1本生成します。4〜30秒または自動を選択。開始・終了フレームか複数素材を使い、最初の参照画像は @Image1 で指定します。"],
  ["多素材短片","Mixed-media shorts","複数素材の短編"],
  ["4K 輸出","4K output","4K出力"],
  ["和 Sand 批次有何差別？","How does this differ from Sand batches?","Sandの一括処理との違いは？"],
  ["這裡使用 SIRAYA 金鑰逐支生成。批次任務請到 Sand AI 入口。","This entry uses your SIRAYA key for one clip. Use Sand AI for batches.","ここではSIRAYAキーで1本ずつ生成します。一括処理はSand AIをご利用ください。"],
  ["成人版 · 用文字或參考素材設計鏡頭。","18+ · Plan a shot with text or reference media.","18歳以上向け · テキストや参照素材でショットを設計。"],
  ["成人版 · 用 Prime 編輯或延伸鏡頭。","18+ · Edit or extend a shot with Prime.","18歳以上向け · Prime で動画を編集・延長。"],
  ["HappyWan Spicy 是商務工作室的 18+ 影片模型。完成年齡驗證後，選擇文字生影片、首尾幀或混合參照，描述主體動作與鏡頭運動。","HappyWan Spicy is an 18+ video model in Business Studio. After age verification, choose text, a frame pair or mixed references and describe the subject and camera movement.","HappyWan Spicy はビジネススタジオの18歳以上向け動画モデルです。年齢確認後、テキスト、開始・終了フレーム、複数の参照素材から入力方法を選び、被写体とカメラの動きを指定します。"],
  ["HappyWan Prime Spicy 是商務工作室的 18+ Prime 影片模型。完成年齡驗證後，可從文字或圖片開始，也可加入原始影片，指定要修改或延續的動作。","HappyWan Prime Spicy is the 18+ Prime video model in Business Studio. After age verification, start with text or an image, or add a clip and describe the action to change or continue.","HappyWan Prime Spicy はビジネススタジオの18歳以上向け Prime 動画モデルです。年齢確認後、テキストや画像から作成するか、元の動画を追加して変更・延長したい動きを指定します。"],
  ["為什麼選單中找不到 Spicy？","Why is Spicy missing from the model menu?","Spicy がモデル一覧に表示されないのはなぜですか？"],
  ["商務工作室只列出目前 SIRAYA 金鑰獲授權的版本。Spicy 和 Prime Spicy 各自需要授權，費用依 SIRAYA 帳單計算。","Business Studio lists the versions available to your current SIRAYA key. Spicy and Prime Spicy require separate access. SIRAYA bills usage directly.","ビジネススタジオには現在の SIRAYA キーで利用可能なモデルが表示されます。Spicy と Prime Spicy にはそれぞれ利用権限が必要です。料金は SIRAYA が請求します。"],
  ["成人版有哪些可調設定？","Which settings are available for the 18+ versions?","18歳以上向けモデルでは何を設定できますか？"],
  ["本站沿用 HappyWan 的設定，可選 480p、720p 或 1080p，片長可自動決定或指定 2–45 秒。影片編輯沿用原片長。SIRAYA 已列出成人版型號，公開文件只說明一般版和 Prime。本站已驗證送出格式，尚未實測成人版出片。","The studio uses HappyWan settings for 480p, 720p or 1080p and automatic duration or 2–45 seconds. Edits keep the source duration. SIRAYA lists the 18+ models but documents only the standard and Prime versions. We verified the request format in tests. Live rendering on the 18+ versions remains unverified.","当サイトでは HappyWan と同じ設定で、480p、720p、1080p と、自動または2～45秒の長さを選べます。編集時は元の動画の長さを維持します。SIRAYA の一覧には18歳以上向けモデルがありますが、公開資料は標準版と Prime のみです。当サイトではリクエスト形式をテスト済みで、実際の動画生成は未確認です。"],
  ["用首尾幀與混合素材製作短片。","Build a shot from two frames or mixed references.","開始・終了フレームや複数素材から動画を制作。"],
  ["用 Prime 排入較快的生成流程。","Use Prime when turnaround matters.","納期を優先する場合は Prime を選択。"],
  ["商務工作室支援文字生成、首幀、首尾幀、混合參照、影片編輯與延伸。選擇 480p、720p 或 1080p，指定 2–45 秒或自動時長。","In Business Studio, generate from text, a first frame, a frame pair or mixed references, or edit and extend a clip. Choose 480p, 720p or 1080p and 2–45 seconds or automatic duration.","ビジネススタジオでテキスト、開始フレーム、開始・終了フレーム、複数素材を使った生成や動画の編集・延長ができます。480p、720p、1080p、長さ2～45秒または自動を選べます。"],
  ["產品換景、延續單一鏡頭","Product scene changes and continuous shots","商品背景の変更、ワンカットの延長"],
  ["超過 1080p 的輸出","Delivery above 1080p","1080pを超える出力"],
  ["HappyWan 和 Prime 如何選？","When should I choose Prime?","Prime はどんな時に選びますか？"],
  ["兩款提供相同的輸入與輸出設定。先用標準版試鏡；趕交件可選原廠定位較快的 Prime，實際等待時間依佇列而異。","Both offer the same inputs and outputs. Try the standard model for drafts. The provider positions Prime for faster completion; queue times vary.","入出力設定は共通です。試作は標準版から始め、納期を優先する場合は高速版の Prime を選べます。待ち時間は混雑状況によります。"],
  ["可以加入幾個素材？如何計費？","How many references can I use and how is video billed?","参照素材の上限と動画の課金方法は？"],
  ["本站混合參照最多 16 張圖片、5 段影片及 5 段音訊。影音每段 2–15 秒，每類合計最多 45 秒。含影片參照時，供應商計入輸入與輸出片長。下載供應商原始結果請在 24 小時內完成。","Mixed references in this studio allow 16 images, 5 videos and 5 audio files. Each clip or audio file is 2–15 seconds, with 45 seconds total per type. Input video and output duration are both billable. Download the provider result within 24 hours.","参照は画像16枚、動画5本、音声5件まで。動画・音声は各2～15秒で、種類ごとに合計45秒までです。入力動画と出力動画の両方が課金対象です。配信元の結果は24時間以内にダウンロードしてください。"],
  ["商務工作室 · 自備 Sand AI 金鑰","Business studio · Your Sand AI key","ビジネススタジオ · Sand AI キー持ち込み"],
  ["每行一個鏡頭，批次製作短片。","Turn each line of your shot list into a short clip.","ショットリストの各行から短い動画を一括生成。"],
  ["連接 Sand AI 金鑰後，在商務工作室每行輸入一個鏡頭。每批最多 50 支，每支 5 秒、16:9、1080p。","Connect your Sand AI key and enter one shot per line. Submit up to 50 five-second 16:9 clips in 1080p per batch.","Sand AI キーを接続し、1行に1ショットを入力。1バッチ最大50本、各5秒、16:9、1080pです。"],
  ["分鏡試稿與多版本文案","Storyboard drafts and alternate shot descriptions","絵コンテの試作とショット案の比較"],
  ["需要立即交付的單一鏡頭","Shots needed immediately","即時納品が必要なショット"],
  ["Sand AI 按實際派送項目計費。批次權限須由你的 Sand AI 組織開通。","Sand AI bills dispatched items. Your organization must have Batch API access.","Sand AI は処理に送られた項目ごとに課金します。組織の Batch API 利用権限が必要です。"],
  ["規格與可選功能見各模型內頁。商務工作室按供應商帳號計費。","See each model for supported settings. Business studio usage is billed by the provider.","対応設定は各モデルのページをご覧ください。ビジネススタジオではプロバイダーが課金します。"],
  [
    "商務工作室 · 自備 SIRAYA 金鑰",
    "Business studio · Your SIRAYA key",
    "ビジネススタジオ · SIRAYA キー持ち込み"
  ],
  [
    "此頁說明商務工作室目前開放的功能。模型須由你的 SIRAYA 金鑰授權；費用由 SIRAYA 收取，不使用一般創作點數。",
    "This page describes features enabled in the business studio. Your SIRAYA key must grant access; SIRAYA bills usage directly, without standard studio credits.",
    "このページはビジネススタジオで利用できる機能の説明です。SIRAYA キーのモデル権限が必要で、料金は SIRAYA が請求します。通常の制作ポイントは使いません。"
  ],
  [
    "商務模型的費用如何計算？",
    "How are business models billed?",
    "ビジネスモデルの料金は？"
  ],
  [
    "依 SIRAYA 帳號的即時費率與實際用量計費。送出前請查看預估費用；功能與額度依金鑰授權而定。",
    "Billing follows your SIRAYA account rates and actual usage. Review the estimate before submitting; features and balance depend on your key.",
    "SIRAYA アカウントの料金と実際の使用量に基づきます。送信前に見積もりをご確認ください。利用機能と残高はキーによって異なります。"
  ],
  [
    "如何使用這個商務模型？",
    "How do I use this business model?",
    "このビジネスモデルの使い方は？"
  ],
  [
    "進入商務工作室，完成帳號申請並連接自己的 SIRAYA 金鑰。選擇模型、輸入描述、設定規格並確認費用後送出。成人模型另須完成年齡驗證。",
    "Open the business studio, complete account approval and connect your SIRAYA key. Select the model, enter a prompt, set output options and confirm the cost. Adult models also require age verification.",
    "ビジネススタジオでアカウント承認と SIRAYA キーの接続を行い、モデル、説明、出力設定を選んで料金を確認し送信します。成人向けモデルには年齢確認も必要です。"
  ],
  [
    "供應商文件",
    "Provider documentation",
    "プロバイダーの資料"
  ],
  [
    "商務版本與規格",
    "Business version and specifications",
    "ビジネス版と仕様"
  ],
  [
    "原廠能力與站內功能有何不同？",
    "How do provider capabilities differ from site features?",
    "原モデルの能力とサイトの機能の違いは？"
  ],
  [
    "規格表列出本站已接入的功能。原廠或供應商新功能須完成參數、計費與成品驗證後才會開放；文件支援不代表已通過本站實測。",
    "The table lists features integrated into this site. New provider features require parameter, billing and output verification before release; documentation support is not proof of a successful site test.",
    "仕様表には当サイトで実装した機能を掲載しています。新機能はパラメータ、料金、出力の検証後に公開します。資料への記載は当サイトの実測成功を意味しません。"
  ],
  [
    "從參考圖片製作 2K／4K 主視覺。",
    "Create 2K/4K key visuals from image references.",
    "参照画像から 2K／4K のメインビジュアルを制作。"
  ],
  [
    "Seedream 5.5 在商務工作室提供文字生圖與圖片參考，每次一張、最多 10 張參考圖，提示詞上限 4,000 字元。可選 2K／4K 尺寸，適合產品主視覺、封面與場景設計。",
    "Seedream 5.5 offers text-to-image and image references in the business studio: one output, up to 10 references and 4,000 prompt characters. Choose 2K/4K sizes for product visuals, covers and scene design.",
    "Seedream 5.5 はビジネススタジオでテキストと参照画像から画像を生成します。出力は 1 枚、参照は最大 10 枚、説明は 4,000 文字まで。2K／4K を選び、商品ビジュアル、表紙、場面設計に利用できます。"
  ],
  [
    "產品主視覺與封面",
    "Product visuals and covers",
    "商品ビジュアルと表紙"
  ],
  [
    "透明背景與一次多張輸出",
    "Transparent backgrounds and multiple outputs per request",
    "透過背景と一度に複数枚の出力"
  ],
  [
    "以多種參考素材安排最長 30 秒的鏡頭。",
    "Compose shots up to 30 seconds with multiple reference types.",
    "複数の参照素材で最長 30 秒のショットを構成。"
  ],
  [
    "Seedance 2.5 商務版提供 480p、720p、1080p 與 4K 選項，支援文字、首尾幀、圖片、影片與音訊參考。4K 已依服務上線資訊開放；可用性以你的金鑰與實際回應為準。",
    "Seedance 2.5 in the business studio offers 480p, 720p, 1080p and 4K, with text, frame pairs, image, video and audio references. 4K is enabled based on the service rollout; availability depends on your key and the actual response.",
    "ビジネス版 Seedance 2.5 は 480p、720p、1080p、4K と、テキスト、開始・終了フレーム、画像、動画、音声の参照に対応します。4K はサービス公開情報に基づいて有効化しており、利用可否はキーと実際の応答に依存します。"
  ],
  [
    "角色、場景與聲音參考",
    "Character, scene and audio references",
    "キャラクター、場面、音声の参照"
  ],
  [
    "將一般創作的規格或點數套用到商務版",
    "Applying standard studio limits or credits to business usage",
    "通常版の仕様やポイントをビジネス版に適用すること"
  ],
  [
    "以 480p／720p 探索短片構圖。",
    "Explore short-film composition at 480p/720p.",
    "480p／720p で短編の構図を検討。"
  ],
  [
    "Seedance 2.5 Flash 在商務工作室提供 4–30 秒、480p／720p 與多模態參考。只有金鑰實際取得此模型權限才會出現在生成選單；速度與價格依供應商回應及帳號費率而定。",
    "Seedance 2.5 Flash offers 4–30 seconds, 480p/720p and multimodal references in the business studio. It appears in the generation picker only when your key grants access. Speed and price depend on the provider and account rates.",
    "ビジネス版 Seedance 2.5 Flash は 4–30 秒、480p／720p とマルチモーダル参照に対応します。モデル権限があるキーでのみ生成メニューに表示されます。速度と料金はプロバイダーとアカウントに依存します。"
  ],
  [
    "短片構圖與動作試稿",
    "Composition and motion studies",
    "短編の構図と動きの試作"
  ],
  [
    "1080p／4K 輸出",
    "1080p/4K output",
    "1080p／4K 出力"
  ],
  [
    "用文字與圖片參考，創作原生有聲短片。",
    "Create films with native sound from text and image references.",
    "テキストと参照画像から音声付き動画を制作。"
  ],
  [
    "Kling 4.0 在商務工作室支援 3–30 秒、720p／1080p、最多 10 張圖片參考與 21:9 畫幅，固定產生原生聲音。目前未開放影片參考、聲音 ID 與中間關鍵幀操作。",
    "Kling 4.0 in the business studio supports 3–30 seconds, 720p/1080p, up to 10 image references and 21:9 framing, with native audio always on. Video references, voice IDs and middle-keyframe controls are not currently enabled.",
    "ビジネス版 Kling 4.0 は 3–30 秒、720p／1080p、最大 10 枚の参照画像、21:9 に対応し、音声は常に生成します。動画参照、音声 ID、中間キーフレーム操作は現在未公開です。"
  ],
  [
    "有聲產品展示與角色短片",
    "Product and character films with sound",
    "音声付きの商品紹介とキャラクター動画"
  ],
  [
    "4K 或無聲輸出",
    "4K or silent output",
    "4K または無音出力"
  ],
  [
    "以 720p 製作最長 20 秒的有聲片段。",
    "Create 720p clips with sound up to 20 seconds.",
    "720p で最長 20 秒の音声付きクリップを制作。"
  ],
  [
    "Kling 4.0 Flash 在商務工作室支援 3–20 秒、720p、最多 10 張圖片參考與 21:9 畫幅。固定產生原生聲音；不支援 1080p、4K、尾幀或聲音參考。",
    "Kling 4.0 Flash in the business studio supports 3–20 seconds, 720p, up to 10 image references and 21:9 framing. Native audio is always on; 1080p, 4K, last frames and voice references are unsupported.",
    "ビジネス版 Kling 4.0 Flash は 3–20 秒、720p、最大 10 枚の参照画像、21:9 に対応します。音声は常に生成し、1080p、4K、終了フレーム、音声参照には対応しません。"
  ],
  [
    "聲音參考與首尾幀控制",
    "Voice references and frame-pair controls",
    "音声参照と開始・終了フレーム制御"
  ],
  [
    "從文字描述生成一張圖片。",
    "Generate one image from a text prompt.",
    "テキストの説明から画像を 1 枚生成。"
  ],
  [
    "Z-Image Spicy 為商務工作室的成人分類文字生圖模型，每次一張、每邊 256–1536 px；不接受參考圖片。本站預設關閉需額外收費的提示詞潤飾，使用前需完成年齡驗證。",
    "Z-Image Spicy is an adult-category text-to-image model in the business studio: one output, 256–1536 px per side, without image references. Surcharged prompt rewriting is off by default. Age verification is required.",
    "Z-Image Spicy はビジネススタジオの成人分類テキスト画像生成モデルです。出力は 1 枚、各辺 256–1536 px で、画像参照は非対応。追加料金のある説明文の補正は初期設定でオフです。年齢確認が必要です。"
  ],
  [
    "文字描述的插畫與場景",
    "Illustrations and scenes from text",
    "テキストによるイラストと場面"
  ],
  [
    "參考圖編修與透明背景",
    "Reference-image editing and transparent backgrounds",
    "参照画像の編集と透過背景"
  ],
  [
    "以較大的畫布承接文字構想。",
    "Turn a text concept into a larger canvas.",
    "テキストの構想をより大きなキャンバスへ。"
  ],
  [
    "Z-Image Spicy Pro 每次生成一張圖片，每邊可達 2560 px，預設 1024×1024。提供隨機種子與可選提示詞潤飾，不接受參考圖片；同樣屬於需年齡驗證的成人分類模型。",
    "Z-Image Spicy Pro generates one image with up to 2560 px per side, defaulting to 1024×1024. It offers a seed and optional prompt rewriting, without image references. It is also an adult-category model requiring age verification.",
    "Z-Image Spicy Pro は各辺最大 2560 px、初期設定 1024×1024 で画像を 1 枚生成します。シードと任意の説明文補正があり、画像参照は非対応です。成人分類のため年齢確認が必要です。"
  ],
  [
    "HTTP 200 為什麼不代表圖片生成完成？",
    "Why does HTTP 200 not guarantee a finished image?",
    "HTTP 200 でも画像が完成しないのはなぜ？"
  ],
  [
    "HTTP 200 只代表請求收到成功回應。本站仍會檢查成品欄位、下載圖片並保存；若回傳錯誤、缺少圖片或無法保存，工作會顯示失敗原因及請求編號，不會自動重送付費生成。",
    "HTTP 200 means the request received a successful HTTP response. The site still checks the output, downloads and saves the image. Provider errors, missing images or storage failures display a reason and request ID; paid generation is not automatically resubmitted.",
    "HTTP 200 は HTTP 応答の成功を表します。その後に出力の確認、画像の取得と保存が必要です。エラー、画像の欠落、保存失敗は理由とリクエスト ID を表示し、有料生成を自動で再送しません。"
  ],
  [
    "Kling Omni 可以直接上傳自訂聲音嗎？",
    "Can Kling Omni directly upload a custom voice?",
    "Kling Omni にカスタム音声を直接アップロードできますか？"
  ],
  [
    "SIRAYA 尚未提供建立或管理自訂聲音的介面。Kling 4.0 的供應商介面可引用既有 Kling voice_id，Flash 不支援聲音參考；本站尚未開放此操作，不能將音訊上傳等同於已建立聲音。",
    "SIRAYA does not offer custom-voice creation or management. Its Kling 4.0 API can reference an existing Kling voice_id; Flash does not support voice references. This site has not enabled that control. Uploading audio does not create a voice.",
    "SIRAYA はカスタム音声の作成・管理を提供していません。Kling 4.0 API は既存の Kling voice_id を参照できますが、Flash は音声参照に非対応です。当サイトではまだ操作を公開しておらず、音声アップロードだけでは声は作成されません。"
  ],
  [
    "規格與可選功能見各模型內頁。一般創作使用點數；商務工作室由你的 SIRAYA 帳號計費。",
    "See each model page for available features. Standard creation uses credits; the business studio bills your SIRAYA account.",
    "仕様と利用可能な機能は各モデルページをご覧ください。通常版はポイント、ビジネススタジオは SIRAYA アカウントで請求されます。"
  ],
  [
    "{name} {kind}：商務功能、規格與使用說明",
    "{name} {kind}: business features, specifications and guide",
    "{name} {kind}：ビジネス機能・仕様・使い方"
  ]
];
export const MODEL_RELEASE_EN: Record<string,string> = Object.fromEntries(rows.map(([zh,en]) => [zh,en]));
export const MODEL_RELEASE_JA: Record<string,string> = Object.fromEntries(rows.map(([zh,,ja]) => [zh,ja]));

