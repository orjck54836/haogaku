import type { Goal } from '../state/data';

/**
 * 學習路線：依目標把主題排成一章一章的旅程。
 *
 * 原本挑課是照「分類順序」（curriculum.ts 的 goalCats）：選旅行的人會先把飲食分類的主題全部上完
 * （便利商店 → 餐廳 → 居酒屋 → 拉麵 → 咖啡廳 → 超市…），連續十幾堂都在吃東西，
 * 而且每堂各自獨立，上完不會覺得自己往前走了。後台 12/15：便利商店 71 人完成、餐廳 28、其他主題只剩個位數——
 * 大家只上首頁推的那一個，很少自己去找。
 *
 * 路線的三條原則：
 * 1. **跟著一趟旅程走**：落地 → 吃 → 上街 → 走遠 → 交朋友 → 出狀況 → 住下來。前一章是後一章的前提
 *    （會問路、會自我介紹之後才去交朋友）。
 * 2. **分類交錯**：一章最多兩個同類主題，不會連續十幾堂同一種場景。
 * 3. **一章 4 個主題**（少數 5 個）：一個主題 3 堂，一章 12〜15 堂，每天一堂大約兩週一章。
 *
 * 進階主題（minLevel L3）全部排在第 16 章以後，初級的人走完前 15 章才會碰到。
 * 選進階的人也走同一條：同一個主題給他的本來就是進階版內容。
 *
 * **第 1 章第一個主題不要動**：便利商店是第一堂課，完成率 94%，是調過的。
 * 每個主題只能出現一次，改完跑 `npx tsx scripts/check-routes.ts`。
 * 章的編號是畫面上的身分（「第 3 章」），**不要拿它當資料的 key**，存東西用主題 id。
 *
 * 目前只有旅行目標有路線，其他目標（留學、日商、興趣）還是照分類順序、畫面上不顯示章節。
 */
export type Chapter = {
  title: string;
  /** 一句話講這章學完能做什麼，章節卡和完成卡用 */
  desc: string;
  topics: string[];
};

const travel: Chapter[] = [
  { title: '落地第一天', desc: '下飛機、搭電車、住進飯店，順路買個便當', topics: ['konbini', 'airport', 'subway', 'hotel'] },
  { title: '吃遍日本', desc: '餐廳、拉麵、咖啡、居酒屋，想吃什麼都點得到', topics: ['restaurant', 'ramen', 'cafe', 'izakaya'] },
  { title: '開口不怕', desc: '道謝道歉、問路、介紹自己，跟陌生人也說得上話', topics: ['thanks-sorry', 'directions', 'self-intro', 'aizuchi'] },
  { title: '逛街購物', desc: '藥妝、衣服、退稅、退換貨，買東西不用比手畫腳', topics: ['drugstore', 'clothes', 'taxfree', 'returns'] },
  { title: '去更遠的地方', desc: '新幹線、公車、計程車，自己跑景點', topics: ['shinkansen', 'bus', 'taxi', 'sightseeing'] },
  { title: '交個日本朋友', desc: '聊得起來、接得住話、加 LINE 之後也會傳訊息', topics: ['friends', 'reactions', 'line-chat', 'compliments'] },
  { title: '出狀況也不怕', desc: '身體不舒服、找藥局、看醫生、東西弄丟', topics: ['body', 'pharmacy', 'clinic', 'lostfound'] },
  { title: '玩得像在地人', desc: '泡溫泉、唱 KTV、逛祭典，聽得懂年輕人在說什麼', topics: ['onsen', 'karaoke', 'matsuri', 'slang'] },
  { title: '約出去玩', desc: '邀人、被邀、聊動漫追星和球賽', topics: ['invitations', 'anime', 'concert', 'sports'] },
  { title: '四季的日本', desc: '聊天氣、賞花、過夏天、過新年', topics: ['weather', 'hanami', 'summer', 'newyear'] },
  { title: '說出心裡話', desc: '開心、抱怨、安慰人，用日文講感覺', topics: ['happy', 'complain', 'comfort', 'onomatopoeia'] },
  { title: '遇到天災', desc: '地震、颱風、緊急狀況時聽得懂、說得出', topics: ['emergency', 'earthquake', 'typhoon', 'bousai-prep'] },
  { title: '像住在這裡', desc: '買菜做飯、倒垃圾、跟鄰居打招呼、東西壞了找人修', topics: ['supermarket', 'cooking', 'garbage', 'neighbors', 'repairs'] },
  { title: '生活大小事', desc: '寄包裹、辦門號、買電器、剪頭髮、上健身房', topics: ['post', 'mobile', 'electronics', 'hairsalon', 'gym'] },
  { title: '禮數與節日', desc: '敬語入門、委婉地說意見、送禮和過節', topics: ['keigo-basics', 'opinions', 'gifts', 'holidays'] },
  { title: '搬來日本', desc: '找房子、接水電、區役所、開銀行戶頭', topics: ['renting', 'utilities', 'cityhall', 'bank'] },
  { title: '安頓下來', desc: '看牙醫、認得避難所、跟長輩說話、好好拜託人', topics: ['dentist', 'evacuation', 'elders', 'requests'] },
  { title: '敬語進階', desc: '尊敬語、謙讓語、常見錯誤、什麼時候可以不用敬語', topics: ['sonkeigo', 'kenjougo', 'keigo-mistakes', 'casual'] },
  { title: '在日本打工', desc: '面試、上班日常、接客用語、二手店', topics: ['baito-interview', 'baito', 'service-keigo', 'secondhand'] },
  { title: '進日商', desc: '面試、報連相、電話和郵件', topics: ['job-interview', 'horenso', 'business-phone', 'business-email'] },
  { title: '職場與人際', desc: '開會、聚餐、約會、關西腔和慣用句', topics: ['meeting', 'nomikai', 'dating', 'kansai', 'idioms'] },
];

const routes: Partial<Record<Goal, Chapter[]>> = { travel };

export const routeFor = (goal: Goal): Chapter[] | null => routes[goal] ?? null;
