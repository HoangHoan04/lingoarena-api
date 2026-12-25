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

Trạng thái nội dung: `DRAFT → PENDING → APPROVED → PUBLISHED`, bị trả lại là `CHANGES`.

### B1. Trình soạn khóa học `/admin/learn`

| Method | Đường dẫn | Ghi chú |
|---|---|---|
| GET / POST | `/admin/learn/courses` | danh sách (kèm `currentVersion`, `draftVersion`, `pendingCount`) / tạo |
| PATCH | `/admin/learn/courses/:id` | |
| GET | `/admin/learn/courses/:id/tree` | `{ course, currentVersion, draftVersion, stats: { units, lessons, exercises, pending }, sections: [{ id, order, levelCode, title, units: [{ id, order, title, reviewStatus, lessons: [{ id, order, title, lessonType, exerciseCount, reviewStatus }] }] }] }` |
| POST / PATCH / DELETE | `/admin/learn/sections[/:id]` | `{ courseId, levelCode, title, description? }` |
| GET / POST / PATCH / DELETE | `/admin/learn/units[/:id]` | `{ sectionId, title, canDo, tips: { blocks }, itemIds }`; GET kèm `items` |
| GET | `/admin/learn/units/:id/checks` | `[{ code, level:'OK'\|'WARN'\|'ERROR', message, details? }]` |
| POST | `/admin/learn/units/:id/submit` | gửi duyệt cả đơn vị (đơn vị + câu nháp) |
| GET / POST / PATCH / DELETE | `/admin/learn/lessons[/:id]` | `{ unitId, title, lessonType, xpReward }`; GET kèm `exercises` có `errorRate` (từ 50 lượt) |
| GET / POST / PATCH / DELETE | `/admin/learn/exercises[/:id]` | `{ lessonId, type, payload, itemIds, difficulty }`; sai schema trả 400 với `errors.issues: [{ path, message }]` |
| POST | `/admin/learn/exercises/:id/submit` | gửi duyệt |
| GET | `/admin/learn/exercise-types?language=` | `[{ code, name, group:'VOCAB'\|'LISTENING'\|'SPEAKING'\|'HANZI'\|'OTHER', languages, template }]` |
| PUT | `/admin/learn/reorder` | `{ level:'section'\|'unit'\|'lesson'\|'exercise', parentId, ids: string[] }` |
| GET | `/admin/learn/courses/:id/publish-preview` | `{ nextVersion, added, changed, removed, affectedUnits, blockers: [{ message, entityType, entityId }], warnings: string[] }` |
| POST | `/admin/learn/courses/:id/publish` | `{ note, rolloutPercent?: 1..100 }` |
| GET | `/admin/learn/courses/:id/versions` | |
| PUT | `/admin/learn/versions/:id/rollout` | `{ rolloutPercent }` |
| POST | `/admin/learn/versions/:id/restore` | tạo bản mới từ bản cũ |

### B2. Nội dung `/admin/content`

| Method | Đường dẫn | Ghi chú |
|---|---|---|
| POST | `/admin/content/reviews/pagination` | `where: { status, courseId?, source?, submittedBy?, keyword? }` → `[{ id, entityType:'exercise'\|'unit'\|'story', entityId, title, type, location, source:'EDITOR'\|'AI'\|'LEARNER', submittedAt, submittedByName }]`, kèm `counts: { PENDING, CHANGES, APPROVED, REPORTS }` |
| GET | `/admin/content/reviews/:id` | `{ review, entity, published?, checks, comments, position, nextId? }` |
| POST | `/admin/content/reviews/:id/approve` · `/reject` · `/comment` · `/native-approve` | `{ comment? }`; người soạn tự duyệt bài mình: 403 |
| POST | `/admin/content/reports/pagination` | báo lỗi của người học |
| POST | `/admin/content/reports/:id/resolve` | `{ action:'ACCEPT_ANSWER'\|'FIXED'\|'DISMISS' }` |
| POST | `/admin/content/items/pagination` | `where: { language?, kind?, level?, keyword? }` |
| GET / POST / PATCH / DELETE | `/admin/content/items[/:id]` | `source`, `license` bắt buộc; GET kèm `usedIn`, `retention7d` |
| POST | `/admin/content/items/import` | `{ items: [...] }` |
| POST | `/admin/content/hanzi/pagination` · PUT `/admin/content/hanzi/:char` | dữ liệu chữ Hán |
| POST | `/admin/content/stories/pagination` · GET/POST/PATCH/DELETE `/admin/content/stories[/:id]` · POST `/:id/submit` | truyện phân cấp |
| POST | `/admin/content/audio/pagination` | `where: { courseId?, status?:'MISSING'\|'PENDING'\|'OK'\|'BAD' }`, kèm `counts` |
| POST | `/admin/content/audio/generate` | `{ courseId?, ids? }` chạy nền |
| PATCH | `/admin/content/audio/:id` | `{ status?, url?, note? }` |
| POST | `/admin/content/error-rates/pagination` | `where: { courseId?, unitId?, minAttempts?=50, keyword? }` |
| GET | `/admin/content/error-rates/:exerciseId` | `{ exercise, attempts, errorRate, avgDurationMs, hintRate, answers: [{ answer, percent, correct }] }` |
| POST | `/admin/content/error-rates/:exerciseId/requeue` | đưa về hàng duyệt |
| POST | `/admin/content/ai-drafts` | `{ lessonId, counts: { E02: 3, ... }, note?, runAt?:'NOW'\|'TONIGHT' }` → job |
| POST | `/admin/content/ai-drafts/pagination` · GET `/admin/content/ai-drafts/:id` | `{ status, error?, drafts: [{ index, type, payload, issues: string[], accepted? }] }` |
| POST | `/admin/content/ai-drafts/:id/accept` | `{ indexes: number[] }` tạo câu và gửi duyệt |
| POST | `/admin/content/ai-drafts/:id/discard` | |

### B3. Thi đua

| Method | Đường dẫn |
|---|---|
| GET | `/admin/leagues/overview` → `{ weekStart, weekEnd, participants, groups, tiers: [{ tier, name, participants, groups, promote, demote }], rules, nextRules?, suspicious: [{ userId, name, xp, window }], lastFinalizedAt? }` |
| PUT | `/admin/leagues/rules` `{ groupSize, promoteCount, demoteCount }` áp dụng tuần sau |
| POST | `/admin/leagues/groups/pagination` `where: { weekStart?, tier? }` |
| GET | `/admin/leagues/groups/:id` · POST `/admin/leagues/groups/:id/recalculate` |
| POST | `/admin/quests/pagination` · GET/POST/PATCH/DELETE `/admin/quests[/:id]` `{ code, title, titleEn?, kind, metric, targetCount, rewardGems, audience?:'ALL'\|'HAS_DUE'\|'ZH'\|'EN', activeFrom?, activeTo?, description? }` |

`metric`: `ACCURACY_90`, `REVIEW_CARDS`, `LISTENING`, `SPEAKING`, `LESSONS`, `XP`, `DAILY_QUESTS`.

### B4. Kinh doanh và AI

| Method | Đường dẫn |
|---|---|
| POST | `/admin/billing/orders/pagination` `where: { status?, planCode?, keyword?, from?, to? }` |
| GET | `/admin/billing/stats` `{ paid30d, review, revenue30d }` |
| GET | `/admin/billing/orders/:id` `{ order, person, timeline: [{ at, text }], transactions, unmatched: BankTx[] }` |
| POST | `/admin/billing/orders/:id/match` `{ transactionId, reason }` · `/grant` `{ reason }` · `/refund` `{ reason }` (chỉ ghi nhận, tiền chuyển tay) |
| GET | `/admin/billing/plans` · PATCH `/admin/billing/plans/:code` `{ priceMonthly, priceYearly, tagline?, quotas, effectiveFrom? }` |
| GET | `/admin/ai/costs?days=7` `{ today, month, monthlyTokenLimit, monthTokens, cacheRate, daily: [{ date, calls, tokens, cost }], features: [{ feature, name, model, promptVersion, calls, avgLatencyMs, tokens, cost }] }`. `cost = null` khi chưa khai báo đơn giá |
| GET | `/admin/ai/prompts` · GET `/admin/ai/prompts/:feature` (các bản) |
| POST | `/admin/ai/prompts/:feature` `{ content, note? }` tạo bản nháp · PATCH `/admin/ai/prompts/versions/:id` |
| POST | `/admin/ai/prompts/versions/:id/activate` `{ rolloutPercent }` · `/test` `{ variables }` |

### B5. Hệ thống

| Method | Đường dẫn |
|---|---|
| POST | `/admin/users/pagination` `where: { keyword?, roleCode?, plan?, status?:'ACTIVE'\|'SUSPENDED' }` (email che bớt) |
| GET | `/admin/users/:id` · POST `/:id/suspend` `{ reason }` · `/:id/unsuspend` · `/:id/grant-plan` `{ planCode, days, reason }` · GET `/:id/export` · POST `/:id/delete` `{ reason }` |
| GET / POST / PATCH / DELETE | `/admin/system/flags[/:key]` `{ key, name, enabled, audience:'EVERYONE'\|'PERCENT'\|'NEW_PERCENT'\|'INTERNAL'\|'NOBODY', percent, allowEmails: string[] }` |
| GET / PUT | `/admin/system/settings` `{ registrationOpen, maintenance, banner, learning, voice: { recordingRetentionDays }, bank: { bankName, bankBin, accountNumber, accountName }, ai: { inputPricePerMillion, outputPricePerMillion } }` |
| GET | `/admin/system/status` `{ email, storage, ai, speech, bank, queue: { pending } }` |
| POST | `/admin/system/audit-log/pagination` `where: { keyword?, actionType?, from?, to? }` |
| GET | `/admin/analytics/dashboard` `{ activeToday, lessonsToday, retention7d, aiCostToday, todo: { reviews, highErrorExercises, missingAudio, openTickets, paymentTickets }, recentVersions }` |
| GET | `/admin/analytics/retention?days=30` `[{ cohort, size, d1, d7, d14, d30 }]` (null = chưa đủ ngày) |
| GET | `/admin/analytics/funnel?days=30` `[{ step, count }]` |

### Webhook ngân hàng

`POST /api/webhook/bank-transfer`, header `Authorization: Apikey <BANK_WEBHOOK_SECRET>`, thân theo kiểu SePay: `{ id, gateway, transactionDate, accountNumber, content, transferType, transferAmount, referenceCode }`. Trùng `id` thì bỏ qua.
