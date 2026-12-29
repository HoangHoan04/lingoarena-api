# Hợp đồng API LingoArena 2.0

Bản này là nguồn chung cho `lingoarena-api`, `lingoarena-customer`, `lingoarena-admin`. API v1 giữ nguyên, mọi thứ dưới đây chỉ thêm mới.

- Gốc: `/api`. Người học: `/api/user/...`. Quản trị: `/api/admin/...`.
- Token: `Authorization: Bearer`. Ghi **(mở)** = không cần đăng nhập.
- Thành công trả HTTP 200 với `{ data, total?, message? }`. Dưới đây chỉ mô tả phần `data`.
- Lỗi: `{ message, httpCode, errors? }`. Lỗi có mã máy đọc nằm ở `errors.code`, ví dụ `QUOTA_EXCEEDED`.
- Danh sách phân trang: `POST .../pagination` với `{ skip, take, where }`, trả `{ data: [], total }`.
- Thời điểm là chuỗi ISO UTC. Ngày học (`YYYY-MM-DD`) tính theo múi giờ của người dùng.
- Tiến độ làm từng phần: xem `docs/TIEN-DO-2.0.md`.

---

## PHẦN A. NGƯỜI HỌC

### A1. Cấu hình ứng dụng

`GET /user/app-config` **(mở, có token thì cờ tính theo người dùng)**
```ts
{ flags: { learning_path, fsrs, league, course_zh, billing, ads: boolean },
  registrationOpen: boolean, maintenance: { enabled: boolean, message?: string },
  banner: { enabled: boolean, text?: string, href?: string },
  learning: { minDayXp: number, maxFreezes: number, maxReviewPerDay: number },
  voice: { assessment: 'azure'|'transcript'|'none', recordingRetentionDays: number|null },
  ai: { available: boolean }, billing: { bankConfigured: boolean },
  push: { publicKey: string|null } }
```
`recordingRetentionDays = null`: chưa cấu hình, không tự xóa. Không được hiện con số tự đặt.

`GET /user/sources` **(mở)** → `[{ source, license, url?, usedFor: string[], count }]`

`POST /user/events` **(mở)** `{ events: [{ name, anonId?, props?, at? }] }` (tối đa 50). Tên phễu: `app_open`, `course_selected`, `lesson_completed`, `account_created`.

### A2. Khóa học và đường học

```ts
Course = { id, slug, title, description, fromLang:'vi', toLang:'en'|'zh-Hans', levelFramework:'CEFR'|'HSK', levels: string[], unitCount, isAvailable }
MyCourse = { course: Course, isActive, goal?, examCode?, placementLevel?, currentLessonId?, currentUnit?: { id, order, title, sectionLevel }, unitCount, completedUnits, todayXp, lastStudiedAt? }
```
| Method | Đường dẫn | Ghi chú |
|---|---|---|
| GET | `/user/learn/courses` **(mở)** | `Course[]` đã xuất bản và cờ đang bật |
| GET | `/user/learn/me/courses` | `MyCourse[]` |
| POST | `/user/learn/me/courses` | `{ courseId, goal?: 'DAILY'\|'WORK'\|'EXAM'\|'TRAVEL', examCode?, dailyGoalXp?: 10\|20\|30\|50 }` → `MyCourse`, đồng thời thành khóa đang học. Gọi lại không tạo trùng |
| PUT | `/user/learn/me/courses/:courseId/activate` | đổi khóa |
| POST | `/user/learn/me/onboarding/complete` | đánh dấu xong onboarding |
| GET | `/user/learn/home` | dữ liệu thanh trên + cột phải, xem dưới |
| GET | `/user/learn/path?courseId=` | đường học (mặc định khóa đang học) |
| GET | `/user/learn/units/:id` | `PathUnit & { lastTest?: { accuracy, passed, at } , test: { questionCount, passPercent, xp, gems } }` |
| GET | `/user/learn/units/:id/tips` | `Tips` |
| GET | `/user/learn/pinyin` **(mở)** | `{ tones:[{tone,mark,example,char,title,description}], initials:[{pinyin,example,char,tip?}], finals:[...], sandhi:[{title,rule,examples:[{text,pinyin}]}], syllables:[{base, tones:string[4]}] }` |

```ts
Path = { course: Course, version: string, isCompleted: boolean, resumeSession?: { id, lessonId, remaining },
  sections: [{ id, order, levelCode, title, description, unitCount, completedUnits, status, units: PathUnit[] }] }
PathUnit = { id, order, title, canDo, hasTips, status: 'LOCKED'|'ACTIVE'|'COMPLETED', lessons: PathLesson[] }
PathLesson = { id, order, title, type: 'NEW'|'PRACTICE'|'LISTENING'|'STORY'|'SPEAKING'|'WRITING_HANZI'|'TONE'|'TEST',
  status: 'LOCKED'|'CURRENT'|'COMPLETED', exerciseCount, estimatedMinutes, xpReward, bestAccuracy?, timesCompleted }
Tips = { unitId, title, blocks: TipBlock[], words: [{ itemId, text, reading?, meaningVi, hanViet?, audioUrl? }] }
TipBlock = { type:'text', title?, body } | { type:'table', title?, headers:string[], rows:string[][] }
  | { type:'mistake', wrong, right, note? } | { type:'example', text, reading?, translation } | { type:'hanviet', body }
Home = { course: MyCourse|null, streak: { current, longest, studiedToday, freezes }, gems, 
  dailyGoal: { xp, target, met }, due: { count, minutes }, quests: Quest[],
  league: { joined, tier, tierName, rank?, size?, xp } | null, plan: 'FREE'|'PLUS'|'PRO', unreadNotifications,
  notices: { leagueResult: boolean, streakLost: { previous } | null } }
```

### A3. Phiên học

```ts
Session = { id, type, courseId?, lessonId?, unitId?, title, passPercent?, exercises: Exercise[], startedAt, expiresAt, answeredIds: string[] }
Exercise = { id, type:'E01'..'E20', itemIds: string[], difficulty: 1..5, payload }
```
| Method | Đường dẫn | Ghi chú |
|---|---|---|
| POST | `/user/sessions` | `{ type:'LESSON', lessonId }`, `{ type:'UNIT_TEST', unitId }`, `{ type:'JUMP', unitId }` (thi vượt **tới** đơn vị đó), `{ type:'REVIEW', limit?: 5..20 }`, `{ type:'ITEMS', itemIds }`. Thêm `hideListening?`, `hideSpeaking?` để thay câu nghe/nói. → `Session` |
| GET | `/user/sessions/:id` | tải lại bài dở (lưu 24 giờ) |
| POST | `/user/sessions/:id/events` | `{ events: AnswerEvent[] }`, gửi lại cùng `clientId` không bị ghi hai lần → `{ accepted, duplicated }` |
| POST | `/user/sessions/:id/complete` | `{ durationMs, events?: AnswerEvent[] }` → `SessionResult`. Gọi lại trả đúng kết quả cũ |
| GET | `/user/sessions/:id/recap` | `[{ exerciseId, type, question, translation?, correctAnswer, yourAnswer?, correct, score?, audioUrl?, ttsText?, lang }]` |

```ts
AnswerEvent = { clientId: string(uuid), exerciseId, answer: Answer, correct: boolean, durationMs, hintUsed?: boolean, attempt?: 1, at? }
SessionResult = { sessionId, type, xp, bonusXp, accuracy /*0..100*/, durationMs, correctCount, total, passed?: boolean, 
  unlockedUnitId?, unitCompleted?: boolean, remainingLessonsInUnit?, newItems: [{ itemId, text, reading?, meaningVi }],
  mistakes: [{ exerciseId, itemIds }], dailyGoal: { xp, target, met, justMet },
  streak: { current, increased, freezes, week: [{ date, studied, frozen }] },
  quests: Quest[] /* có justCompleted */, badges: Badge[] /* vừa đạt */, gems: { earned, balance }, league?: { rank, xp } }
```
Đúng/sai tính theo lần trả lời đầu (`attempt` = 1). Server chấm lại mọi câu, `correct` của client chỉ để tham khảo.

**Payload theo dạng.** Phần nào có `?` thì có thể thiếu. Nếu không có `audioUrl`, đọc `ttsText` bằng giọng trình duyệt theo `lang`.
```ts
Text = { text, lang:'vi'|'en'|'zh-Hans', reading?/*pinyin hoặc IPA*/, translation?, audioUrl?, ttsText?, imageUrl? }
Option = { key, text?, reading?, imageUrl?, icon?/*tên icon Lucide*/, audioUrl?, ttsText?, reaction? }
Base = { prompt: Text, hint?, explanation?, glosses?: { [từ]: nghĩa } }

E01, E02, E06, E14, E15, E18: Base & { options: Option[], correctKey }          // E06/E14/E15: ẩn prompt.text tới khi chấm xong
E08: Base & { mode:'choice', options, correctKey } | Base & { mode:'type', acceptedAnswers: string[] }   // prompt.text có "___"
E12: Base & { dialogue: (Text & { speaker })[], options, correctKey }           // option.reaction: người kia phản ứng
E19: Base & { mode:'stress'|'ipa', syllables?: string[], options, correctKey }
E03, E04: Base & { tiles: [{ key, text, reading? }], acceptedAnswers: string[], joiner: ' '|'' }
E17: Base & { target, given: [{ text, position:'left'|'right'|'top'|'bottom' }], tiles, acceptedAnswers, joiner:'' }
E05: Base & { targetLang, acceptedAnswers, aiFallback: boolean }                // tiếng Trung nhận chữ Hán, pinyin dấu, pinyin số
E07: Base & { acceptedAnswers, allowTypo: boolean }
E09: Base & { pairs: [{ key, left, right, leftReading? }], timeLimitSec }
E10: Base & { passScore }
E11: Base & { sampleAnswers: string[], maxSeconds }
E13: Base & { title, lines: (Text & { speaker })[], questions: [{ afterLine, question, options, correctKey, explanation? }] }
E16: Base & { char, pinyin, meaningVi, hanViet?, guide:'outline'|'box'|'memory' }
E20: Base & { points: string[], minWords, maxWords }

Answer: trắc nghiệm { key } · ô chữ { tiles: string[] /*text theo thứ tự*/ } · gõ { text } · E09 { mistakes, timedOut }
  · E13 { keys: string[] } · E16 { completed, mistakes } · E10/E11/E20 { gradeId } · bỏ qua { skipped: true }
```
Thư viện chấm: `src/modules/exercise/core/` chỉ có TypeScript thuần, client chép được nguyên thư mục.

| Method | Đường dẫn | Ghi chú |
|---|---|---|
| POST | `/user/exercises/:id/grade` | `{ sessionId, text? , audioBase64?, mimeType?, transcript? }` cho E05 (lệch đáp án), E10, E11, E20 → `{ gradeId, correct, score?/*0..100*/, feedback?, corrections?: [{ wrong, right, note }], pronunciation?: PronResult, method:'match'\|'ai'\|'azure'\|'transcript', available }`. `available:false` = chưa cấu hình dịch vụ, client cho bỏ qua câu và không tính sai |
| POST | `/user/exercises/:id/explain` | `{ sessionId, answer, question? }` → `{ explanation, examples?: [{ text, translation }], followUps: string[], cached, remaining: number\|null, source:'ai'\|'editor' }`. Hết lượt: lỗi 403 `QUOTA_EXCEEDED` |
| POST | `/user/exercises/:id/report` | `{ reason:'SHOULD_BE_CORRECT'\|'UNNATURAL'\|'AUDIO'\|'OTHER', note?, answer?, sessionId? }` |

### A4. Xếp lớp (thích ứng)

| Method | Đường dẫn | Ghi chú |
|---|---|---|
| GET | `/user/placement/:courseId` | `{ available, minutes, lastResult?, retryAt? }` (làm lại sau 14 ngày) |
| POST | `/user/placement/:courseId/start` | `{ id, exercise: Exercise, confidence }` — payload **không** kèm đáp án |
| POST | `/user/placement/:id/answer` | `{ exerciseId, answer, durationMs }` → `{ done:false, exercise, confidence }` hoặc `{ done:true, result }` |
| POST | `/user/placement/:id/accept` | đặt vào đơn vị `{ startFrom:'RESULT'\|'BEGINNING' }` → `MyCourse` |

`result = { levelCode, unit: { id, order, title }, sectionTitle, answered, correct, skippedUnits, strengths: string[], weaknesses: string[] }`

### A5. Ôn tập và kho kiến thức

```ts
Item = { id, language, kind:'word'|'char'|'grammar'|'sentence'|'sound', text, reading?, meaningVi, meaningEn?, level?, hanViet?, audioUrl?, examples?: [{ text, reading?, translation }], partOfSpeech? }
Card = { cardId, cardType:'RECOGNITION'|'RECALL'|'LISTENING'|'WRITING', mode:'flip'|'type', item: Item, 
  cloze?: { text, answer }, intervals: { AGAIN, HARD, GOOD, EASY: string /* "10 phút", "3 ngày" */ } }
```
| Method | Đường dẫn | Ghi chú |
|---|---|---|
| GET | `/user/review/summary` | `{ due, minutes, byKind: {word,grammar,sound,char,sentence}, attention: [{ item, reason:'WRONG'\|'LAPSED', wrongCount, days }], forecast: [{ date, count }] /*7 ngày*/, memory: { total, strong, learning, fresh, retention30d: number\|null }, notebookCount, nextDueAt?, dueTomorrow }` |
| GET | `/user/review/due?limit=20&ahead=false&courseId=` | `Card[]`. `ahead=true`: ôn trước thẻ ngày mai |
| POST | `/user/review/answer` | `{ cardId, rating:'AGAIN'\|'HARD'\|'GOOD'\|'EASY', durationMs?, clientId? }` → `{ cardId, due, requeue }`; `requeue:true` = hỏi lại trong phiên |
| POST | `/user/review/finish` | `{ reviewed, correct, durationMs }` → `{ xp, dueTomorrow, streak, quests, dailyGoal }` |
| POST | `/user/review/items/pagination` | `where: { kind?, state?:'due'\|'weak'\|'strong', keyword? }` → `[{ item, memory: 0..100, due, state }]`, kèm `counts: { all, word, grammar, sound, char, sentence }` |
| GET | `/user/review/items/:itemId` | `{ item, cards, history: [{ at, correct, rating }], lessons: [{ lessonId, title }] }` |
| POST | `/user/review/items` | `{ itemId }` thêm vào lịch ôn |
| GET | `/user/vocabulary/me/notebook?keyword=` · DELETE `/user/vocabulary/me/notebook/:wordId` | sổ tay (POST đã có từ v1) |
| POST | `/user/vocabulary/me/notebook/custom` | `{ word, meaningVi, note? }` từ không có trong từ điển |

### A6. Từ điển, chữ Hán, tìm kiếm

| Method | Đường dẫn | Ghi chú |
|---|---|---|
| GET | `/user/dictionary/search?q=&lang=` **(mở)** | nhận tiếng Anh, tiếng Việt không dấu, pinyin, chữ Hán → `[{ source:'vocabulary'\|'item', id, language, text, reading?, meaningVi, level? }]` |
| GET | `/user/dictionary/lookup?text=&lang=` **(mở)** | chạm để tra → `Item \| null`, tiếng Trung kèm `chars: Hanzi[]` |
| GET | `/user/dictionary/items/:id` **(mở)** | `Item & { collocations?, confusables?: Item[], chars?: Hanzi[], inReview }` |
| GET | `/user/hanzi/search?q=` **(mở)** | `Hanzi[]` |
| GET | `/user/hanzi/:char` **(mở)** | `Hanzi & { words: Item[], confusables: Hanzi[] }` |
| GET | `/user/search?q=` **(mở)** | `{ units, lessons, decks, grammar, stories, exams, words, pages: [{ id, title, subtitle?, href }] }` |

`Hanzi = { char, pinyin, meaningVi, hanViet?, strokeCount?, radical?, components: string[], decomposition?, level? }`. Dữ liệu nét lấy từ gói npm `hanzi-writer-data` ở client.

### A7. Động lực

```ts
Quest = { id, questId, kind:'DAILY'|'MONTHLY'|'PAIR', title, metric, progress, target, rewardGems, status:'ACTIVE'|'COMPLETED'|'CLAIMED'|'INVITED', endsAt, justCompleted?, partner?: { userId, name, avatarUrl?, progress } }
Badge = { id, code, title, description, category, iconUrl?, earnedAt?, progress, target }
Person = { userId, username?, name, avatarUrl? }
```
| Method | Đường dẫn | Ghi chú |
|---|---|---|
| GET | `/user/league/current` | `{ enabled, joined, tier: 1..10, tierName, nextTierName?, weekStart, endsAt, promoteCount, demoteCount, rewards: number[], me?: { rank, xp }, members: (Person & { rank, xp, isMe, zone:'UP'\|'STAY'\|'DOWN' })[], lastWeek?: { rank, tier, result } }` |
| GET | `/user/league/result` | kết quả tuần trước chưa xem `{ weekStart, result:'UP'\|'STAY'\|'DOWN', rank, size, xp, fromTier, toTier, toTierName, gems } \| null` |
| POST | `/user/league/result/seen` | |
| GET | `/user/quests` | `{ daily: Quest[], monthly: Quest\|null, pair: Quest\|null, pairInvites: (Quest & { from: Person })[] }` |
| POST | `/user/quests/:id/claim` | `{ gems, balance }` |
| POST | `/user/quests/pair/invite` | `{ friendUserId }` |
| POST | `/user/quests/pair/:id/respond` | `{ accept }` (24 giờ) |
| GET | `/user/gamification/me/achievements` | `{ earned, total, items: Badge[] }` |
| GET | `/user/streak?month=2026-12` | `{ current, longest, freezes, maxFreezes, days: [{ date, studied, frozen, xp }], nextMilestone: { days, gems }, freezePrice, lost?: { previous } }` |
| POST | `/user/streak/lost/seen` | |
| GET | `/user/shop` | `{ gems, items: [{ code:'STREAK_FREEZE'\|'XP_BOOST'\|'AVATAR_FRAME'\|'APP_ICON', title, description, price, owned, max?, canBuy, missingGems, variants?: string[] }], boostUntil?, equipped: { avatarFrame?, appIcon? }, earn: [{ title, detail }] }` |
| POST | `/user/shop/buy` | `{ code, variant? }` → như `GET /user/shop` |
| PUT | `/user/shop/equip` | `{ code, variant }` |

### A8. Bạn bè

| Method | Đường dẫn | Ghi chú |
|---|---|---|
| GET | `/user/friends` | `{ myCode, friends: (Person & { weeklyXp, streak, rank })[] /* gồm chính mình, isMe */ }` |
| GET | `/user/friends/requests` | `{ incoming: [{ id, person, learning?, createdAt }], outgoing: [...] }` |
| POST | `/user/friends/requests` | `{ code? , username? }` |
| PUT | `/user/friends/requests/:id` | `{ accept }` |
| DELETE | `/user/friends/:userId` | |
| GET | `/user/friends/activity` | `[{ id, person, type:'UNIT_COMPLETED'\|'STREAK'\|'BADGE'\|'LEAGUE_UP', data, at, cheered }]` |
| POST | `/user/friends/activity/:id/cheer` | |
| GET | `/user/friends/profile/:username` | nhận username hoặc userId → `{ person, joinedAt, isFriend, streak?, weeklyXp?, tier?, tierName?, courses?, compare?: { weeklyXp:[họ,tôi], wordsLearned:[..], arenaWins:[..] } }`; trường bị ẩn theo quyền riêng tư thì thiếu |

### A9. Truyện, phát âm, viết

| Method | Đường dẫn | Ghi chú |
|---|---|---|
| POST | `/user/stories/pagination` **(mở)** | `where: { language?, level?, fit? }` → `[{ id, title, titleVi?, language, level, icon?, knownPercent: number\|null, minutes, completed }]` |
| GET | `/user/stories/:id` **(mở)** | `{ ..., pages: [{ sentences: Text[] }], questions: [{ question, options, correctKey, explanation?, kind:'COMPREHENSION'\|'WORD' }], newWords: Item[] }` |
| POST | `/user/stories/:id/complete` | `{ answers: string[], durationMs }` → `{ xp, correct, total, addedItems }` |
| GET | `/user/pronunciation/overview?lang=en` | `{ sounds: [{ sound, examples: string[], commonMistake?, score: number\|null, count }], todayCount, dailyLimit: number\|null, assessment }` |
| GET | `/user/pronunciation/ipa` **(mở)** | `[{ symbol, type:'vowel'\|'consonant', example, tip? }]` (44 âm) |
| GET | `/user/seo/words` **(mở)** | `[{ slug, headword, meaningVi, cefrLevel, updatedAt }]`: các từ đã mở cho công cụ tìm kiếm |
| GET | `/user/seo/words/{slug}` **(mở)** | `{ slug, isIndexed, updatedAt, entries: VocabWord[], others: [{ headword, meaningVi }], more: [{ slug, headword, meaningVi, cefrLevel }] }`. Từ chưa mở vẫn trả về, `isIndexed` là `false` |
| GET | `/user/pronunciation/sentences?lang=&sound=&limit=5` | `Text[]` |
| POST | `/user/pronunciation/assess` | `{ text, lang, audioBase64?, mimeType?, transcript?, durationMs?, keepRecording? }` → `PronResult & { id, remaining }` |
| POST | `/user/writing/submissions` | `{ language, promptTitle, promptText, examCode?, taskType?, assessmentId?, content, minWords? }` → `Submission`, chấm nền |
| GET | `/user/writing/submissions/:id` | `Submission` |
| POST | `/user/writing/submissions/pagination` | |
| POST | `/user/writing/submissions/:id/dispute` | `{ note }` báo AI chấm sai |
| POST | `/user/writing/sentence-check` | `{ source, sample?: string[], answer, language }` → `{ correct, feedback, suggestions: string[], available }` |

```ts
PronResult = { available, method:'azure'|'transcript'|'none', heard: boolean, score?, fluency?, passed?, transcript?,
  words?: [{ word, score?, status:'GOOD'|'CLOSE'|'BAD', tone?: { expected, heard?, score? }, phonemes?: [{ symbol, score }], tip? }] }
Submission = { id, status:'PENDING'|'GRADING'|'GRADED'|'FAILED', language, promptTitle, promptText, examCode?, content, wordCount, createdAt,
  result?: { overall, scaleMax, criteria: [{ code, name, score, comment? }], highlights: [{ text, type:'FIX'|'GOOD', suggestion?, note }], priorities: [{ title, note }], summary }, disputed }
```
Ghi âm gửi WAV PCM 16 kHz một kênh (Azure không nhận webm). Chấm bằng `transcript` chỉ so chữ nhận dạng được, **không** có điểm từng âm hay thanh điệu.

### A10. Cài đặt, hồ sơ, quyền riêng tư

| Method | Đường dẫn | Ghi chú |
|---|---|---|
| GET / PUT | `/user/settings` | `Settings`; PUT nhận từng phần, trộn vào bản đang có |
| GET | `/user/settings/recordings` · DELETE `/user/settings/recordings` · DELETE `/user/settings/recordings/:id` | bản ghi giọng nói |
| GET | `/user/settings/export` | tệp JSON mọi dữ liệu của người dùng, tải ngay |
| GET | `/user/me/stats` | hồ sơ, xem dưới |
| POST / DELETE | `/user/push/subscriptions` | `PushSubscription.toJSON()` / `{ endpoint }`. Push không kèm nội dung: service worker nhận xong thì gọi `/user/notification/me/pagination` lấy thông báo mới nhất |
| PUT | `/user/notification/read-all` · GET `/user/notification/me/unread-count` | |

```ts
Settings = {
  learning: { dailyGoalXp, soundEffects, autoPlayAudio, listeningEnabled, speakingEnabled, haptics, pinyinMode:'ALWAYS'|'NEW_ONLY'|'OFF', script:'SIMPLIFIED'|'TRADITIONAL', accent:'US'|'UK' },
  display: { theme:'SYSTEM'|'LIGHT'|'DARK', fontSize:'S'|'M'|'L', uiLanguage:'vi'|'en', reduceMotion },
  reminder: { enabled, time:'20:30', channels: { push, email } },
  privacy: { showInLeague, discoverable, shareActivity, publicLeaderboard, voiceConsent, keepRecordings, allowVoiceImprovement, voiceConsentAt? } }
MeStats = { person, friendCode, joinedAt, plan, streak, longestStreak, totalXp, level, strongItems, wordsLearned, examsTaken, activeDays26w,
  heatmap: [{ date, xp, minutes }], courses: MyCourse[], skills: [{ code:'VOCABULARY'|'GRAMMAR'|'LISTENING'|'SPEAKING'|'READING'|'WRITING', score: number|null }], 
  badges: Badge[], friends: Person[], friendCount, notebookCount, organizations: [{ id, name }] }
```

### A11. Gói, đơn hàng

| Method | Đường dẫn | Ghi chú |
|---|---|---|
| GET | `/user/billing/plans` **(mở)** | `Plan[]`. `priceMonthly`, `priceYearly` = `null` khi chủ dự án chưa đặt giá: hiện "Sắp có giá", khóa nút mua |
| GET | `/user/billing/me` | `{ plan, periodMonths?, validUntil?, daysLeft?, usage: Usage[] }` |
| POST | `/user/billing/orders` | `{ planCode:'PLUS'\|'PRO', months: 1\|12 }` → `Order` |
| GET | `/user/billing/orders/:id` | hỏi lại 3–5 giây một lần |
| GET | `/user/billing/orders` | lịch sử |
| POST | `/user/billing/orders/:id/renew-code` | tạo mã mới khi hết hạn |
| POST | `/user/billing/orders/:id/claim-paid` | "Tôi đã chuyển khoản" |

```ts
Plan = { code:'FREE'|'PLUS'|'PRO', name, tagline, priceMonthly: number|null, priceYearly: number|null, purchasable, quotas: { aiExplainPerDay, aiMessagesPerDay, pronunciationPerDay, examsPerMonth: number|null /*null = không giới hạn*/, ads, offline, detailedReport: boolean } }
Usage = { metric:'aiExplain'|'aiMessages'|'pronunciation'|'exams', used, limit: number|null, resetsAt }
Order = { id, code:'LA4M9X', plan, months, amount, status:'PENDING'|'REVIEW'|'PAID'|'EXPIRED'|'REFUNDED'|'CANCELLED', reason?, expiresAt, createdAt, paidAt?, validUntil?,
  bank?: { bankName, bankBin, accountNumber, accountName, content, qrImageUrl, qrText } }
```

### A12. Luyện thi, lộ trình, lớp học

| Method | Đường dẫn | Ghi chú |
|---|---|---|
| POST | `/user/assessment/me/attempts/pagination` | `where: { examCode?, status? }` → `[{ id, assessmentId, slug, title, examCode, status, gradingStatus, totalScore, convertedScore, startedAt, submittedAt, expiresAt }]` |
| POST | `/user/assessment/start` | như v1; đề không miễn phí mà hết lượt: lỗi 403 `QUOTA_EXCEEDED` |
| POST | `/user/learning/errors` | v1, thêm `where.isResolved`; `total` theo bộ lọc |
| POST | `/user/learning/errors/:id/practice` | `{ correct }` — đúng ở 3 ngày khác nhau liên tiếp thì `isResolved = true` |
| GET | `/user/learning/errors/summary` | `{ open, resolved }` |
| POST | `/user/classroom/:id/leave` | |
| GET / POST | `/user/classroom/:id/announcements` | đọc; giáo viên đăng `{ title, content }` |
| POST | `/user/classroom/assignments/:id/submit` | v1, thêm `contentText` |
| GET | `/user/classroom/assignments/:id` | bài tập + bài nộp và nhận xét của tôi |
| GET | `/user/classroom/:id/teach/overview` | giáo viên: `{ classroom, memberCount, activeThisWeek, onTimeRate, pendingGrading, attention: [{ person, reason:'INACTIVE'\|'OVERDUE', value }], weakPoints: [{ title, errorRate }] }` |
| GET | `/user/classroom/:id/teach/assignments` | `[{ id, title, assignmentType, dueAt, submitted, graded, total }]` |
| POST | `/user/classroom/:id/teach/assignments` | `{ title, description?, assignmentType:'learn_unit'\|'assessment'\|'writing'\|'speaking'\|'custom_task', resourceId?, dueAt, maxScore?, allowLate?, userIds? }` |
| GET | `/user/classroom/teach/assignments/:id/submissions` | `[{ id?, person, status, submittedAt?, contentText?, attachments, score?, teacherFeedback?, criteria?, aiSuggestion? }]` |
| POST | `/user/classroom/teach/submissions/:id/suggest` | AI gợi ý `{ available, score?, comment?, corrections? }` |
| PUT | `/user/classroom/teach/submissions/:id/grade` | `{ score, feedback, criteria?: [{ name, score, max }] }` |
| POST | `/user/classroom/:id/teach/remind` | `{ userId, message? }` |
| GET | `/user/classroom/:id/teach/report?month=2026-12` | `[{ person, unitsCompleted, minutes, onTimeRate, averageScore, weakest? }]` |

---

## PHẦN B. QUẢN TRỊ

Tiền tố `/api/admin`. Quyền kiểm bằng PermissionGuard theo đường dẫn. Bật/tắt giữ kiểu v1 `PUT .../activate/:id`, `PUT .../deactivate/:id`.
Trạng thái nội dung: `DRAFT | PENDING | CHANGES_REQUESTED | APPROVED | PUBLISHED`.

**Payload soạn câu khác payload người học.** Trang quản trị gửi payload dạng soạn (dưới đây); lúc xuất bản server biên dịch sang payload ở mục A3. Trường tùy chọn thêm cho đủ 20 dạng:
E08 `mode:'choice'|'type'` + `acceptedAnswers[]` khi gõ · E12 `dialogue:[{speaker,text,translation?,audioUrl?}]`, `options[].reaction` · E19 `mode:'stress'|'ipa'`, `syllables[]` · E17 `target`, `given:[{text,position}]` · E11 `maxSeconds` · E20 `points[]`, `minWords`, `maxWords` · E16 thêm `pinyin`, `meaningVi` (bỏ trống thì lấy từ bảng chữ). Mọi dạng: `reading?`, `ttsText?`.
Sai schema: HTTP 400, `errors.issues: [{path,message}]`.
`GET /course-builder/exercise-types?language=en|zh-Hans` → `[{code,name,group,languages,template}]`.
`grammarTip` nhận chuỗi hoặc `{ blocks: TipBlock[] }` (mục A2).
Truyện phân cấp: `POST /content/stories/pagination`, `GET|POST|PATCH|DELETE /content/stories[/:id]`; gửi duyệt bằng `POST /course-builder/submit {type:'story',id}`. Câu chuyện cần thêm `POST /content/review/:id/native-approve`.
Đợt phát hành: `PUT /course-builder/versions/:id/rollout {rolloutPercent}`.
Nhiệm vụ 2.0 (ngày, tháng, đôi) có bảng riêng: `POST /quests/pagination`, `GET|POST|PATCH|DELETE /quests[/:id]` `{code,title,titleEn?,description?,period:'DAILY'|'MONTHLY'|'FRIEND',metric,targetCount,rewardGems,audience:'ALL'|'HAS_DUE'|'ZH'|'EN',activeFrom?,activeTo?}`. `daily-challenges` v1 giữ nguyên.
`metric`: `ACCURACY_90`, `REVIEW_CARDS`, `LISTENING`, `SPEAKING`, `LESSONS`, `XP`, `DAILY_QUESTS`.
Cấu hình hệ thống nhận thêm `bank:{bankName,bankBin,accountNumber,accountName}` và `aiPricing:{inputPerMillion,outputPerMillion}`; chưa khai báo đơn giá thì mọi chi phí AI là `null`.

### Đăng nhập
- `POST /auth/forgot-password {email}` luôn trả ok; `POST /auth/reset-password {token,newPassword}`

### Tổng quan, phân tích
- `GET /dashboard/summary` → `{learnersToday, lessonsCompletedToday, retentionD7, aiCostToday, todo:{pendingReview, oldestPendingAt, highErrorExercises, missingAudio, newTickets, newBillingTickets}, recentReleases:[{id,courseId,courseName,version,publishedAt,changeCount,toLang}]}` (chưa có số liệu thì để null)
- `GET /analytics?days=7|30|90` → `{cohorts:[{weekStart,newUsers,d1,d7,d14,d30}], funnel:[{step,label,count}], experiments:[{key,name,status,endsAt}]}` (d* là tỷ lệ 0..1, chưa đủ ngày là null)

### Trình soạn khóa học
- `GET /course-builder/courses` → `[{id,slug,name,fromLang,toLang,levelFramework,status,currentVersion,draftVersion}]`; `POST /course-builder/courses`
- `GET /course-builder/courses/:id/tree` → `{course, stats:{units,lessons,exercises,pending}, sections:[{id,name,levelCode,sortOrder,units:[{id,name,canDo,levelCode,status,sortOrder,lessons:[{id,name,lessonType,xpReward,exerciseCount,status,sortOrder}]}]}]}`
- `PUT /course-builder/courses/:id/reorder {type:'section'|'unit'|'lesson', parentId, ids[]}`
- `POST|PATCH|DELETE /course-builder/sections[/:id] {courseId,name,levelCode}`
- `GET|POST|PATCH|DELETE /course-builder/units[/:id] {sectionId,name,levelCode,canDo,grammarTip,itemIds[]}` ; GET trả thêm `items[]`, `checks:[{key,ok,message}]`
- `GET|POST|PATCH|DELETE /course-builder/lessons[/:id] {unitId,name,lessonType,xpReward}` ; GET trả thêm `exercises:[{id,type,title,status,errorRate,attempts,sortOrder}]`. lessonType: `NEW|PRACTICE|STORY|SPEAKING|TEST`
- `PUT /course-builder/lessons/:id/reorder {ids[]}`
- `GET|POST|PATCH|DELETE /course-builder/exercises[/:id] {lessonId,type:'E01'..'E20',payload,itemIds[],difficulty,hint,explanationVi}`; `POST /course-builder/exercises/:id/duplicate`
- `POST /course-builder/submit {type:'unit'|'lesson'|'exercise', id}` gửi duyệt

payload theo dạng: 
 - chọn đáp án (E01 E02 E06 E08 E12 E14 E15 E18 E19): `{prompt, translation, imageUrl?, audioUrl?, options:[{text,imageUrl?,audioUrl?,correct}]}`
 - ô chữ (E03 E04 E17): `{prompt, acceptedAnswers[], distractors[]}`
 - gõ, nghe, nói (E05 E07 E10 E11 E20): `{prompt, audio:{url,voice,speed}, acceptedAnswers[], ignorePunctuation, allowTypo, aiFallback, passScore?, rubricId?}`
 - ghép cặp E09: `{pairs:[{left,right}], timeLimitSec}`
 - câu chuyện E13: `{title, lines:[{speaker,text,audioUrl?}], questions:[{afterLine,prompt,options:[{text,correct}]}]}`
 - viết chữ E16: `{char, assist:'OUTLINE'|'FIRST_STROKE'|'NONE', hintAfterMisses}`
- `GET /course-builder/characters/:char` → `{char,pinyin,hanViet,radical,strokeCount,hasStrokeData}`

### Sinh nháp bằng AI
- `GET /course-builder/ai-draft/estimate?lessonId=&count=` → `{model,promptVersion,estimatedCost,rules[]}`
- `POST /course-builder/ai-draft {unitId,lessonId,counts:{E02:3,...},note,runTonight}` → `{jobId}`
- `GET /course-builder/ai-draft/jobs/:id` → `{id,status:'QUEUED|RUNNING|DONE|FAILED',error,lessonName,items:[{id,type,title,subtitle,payload,warnings[],discarded}]}`
- `POST /course-builder/ai-draft/jobs/:id/accept {itemIds[]}`; `POST /course-builder/ai-draft/items/:id/regenerate`; `DELETE /course-builder/ai-draft/items/:id`

### Duyệt, xuất bản
- `POST /content/review/pagination` where `{status:'PENDING|CHANGES_REQUESTED|APPROVED|REPORTED', courseId, source:'EDITOR|AI|LEARNER', submittedById}` → dòng `{id,title,targetType,targetId,exerciseType,location,source,submittedBy,submittedAt}`; `GET /content/review/counts`
- `GET /content/review/:id` → dòng trên + `{current, published, checks[], comments:[{author,body,createdAt}], position,total,nextId,canApprove}`; `POST /content/review/:id/approve`, `/reject {comment}`, `/comments {body}`
- `GET /course-builder/courses/:id/publish-preview` → `{nextVersion,added,updated,removed,affectedUnits[],blockers[],warnings[]}`; `POST /course-builder/courses/:id/publish {note,rolloutPercent}`
- `POST /course-builder/versions/pagination` where `{courseId}` → `{id,version,publishedAt,publishedBy,summary,changeCount,status:'DRAFT|LIVE|SUPERSEDED|ROLLOUT',rolloutPercent}`; `POST /course-builder/versions/:id/restore`

### Âm thanh, mục kiến thức, tỷ lệ sai
- `POST /content/audio/pagination` where `{courseId,voice,status:'MISSING|REVIEW|OK|REJECTED'}` → `{id,text,voice,audioUrl,status,note}` ; `GET /content/audio/counts`; `POST /content/audio/generate {courseId,voice,ids?}`; `PUT /content/audio/:id/status {status,note}`
- `POST /content/items/pagination` where `{keyword,language,kind:'word|char|grammar|sentence|sound',level}`; `GET|POST|PATCH /content/items[/:id]` `{language,kind,key,data:{pinyin,ipa,pos,hanViet,measureWord,confusables,strokes,radical,pattern,commonMistakes},level,translations:{vi,en},source,license,audioUrls[]}`; GET trả thêm `usages:[{label,type,errorRate}]`, `memory:{retention7d,average}`; `POST /content/items/:id/tts`; `POST /content/items/import`
- `POST /content/error-rates/pagination` where `{courseId,unitId,minAttempts}` → `{exerciseId,title,type,attempts,errorRate,topWrongAnswer,topWrongShare}`; `GET /content/error-rates/:exerciseId` → `{...,avgDurationMs,hintRate,answers:[{text,share,correct}]}`; `POST /content/error-rates/:exerciseId/send-to-review`

### Giải đấu, nhiệm vụ
- `GET /leagues/current` → `{weekStart,weekEnd,participants,groups,closesAt,tiers:[{tier,name,members,groups,promote,demote}],rules:{groupSize,promoteCount,demoteCount},anomalies:[{userId,name,xp,windowMinutes}]}`; `PUT /leagues/rules`
- `POST /leagues/groups/pagination` where `{weekStart,tier}` ; `GET /leagues/groups/:id` → `{tierName,groupNo,weekStart,weekEnd,status,members:[{userId,name,rank,weeklyXp,result:'PROMOTED|STAYED|DEMOTED',gems}]}`; `POST /leagues/groups/:id/recompute`
- Nhiệm vụ: mở rộng `daily-challenges` thêm `period:'DAILY|MONTHLY|FRIEND'`, `rewardGems`, `audience`
- `POST /arena/matches/:id/void {reason}` hoàn Elo

### Kinh doanh
- `POST /billing/orders/pagination` where `{status:'PENDING|REVIEW|PAID|EXPIRED|REFUNDED',planCode,from,to,keyword}` → `{id,code,userId,userName,planCode,planName,months,amount,status,createdAt}`; `GET /billing/orders/summary` → `{paid,review,revenue30d}`; `GET /billing/orders/:id` → `+ {timeline:[{at,text}],unmatchedTransactions:[{id,at,amount,content}]}`; `POST /billing/orders/:id/match {transactionId,reason}`, `/activate {reason}`, `/refund {reason}`
- `GET /billing/plans` → `[{code,name,priceMonth|null,priceYear|null,yearDiscountPercent,effectiveFrom,limits:{aiExplainPerDay,aiChatPerDay,pronunciationPerDay,mockExamsPerMonth,ads,offline}}]` (null = không giới hạn ở limits, chưa đặt ở giá); `PATCH /billing/plans/:code`

### AI
- `GET /ai/costs?days=7` → `{today,month,monthBudget,cacheHitRate,daily:[{date,cost}],features:[{feature,name,model,promptVersion,calls,avgLatencyMs,cost}],guards:{emailAt80,cheapModelAt95,stopDraftAt100}}`; `PUT /ai/guards`
- `GET /ai/prompts` ; `GET /ai/prompts/:feature` → `{feature,name,variables[],versions:[{id,version,content,status:'DRAFT|LIVE|ROLLOUT|SUPERSEDED',rolloutPercent,createdAt}]}`; `POST /ai/prompts/:feature/versions {content}`; `POST /ai/prompts/versions/:id/test {samples:20}`; `POST /ai/prompts/versions/:id/activate {rolloutPercent}`
- `POST /assessment/rubrics/:id/try {text}` chấm thử, không lưu

### Hệ thống
- `POST /users/pagination` where `{keyword,role,plan,status}` → `{id,fullName,emailMasked,plan,lastActiveAt,status}`; `GET /users/:id` → `{...,createdAt,roles[],loginMethods[],organization,stats:{streak,xp,itemsLearned,accuracy},courses:[{name,toLang,position,progress}],orders[]}`; `POST /users/:id/suspend {reason}`, `/unsuspend`, `/grant-plan {planCode,days,reason}`, `/export-data`, `/delete {reason}`; `GET /users/:id/email` (ghi nhật ký)
- `GET /system/flags` → `[{key,name,enabled,audience:'ALL|PERCENT|INTERNAL|GROUP|NONE',percent,allowEmails[]}]`; `POST|PATCH /system/flags[/:key]`
- `GET|PUT /system/settings` → `{allowSignup,maintenanceMode,bannerText,minXpForStreakDay,maxStreakFreezes,maxDailyReviewCards,voiceRetentionDays|null}`; `GET /system/health` → `[{key,name,status:'OK|PENDING|DOWN|NOT_CONFIGURED',detail}]`
- `POST /system/audit-log/pagination` where `{keyword,action,from,to}` → `{id,at,actorName,action,target}`
- `GET /roles/permission-matrix` → `[{area,label,view,edit,review,publish}]` (mỗi ô là mã quyền hoặc null)

### Webhook ngân hàng

`POST /api/webhook/bank-transfer`, header `Authorization: Apikey <BANK_WEBHOOK_SECRET>`, thân theo kiểu SePay: `{ id, gateway, transactionDate, accountNumber, content, transferType, transferAmount, referenceCode }`. Trùng `id` thì bỏ qua.

### Phần triển khai khác hoặc thêm so với mô tả trên

Người học
- Gửi bản ghi giọng nói khi chưa đồng ý: HTTP 403 `VOICE_CONSENT_REQUIRED`. Nghe lại bản ghi của mình: `GET /user/settings/recordings/:id/audio`.
- Mã lỗi khác: `AI_UNAVAILABLE`, `AI_BUDGET_EXCEEDED`, `WRITING_LIMIT`, `PLAN_NOT_FOR_SALE`, `QUOTA_EXCEEDED`. Tài khoản bị khóa nhận HTTP 403 khi đăng nhập và ở mọi API cần đăng nhập.
- Lớp học: người không thuộc lớp nhận 404. `teach/submissions` trả `status: pending` (chưa nộp, còn hạn), `missing` (quá hạn), `submitted`, `late`, `graded`. Bài `learn_unit` và `assessment` tự ghi nhận khi người học làm xong. Bài đã chấm không nộp lại được. Nhắc một người tối đa 12 giờ một lần.
- `GET /user/course/by-slug/:slug`: bài chưa mở khóa có `isLocked: true`, `blocks: []`, vẫn có `blockTypes[]`. Bài xem thử và mọi bài sau khi ghi danh có đủ `blocks[].contentJson`. Trả thêm `lessonCount`, `enrollment|null`, `progress:[{lessonId,status,progressPercent,lastPositionJson}]`, `reviews[].person`.
- Ghi danh khóa có giá: HTTP 403 `COURSE_NOT_PURCHASED` (kèm `price`). Người đã ghi danh từ trước và học viên của lớp gắn với khóa vẫn ghi danh được. Chưa có luồng mua lẻ khóa học.
- `GET /user/course/me/enrollments` thêm `lessonCount`, `completedLessons`, `lastLessonId|null`; `progressPercent` tính theo số bài đã xong. Học hết bài thì `status` thành `COMPLETED`.
- `GET|POST /user/course/lessons/:id/questions` (POST `{content, parentId?}`) → `[{id,person,content,createdAt,isMine,replies[]}]`, mới nhất trước, trả lời một cấp. `DELETE /user/course/lesson-questions/:id` xóa câu của mình. Chưa mở khóa bài thì nhận 404.
- `GET /user/classroom/me/classes`: `memberships[].classroom` và `taught[]` thêm `teacher`, `memberCount`, `openAssignments`, `nextDueAt`, `onTimeRate` (0–1, `null` khi chưa bài nào tới hạn). `openAssignments` của học viên chỉ tính bài được giao mà chưa nộp.
- `GET /user/classroom/:id/ranking` → `[{person,xp,onTimeRate,isMe}]` theo XP tuần này; `null` khi giáo viên tắt (giáo viên vẫn xem được). Người ẩn mình khỏi bảng xếp hạng thì bạn cùng lớp không thấy. Bật tắt: `PUT /user/classroom/:id/teach/settings`.
- `PUT /user/classroom/:id/teach/settings` nhận tùy chọn `{showRanking, meetingLink (https), schedule (chuỗi ≤200), syllabus:[{week,topic,status:'done'|'current'|'upcoming'}]}`; không gửi thì giữ nguyên, `null` để xóa. `GET /user/classroom/:id`, `me/classes` và `teach/overview` (trong `classroom`) trả `meetingLink|null`, `schedule|null`, `syllabus[]`.
- `POST /user/classroom/assignments/:id/files` (multipart `file`, tối đa `MAX_UPLOAD_MB`, mặc định 25) → `{id,name,url}`. Nộp bài chỉ nhận tệp do chính mình tải lên.
- Thông báo của lớp dẫn tới `/classes/:id`.
- Trợ lý AI: `POST /user/assistant/chats/:id/messages` (`:id` là uuid hoặc `new`) `{content ≤2000, context?:{path,title}}` → `{chat:{id,title,updatedAt},messages:[{id,role:'user'|'assistant',content,createdAt,rating?}],remaining}`; `GET /user/assistant/chats`; `GET|DELETE /user/assistant/chats/:id` (xóa hẳn); `PUT /user/assistant/messages/:id/rating {rating:'UP'|'DOWN'|null}`. Mỗi câu hỏi tính một lượt `aiExplain`. AI lỗi: HTTP 503 `AI_UNAVAILABLE`, không lưu câu hỏi, trả lại lượt. Lời nhắc sửa được ở trang quản trị, mã `assistant`.
- `GET /user/auth/sessions` → `[{id,device:'desktop'|'mobile'|'tablet'|null,os,browser,lastActiveAt,isCurrent}]`, `DELETE /user/auth/sessions/:id`. Phiên bị đăng xuất thì access token mất tác dụng ngay (HTTP 401). Token cấp trước bản này không gắn phiên nên không có `isCurrent`, đến khi đăng nhập lại hoặc làm mới token.
- `GET /user/auth/identities` → `[{provider,email|null,linkedAt}]`; `POST .../google {idToken}`, `POST .../facebook {accessToken}`, `DELETE .../:provider` đều trả danh sách mới. Lỗi: 409 `IDENTITY_TAKEN` (đã thuộc người khác), 409 `IDENTITY_EXISTS` (gỡ cái cũ trước), 400 `LAST_LOGIN_METHOD`. Đăng nhập Google/Facebook ưu tiên tài khoản đã liên kết, sau đó mới theo email. `auth/me` có `hasPassword`.
- Tùy chọn thông báo: `channel` `in_app|push|email`, `eventType` là nhóm `grading|quests|classroom|social|billing`. Tắt `in_app` thì cũng không đẩy, vì tín hiệu đẩy không mang nội dung. Nhắc học và thông báo hệ thống không thuộc nhóm nào, luôn gửi. Chưa có email nào cho năm nhóm này; email duy nhất là nhắc học, bật ở `settings.reminder.channels.email`.
- `notification/me/pagination` nhận `where.isUnread`, `where.group`; mỗi dòng có `group|null`.
- Phiếu hỗ trợ: `POST /user/support/files` (JPG, PNG, GIF, WebP, ≤5 MB) → `{id,name,url}`; `mediaAssetIds` (≤5) khi tạo phiếu và nhắn tin; `relatedOrderId` phải là đơn của mình; `messages[].attachments:[{id,name,url,mimeType}]`, `order`. `POST tickets/:id/close`; nhắn vào phiếu đã đóng thì phiếu mở lại.
- Trò chơi: `POST /user/games/:gameId/results {clientId (uuid), score, correct, total, durationSeconds}` → `{xp,best,isRecord,dailyGoal?}`; gửi lại cùng `clientId` không tính lần hai. `GET /user/games/best` → `[{gameId,best,plays}]`. 1 XP cho 2 câu đúng, tối đa 10 XP một ván và 30 XP một ngày, ván dưới 15 giây không có XP (mặc định tự chọn, sửa ở `GAME_XP`).
- `GET|PUT /user/course/lessons/:id/notes` `{notes:[{t,text,at}]}`: lưu cả danh sách, tối đa 200.
- `settings.listening` `{level:'easy'|'normal'|'hard',autoReveal,showVocab,twice,sounds}`.
- `POST /user/vocabulary/me/notebook/custom` nhận thêm `example`, `exampleTranslation`; sổ tay trả `example|null`.
- `GET /user/classroom/:id` thêm `teacher`, `memberCount`, `isTeacher`, `assignments[].mySubmission`, `members[].person`.
- `POST /user/learning/errors/:id/practice` trả thêm `remainingDays`.
- Thi: hết giờ thì bài tự nộp khi có lần gọi kế tiếp; `answers`/`heartbeat` trả 400 rồi đọc `GET /user/assessment/attempts/:id/result`. `convertedScore` là `null` vì chưa kỳ thi nào công bố đủ cách đổi ra điểm toàn bài. Bài viết, bài nói bỏ trống được 0 điểm.
- Bài nói: `POST /user/assessment/attempts/:id/audio { attemptQuestionId, audioBase64, mimeType?, transcript? }` → `{ audioAssetId, transcript }` (tối đa 4 MB base64, cần `voiceConsent`). Nghe lại: `GET /user/assessment/attempts/:id/audio/:attemptQuestionId`. AI chấm theo phần chép lời; không có chép lời thì bài chờ người chấm.
- Kết quả thi (`GET .../result`, trả lời của `submit`) thêm:
  - `sectionScores[] { skillCode, correct, total, score|null, nextScore|null, nextCorrect|null, isApproximate, sourceUrl }`. Danh sách rỗng khi kỳ thi không có bảng hoặc phần thi không đủ số câu như đề thật. `score` là mức cao nhất đã đạt đủ số câu, `null` khi dưới mức thấp nhất nguồn công bố. Khi `isApproximate`, hiển thị là "khoảng band 6 trở lên", kèm nguồn, không hiển thị như điểm chính thức.
  - `attemptQuestions[].grading { status, graderType: 'AI'|'TEACHER'|null, feedback, criteria: [{ code?, name, score, max, comment? }], evaluatedAt } | null`.
- Lớp học, chấm bài làm đề: `GET /user/classroom/teach/submissions/:id/attempt` → `{ attemptId, status, submittedAt, objectiveScore, totalScore, maxTotal, suggestedScore|null, answers[] }` (chỉ câu nói và viết, có phần chép lời, không có đường dẫn ghi âm); `PUT .../attempt/answers/:attemptQuestionId/grade { score, feedback?, criteria? }` trả về cùng dạng. `suggestedScore` có khi đã chấm hết, theo thang điểm của bài tập; trả điểm bài tập vẫn dùng `PUT teach/submissions/:id/grade`.
- Đăng nhập Google, Facebook chỉ nhận token cấp cho đúng ứng dụng của LingoArena. Thiếu `GOOGLE_CLIENT_ID` (nhiều mã cách nhau bằng dấu phẩy, mã đầu là web) hoặc `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` thì nhận lỗi 400 "chưa được cấu hình".
- Sổ lỗi từ đề thi: `description` là đề bài, `wrongText` là câu đã trả lời, `correctedText` là đáp án (`null` nếu đề không cho xem đáp án sau khi nộp).
- Đấu trường (`/user/arena`)
  - Trận đóng khi mọi người trả lời hết hoặc hết `durationSeconds`; `finish` gọi sớm trả trận `IN_PROGRESS`, gọi lại không đổi gì. Chỉ `RANKED` đổi Elo và số trận thắng thua. Mỗi câu trả lời một lần, gửi lại trả câu đầu. Đúng được 50 cộng tối đa 50 theo thời gian còn lại; không gửi `timeTakenMs` thì không có điểm tốc độ.
  - `GET matches/:id`: `matchQuestions[].answers [{ userId, optionKey, isCorrect, timeTakenMs, points }]` chỉ có ở câu mọi người đã trả lời; điểm của đối thủ khi đang đấu cũng chỉ tính các câu đó. Không trả email của đối thủ.
  - `practice-match { examSkillId, questionCount?, difficulty?: 'EASY'|'MEDIUM'|'HARD' }`: luôn có đối thủ LingoBot.
  - `queue`: ghép người Elo gần nhất, bắt đầu trong khoảng 100 rồi nới 15 mỗi giây, hết hạn sau 60 giây; gọi `GET queue/:id` để vừa hỏi vừa ghép. `DELETE queue/:id` trả trạng thái thật, có thể là `MATCHED` nếu vừa được ghép.
  - Phòng riêng: `POST rooms { examSkillId }`, `POST rooms/join { code }`, `GET rooms/:id`, `POST rooms/:id/start`, `DELETE rooms/:id` (khách gọi thì chỉ rời phòng) → `{ id, code, status: 'WAITING'|'READY'|'STARTED', examStructureId, host, guest?, isHost, matchId?, expiresAt }`. Phòng mở 30 phút, quá hạn trả 404.
  - Thách đấu: `GET challenges` → `[{ id, person, message, examStructureId, expiresAt }]`; `POST challenges/:id/respond { accept }` → `{ matchId? }`, trận bắt đầu ngay; `GET challenges/:id` → `{ id, status: 'PENDING'|'ACCEPTED'|'DECLINED'|'EXPIRED', matchId?, expiresAt }`. Hai bên nhận thông báo loại `arena_challenge`.
  - `GET me/matches` nhận `skip`, `take` ở query.
- `GET /user/leaderboard/snapshots?boardType=STUDY_POINTS|ARENA_ELO&period=ALL_TIME|MONTHLY|WEEKLY&examCode=`: mỗi dòng thêm `person`, `isMe`; tính trực tiếp, bỏ người đã tắt `publicLeaderboard`. Elo theo tuần, tháng là Elo hiện tại của người có trận xếp hạng trong kỳ.
- Bộ thẻ: lọc `examTypeId` hoặc `examCode`; `progress` có khi gửi kèm token. Chủ đề ngữ pháp có `masteryPercent` (null nếu chưa luyện) khi gửi kèm token.
- Phòng nói: `participants[].person { userId, name, username, avatarUrl }`. Chủ phòng và người đã vào không phải nhập lại mật khẩu.
- Trò chuyện AI bằng tiếng Trung: tin nhắn của AI có `feedbackJson.reading` (pinyin).

Quản trị
- Mở khóa học có giá bằng tay (sau khi nhận chuyển khoản): `POST /admin/billing/course-enrollments {courseId,userId,reason}`, `POST .../pagination` where `{courseId,userId,keyword}` → `[{id,status,sourceType,enrolledAt,completedAt,course:{id,title,price},user:{id,username,fullName}}]`, `POST .../:id/revoke {reason}`. Cần quyền `billing.edit` (xem: `billing.view`), ghi nhật ký, người học nhận thông báo.
- `PATCH /course-builder/courses/:id`; chi tiết duyệt có `reports`, `preview`; `GET /content/audio/counts?courseId=` trả thêm `voices`; `POST /content/items/import {items}`.
- `GET /ai/costs` thêm `pricingConfigured`, `budgetPercent`, `calls`; `PUT /ai/guards` nhận thêm `monthBudget`. Lời nhắc phiên bản 0 (`id: null`) là bản có sẵn trong code. Chạy thử trả `{ total, ok, avgLatencyMs, results[] }`.
- `GET /leagues/current` thêm `nextRules`, `lastClosedWeek`; luật mới áp dụng từ tuần sau. Nhiệm vụ thêm `assigned30d`, `completed30d`, `PUT /quests/activate|deactivate/:id`.
- `GET /users/:id` thêm `planValidUntil`, `suspendedReason`. Không khóa hoặc xóa được tài khoản `isAdmin`. `GET /system/settings` thêm `bankConfigured`.

Nhập nhanh và nháp hàng loạt (quyền theo khu vực `vocabulary`, `question`)
- `GET /vocabulary/drafts/status`, `GET /question/drafts/status` → `{ available }`. Chưa có khóa AI thì các lệnh sinh nháp trả 503 `AI_UNAVAILABLE`.
- `POST /vocabulary/words/draft { topic, level, count ≤ 10, note?, avoid?[] }` → `{ items: [{ headword, partOfSpeech, meaningVi, definitionEn, ipaUs, ipaUk, exampleEn, exampleVi, cefrLevel }], skipped }`. Không lưu gì; bỏ từ đã có trong ngân hàng; từ loại lạ để trống.
- `POST /question/questions/draft { …, questionType }` (một đáp án, nhiều đáp án, đúng sai, điền khuyết) → `{ items, skipped }`, mỗi dòng cùng dạng với `questions/import`; câu hỏng đáp án bị bỏ, phương án đã xáo thứ tự.
- `POST /vocabulary/words/existing { headwords[] }` → `[{ headword, key, partOfSpeech, meaningVi }]`.
- `POST /question/questions/import`: cột `correctKeys` ghi `B` hoặc `A,C`; đúng sai ghi `True`, `False`, `NG`; điền khuyết cách nhau `;` giữa các ô và `/` giữa các cách viết. Thiếu hoặc sai đáp án thì dòng đó bị từ chối.

Trường thêm cho API v1 của quản trị
- `exam/skills`, `exam/sections` lưu đủ `durationSeconds`, `questionCount`, `instructions`, `instructionsEn`; gửi `null` thì xóa, không gửi thì giữ. Sửa một PART ở `exam/sections` vẫn giữ cấp PART.
- Trường tiếng Anh mới: chủ đề `descriptionEn`; đề thi `titleEn`, `descriptionEn`; huy hiệu `nameEn`, `descriptionEn`; nhóm câu và câu hỏi `instructionsEn`; bộ từ `descriptionEn`.
- `exam/{skills,sections,structures}`: `durationSeconds`, `questionCount`, `instructions`, `instructionsEn`. `exam/types/pagination`: `skillCount`. `exam/types` có `scoreSchema { sourceUrl, isApproximate, sections: { [mã kỹ năng]: { questionCount, marks: [[số câu đúng tối thiểu, điểm]] } } }`; mã kỹ năng phải trùng mã node SKILL của đề. IELTS đã điền cho `LISTENING`, `READING_ACADEMIC`, `READING_GENERAL`, nên kỹ năng Đọc của IELTS cần tạo với một trong hai mã sau.
- `question/topics`: `examTypeId`, `examType`, lọc `examTypeId`; chủ đề và nhãn có `questionCount`. `question/questions/:id`: `usages[]`, `stats{attempts,correctRate}`.
- Câu `FILL_BLANK`: `correctAnswerJson { blanks: string[], accepted: string[][] }`; dữ liệu cũ `acceptedAnswers[]` là danh sách cho ô đầu.
- `organization`: `seatLimit`, `seatUsed`, `billingAddress`, `members[].user`, `DELETE /organization/members/:id`.
- `classroom`: `organizationId`, `memberCount`, `teacher`, `organization`, `course`, `members[].user`, `assignments[].submittedCount`, `DELETE /classroom/members/:id`. Giao bài nhận `unit` và lưu thành `learn_unit`.
- `course`: `price` (null là chưa định giá), `instructorName`, `lessonCount`, `PUT /course/lessons/deactivate/:id`; khối nhận mọi mã của `LESSON_BLOCK_TYPE` cùng `DOCUMENT`, `QUIZ`.
- `vocabulary`: `examTypeIds`, `examTypes`, `deckCount`, `decks`, `questionCount` (số câu hỏi có từ này trong đề bài), ghi chú `words[].note` trong bộ thẻ.
- `assessment`: `attempts/pagination` có `user`; `GET /assessment/attempts/:id`; `POST /assessment/:id/grade-pending` → `{ queued }` (tối đa 200 bài một lần); `PUT /assessment/attempts/:id/answers/:attemptQuestionId/grade { score, feedback?, criteria?: [{ code?, name, score, max, comment? }] }` → `{ attemptQuestionId, score, maxScore, totalScore, isGraded }`, `score` từ 0 đến điểm của câu, chấm lại được, AI không ghi đè; lượt chờ chấm lọc `where.status = 'SUBMITTED'`; `answers[]` thêm `attemptQuestionId`, `isSubjective`, `hasAudio`, `grading`, `rubric { id, name, criteria[] }`, chi tiết thêm `sectionScores`; rubric có `titleEn`, `description`, `descriptionEn`, `examSkillId`.
- `gamification/achievements`: `earnedCount`, `icon`, `color`; `conditionJson.type`: `points`, `streak`, `lessons`, `units`, `words`, `reviews`, `exams`, `arena_wins`, `league_tier`, `level`.
- `roles/pagination`: `userCount`. `PUT /roles/users/:userId { roleIds[] }` thay toàn bộ vai trò. `users/pagination`: `roles[]`.
- `arena/matches`: lọc `matchMode`, `examTypeId`; chi tiết có `questions[].answers[]`.
- `support/tickets`: cột `status` thật (trước đây đổi trạng thái không được lưu), lọc `status`, `category`, `priority`, `user`, `order`, `GET /support/tickets/counts`.
- `media/assets`: `source`, `license`, `usages[]`. `grammar/structures`: `reviewStatus`, `reviewedAt`, `PUT /grammar/structures/:id/review { status }`.
- `course-builder/exercises/:id`: `course`, `unitName`, `lessonName`; `POST .../:id/tts { text, voice?, speed? }` → `{ url }`. Tốc độ chỉ có tác dụng khi đã cấu hình Azure Speech.
