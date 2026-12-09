// 檢查圖鑑的每個詞都有例句、例句裡有出現那個詞：wordMapNote() 找不到時畫面安靜地不顯示，不跑這個不會發現漏寫
import { wordMaps } from '../src/content/wordMaps';
import { wordMapNote, wordMapNoteKeys } from '../src/content/wordMapExamples';
import { mapDialogue, mapDialogueIds } from '../src/content/mapDialogues';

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

// 情境對話：規則在 mapDialogues.ts 檔頭
const mapIds = new Set(wordMaps.map(m => m.id));
for (const m of wordMaps) {
  const dl = mapDialogue(m.id);
  if (!dl) { console.log('缺對話：', m.id); bad++; continue; }
  if (dl.lines.length !== 6) { console.log(`對話不是 6 句：${m.id}`); bad++; }
  dl.lines.forEach(([who, ja, kana, , keys], i) => {
    const at = `${m.id} 第 ${i + 1} 句`;
    if (who !== (i % 2 ? 'you' : 'them')) { console.log(`順序不對：${at}`); bad++; }
    if (/[一-龯]/.test(kana)) { console.log(`讀音有漢字：${at}`); bad++; }
    if (who === 'you') {
      if (!keys?.length) { console.log(`你說的句子沒有 key：${at}`); bad++; }
      for (const k of keys ?? []) {
        const [form, read] = k.split('|');
        if (!ja.includes(form)) { console.log(`key「${form}」不在句子裡：${at}`); bad++; }
        if (read && !kana.includes(read)) { console.log(`key 讀音「${read}」不在整句讀音裡：${at}`); bad++; }
        if (!read && /[一-龯]/.test(form)) { console.log(`key「${form}」有漢字但沒寫讀音：${at}`); bad++; }
      }
      if (ja.length > 25) console.log(`提醒：${at} 超過 25 字`);
      if (!m.words.some(w => ja.includes(w[0]) || (w[1] && kana.includes(w[1])))) console.log(`提醒：${at} 沒用到圖鑑上的詞（原形）`);
    }
  });
}
for (const id of mapDialogueIds()) if (!mapIds.has(id)) { console.log('多的對話：', id); bad++; }
console.log(`${want.size} 個詞，${bad} 個問題`);
process.exit(bad ? 1 : 0);
