// 같이 치기 약속은 마지막 후보 날짜의 다음 날까지만 둔다(처리방침에 적은 기간). 하루에 한 번 지난 것을 지운다
export async function tidyPlays(db, now = new Date()) {
  let n = 0;
  for (let i = 0; i < 10; i++) { const old = await db.find("plays", [["end", "LESS_THAN_OR_EQUAL", now]], 400); if (old.length) await db.write({ remove: old.map(p => "plays/" + p.id) }); n += old.length; if (old.length < 400) break; }
  return n;
}
