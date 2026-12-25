// 코트 목록. 코트를 추가하려면 알맞은 묶음에 한 줄만 더하면 됩니다.
// kind: public(공공) | private(사설) | lesson(레슨장),
// rent: once(1회 대관) | regular(정기대관) | hourly(시간제 연습 확인) | lesson(레슨만 안내) | ask(대관 여부 미확인)
//  indoor: true | false | null(미확인) | "both"
// parts: 실내와 실외가 함께 있거나 면마다 예약 주소가 다를 때 나눠 적음 {t:이름, in:실내 여부, courts, price, priceText, url}
// open: 예약 오픈 규칙. {type:"monthly",day,time} 매월, {type:"rolling",days,time} 매일 N일 뒤 예약분 오픈
{
const naver = q => "https://map.naver.com/p/search/" + encodeURIComponent(q);
const YEYAK = "https://yeyak.seoul.go.kr/web/main.do";
const C = [];
const add = o => C.push({ rent: "once", kind: "public", indoor: false, phone: "", note: "", price: null, ...o });

// ── 여러 지역 ─────────────────────────────
add({ id: "saemul", name: "안양 새물공원 테니스장", area: "안양", courts: "하드 8면", price: 3500, priceText: "시간당 평일 3,500원·야간 6,500원 / 주말 5,000원·야간 9,500원", url: "https://www.auc.or.kr/reservation/program/rental/calendar?menuLevel=2&menuNo=351", open: [{ type: "monthly", day: 2, time: "21:00", label: "다음 달 정기대관" }, { type: "monthly", day: 8, time: "10:00", label: "추가 신청" }], note: "안양도시공사 로그인 필요. 한 달 최대 3시간.", src: "https://www.auc.or.kr/smpark/contents/view?contentsNo=137&menuLevel=2&menuNo=196" });
add({ id: "doksan", name: "독산 테니스장", area: "금천", courts: "6면", price: 5000, priceText: "시간당 평일 5,000원 / 주말 6,500원", url: YEYAK, phone: "02-855-8649", note: "서울시 공공서비스예약에서 접수.", src: "https://www.geumcheon.go.kr/portal/contents.do?key=985" });
add({ id: "sindorim", name: "신도림 테니스장", area: "구로", courts: "B·C코트 온라인 접수", price: 10000, priceText: "2시간 평일 주간 10,000원 / 주말·야간 13,000원 (조명 시간당 3,000원 별도)", url: YEYAK, phone: "02-2636-4503", note: "서울시 공공서비스예약에서 시간대별로 접수.", src: "https://www.guro.go.kr/sports/" });
add({ id: "mokdong", name: "목동 테니스장", area: "양천", indoor: "both", courts: "10면 (4·5·6번 실내)", price: 9900, priceText: "2시간 실외 평일 9,900원·주말 12,800원 / 실내 평일 23,000원·주말 30,000원", url: "https://www.ycs.or.kr/fmcs/4", phone: "02-2643-0686", open: [{ type: "rolling", days: 7, time: "09:30", label: "일반 예약" }, { type: "rolling", days: 7, time: "09:00", label: "양천구민 우선" }], note: "로그인 뒤 이용신청 > 대관신청.", src: "https://www.ycs.or.kr/fmcs/34" });
add({ id: "kiturami", name: "귀뚜라미 크린 테니스코트", area: "구로", kind: "private", indoor: "both", courts: "실내·실외", price: 15000, priceText: "실내 평일 6만~6만5천원대, 휴일 6만5천~8만5천원 / 실외 평일 1만5천~2만원, 휴일 2만5천~3만원 (계절·코트별로 다름)", url: "https://booking.kitutennis.co.kr/", phone: "02-2066-8212", open: [{ type: "monthly", day: 15, time: "09:00", label: "다음 달 대관" }], note: "2시간 단위, 짝수 시간대만 예약.", src: "https://kitutennis.co.kr/sub6.php" });
add({ id: "ictus", name: "익투스 테니스 (배곧)", area: "시흥", kind: "private", rent: "regular", indoor: true, courts: "실내", price: 40000, priceText: "연대관 6개월 26회 1,040,000원 (회당 약 4만원). 1회 대관료는 문의", url: naver("익투스테니스 시흥 배곧"), note: "경기 시흥시 배곧5로 66-22", src: "https://brand.smaxh.com/courts/yeondaegwan/112016" });
add({ id: "wonsi", name: "안산 원시운동장 테니스장", area: "안산", url: "https://reserve.ansan.go.kr/", note: "안산시 단원구 산단로 94. 안산시 통합예약에서 찾기.", src: "https://smaxh.com/ko-KR/courts/d7a1d34e-19bc-49ca-9d89-ebfdd289374c" });
add({ id: "gm-city", name: "광명시립 테니스장", area: "광명", price: 10000, priceText: "코트당 평일 조기·주간 10,000원, 야간 20,000원 + 연습이용료 (관외 30% 할증)", url: "https://reserve.gmuc.co.kr/user/tennis/tennisReservation.do?menu=d&menuFlag=T", phone: "02-2610-7377", note: "이용 당일 본인 신분증 필요.", src: "https://reserve.gmuc.co.kr/user/tennis/tennisMain.do" });
for (const n of [1, 2, 3]) add({ id: "gm-sc-" + n, name: `광명시체육회 테니스장 ${n}면 (오리로 493-7)`, area: "광명", courts: "1면", price: 10000, priceText: "2시간 평일 10,000원·야간 26,000원 / 주말 20,000원·야간 39,000원", url: "https://www.gmsportscouncil.kr/reservation/reservation.php?facility=tennis-" + n, note: "구름산 테니스장으로 추정. 사이트에는 구름산이라는 이름이 없음.", src: "https://www.gmsportscouncil.kr/reservation/facilities.php" });
add({ id: "tplus-gc", name: "테니스플러스 금천점", area: "금천", kind: "lesson", rent: "ask", indoor: true, url: naver("테니스플러스 금천점"), phone: "0507-1491-1617", note: "시흥대로 277 3층", src: "https://tennisonline.co.kr/en/courts/seoul" });

// ── 서울 공공 (구청·공단 예약) ─────────────────
const pub = (area, url, src, rows) => rows.forEach(([id, name, o = {}]) => add({ id, name, area, url, src, ...o }));
const S = "https://seoul-tennis.com/";
pub("강서", "https://sports.gangseo.seoul.kr/fmcs/64", "https://sports.gangseo.seoul.kr/fmcs/64", [["ujangsan", "우장산 테니스장", { courts: "4면" }], ["gangseo-gu", "강서구립 테니스장 (방화대교 남단)", { courts: "6면" }], ["hwanggeum", "황금내 테니스장", { courts: "1면", note: "주말만 운영" }]]);
pub("영등포", "https://srent.y-sisul.or.kr/page/rent/s04.od.list.asp", S + "yeongdeungpo-gu", [["ayc-hard", "안양천 하드코트 테니스장"], ["daelim", "대림운동장 테니스장", { url: "https://srent.y-sisul.or.kr/daerim/page/rent/s02.od.list.asp" }]]);
pub("양천", "https://www.yangcheon.go.kr/reservation/reservation/main.do", S + "yangcheon-gu", [["ogeum-br", "안양천 테니스장 (오금교 밑)"]]);
pub("금천", "https://www.geumcheon.go.kr/reserve/webErntList.do?key=115&rep=1", S + "geumcheon-gu", [["gasan", "가산유수지 체육공원 테니스장"]]);
pub("구로", "https://www.guro-gurosportsclub.or.kr/fmcs/3", S + "guro-gu", [["gocheok", "고척근린공원 테니스장"]]);
pub("송파", "https://www.ksponco.or.kr/online/tennis/resrvtn_aplictn.do", "https://www.ksponco.or.kr/online/tennis/usage_guide.do", [
  ["olympic-out", "올림픽공원 테니스장", { courts: "실외 14면", price: 10000, priceText: "시간당 평일 10,000원·야간 13,000원 / 주말 15,000원·야간 18,000원", open: [{ type: "rolling", days: 6, time: "09:00", label: "선착순" }] }],
  ["olympic-in", "올림픽공원 실내테니스장", { indoor: true, courts: "실내 4면", price: 30000, priceText: "시간당 평일 30,000원 / 주말 35,000원", open: [{ type: "rolling", days: 6, time: "09:00", label: "선착순" }] }]]);
pub("송파", "https://spc.esongpa.or.kr", S + "songpa-gu", [["ogeum", "오금공원 테니스장"], ["oryun", "오륜 테니스장"], ["songpa", "송파 테니스장"], ["seongnae", "성내천 테니스장", { url: "https://www.songpagongdan.or.kr" }]]);
const nw = (c) => "https://reservation.nowonsc.kr/sports/courtReserve_date?cate1=1&cate2=" + c, nwo = [{ type: "monthly", day: 19, time: "14:00", label: "다음 달 일반회원" }];
pub("노원", "", "https://reservation.nowonsc.kr/sports/tennis_list", [["madeul", "마들스포츠타운 테니스장", { url: nw(16), courts: "9면", open: nwo }], ["choansan", "초안산스포츠타운 테니스장", { url: nw(17), courts: "4면", open: nwo }], ["buramsan", "불암산스포츠타운 테니스장", { url: nw(15), courts: "3면", open: nwo }], ["suraksan", "수락산스포츠타운 테니스장", { url: nw(117), courts: "3면", open: nwo }]]);
pub("도봉", "", S + "dobong-gu", [["darakwon", "다락원체육공원 테니스장", { url: "https://yeyak.dobongsiseol.or.kr/rent/index.php?c_id=05&page_info=index&n_type=rent" }], ["changgol", "창골 테니스장", { url: "https://dbgta.or.kr/m/sub01_07_01.html" }]]);
pub("은평", "https://www.efmc.or.kr/fmcs/32", S + "eunpyeong-gu", [["ep-gu", "은평구립 테니스장", { note: "주말 대관" }], ["ep-rose", "장미 테니스장 (북한산저류조)"], ["ep-seon", "서오릉근린공원 선정테니스장"]]);
pub("강북", "https://blog.naver.com/680720_4", S + "gangbuk-gu", [["odong", "오동근린공원 테니스장"]]);

// ── 서울시 공공서비스예약에서 자동으로 읽는 곳 [장소명, 지역] ─────
// 여기에 없는 새 장소도 접수가 올라오면 앱에 저절로 나타납니다.
[["동부도로사업소 테니스장", "강남"],
  ["마루공원", "강남"],
  ["탄천물재생센터", "강남"],
  ["광나루 한강공원 테니스장", "강동"],
  ["서남물재생센터", "강서"],
  ["난지물재생센터 테니스장", "고양"],
  ["난우공원 테니스장", "관악"],
  ["선우공원", "관악"],
  ["뚝섬 한강공원 테니스장", "광진"],
  ["계남근린공원", "구로"],
  ["동작구 테니스장", "동작"],
  ["보라매공원", "동작"],
  ["난지한강테니스장", "마포"],
  ["망원나들목 테니스장", "마포"],
  ["망원한강테니스장", "마포"],
  ["월드컵공원 테니스장", "마포"],
  ["가좌테니스장", "서대문"],
  ["홍은테니스장", "서대문"],
  ["잠원한강테니스장", "서초"],
  ["응봉공원", "성동"],
  ["중랑물재생센터 테니스장", "성동"],
  ["월곡테니스장", "성북"],
  ["정릉테니스장", "성북"],
  ["남부도로사업소 테니스장", "영등포"],
  ["이촌 한강공원 테니스장", "용산"],
  ["한남테니스장", "용산"],
  ["삼청테니스장", "종로"],
  ["장충테니스장", "중구"]].forEach(([name, area]) => add({ id: "yk-" + name, name, area, url: YEYAK, auto: true, note: "서울시 공공서비스예약에서 접수.", src: YEYAK }));

// ── 경기 공공 ─────────────────────────────────
const ayPrice = { price: 3500, priceText: "시간당 평일 3,500원·야간 6,500원 / 주말 5,000원·야간 9,500원", phone: "031-382-3175" };
pub("안양", "https://www.aytennis.or.kr/guide", "https://anyang.go.kr/main/contents.do?key=1555", [["ay-main", "안양종합운동장 테니스장", { courts: "인조잔디 7면", ...ayPrice }], ["ay-hogye", "호계공원 테니스장", { courts: "하드 6면", ...ayPrice }], ["ay-center", "안양 중앙공원 테니스장", { courts: "클레이 4면", ...ayPrice }], ["ay-city", "안양시청 테니스장", { courts: "클레이 4면", ...ayPrice }], ["ay-free", "안양 자유공원 테니스장", { courts: "클레이 4면", ...ayPrice }]]);
pub("시흥", "https://www.shtennis.or.kr/", "https://www.shtennis.or.kr/", [["sh-city", "시흥시립 테니스코트", { price: 10000, priceText: "시간당 약 10,000원 (블로그 정보)", note: "온라인만 가능, 시흥시민 우선." }]]);
pub("시흥", "https://booking.naver.com/booking/6/bizes/1219139", "https://snusiheungsports.com/TENNIS", [["snu-sh", "서울대 시흥캠퍼스 스포츠파크", { price: 10000, priceText: "시간당 약 1만~2만원 (블로그 정보)", phone: "010-3734-5726", note: "네이버 예약." }]]);
pub("성남", "https://res.isdc.co.kr/facilityList.do?facType=29", "https://res.isdc.co.kr/facilityList.do?facType=29", ["탄천", "양지", "황송", "희망대", "수내", "대원", "태평", "야탑", "구미", "정자동체육시설", "양지공원상부"].map((n, i) => ["sn-" + i, "성남 " + n + " 테니스장", { note: "보통 1인 1일 1회, 2시간까지." }]));
pub("부천", "", "https://reserv.bucheon.go.kr/site/main/lending/lendingList?lending_inst_nm=tennis&inst_cate=01", [[205, "해그늘체육공원 테니스장 (인조잔디)", 0], [194, "해그늘체육공원 테니스장", 0], [116, "성주산체육공원 테니스장"], [193, "남부수자원 테니스장"], [192, "부천체육관 테니스장 (하드)"], [115, "부천종합운동장 테니스장"], [114, "소사배수지 테니스장"], [112, "원미 테니스장"], [111, "복사골 테니스장"], [195, "부천 실내테니스장", null, true], [188, "오정레포츠센터 테니스장"]].map(([s, n, p = null, ind = false]) => ["bc-" + s, n, { url: `https://reserv.bucheon.go.kr/site/main/lending/lendingDetail?lending_info_seq=${s}&inst_cate=01`, indoor: ind, price: p, priceText: p === 0 ? "무료" : "유료, 금액은 예약 페이지에서" }]));

// ── 사설: 대관 코트 (스매시 연대관 공개가 기준) ─────
// [상품번호, 이름, 지역, 6개월 26회 정가, 실내 여부]
[[88739,"서울 테니스클럽","송파",1716000],[112191,"고덕 해비치 강동 테니스클럽","강동",2002000],[112144,"STC 수도공고 테니스장","강남",2002000],[112005,"업스트림스포츠 양재","서초",2002000],[112172,"중앙여고 테니스장","서대문",2288000],[112166,"휘경여중 테니스코트","동대문",1976000],[112197,"힐사이드 테니스장","도봉",884000],[112179,"프로나우 테니스클럽","노원",2496000],[112029,"KBS스포츠월드 실내테니스장","강서",2860000,true],
[112204,"하성 골든필드","김포",1300000,false],[112175,"심플테니스 통진","김포",358800],[112174,"글래드 양촌","김포",832000],[112012,"아식스 양촌","김포",858000],[112102,"테니스메카 고촌","김포",1456000,false],[112161,"프로원 월곶","김포",2080000],[112186,"아우라 양촌","김포",858000],[112092,"이브 풍무","김포",572000],[112034,"뽀송이 양촌","김포",1040000],[112157,"테니스바이브 더 코트","김포",1196000],[112051,"왓어샷 김포","김포",1820000],[112205,"이브 고촌","김포",1144000],
[112044,"아너스 지축","고양",572000],[112072,"코트온 설문","고양",1040000],[112065,"왓어샷 일산","고양",1716000],[112133,"리얼테니스 일산","고양",1716000,true],[112188,"제이앤제이 설문","고양",1300000],[112109,"Air Court 화전","고양",1430000],[112060,"Y테니스 덕은상암점","고양",1040000],[112045,"상암산장","고양",858000],
[112101,"SS테니스 장안","화성",520000],[112111,"엠파이어 마도","화성",1040000,false],[112039,"루트82 팔탄","화성",1300000],[112053,"프로원 팔탄","화성",1040000,true],[112126,"KCP 양감","화성",520000],[112125,"향남테니스아카데미","화성",858000,true],[112098,"테니스메카 향남","화성",1820000],[112014,"올어바웃 병점","화성",1300000],
[112068,"용인CC 테니스장","용인",1144000],[112062,"테니스토리 처인","용인",780000],[112189,"레드브릭 수지","용인",2080000],[112187,"팔로우 기흥","용인",2002000],[112091,"송 테니스 캠프 대야","시흥",1144000,true],
[112017,"MK 초월","광주",1404000],[112085,"울룰루","광주",780000],[112081,"메가테니스 남한산성","광주",858000],[112088,"숲속 위례","하남",2002000],[112003,"TS 감북","하남",2418000],[112121,"이지 둔촌점","하남",910000],[112199,"메가테니스 감일","하남",1456000],[112130,"테니스마스터","하남",2080000],
[112134,"CAMP TENNIS 아천","구리",1716000],[112082,"TENNIS MOA 구리","구리",1820000],[112116,"TENNIS N 구리","구리",1820000],[112160,"탑스핀 구리","구리",1820000],
[112054,"오아시스 별내","남양주",1300000],[112093,"Four-Two","남양주",1820000],[112169,"TENNIS N 오남","남양주",1820000],[112061,"포레스트 화도","남양주",1820000],[112196,"TENNIS MOA 다산","남양주",1820000],[112046,"슈프림 B 오남","남양주",1144000,true],[112212,"덕소실내테니스","남양주",1300000,true],[112118,"테니스타운 와부","남양주",1300000],[112119,"YB 와부","남양주",1430000],[112094,"이프로 진건","남양주",1560000],[112066,"업테니스","남양주",1560000],[112049,"비비테니스","남양주",1820000],
[112200,"포시즌아레나","안산",2392000],[112041,"솔레아스","안산",520000],[112167,"선셋테니스클럽","파주",1040000],[112190,"더코트하우스 광탄","파주",1430000],[112063,"코트와이드 광탄","파주",1716000],[112107,"왓어샷 파주","파주",1300000],[112207,"엑소 테니스 아카데미","파주",1560000],[112057,"97스탠다드","양주",1300000],[96186,"공존 테니스파크","양주",1040000],[112106,"프렌즈 테니스 아레나","평택",858000],[112124,"제이디 서탄","평택",1560000],[111998,"MZB 단월","양평",1300000],[112037,"건국대 실내테니스장 대월","이천",1820000,true],[112192,"이천 테니스 아카데미","이천",520000],[112127,"SS테니스빌","가평",1560000,false],[112150,"제이제이마야","군포",800800],[112184,"B612 권선","수원",1040000]
].forEach(([n, name, area, p, indoor = null]) => add({ id: "sm-" + n, name, area, kind: "private", rent: "regular", indoor, price: Math.round(p / 26 / 100) * 100, priceText: `연대관 6개월 26회 ${p.toLocaleString("ko-KR")}원 (회당 약 ${(Math.round(p / 26 / 100) * 100).toLocaleString("ko-KR")}원)`, url: "https://brand.smaxh.com/courts/yeondaegwan/" + n, note: "매주 같은 시간 정기대관 기준. 1회 대관은 문의.", src: "https://brand.smaxh.com/courts/yeondaegwan" }));
add({ id: "gts-acro", name: "GTS 아크로점", area: "안양", kind: "private", indoor: true, courts: "실내 하드 1면", price: 31000, priceText: "시간당 30,000원 + 수수료 1,000원 (2026년 11월 기준)", url: naver("GTS 아크로점 안양 테니스"), open: [{ type: "rolling", days: 10, time: "09:00", label: "베이스라인 앱" }], note: "시민대로 230. 베이스라인 앱에서만 예약.", src: "https://www.baceline.io/en/blog/anyang-gts-acro-indoor-hard-court-guide" });

// ── 사설: 실내 연습장·아카데미 [이름, 전화, 주소] ─────
const inn = (area, rows) => rows.forEach(([name, phone, addr], i) => add({ id: "in-" + area + "-" + i, name, area, kind: "lesson", rent: "ask", indoor: true, phone, note: addr, url: naver(name + " " + area), src: "https://tennisonline.co.kr/en/courts/seoul" }));
inn("금천", [["가산 윔블던 실내 테니스 아카데미","02-862-7772","가산로 89"],["로브테니스","0507-1305-0996","남부순환로 1372"],["테니스블라썸","0507-1367-1354","가산로 137"],["패스트랠리","","시흥대로 482"],["퍼펙트테니스","0507-1401-4323","시흥대로139길 19"],["프로원테니스 금천","0507-1313-9808","시흥대로 143"]]);
inn("구로", [["구로윔블던실내테니스","0507-1493-7724","시흥대로 551"],["비거 테니스","0507-1311-9693","개봉로3길 87"],["예쓰테니스","0507-1400-9951","디지털로 235"],["원테니스","0507-1483-5030","개봉로23가길 76"],["호테니스","","구로중앙로 215"]]);
inn("양천", [["동화 실내테니스장","","목동동로 130"],["잼 실내테니스","0507-1335-0971","신목로5길 13"],["신정 위닝샷실내루프탑테니스","0507-1397-1791","신정이펜1로 90"],["아이엠 실내테니스","0507-1449-8976","신월로 358"],["탑테니스 목동점","0507-1352-8157","목동로 201"],["테니스로딩","0507-1494-1406","등촌로 10"],["테니스리퍼블릭 목동점","070-8998-2589","목동중앙로 73"],["테니스리퍼블릭 오목교점","070-8998-2589","오목로 324"]]);
inn("관악", [["세컨드랠리 관악점","0507-1432-2475","양녕로 29"],["써티올24 서울대입구점","0507-1333-1299","관악로14길 91"],["테니스플러스 관악점","0507-1350-9594","신림로3길 40"],["홍스실내테니스","","난우길 51"]]);
inn("강서", [["더스타프리테니스아카데미","0507-1351-0225","강서로17길 45"],["더에이스테니스","0507-1326-9405","마곡중앙4로 22"],["더테니스럭스아카데미","02-3664-3690","마곡중앙6로 65"],["라몬테니스","0507-1340-0760","강서로 402"],["비케이실내테니스","0507-1394-1004","방화동로 115"],["오픈테니스24 등촌점","0507-1325-2294","등촌로 197"],["조이 테니스 아카데미 마곡점","0507-1315-5212","마곡중앙6로 45"],["테니스리퍼블릭 발산점","0507-1322-2589","강서로54길 14"],["테니스비트 가양마곡점","0507-1484-1466","양천로 461"],["테니스픽아카데미 강서점","0507-1361-8714","강서로45길 174"],["헤이테니스스튜디오 강서구점","0507-1419-5792","강서로56가길 141"]]);
inn("영등포", [["네오테니스 문래점","0507-1371-3372","문래로 79-4"],["보라매파크실내테니스","0502-1903-0400","여의대방로 95"],["서울테니스","0507-1491-7725","영중로8길 15"],["스피어실내테니스","0507-1379-7626","선유로52길 11"],["써티올테니스 영등포역점","0507-1365-8351","영신로20길 12"],["아이앤 테니스스쿨","0507-1428-5205","영신로38길 15"]]);
for (const c of C) if (["doksan", "sindorim", "gm-city"].includes(c.id)) c.auto = true;
// 레슨장을 하나씩 찾아본 결과 (2026년 12월). 나머지는 공개된 대관 안내를 찾지 못해 ask로 둠
const fix = (id, o) => Object.assign(C.find(c => c.id === id) || {}, o);
fix("in-관악-0", { rent: "hourly", url: "https://www.racketime.com/secondrally_gwanak", note: "양녕로 29. 볼머신과 피클볼 코트를 시간제로 빌릴 수 있음. 요금은 예약 화면에서 확인.", src: "https://secondrally-gwanak.co.kr/" });
fix("in-관악-1", { rent: "hourly", url: "https://thirtyall24.co.kr", price: 24000, priceText: "볼머신 30분 13,000P부터, 1시간 24,000P", phone: "02-6953-3036", courts: "실내 2면", note: "관악로14길 91 지하 1층. 24시간 무인 볼머신 연습장, 30분 단위 예약.", src: "https://www.thirtyall24.com/" });
fix("in-금천-4", { courts: "자동 볼머신 코트 2면", note: "시흥대로139길 19. 레슨 중심이고 볼머신 코트가 있음. 수요일 휴무. 코트만 빌릴 수 있는지는 전화로 확인." });
fix("in-강서-8", { rent: "lesson", note: "양천로 461. 홈페이지에 레슨 프로그램만 안내됨.", src: "https://tennisbeats.com/22" });
fix("yk-계남근린공원", { indoor: "both", courts: "실내 3면, 실외 1면", price: 10000, priceText: "2시간 실외 10,000원·실내 30,000원 / 평일 야간과 주말은 13,000원·39,000원", src: "https://beomstory.co.kr/%EA%B3%84%EB%82%A8%EA%B7%BC%EB%A6%B0%EA%B3%B5%EC%9B%90%ED%85%8C%EB%8B%88%EC%8A%A4%EC%9E%A5-%ED%85%8C%EB%8B%88%EC%8A%A4%EA%B0%95%EC%8A%B5-%EB%93%B1%EB%A1%9D%EB%B0%A9%EB%B2%95%C2%B7%EC%BD%94%ED%8A%B8/" });
// ── 실내·실외 확인 결과 (2026년 12월) ──
const TP = "https://www.tennispick.net/court";
fix("kiturami", { courts: "실내 11면, 실외 2면", src: "https://www.metroseoul.co.kr/article/20240610500037", note: "2시간 단위, 짝수 시간대만 예약. 실내 A·B·C 코트는 평일에 레슨 전용.", parts: [
  { t: "실내", in: true, courts: "11면", price: 45000, priceText: "2시간 겨울(12~2월) 평일 56,000~71,000원, 휴일 76,000~81,000원" },
  { t: "실외", in: false, courts: "2면", price: 15000, priceText: "2시간 겨울(12~2월) 평일 15,000원, 휴일 25,000원 (조명 시간당 5,000원)" }] });
fix("mokdong", { parts: [
  { t: "실내", in: true, courts: "3면 (4·5·6번)", price: 23000, priceText: "2시간 평일 23,000원, 주말 30,000원" },
  { t: "실외", in: false, courts: "7면", price: 9900, priceText: "2시간 평일 9,900원, 주말 12,800원" }] });
fix("yk-계남근린공원", { parts: [
  { t: "실내", in: true, courts: "3면", price: 30000, priceText: "2시간 평일 주간 30,000원, 야간·주말 39,000원" },
  { t: "실외", in: false, courts: "1면", price: 10000, priceText: "2시간 평일 주간 10,000원, 야간·주말 13,000원" }] });
fix("sm-112041", { indoor: "both", rent: "once", url: "https://www.spacecloud.kr/space/59462", src: "https://www.spacecloud.kr/space/59462", price: 6000, priceText: "스페이스클라우드 표시가 기준", note: "광덕대로 161. 1시간부터 예약, 호스트 승인 뒤 확정.", parts: [
  { t: "실내", in: true, courts: "6층 1면", price: 6000, priceText: "시간당 6,000원" }, { t: "실외", in: false, courts: "8층 루프탑 1면", price: 10000, priceText: "시간당 10,000원" }] });
for (const id of ["yk-서남물재생센터", "darakwon", "sm-112111"]) fix(id, { indoor: "both", src: TP, parts: [{ t: "실내", in: true }, { t: "실외", in: false }] });
// 구름산: 광명시체육회 예약 화면이 면마다 따로 있어 한 곳으로 묶음
{ const g = C.filter(c => /^gm-sc-/.test(c.id)); fix("gm-sc-1", { name: "구름산 테니스장", courts: "3면", note: "소하동 210-2 (오리로 493-7). 광명시체육회 홈페이지에서 예약.", parts: g.map((c, i) => ({ t: i + 1 + "면", in: false, url: c.url })) }); for (const c of g.slice(1)) C.splice(C.indexOf(c), 1); }
const INDOOR = ["112174", "112072", "112051", "112107", "112081", "112186", "112039", "112049", "112066", "112118", "112169", "112082", "112093", "112121", "112124", "112160", "112187", "112017", "112190", "112063", "112150"];
for (const n of INDOOR) fix("sm-" + n, { indoor: true });
for (const n of ["112144", "112184"]) fix("sm-" + n, { indoor: false });
fix("sm-112102", { indoor: null }); // 자료마다 실내와 야외가 엇갈림
for (const id of ["yk-가좌테니스장", "sn-0"]) fix(id, { indoor: null, note: (C.find(c => c.id === id)?.note || "") + " 실내로 적힌 자료가 있으나 공식 안내로 확인하지 못함." });
const FACES = { "sm-112144": "하드 6면", "sm-112124": "하드 9면", "sm-112082": "하드 2면", "sm-112093": "하드 2면", "sm-112091": "인조잔디 2면", "sm-112039": "3면", "sm-112017": "3면", "sm-112003": "5면", "sm-112088": "4면", "sm-112121": "2면", "sm-112169": "2면", "sm-112186": "2면", "sm-112053": "4면", "sm-112109": "5면", "sm-88739": "7면", "sm-112130": "3면", "sm-112184": "2면", "sm-112174": "4면", "sm-112012": "4면", "in-금천-5": "3면", "yk-보라매공원": "7면", "yk-장충테니스장": "9면", "yk-한남테니스장": "12면", "yk-이촌 한강공원 테니스장": "8면", "yk-광나루 한강공원 테니스장": "8면", "yk-망원한강테니스장": "6면", "yk-뚝섬 한강공원 테니스장": "4면", "yk-잠원한강테니스장": "4면", "yk-남부도로사업소 테니스장": "7면", "yk-마루공원": "3면", "yk-삼청테니스장": "6면", "yk-난지물재생센터 테니스장": "4면", "yk-동작구 테니스장": "6면", "yk-선우공원": "3면", "yk-월곡테니스장": "4면", "gm-city": "13면", "ep-gu": "3면", "ep-seon": "3면", "ep-rose": "2면", oryun: "6면", songpa: "2면", seongnae: "2면", "bc-111": "6면", "bc-112": "6면", "bc-193": "3면", "sn-1": "12면", "sn-4": "6면", "sn-5": "3면", "sn-6": "4면", "sn-7": "2면", "sn-3": "2면" };
for (const [id, v] of Object.entries(FACES)) { const c = C.find(c => c.id === id); if (c && !c.courts) c.courts = v; }
globalThis.COURTS = C;
// 거리 계산용 지역 중심 좌표 (대략)
globalThis.AREAS = {"강남":[37.517,127.047],"강동":[37.530,127.124],"강북":[37.640,127.026],"강서":[37.551,126.850],"관악":[37.478,126.952],"광진":[37.538,127.082],"구로":[37.495,126.888],"금천":[37.457,126.895],"노원":[37.654,127.056],"도봉":[37.669,127.047],"동대문":[37.574,127.040],"동작":[37.512,126.940],"마포":[37.566,126.902],"서대문":[37.579,126.937],"서초":[37.484,127.033],"성동":[37.563,127.037],"성북":[37.589,127.017],"송파":[37.515,127.106],"양천":[37.517,126.867],"영등포":[37.526,126.896],"용산":[37.532,126.990],"은평":[37.603,126.929],"종로":[37.573,126.979],"중구":[37.564,126.998],"중랑":[37.606,127.093],"안양":[37.394,126.957],"광명":[37.479,126.865],"시흥":[37.380,126.803],"안산":[37.322,126.831],"부천":[37.503,126.766],"과천":[37.429,126.988],"군포":[37.362,126.935],"의왕":[37.345,126.968],"성남":[37.420,127.127],"수원":[37.263,127.029],"용인":[37.241,127.178],"화성":[37.200,126.831],"고양":[37.658,126.832],"김포":[37.615,126.716],"파주":[37.760,126.780],"양주":[37.785,127.046],"구리":[37.594,127.130],"남양주":[37.636,127.217],"하남":[37.539,127.215],"광주":[37.429,127.255],"이천":[37.272,127.435],"평택":[36.992,127.113],"양평":[37.492,127.488],"가평":[37.831,127.510]};
}
