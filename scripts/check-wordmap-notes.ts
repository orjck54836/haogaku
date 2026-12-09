// 檢查圖鑑的每個詞都有例句、例句裡有出現那個詞：wordMapNote() 找不到時畫面安靜地不顯示，不跑這個不會發現漏寫
import { wordMaps } from '../src/content/wordMaps';
import { wordMapNote, wordMapNoteKeys } from '../src/content/wordMapExamples';

const want = new Set(wordMaps.flatMap(m => m.words.map(w => `${m.id}:${w[0]}`)));
let bad = 0;
for (const k of want) {
  const [m, ja] = k.split(':');
  const note = wordMapNote(m, ja);
  if (!note) { console.log('缺：', k); bad++; continue; }
  note.ex.forEach(([s, kana], i) => {
    // 活用過的詞找不到原形是正常的，只提醒、不算錯
    if (!s.includes(ja)) console.log(`提醒：${k} 第 ${i + 1} 句沒有原形`);
    if (/[一-龯]/.test(kana)) { console.log(`讀音有漢字：${k} 第 ${i + 1} 句`); bad++; }
  });
}
for (const k of wordMapNoteKeys()) if (!want.has(k)) { console.log('多：', k); bad++; }
console.log(`${want.size} 個詞，${bad} 個問題`);
process.exit(bad ? 1 : 0);
