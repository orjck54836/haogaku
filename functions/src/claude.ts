/**
 * 只用到 client.messages.create()，所以這裡不綁定某一份 SDK 的 Anthropic class。
 * 根目錄和 functions/ 各裝了一份 @anthropic-ai/sdk，直接用 class 當型別的話，
 * 兩邊的私有欄位（#private）對不起來，scripts/generate-lessons.ts 會編不過。
 */
export type AnthropicLike = { messages: { create(params: any): Promise<any> } };

// 陣列是帶圖的訊息（拍照圖鑑），內容區塊直接交給 SDK
type Msg = { role: 'user' | 'assistant'; content: string | unknown[] };

export type AskOptions = {
  model: string;
  system: string;
  messages: Msg[];
  maxTokens: number;
  effort: 'low' | 'medium' | 'high';
  schema?: Record<string, unknown>;   // 結構化輸出：保證回傳合法 JSON
  /**
   * 這次用掉的 token。成本要算得準只能靠它——
   * 「次數 × 平均單價」會被長對話和長課程拉掉，歷史愈久偏差愈大。
   * 做成 callback 而不是改回傳值，是因為 scripts/generate-lessons.ts 也在用這支，
   * 改回傳的形狀那邊要跟著改，而它根本不需要這個數字。
   */
  onUsage?: (u: { inTok: number; outTok: number }) => void;
};

function parseJSON(text: string): any {
  const start = text.indexOf('{'), end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('AI 回覆格式錯誤');
  return JSON.parse(text.slice(start, end + 1));
}

/**
 * 呼叫 Claude 並取得 JSON。
 * 關閉「回答前思考」並降低投入程度，回覆才會快；若模型不支援某個設定，自動退回較簡單的設定再試。
 */
export async function askJSON(client: AnthropicLike, o: AskOptions): Promise<any> {
  const base = { model: o.model, max_tokens: o.maxTokens, system: o.system, messages: o.messages };
  const attempts: Record<string, unknown>[] = [
    { ...base, thinking: { type: 'disabled' }, output_config: { effort: o.effort, ...(o.schema ? { format: { type: 'json_schema', schema: o.schema } } : {}) } },
    { ...base, thinking: { type: 'disabled' }, output_config: { effort: o.effort } },
    // Sonnet 5.5 不收 thinking: disabled（400）。沒有這一招的話會一路退到 effort: low，
    // 批次產生課程時整批都用低投入寫，品質掉了也看不出原因
    { ...base, output_config: { effort: o.effort, ...(o.schema ? { format: { type: 'json_schema', schema: o.schema } } : {}) } },
    { ...base, output_config: { effort: 'low' } },
    base,
  ];
  let lastError: unknown;
  for (const params of attempts) {
    try {
      const res = await client.messages.create(params as any);
      const text = res.content.map((b: any) => (b.type === 'text' ? b.text : '')).join('');
      // 先回報用量再解析：解析失敗會退到下一種設定再打一次，但這次的 token 已經花掉了，
      // 不記的話帳面成本會比帳單少一截，而且少的剛好是出問題的那些次
      o.onUsage?.({ inTok: Number(res.usage?.input_tokens) || 0, outTok: Number(res.usage?.output_tokens) || 0 });
      try {
        return parseJSON(text);
      } catch (e) {
        // 被 max_tokens 截斷的 JSON 換設定重打也一樣會被截斷：同一個上限、同一份 prompt。
        // 照下面的規則退下去的話，一次失敗會變成四次計費，使用者等四倍的時間，結果還是失敗
        if (res.stop_reason === 'max_tokens') throw Object.assign(new Error('AI 回覆超過長度上限'), { truncated: true });
        throw e;
      }
    } catch (e: any) {
      lastError = e;
      // 參數不支援（400）或格式錯誤 → 換下一種設定；其他錯誤（金鑰、額度、網路）直接回報
      if (e?.truncated || (e?.status && e.status !== 400)) throw e;
      console.warn('askJSON attempt failed, trying simpler settings:', e?.message ?? e);
    }
  }
  throw lastError;
}

// ---------- 各功能的 JSON 結構 ----------

const str = { type: 'string' };
const obj = (properties: Record<string, unknown>) => ({
  type: 'object', properties, required: Object.keys(properties), additionalProperties: false,
});
const arr = (items: unknown) => ({ type: 'array', items });

export const chatSchema = obj({
  reply: str, reading: str, replyZh: str,
  // 先講做對的地方再講要改的：初學者被連改幾句就不敢開口了，稱讚是讓他說下一句的燃料
  praise: str,
  correction: { anyOf: [{ type: 'null' }, obj({ corrected: str, explanation: str })] },
  hints: arr(obj({ ja: str, zh: str })),
  // 填空句型：介於「照念整句」和「自己造句」之間的那一階。只給整句提示的話，
  // 初學者只會照念，永遠跨不到自己說——填一格自己的資訊就是最小的一步
  frame: obj({ ja: str, zh: str, options: arr(str) }),
  missionComplete: { type: 'boolean' },
  // 下次由ゆい主動傳的訊息。每則回覆都帶，手機只留最後一則——
  // 使用者什麼時候離開沒有人知道，等到離開才另外叫一次 AI 要多付一整次的錢
  followUp: obj({ ja: str, zh: str }),
});

/**
 * 拆成兩段的會話（見 index.ts aiChat 的 mode）。
 * 第一段只產使用者在等的那一句，要快；第二段的稱讚、糾正、提示在他讀回覆時才在背景產。
 */
export const chatReplySchema = obj({ reply: str, reading: str, replyZh: str, missionComplete: { type: 'boolean' } });
export const chatCoachSchema = obj({
  praise: str,
  correction: { anyOf: [{ type: 'null' }, obj({ corrected: str, explanation: str })] },
  hints: arr(obj({ ja: str, zh: str })),
  frame: obj({ ja: str, zh: str, options: arr(str) }),
  followUp: obj({ ja: str, zh: str }),
});

export const reportSchema = obj({
  overall: { type: 'integer' },
  scores: obj({ grammar: { type: 'integer' }, vocabulary: { type: 'integer' }, politeness: { type: 'integer' }, fluency: { type: 'integer' } }),
  missionComplete: { type: 'boolean' },
  summary: str,
  strengths: arr(str),
  // cat 是毛病類別，手機用來累計「老毛病」（src/lib/habits.ts）。清單兩邊要一樣
  improvements: arr(obj({ issue: str, better: str, explanation: str, cat: { type: 'string', enum: ['particle', 'conj', 'tense', 'polite', 'structure', 'word', 'other'] } })),
  keyPhrases: arr(obj({ ja: str, zh: str })),
});

/** 文化小知識：一次產生一個主題的三則（基本說法／道地說法／情境練習各一） */
export const cultureSchema = obj({
  tips: arr(obj({ kind: { type: 'string', enum: ['basic', 'native', 'practice'] }, title: str, body: str, ja: str, reading: str, zh: str })),
});

export const lessonSchema = obj({
  steps: arr({
    anyOf: [
      obj({ type: { type: 'string', enum: ['learn'] }, ja: str, reading: str, zh: str, note: str }),
      obj({
        type: { type: 'string', enum: ['choice'] }, label: str, line: str, lineZh: str, question: str,
        options: arr(obj({ text: str, sub: str, hint: str })), answer: { type: 'integer' }, explain: str,
      }),
    ],
  }),
});

/**
 * 單字例句。
 *
 * `ja` 是**正規化後**的詞條，不一定等於使用者打進來的字：他可能打了中文、
 * 漏了假名、或用了不自然的寫法，由模型收斂成一個像樣的日文詞條再存進單字本。
 * 不這樣做就得在後端判斷「這串字是不是日文」——純漢字的中文和日文漢字詞
 * 分不開（「中文」和「勉強」長得一樣），怎麼寫都會錯一邊。
 */
/**
 * ゆい的小考（見 index.ts 的 aiQuiz）。src 是素材編號：手機靠它知道每題出自哪一筆紀錄，
 * 才能在題目上標「出自你的單字本」、答完寫回那個單字的熟練度。
 * choices[0] 是正解，畫面會打亂——跟日檢題庫同一個慣例。
 */
export const quizSchema = obj({
  questions: arr(obj({ src: { type: 'integer' }, q: str, line: str, lineZh: str, choices: arr(str), explain: str })),
});

/** ゆい解說（見 explain.ts）。兩種各一份 schema：放在同一份裡會讓模型兩邊的欄位都填 */
export const explainChoiceSchema = obj({ why: str, rule: str, example: obj({ ja: str, kana: str, zh: str }) });
export const explainLineSchema = obj({ kana: str, meaning: str, points: arr(obj({ ja: str, zh: str })) });
export const explainAskSchema = obj({ onTopic: { type: 'boolean' }, answer: str, examples: arr(obj({ ja: str, kana: str, zh: str })) });
export const explainWordSchema = obj({ usage: str, confuse: arr(obj({ ja: str, zh: str })), examples: arr(obj({ ja: str, kana: str, zh: str })) });

/** 拍照變圖鑑（見 photoMap.ts）。ok 為 false 時只有 reason 有內容 */
export const photoSchema = obj({
  ok: { type: 'boolean' }, reason: str, title_zh: str, title_ja: str,
  caption: obj({ ja: str, kana: str, zh: str }),
  words: arr(obj({ ja: str, kana: str, zh: str, ex: obj({ ja: str, kana: str, zh: str }) })),
});

export const exampleSchema = obj({
  found: { type: 'boolean' },
  ja: str, kana: str, zh: str,
  examples: arr(obj({ ja: str, kana: str, zh: str })),
});
