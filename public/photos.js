// 실제 코트 사진: 이용이 허락된 사진만 넣는다(공공누리 제1유형, CC0, CC BY, CC BY-SA). 상업적 이용이나 변경을 막은 사진은 쓰지 않는다.
// 코트 번호: { file: img 안의 파일, by: 만든 사람이나 기관, title: 원래 제목, src: 원본 쪽, license: 이용 조건, terms: 조건 주소, edit: 고친 내용 }
{
const wiki = f => "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(f.replace(/ /g, "_")), CC = "https://creativecommons.org/licenses/";
globalThis.PHOTOS = {
  "olympic-out": { file: "real-olympic-park.webp", by: "Woohyung Seol", title: "2022 코리아오픈 때의 센터코트", src: wiki("Korea Open 2022 center court at Olympic Park with smaxh signage.jpg"), license: "CC BY-SA 4.0", terms: CC + "by-sa/4.0/deed.ko", edit: "자르고 크기를 줄임" },
  "kpe37f0c9": { file: "real-sohnkeechung.webp", by: "디와이", title: "손기정공원 테니스장, 2024년", src: wiki("손기정공원 테니스장.jpg"), license: "CC BY-SA 4.0", terms: CC + "by-sa/4.0/deed.ko", edit: "자르고 크기를 줄임" },
  "kp46c2ca5": { file: "real-manseok.webp", by: "우수", title: "수원 만석공원 테니스장, 2016년", src: wiki("수원 만석공원 테니스장 1.jpg"), license: "CC BY 4.0", terms: CC + "by/4.0/deed.ko", edit: "자르고 크기를 줄임" }
};
}
