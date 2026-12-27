# World Travel 공개판

한국·싱가포르·이집트·르완다·러시아를 걸어서 여행하며 기후와 지리, 생활문화를 살펴보는 3D 게임입니다. 누구나 내려받아 고쳐 볼 수 있습니다.

[English](#english)

## 실행하기

준비물: [Node.js](https://nodejs.org) 22.12 이상, [Git](https://git-scm.com), 빈 공간 약 4GB

```bash
git clone --depth 1 https://github.com/hyominyams-class/world-travel-open.git
cd world-travel-open
npm ci
npm run dev
```

화면에 나온 주소(보통 `http://localhost:5173`)를 브라우저에서 엽니다. 파일을 고치고 저장하면 화면이 바로 바뀝니다. 처음 내려받을 때는 용량이 커서 시간이 걸립니다.

## 어디를 고치면 되나요

| 바꾸고 싶은 것 | 위치 |
|---|---|
| 나라와 장소, 여행 순서 | `src/travel/countries.ts`, `src/travel/` |
| 화면 문구 (한국어·영어·스페인어) | `src/i18n/catalog.ts`, `src/travel/messages.ts` |
| 음식·장소 도감 | `src/travel/fieldGuide.ts` |
| 문화 이야기와 퀴즈 | `data/culture/` |
| 걷기, 카메라, 날씨, 3D 장면 | `src/life/` |
| 소리 | `src/life/LifeSoundscape.ts`, `tools/audio/build_open_sfx.py` |
| 모델·그림·음악 파일 | `public/` |

새 문구는 한국어·영어·스페인어를 모두 넣어야 검사를 통과합니다.

## 고친 뒤 확인하기

```bash
npm test
npm run build
```

`npm run build`의 결과는 `dist/` 폴더에 생깁니다.

## 내 게임으로 공개하기

GitHub에서 **Fork**를 누르면 내 계정에 복사본이 생깁니다. 거기서는 마음대로 고치고 올릴 수 있습니다. 인터넷에 공개하려면 `dist/` 폴더를 본인의 호스팅에 올리세요. 완성본이 약 1.4GB이니 용량 제한을 먼저 확인하세요.

이 저장소를 고쳐도 원래 게임과 그 배포 사이트는 바뀌지 않습니다.

## 이용 조건

수정과 공유는 자유이고, 상업적 이용은 할 수 없습니다. 자세한 내용은 [LICENSE.md](LICENSE.md)와 [CREDITS.md](CREDITS.md)에 있습니다.

원본과 다른 점: 배포용 파일과 내부 기록이 빠져 있고, 효과음 일부, 도서관 소품 2개, 남자 행인 14명의 팔과 상체 동작을 새로 만들어 넣었습니다.

## English

A 3D walking game about climate, geography and everyday culture in Korea, Singapore, Egypt, Rwanda and Russia. Clone it, change it and share your version.

You need Node.js 22.12 or later, Git and about 4 GB of free space.

```bash
git clone --depth 1 https://github.com/hyominyams-class/world-travel-open.git
cd world-travel-open
npm ci
npm run dev
```

Open the address shown in the terminal. Text lives in `src/i18n/catalog.ts` and `src/travel/messages.ts` (Korean, English and Spanish are all required), places and countries in `src/travel/`, the 3D world in `src/life/`, and media in `public/`. Check your changes with `npm test` and `npm run build`.

To publish your own version, fork this repository and upload `dist/` (about 1.4 GB) to your own hosting. Changes here never affect the original game or its website.

Differences from the original: release files and internal records are left out, and some sound effects, two library props and the upper-body motion of 14 male pedestrians were made anew.

Free to modify and share, not for commercial use. See [LICENSE.md](LICENSE.md) and [CREDITS.md](CREDITS.md).
