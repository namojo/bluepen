/** @type {import('next').NextConfig} */
const nextConfig = {
  // 정적 export — GitHub Pages 용. 서버 라우트 없음(브라우저가 Gemini 직접 호출).
  output: "export",
  // GitHub Pages 프로젝트 페이지 하위 경로(namojo.github.io/bluepen).
  basePath: "/bluepen",
  // 정적 호스팅엔 Next 이미지 최적화 서버가 없으므로 비활성.
  images: { unoptimized: true },
  // 각 라우트를 디렉터리/index.html 로 출력(Pages 경로 매칭 안정화).
  trailingSlash: true,
  // 상위 디렉터리의 다른 lockfile 로 workspace root 가 잘못 추론되는 경고 제거.
  outputFileTracingRoot: import.meta.dirname,
};

export default nextConfig;
