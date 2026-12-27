import "./cityhall.css";
import { lazy, Suspense, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpRight,
  Box,
  Footprints,
  Leaf,
} from "lucide-react";
const CityhallScene = lazy(() => import("./CityhallScene"));
export default function CityhallPage() {
  const [render, setRender] = useState("overview");
  return (
    <section className="city-page">
      <div className="city-heading">
        <div>
          <p className="eyebrow">SEOUL PLAZA</p>
          <h1>서울광장, 첫 산책.</h1>
          <p>잔디광장과 두 청사, 그 곁의 가로를 둘러보세요.</p>
        </div>
        <span className="city-build-tag">
          <Box size={14} />첫 도시 모델
        </span>
      </div>
      <Suspense
        fallback={
          <div className="city-load-static">서울광장을 준비하는 중…</div>
        }
      >
        <CityhallScene />
      </Suspense>
      <div className="city-details">
        <div>
          <Footprints size={18} />
          <span>
            <strong>광장 주변 한 구역</strong>
            <small>이동 범위 약 300 × 330m</small>
          </span>
        </div>
        <div>
          <Box size={18} />
          <span>
            <strong>서울도서관 · 서울시청</strong>
            <small>OSM 배치와 현장 사진을 참고한 모델</small>
          </span>
        </div>
        <div>
          <Leaf size={18} />
          <span>
            <strong>포장 · 벤치 · 가로수</strong>
            <small>건물 내부와 다른 지역은 다음 단계</small>
          </span>
        </div>
      </div>
      <div className="section-heading city-render-heading">
        <div>
          <p className="eyebrow">RENDERED IN BLENDER</p>
          <h2>같은 도시를 다른 시점에서</h2>
        </div>
        <a
          className="text-button"
          href="/assets/cityhall/cityhall.glb"
          download
        >
          GLB 모델 받기 <ArrowDownToLine size={16} />
        </a>
      </div>
      <div className="city-renders">
        <div className="city-render-main">
          <a
            href={`/assets/cityhall/cityhall-${render}.jpg`}
            target="_blank"
            rel="noreferrer"
            aria-label="Blender 렌더 원본 열기"
          >
            <img
              src={`/assets/cityhall/cityhall-${render}.jpg`}
              alt={
                render === "overview"
                  ? "서울광장과 시청의 Blender 전체 렌더"
                  : render === "grass"
                    ? "잔디 질감과 짧은 풀잎의 Blender 렌더"
                    : render === "plaza"
                      ? "서울광장 눈높이 Blender 렌더"
                      : "신청사 외관 Blender 렌더"
              }
              loading="lazy"
            />
            <span>
              <ArrowUpRight size={19} />
            </span>
          </a>
        </div>
        <div className="city-render-choices">
          {[
            ["overview", "광장 전체"],
            ["plaza", "광장 눈높이"],
            ["facade", "신청사 외관"],
            ["grass", "잔디 가까이"],
          ].map(([id, name]) => (
            <button
              className={render === id ? "selected" : ""}
              onClick={() => setRender(id)}
              key={id}
            >
              <img
                src={`/assets/cityhall/cityhall-${id}.jpg`}
                alt=""
                loading="lazy"
              />
              <span>
                {name}
                <ArrowUpRight size={14} />
              </span>
            </button>
          ))}
        </div>
      </div>
      <p className="city-render-caption">
        Blender Cycles에서 위 3D 모델을 직접 렌더링한 이미지입니다. 사진을
        바탕으로 만든 첫 모델이며 실측 복원본은 아닙니다.
      </p>
      <div className="source-bar">
        <span>© OpenStreetMap contributors · ODbL 1.0</span>
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          지도 자료 출처 <ArrowUpRight size={14} />
        </a>
        <span>서울광장·시청 한 구역</span>
      </div>
    </section>
  );
}
