import { readStudioTab, type StudioTab as Tab } from './game/routes';
import { LanguageSwitcher, useLocale } from "./i18n";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  CloudRain,
  Compass,
  ExternalLink,
  FileText,
  Grid2X2,
  Home,
  Layers3,
  Leaf,
  MapPin,
  Mountain,
  Search,
  SlidersHorizontal,
  Snowflake,
  Sun,
  Wind,
  X,
} from "lucide-react";
import { loadScenario, sampleScenario } from "./data/weather";
import type { Season, WeatherScenario } from "./shared/contracts";

const LifePage = lazy(() => import("./life/LifePage"));
const CafeStudyPage = lazy(() => import("./world/CafeStudyPage"));
const JourneyPage = lazy(() => import("./world/JourneyPage"));
const CityhallPage = lazy(() => import("./world/CityhallPage"));
const MaterialViewer = lazy(() => import("./world/MaterialViewer"));
type Reference = {
  id: string;
  displayUrl: string;
  purpose: string;
  author: string;
  license: string;
  licenseUrl: string;
  filePage: string;
  dateTimeOriginal: string;
  visualFeatures?: string[] | string;
  limitations?: string[] | string;
};
type MapZone = {
  id: string;
  originEN: number[];
  buildings: { id: string; ringsLocalXY: number[][][]; heightSource: string }[];
  roads: { id: string; pointsLocalXY: number[][]; highway: string }[];
  quality: { guessedHeightCount: number; buildingLevelEstimatedCount: number };
};
const referenceText = (value: string[] | string | undefined) =>
  Array.isArray(value) ? value.join(" · ") : value;
const gen = "/library/generated/";
const names: Record<string, string> = {
  "cityhall-plaza": "서울광장과 두 청사",
  "myeongdong-street-01": "명동의 바닥 방향 표지",
  "myeongdong-night-market": "명동 가로의 밀도",
  "namdaemun-ro-night": "남대문로의 야경",
  "hoehyeon-intersection": "회현의 넓은 교차로",
  "sungnyemun-kocis": "숭례문의 목조 세부",
  "tower-itaewon-pinhole": "도시 너머의 타워",
  "tower-day-flickr": "팔각정의 처마와 단청",
  "tower-sunset": "타워 전체 실루엣",
  "tower-park": "낙엽수와 상록수",
  "tower-park-view": "숲 사이로 보이는 타워",
  "autumn-park": "가을의 수관과 빛",
  "trail-event": "돌담 옆 화강석 계단",
  "plaza-locks": "전망 공간의 난간",
};
const notes: Record<string, string> = {
  "cityhall-plaza": "석재 구 청사 · 곡면 유리 신 청사",
  "myeongdong-street-01": "바닥 표지 · 한글 지명 · 금속 표면",
  "myeongdong-night-market": "간판의 높이 · 가로의 깊이",
  "namdaemun-ro-night": "큰길의 폭 · 건물 층별 빛",
  "hoehyeon-intersection": "고층 건물 · 횡단보도 · 스케일",
  "sungnyemun-kocis": "전통 목구조 · 단청 · 처마 세부",
  "tower-itaewon-pinhole": "원경의 스케일과 스카이라인",
  "tower-day-flickr": "기둥 · 지붕 하부 · 석재 기단",
  "tower-sunset": "주 몸체 · 전망부 · 안테나",
  "tower-park": "11월의 잎 상태 · 완만한 길",
  "tower-park-view": "수관과 타워의 시선 관계",
  "autumn-park": "수종별 낙엽 색과 밀도",
  "trail-event": "계단의 폭 · 돌담 · 경사",
  "plaza-locks": "철제 구조와 작은 반복 요소",
};
const seasons: { id: Season; label: string; icon: typeof Sun }[] = [
  { id: "summer", label: "여름", icon: Sun },
  { id: "winter", label: "겨울", icon: Snowflake },
  { id: "spring", label: "봄", icon: Leaf },
  { id: "autumn", label: "가을", icon: Wind },
];
const routes: { id: Tab; label: string; icon: typeof Sun }[] = [
  { id: "life", label: "서울의 하루", icon: Home },
  { id: "journey", label: "기후 탐험", icon: Compass },
  { id: "city", label: "서울광장", icon: MapPin },
  { id: "board", label: "제작 보드", icon: Compass },
  { id: "references", label: "실제 자료", icon: Search },
  { id: "materials", label: "재질 검수", icon: Layers3 },
  { id: "weather", label: "기상 데이터", icon: CloudRain },
  { id: "map", label: "공간 데이터", icon: MapPin },
];

function Lightbox({
  src,
  title,
  children,
  onClose,
}: {
  src: string;
  title: string;
  children?: React.ReactNode;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="lightbox"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="lightbox-top">
        <h2>{title}</h2>
        <button
          autoFocus
          className="icon-button"
          onClick={onClose}
          aria-label="닫기"
        >
          <X size={22} />
        </button>
      </div>
      <img src={src} alt={title} />
      <div className="lightbox-caption">{children}</div>
    </dialog>
  );
}

export default function StudioApp() {
  const { t } = useLocale();
  const [tab, setTab] = useState<Tab>(() => readStudioTab(new URL(location.href)));
  const [refs, setRefs] = useState<Reference[]>([]);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState("전체");
  const [selected, setSelected] = useState<Reference | null>(null);
  const [concept, setConcept] = useState<string | null>(null);
  const [heroView, setHeroView] = useState<"cityhall" | "namsan">("cityhall");
  const [material, setMaterial] = useState("granite");
  const [repeat, setRepeat] = useState(false);
  const [smooth, setSmooth] = useState(false);
  const [live3d, setLive3d] = useState(false);
  useEffect(() => {
    let active = true;
    fetch("/library/references.json")
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (active) setRefs(data.assets);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, []);
  const changeTab = (next: Tab) => {
    setTab(next);
    history.replaceState(null, '', `/studio?scene=${next}`);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const visibleRefs = refs.filter(
    (r) =>
      filter === "전체" ||
      (filter === "서울 도심" &&
        [
          "cityhall-plaza",
          "myeongdong-street-01",
          "myeongdong-night-market",
          "namdaemun-ro-night",
          "hoehyeon-intersection",
          "sungnyemun-kocis",
        ].includes(r.id)) ||
      (filter === "건축" &&
        ["tower-day-flickr", "tower-sunset", "plaza-locks"].includes(r.id)) ||
      (filter === "길과 숲" &&
        ["trail-event", "tower-park-view"].includes(r.id)) ||
      (filter === "계절과 원경" &&
        ["tower-itaewon-pinhole", "tower-park", "autumn-park"].includes(r.id)),
  );
  const materialUrl =
    gen +
    (material === "granite" ? "granite-paving-v1.png" : "pine-bark-v1.png");
  return (
    <div className="studio-shell">
      <div className="studio-mode-bar"><strong>{t("game.studio.title")}</strong><span>{t("game.studio.description")}</span><a href="/">{t("game.backToTitle")} <ArrowRight size={15} /></a></div>
      <header className="site-header">
        <button className="brand" onClick={() => changeTab("life")}>
          <span className="brand-symbol">
            <Mountain size={24} />
          </span>
          <span>
            {t("app.brand")}<small>SEOUL FIELD STUDIO</small>
          </span>
        </button>
        <nav aria-label={t("nav.label")}>
          {routes.map((r) => (
            <button
              key={r.id}
              className={tab === r.id ? "active" : ""}
              onClick={() => changeTab(r.id)}
              aria-current={tab === r.id ? "page" : undefined}
            >
              <r.icon size={16} />
              {t(`nav.${r.id}`)}
            </button>
          ))}
        </nav>
        <LanguageSwitcher />
        <div className="project-state">
          <span />
          {t("app.places")}
        </div>
      </header>
      <main>
        {tab === "life" && <Suspense fallback={<div className="loading-panel">{t("loading.life")}</div>}><LifePage presentation="studio" /></Suspense>}
        {tab === "cafe-study" && <Suspense fallback={<div className="loading-panel">{t("loading.cafe")}</div>}><CafeStudyPage /></Suspense>}
        {tab === "journey" && <Suspense fallback={<div className="loading-panel">{t("loading.journey")}</div>}><JourneyPage /></Suspense>}
        {tab === "city" && (
          <Suspense
            fallback={
              <div className="loading-panel">{t("loading.city")}</div>
            }
          >
            <CityhallPage />
          </Suspense>
        )}
        {tab === "board" && (
          <>
            <section className="board-intro">
              <div className="intro-copy">
                <p className="eyebrow">
                  SEOUL, KOREA <span>37.5512° N · 126.9881° E</span>
                </p>
                <h1>
                  서울을 걸어,
                  <br />
                  남산까지.
                </h1>
                <p className="lede">
                  넓은 광장과 도시의 골목을 지나,
                  <br />
                  숲길 끝에서 다시 서울을 바라보다.
                </p>
                <button
                  className="primary-button"
                  onClick={() => changeTab("references")}
                >
                  실제 서울 살펴보기 <ArrowRight size={18} />
                </button>
                <div className="intro-meta">
                  <span>
                    <span className="status-dot" />
                    자료 수집 · 재질 검수
                  </span>
                  <span>2026. 09. 09</span>
                </div>
              </div>
              <figure className="hero-figure">
                <button
                  onClick={() =>
                    setConcept(
                      heroView === "cityhall"
                        ? "seoul-cityhall-keyart-v1.png"
                        : "namsan-summer-keyart-v1.png",
                    )
                  }
                  aria-label="서울 디자인 참고안 크게 보기"
                >
                  <img
                    src={
                      gen +
                      (heroView === "cityhall"
                        ? "seoul-cityhall-keyart-v1.png"
                        : "namsan-summer-keyart-v1.png")
                    }
                    alt={
                      heroView === "cityhall"
                        ? "넓은 서울광장과 시청, 고층 건물이 있는 생성 디자인 참고안"
                        : "팔각정과 서울타워의 생성 디자인 참고안"
                    }
                  />
                </button>
                <figcaption>
                  <div className="hero-switch">
                    <button
                      className={heroView === "cityhall" ? "selected" : ""}
                      onClick={() => setHeroView("cityhall")}
                    >
                      01 도심
                    </button>
                    <button
                      className={heroView === "namsan" ? "selected" : ""}
                      onClick={() => setHeroView("namsan")}
                    >
                      02 남산
                    </button>
                  </div>
                  <span className="generated-label">
                    AI 생성 참고안 · 실제 배치와 다름
                  </span>
                  <ArrowUpRight size={18} />
                </figcaption>
              </figure>
            </section>
            <section className="resource-strip" aria-label="확보한 제작 자료">
              {[
                [
                  "실제 사진",
                  String(refs.length || 14),
                  "출처·촬영 시기 확인",
                  "references",
                ],
                ["생성 에셋", "05", "참고안 3 · 재질 후보 2", "materials"],
                ["과거 날씨", "04", "서울의 계절별 사례", "weather"],
                ["공간 자료", "03", "시청 · 명동 · 남산", "map"],
              ].map(([label, n, sub, to]) => (
                <button key={label} onClick={() => changeTab(to as Tab)}>
                  <span className="resource-number">{n.padStart(2, "0")}</span>
                  <span>
                    <strong>{label}</strong>
                    <small>{sub}</small>
                  </span>
                  <ArrowUpRight size={17} />
                </button>
              ))}
            </section>
            <section className="journey-strip" aria-label="서울 탐험 구역 계획">
              <div>
                <span>01 · CITY HALL</span>
                <h3>서울광장·시청</h3>
                <p>넓은 광장과 도시의 스카이라인</p>
              </div>
              <span className="portal-link">
                포털
                <ArrowRight size={16} />
              </span>
              <div>
                <span>02 · DOWNTOWN</span>
                <h3>명동·회현 가로</h3>
                <p>큰길과 골목을 오가는 도심 탐험</p>
              </div>
              <span className="portal-link">
                포털
                <ArrowRight size={16} />
              </span>
              <div>
                <span>03 · NAMSAN</span>
                <h3>숲길에서 타워까지</h3>
                <p>오르는 길 끝에서 바라보는 서울</p>
              </div>
            </section>
            <section className="references-section">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">LOOK CLOSELY</p>
                  <h2>장소를 만드는 디테일</h2>
                </div>
                <button
                  className="text-button"
                  onClick={() => changeTab("references")}
                >
                  전체 자료 <ArrowRight size={17} />
                </button>
              </div>
              <div className="reference-row">
                {[
                  "cityhall-plaza",
                  "myeongdong-night-market",
                  "tower-day-flickr",
                  "trail-event",
                ].map((id) => {
                  const r = refs.find((v) => v.id === id);
                  return r ? (
                    <ReferenceCard
                      key={id}
                      item={r}
                      onClick={() => setSelected(r)}
                    />
                  ) : null;
                })}
              </div>
              {error && (
                <p role="alert">
                  사진 목록을 불러오지 못했어요. 페이지를 새로고침해 주세요.
                </p>
              )}
            </section>
            <section className="weather-feature">
              <figure>
                <button
                  onClick={() => setConcept("namsan-weather-directions-v1.png")}
                  aria-label="날씨와 계절 참고안 크게 보기"
                >
                  <img
                    loading="lazy"
                    src={gen + "namsan-weather-directions-v1.png"}
                    alt="같은 남산 풍경의 맑은 여름, 비, 눈 없는 겨울, 가을 비교 참고안"
                  />
                </button>
                <figcaption>
                  AI 생성 연출 참고안 · 패널 순서: 맑음 / 비 / 추위 / 가을
                </figcaption>
              </figure>
              <div>
                <p className="eyebrow">ONE PLACE, FOUR ATMOSPHERES</p>
                <h2>
                  같은 길,
                  <br />
                  달라지는 감각.
                </h2>
                <p>
                  비가 내리면 돌바닥이 어두워지고,
                  <br />
                  낙엽이 진 겨울에도 소나무는 남아 있습니다.
                </p>
                <p className="muted">
                  실제 기상 시퀀스와 별도로 보는 시각 방향입니다. 겨울 자료에는
                  강설이 없습니다.
                </p>
                <button
                  className="text-button"
                  onClick={() => changeTab("weather")}
                >
                  날씨 데이터 확인 <ArrowRight size={18} />
                </button>
              </div>
            </section>
            <section className="next-step">
              <div>
                <span className="step-label">제작 순서</span>
                <h3>자료 확인 → 재질 검수 → 기준 모델 → 도시 제작</h3>
                <p>시청·광장 → 명동·회현 → 남산 · 충분한 보행과 구역 간 포털</p>
              </div>
              <button
                className="secondary-button"
                onClick={() => changeTab("materials")}
              >
                재질 검수 열기 <ChevronRight size={17} />
              </button>
            </section>
          </>
        )}
        {tab === "references" && (
          <section className="page-section">
            <PageTitle
              tag="FIELD REFERENCES"
              title="서울을 알아보는 장면들"
              description="사진은 구조·재질·시선의 근거입니다. 촬영 시기와 관점에 따라 보이는 모습을 확인하세요."
            />
            <div className="toolbar">
              <div className="segmented">
                {["전체", "서울 도심", "건축", "길과 숲", "계절과 원경"].map(
                  (f) => (
                    <button
                      key={f}
                      className={f === filter ? "selected" : ""}
                      aria-pressed={f === filter}
                      onClick={() => setFilter(f)}
                    >
                      {f}
                    </button>
                  ),
                )}
              </div>
              <span>{visibleRefs.length}개의 자료</span>
            </div>
            <div className="references-grid">
              {visibleRefs.map((r) => (
                <ReferenceCard
                  key={r.id}
                  item={r}
                  onClick={() => setSelected(r)}
                />
              ))}
            </div>
            {error && (
              <p role="alert">
                사진 목록을 불러오지 못했어요. 페이지를 새로고침해 주세요.
              </p>
            )}
            <div className="fact-grid">
              <article>
                <FileText size={21} />
                <h3>타워 전체 높이</h3>
                <strong className="fact-number">
                  236.7 <small>m</small>
                </strong>
                <p>
                  전체 높이는 운영 주체 자료를 참고합니다. 전망부와 설비 링의
                  세부 치수는 사진 기반 추정 단계입니다.
                </p>
                <a
                  href="https://ytn.co.kr/etc/seoultower_introduction.pdf"
                  target="_blank"
                  rel="noreferrer"
                >
                  YTN 공식 자료 <ExternalLink size={14} />
                </a>
              </article>
              <article>
                <Mountain size={21} />
                <h3>정밀 지형은 아직 미확보</h3>
                <p>
                  지도 건물 윤곽과 기상 격자는 지면 높이를 대신하지 않습니다. 첫
                  보행 경사와 쉼터 위치는 게임용 설계값으로 남깁니다.
                </p>
                <a
                  href="https://www.seoultower.co.kr/en/intro/brand"
                  target="_blank"
                  rel="noreferrer"
                >
                  타워 공식 소개 <ExternalLink size={14} />
                </a>
              </article>
              <article>
                <Leaf size={21} />
                <h3>계절을 섞지 않기</h3>
                <p>
                  11월 사진의 잎 없는 나무와 상록수, 8월 사진의 울창한 수관을
                  구분합니다. 여름 풍경의 색만 바꿔 겨울로 쓰지 않습니다.
                </p>
                <button
                  className="text-button"
                  onClick={() => changeTab("weather")}
                >
                  계절 자료 보기 <ArrowRight size={15} />
                </button>
              </article>
            </div>
          </section>
        )}
        {tab === "materials" && (
          <section className="page-section">
            <PageTitle
              tag="MATERIAL LAB"
              title="표면에서 시작하는 풍경"
              description="생성 이미지가 평면과 곡면에서 어떻게 보이는지 확인하세요. 현재는 base color 후보이며 정밀 PBR 스캔이 아닙니다."
            />
            <div className="material-layout">
              <div>
                <div className="toolbar">
                  <div className="segmented">
                    <button
                      className={material === "granite" ? "selected" : ""}
                      onClick={() => setMaterial("granite")}
                    >
                      화강석 포장
                    </button>
                    <button
                      className={material === "bark" ? "selected" : ""}
                      onClick={() => setMaterial("bark")}
                    >
                      소나무 수피
                    </button>
                  </div>
                  <button
                    className={"small-button " + (repeat ? "selected" : "")}
                    aria-pressed={repeat}
                    onClick={() => setRepeat(!repeat)}
                  >
                    <Grid2X2 size={15} />2 × 2 반복
                  </button>
                </div>
                <div
                  className={"texture-display " + (repeat ? "repeated" : "")}
                  style={{ backgroundImage: `url(${materialUrl})` }}
                  role="img"
                  aria-label={`${material === "granite" ? "화강석" : "소나무 수피"} 재질 ${repeat ? "반복" : "원본"} 보기`}
                />
              </div>
              <aside className="material-details">
                <span className="tag">IMAGEGEN · 생성 후보</span>
                <h2>
                  {material === "granite" ? "화강석 포장" : "소나무 수피"}
                </h2>
                <p>
                  {material === "granite"
                    ? "차가운 회색의 광물 입자와 좁은 줄눈. 산책길과 계단의 근경에 사용할 후보입니다."
                    : "적갈색과 회색이 섞인 세로 균열. 남산 소나무를 위한 범용 수피 후보입니다."}
                </p>
                <dl>
                  <div>
                    <dt>색 공간</dt>
                    <dd>sRGB</dd>
                  </div>
                  <div>
                    <dt>현재 맵</dt>
                    <dd>Base color</dd>
                  </div>
                  <div>
                    <dt>Normal / Height</dt>
                    <dd>미제작</dd>
                  </div>
                  <div>
                    <dt>검수 상태</dt>
                    <dd>수정 후 재검수</dd>
                  </div>
                </dl>
                <div className="review-note">
                  <SlidersHorizontal size={18} />
                  <div>
                    <strong>채택 전 확인</strong>
                    <p>
                      {material === "granite"
                        ? "반복 경계에서 줄눈 간격이 이어지지 않습니다. 이음새를 보정하기 전 대면적 바닥에는 쓰지 않습니다."
                        : "균열에 명암이 포함돼 있습니다. 밝기 균일화와 타일 경계 보정 후 나무의 곡면에서 다시 확인합니다."}
                    </p>
                  </div>
                </div>
                <a className="secondary-button" href={materialUrl} download>
                  원본 PNG 받기 <ArrowDownToLine size={17} />
                </a>
              </aside>
            </div>
            <div className="section-heading study-heading">
              <div>
                <p className="eyebrow">BLENDER → GLB → WEB</p>
                <h2>동일 에셋의 렌더 비교</h2>
              </div>
              <button
                className="small-button"
                aria-pressed={smooth}
                onClick={() => setSmooth(!smooth)}
              >
                <SlidersHorizontal size={16} />
                {smooth ? "거칠기 0.25" : "거칠기 0.85"}
              </button>
            </div>
            {live3d ? (
              <Suspense
                fallback={<div className="loading-panel">3D 뷰어 준비 중…</div>}
              >
                <MaterialViewer smooth={smooth} />
              </Suspense>
            ) : (
              <div className="study-poster">
                <img
                  loading="lazy"
                  src={
                    "/assets/studies/material-study-" +
                    (smooth ? "smooth" : "dry") +
                    ".png"
                  }
                  alt="화강석 평면과 구, 수피 원통, 1m 큐브가 있는 Blender 검수 렌더"
                />
                <button
                  className="primary-button"
                  onClick={() => setLive3d(true)}
                >
                  <Layers3 size={18} />
                  3D로 직접 살펴보기 <span>7.2 MB</span>
                </button>
              </div>
            )}
            <div className="study-notes">
              <p>
                <strong>
                  {live3d
                    ? "Babylon.js · GLB 실시간 뷰"
                    : "Blender 5.2.1 · 실제 렌더"}
                </strong>
                <br />
                1m 큐브 · 4.8m 반복 평면 · 지름 0.64m 원통
              </p>
              <p>
                거칠기만 바꾼 재질 반응 검사입니다.
                <br />
                바닥이 젖는 물리 시뮬레이션은 아직 연결하지 않았습니다.
              </p>
              <a
                href="/assets/studies/material-study.glb"
                download
                className="text-button"
              >
                GLB 받기 <ArrowDownToLine size={16} />
              </a>
            </div>
          </section>
        )}
        {tab === "weather" && <WeatherPanel />}
        {tab === "map" && <MapPanel />}
      </main>
      <footer>
        <span>
          <Mountain size={17} /> 서울 제작실{" "}
          <span className="footer-divider">/</span> 기후 탐험 프로젝트
        </span>
        <span>
          {tab === "city" ? "첫 도시 모델" : "자료·에셋 제작실"} <span className="footer-divider">·</span> 로컬
          작업본
        </span>
      </footer>
      {selected && (
        <Lightbox
          src={selected.displayUrl}
          title={names[selected.id]}
          onClose={() => setSelected(null)}
        >
          <div className="lightbox-info">
            <div>
              <strong>{notes[selected.id]}</strong>
              <p>
                {selected.dateTimeOriginal} · {selected.author}
              </p>
              <p>{referenceText(selected.visualFeatures)}</p>
              <p className="muted">{referenceText(selected.limitations)}</p>
            </div>
            <div>
              <a href={selected.filePage} target="_blank" rel="noreferrer">
                원본 자료 <ExternalLink size={14} />
              </a>
              <a
                href={selected.licenseUrl || selected.filePage}
                target="_blank"
                rel="noreferrer"
              >
                {selected.license} <ExternalLink size={14} />
              </a>
            </div>
          </div>
        </Lightbox>
      )}
      {concept && (
        <Lightbox
          src={gen + concept}
          title={
            concept.includes("weather")
              ? "날씨·계절 연출 참고안"
              : concept.includes("cityhall")
                ? "서울 도심 디자인 참고안"
                : "남산 여름 디자인 참고안"
          }
          onClose={() => setConcept(null)}
        >
          <p>
            Imagegen 생성 이미지 · 실제 현장 사진이나 실측 도면이 아닙니다.
            구조·재질 참조 사진의 출처는 실제 자료에서 확인할 수 있습니다.
          </p>
          <a href={gen + concept} download>
            원본 PNG 받기 <ArrowDownToLine size={15} />
          </a>
        </Lightbox>
      )}
    </div>
  );
}

function PageTitle({
  tag,
  title,
  description,
}: {
  tag: string;
  title: string;
  description: string;
}) {
  return (
    <div className="page-title">
      <p className="eyebrow">{tag}</p>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
  );
}
function ReferenceCard({
  item,
  onClick,
}: {
  item: Reference;
  onClick: () => void;
}) {
  return (
    <article className="reference-card">
      <button
        className="reference-image"
        onClick={onClick}
        aria-label={names[item.id] + " 크게 보기"}
      >
        <img loading="lazy" src={item.displayUrl} alt={names[item.id]} />
        <span>
          <ArrowUpRight size={17} />
        </span>
      </button>
      <div className="reference-meta">
        <span className="eyebrow">{item.dateTimeOriginal?.slice(0, 10)}</span>
        <h3>
          <button onClick={onClick}>{names[item.id]}</button>
        </h3>
        <p>{notes[item.id]}</p>
        <a href={item.filePage} target="_blank" rel="noreferrer">
          {item.author} <ArrowUpRight size={12} />
        </a>
        <small>{item.license} · 원본 사진</small>
      </div>
    </article>
  );
}

function WeatherPanel() {
  const [season, setSeason] = useState<Season>("summer");
  const [scenario, setScenario] = useState<WeatherScenario | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setScenario(null);
    setSeconds(0);
    setError(false);
    void loadScenario(season)
      .then((v) => {
        if (active) setScenario(v);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [season]);
  const weather = scenario ? sampleScenario(scenario, seconds) : null;
  const time = (epoch: number) =>
    new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(epoch * 1000);
  return (
    <section className="page-section">
      <PageTitle
        tag="WEATHER ARCHIVE"
        title="숫자에서 날씨로"
        description="실제 과거 날씨의 여섯 시간을 탐험 시간 10분에 대응시킵니다. 오늘의 실시간 날씨나 계절 평균은 아닙니다."
      />
      <div className="toolbar">
        <div className="segmented season-tabs">
          {seasons.map((s) => (
            <button
              key={s.id}
              className={s.id === season ? "selected" : ""}
              onClick={() => setSeason(s.id)}
            >
              <s.icon size={17} />
              {s.label}
            </button>
          ))}
        </div>
        <span>ERA5 · 서울 격자 재분석</span>
      </div>
      {error && (
        <p role="alert">
          날씨 자료를 불러오지 못했어요. 다른 계절을 선택하거나 페이지를
          새로고침해 주세요.
        </p>
      )}
      {!scenario && !error && (
        <div className="loading-panel">날씨 자료 불러오는 중…</div>
      )}
      {scenario && weather && (
        <>
          <div className="weather-content">
            <div className="chart-panel">
              <div className="chart-heading">
                <div>
                  <span className="eyebrow">
                    {new Intl.DateTimeFormat("ko-KR", {
                      timeZone: "Asia/Seoul",
                      dateStyle: "long",
                    }).format(scenario.sourceStartEpochSeconds * 1000)}
                  </span>
                  <h2>{scenario.title}</h2>
                </div>
                <span className="tag">
                  {time(weather.sourceEpochSeconds)} KST
                </span>
              </div>
              <WeatherChart scenario={scenario} seconds={seconds} />
              <label className="time-slider">
                탐험 시간{" "}
                <strong>
                  {Math.floor(seconds / 60)}분 {Math.round(seconds % 60)}초
                </strong>
                <input
                  aria-label="탐험 시간"
                  type="range"
                  min="0"
                  max={scenario.playbackDurationSeconds}
                  value={seconds}
                  onKeyDown={(e) => {
                    if (e.key === "Home" || e.key === "End") {
                      e.preventDefault();
                      setSeconds(
                        e.key === "Home" ? 0 : scenario.playbackDurationSeconds,
                      );
                    }
                  }}
                  onChange={(e) => setSeconds(Number(e.target.value))}
                />
              </label>
              <div className="chart-legend">
                <span>
                  <i />
                  기온 °C
                </span>
                <span className="rain-legend">
                  <i />
                  직전 1시간 강수 mm
                </span>
                <span>시간 표시는 한국 표준시</span>
              </div>
            </div>
            <aside className="weather-readout">
              <span className="eyebrow">현재 선택한 시점</span>
              <strong className="temperature">
                {weather.temperatureC.toFixed(1)}
                <span>°C</span>
              </strong>
              <dl>
                <div>
                  <dt>상대 습도</dt>
                  <dd>
                    {Math.round(weather.relativeHumidityPct)} <small>%</small>
                  </dd>
                </div>
                <div>
                  <dt>풍속</dt>
                  <dd>
                    {weather.windSpeedMps.toFixed(1)} <small>m/s</small>
                  </dd>
                </div>
                <div>
                  <dt>구름</dt>
                  <dd>
                    {Math.round(weather.cloudCoverPct)} <small>%</small>
                  </dd>
                </div>
                <div>
                  <dt>1시간 강수</dt>
                  <dd>
                    {weather.precipitationMm.toFixed(1)} <small>mm</small>
                  </dd>
                </div>
                <div>
                  <dt>1시간 강설</dt>
                  <dd>
                    {weather.snowfallCm.toFixed(1)} <small>cm</small>
                  </dd>
                </div>
              </dl>
            </aside>
          </div>
          <div className="data-description">
            <div>
              <h3>이 날을 고른 이유</h3>
              <p>{scenario.description}</p>
              <p className="muted">
                특정 날짜의 날씨 사례입니다. 특히 겨울은 한파 사례이며, 서울
                겨울의 평균 상태를 뜻하지 않습니다.
              </p>
            </div>
            <div>
              <h3>게임에 연결할 감각</h3>
              <p>
                {season === "summer"
                  ? "작은 구름 변화 → 그늘의 대비 감소 → 약한 비 → 우산·지붕별 노출 변화"
                  : season === "winter"
                    ? "차가운 공기와 마른 바닥 → 낙엽수의 빈 가지 → 방풍·보온·휴식"
                    : season === "spring"
                      ? "밝기와 바람의 변화 → 새잎의 움직임 → 가벼운 옷 선택"
                      : "구름이 걷히는 하늘 → 가을 수관 → 바닥의 낙엽과 바람"}
              </p>
            </div>
          </div>
          <div className="source-bar">
            <span>Open-Meteo Historical Weather API / ERA5 · CC BY 4.0</span>
            <a href={scenario.source.url} target="_blank" rel="noreferrer">
              원자료 요청 <ExternalLink size={14} />
            </a>
            <a href={`/data/seoul-${season}.json`} download>
              시나리오 JSON <ArrowDownToLine size={14} />
            </a>
          </div>
        </>
      )}
    </section>
  );
}
function WeatherChart({
  scenario,
  seconds,
}: {
  scenario: WeatherScenario;
  seconds: number;
}) {
  const samples = scenario.samples;
  const temperatures = samples.map((s) => s.temperatureC);
  const min = Math.floor(Math.min(...temperatures) - 1),
    max = Math.ceil(Math.max(...temperatures) + 1);
  const W = 780,
    H = 250,
    P = 45;
  const x = (i: number) => P + (i / (samples.length - 1)) * (W - 2 * P),
    y = (v: number) => H - P - ((v - min) / (max - min)) * (H - 2 * P);
  const point = sampleScenario(scenario, seconds),
    cx = P + (seconds / scenario.playbackDurationSeconds) * (W - 2 * P);
  const rainMax = Math.max(1, ...samples.map((s) => s.precipitationMm));
  return (
    <svg
      className="weather-chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="기온의 시간별 변화와 강수량. 자세한 현재 값은 오른쪽 계측값에서 확인하세요."
    >
      {[0, 1, 2, 3, 4].map((i) => {
        const value = min + ((max - min) * i) / 4;
        return (
          <g key={i}>
            <line
              x1={P}
              x2={W - P}
              y1={y(value)}
              y2={y(value)}
              stroke="#dce4df"
            />
            <text x={P - 12} y={y(value) + 4} textAnchor="end">
              {value.toFixed(1)}°
            </text>
          </g>
        );
      })}
      {samples.slice(1).map((s, i) => (
        <rect
          key={i}
          x={x(i) + 3}
          y={H - P - (s.precipitationMm / rainMax) * 70}
          width={(W - 2 * P) / (samples.length - 1) - 6}
          height={(s.precipitationMm / rainMax) * 70}
          fill="#b7d0db"
        />
      ))}
      <polyline
        points={samples.map((s, i) => `${x(i)},${y(s.temperatureC)}`).join(" ")}
        fill="none"
        stroke="#2f6557"
        strokeWidth="3"
      />
      {samples.map((s, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(s.temperatureC)} r="3" fill="#2f6557" />
          <text x={x(i)} y={H - 12} textAnchor="middle">
            {new Intl.DateTimeFormat("en-GB", {
              timeZone: "Asia/Seoul",
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            }).format(s.sourceEpochSeconds * 1000)}
          </text>
        </g>
      ))}
      <line
        x1={cx}
        x2={cx}
        y1={P - 10}
        y2={H - P}
        stroke="#5f7a70"
        strokeDasharray="4 5"
      />
      <circle
        cx={cx}
        cy={y(point.temperatureC)}
        r="6"
        fill="white"
        stroke="#2f6557"
        strokeWidth="3"
      />
    </svg>
  );
}
function MapPanel() {
  const [zones, setZones] = useState<MapZone[]>([]);
  const [zoneId, setZoneId] = useState("namsan");
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    fetch("/library/seoul-map.json")
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((v) => {
        if (active) setZones(v.zones);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, []);
  const zone = zones.find((z) => z.id === zoneId);
  return (
    <section className="page-section">
      <PageTitle
        tag="GEOGRAPHIC BASE"
        title="길을 만들기 전의 지도"
        description="OpenStreetMap에서 수집한 원래 윤곽입니다. 탐험 동선과 인공 쉼터를 더하기 전 기준 자료로 사용합니다."
      />
      <div className="toolbar">
        <div className="segmented">
          <button
            className={zoneId === "cityhall" ? "selected" : ""}
            onClick={() => setZoneId("cityhall")}
          >
            시청·서울광장
          </button>
          <button
            className={zoneId === "namsan" ? "selected" : ""}
            onClick={() => setZoneId("namsan")}
          >
            남산 정상
          </button>
          <button
            className={zoneId === "city" ? "selected" : ""}
            onClick={() => setZoneId("city")}
          >
            명동 남측
          </button>
        </div>
        <span>EPSG:32652 · 남산·명동 약 600m / 시청 약 800m</span>
      </div>
      {error && (
        <p role="alert">
          공간 자료를 불러오지 못했어요. 페이지를 새로고침해 주세요.
        </p>
      )}
      {zone ? (
        <div className="map-layout">
          <div className="geo-map">
            <svg
              viewBox={
                zoneId === "cityhall"
                  ? "-420 -420 840 840"
                  : "-310 -310 620 620"
              }
              role="img"
              aria-label={`${zoneId === "city" ? "명동 남측" : zoneId === "cityhall" ? "시청·서울광장" : "남산 정상"} 실제 건물 윤곽과 도로 선. 미터 단위 참고 지도`}
            >
              <defs>
                <pattern
                  id="grid"
                  width="50"
                  height="50"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 50 0 L 0 0 0 50"
                    fill="none"
                    stroke="#d8e0da"
                    strokeWidth=".6"
                  />
                </pattern>
              </defs>
              <rect
                x="-420"
                y="-420"
                width="840"
                height="840"
                fill="url(#grid)"
              />
              <g transform="scale(1,-1)">
                {zone.roads.map((r) => (
                  <polyline
                    key={r.id}
                    points={r.pointsLocalXY.map((p) => p.join(",")).join(" ")}
                    fill="none"
                    stroke={
                      ["footway", "path", "steps"].includes(r.highway)
                        ? "#8fa796"
                        : "#c4cec8"
                    }
                    strokeWidth={
                      ["primary", "secondary"].includes(r.highway) ? 7 : 3
                    }
                  />
                ))}
                {zone.buildings.map((b) => (
                  <path
                    key={b.id}
                    d={b.ringsLocalXY
                      .map(
                        (r) => "M" + r.map((p) => p.join(",")).join("L") + "Z",
                      )
                      .join(" ")}
                    fill={
                      b.heightSource === "tag-height" ? "#477b6a" : "#a2b4aa"
                    }
                    stroke="#f3f6f3"
                    strokeWidth=".7"
                    fillRule="evenodd"
                  />
                ))}
              </g>
              <g transform="translate(258,-256)">
                <path d="M 0 -15 L -5 5 L 0 1 L 5 5 Z" fill="#224c3f" />
                <text y="23" textAnchor="middle">
                  N
                </text>
              </g>
              <path
                d="M -270 265 v8 h100 v-8"
                fill="none"
                stroke="#244b3c"
                strokeWidth="2"
              />
              <text x="-220" y="254" textAnchor="middle">
                100 m
              </text>
            </svg>
            <span className="map-credit">
              © OpenStreetMap contributors · ODbL 1.0
            </span>
          </div>
          <aside className="map-details">
            <span className="eyebrow">
              {zoneId === "city"
                ? "MYEONGDONG SOUTH"
                : zoneId === "cityhall"
                  ? "SEOUL CITY HALL"
                  : "NAMSAN SUMMIT"}
            </span>
            <h2>
              {zoneId === "city"
                ? "명동 남측"
                : zoneId === "cityhall"
                  ? "시청·서울광장"
                  : "남산 정상"}
            </h2>
            <dl>
              <div>
                <dt>건물 윤곽</dt>
                <dd>
                  {zone.buildings.length} <small>개</small>
                </dd>
              </div>
              <div>
                <dt>도로·보행로</dt>
                <dd>
                  {zone.roads.length} <small>개</small>
                </dd>
              </div>
              <div>
                <dt>임시 높이</dt>
                <dd>
                  {zone.quality.guessedHeightCount} <small>개</small>
                </dd>
              </div>
              <div>
                <dt>층수 기반 높이</dt>
                <dd>
                  {zone.quality.buildingLevelEstimatedCount} <small>개</small>
                </dd>
              </div>
            </dl>
            <div className="review-note">
              <MapPin size={19} />
              <div>
                <strong>위치는 실제 자료, 높이는 구분</strong>
                <p>
                  진한 건물은 height 태그가 있습니다. 나머지는 층수 또는 건물
                  유형으로 추정한 값이며 실측 높이가 아닙니다.
                </p>
              </div>
            </div>
            <p className="muted">
              구역 경계를 가로지르는 선과 건물은 원본 형상을 유지합니다. 지도
              화면 바깥에도 이어질 수 있습니다.
            </p>
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
            >
              OpenStreetMap 출처·이용 조건 <ExternalLink size={14} />
            </a>
          </aside>
        </div>
      ) : (
        !error && <div className="loading-panel">공간 자료 불러오는 중…</div>
      )}
    </section>
  );
}
