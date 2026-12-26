import { lazy, Suspense } from "react";
import { MotionProvider } from "./Motion";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ConsentBanner, RouteEffects, NotFound } from "./SiteUtilities";
import SiteSEO from "./SiteSEO";
import { pages } from "./siteData";

const Observatory = lazy(() => import("./Observatory"));
const DemoPage = lazy(() => import("./Observatory").then((module) => ({ default: module.DemoPage })));
const ReportPage = lazy(() => import("./Reports"));
const Express = lazy(() => import("./Express"));
const Admin = lazy(() => import("./Admin"));
const Services = lazy(() => import("./Services"));
const Methodology = lazy(() => import("./Methodology"));
const Cases = lazy(() => import("./Cases"));
const Pricing = lazy(() => import("./Pricing"));
const FAQ = lazy(() => import("./FAQ"));
const Glossary = lazy(() => import("./Glossary"));
const Privacy = lazy(() => import("./Privacy"));
const Consent = lazy(() => import("./Consent"));
const SiteTerms = lazy(() => import("./SiteTerms"));
const Company = lazy(() => import("./Company"));
const Blog = lazy(() => import("./Blog"));
const ResearchCase = lazy(() => import("./ResearchCase"));
const EnglishPage = lazy(() => import("./EnglishPage"));
const VisibilityStudy = lazy(() => import("./VisibilityStudy"));
const ResearchHub = lazy(() => import("./ResearchHub"));
const ServiceDetail = lazy(() => import("./ServiceDetail"));

export function preloadRoutes() {
  return Promise.all([
    import("./Observatory"),
    import("./Reports"),
    import("./Express"),
    import("./Admin"),
    import("./Services"),
    import("./Methodology"),
    import("./Cases"),
    import("./Pricing"),
    import("./FAQ"),
    import("./Glossary"),
    import("./Privacy"),
    import("./Consent"),
    import("./SiteTerms"),
    import("./Company"),
    import("./Blog"),
    import("./ResearchCase"),
    import("./EnglishPage"),
    import("./VisibilityStudy"),
    import("./ResearchHub"),
    import("./ServiceDetail"),
  ]);
}

export function AppRoutes() {
  return (
    <Suspense fallback={null}>
    <MotionProvider>
      <RouteEffects />
      <SiteSEO />
        <Routes>
          <Route path="/" element={<Observatory />} />
          <Route path="/demo" element={<DemoPage />} />
          <Route path="/report" element={<ReportPage />} />
          <Route path="/express" element={<Express />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/services" element={<Services />} />
          <Route path="/methodology" element={<Methodology />} />
          <Route path="/cases" element={<Cases />} />
          <Route path="/pricing" element={<Pricing />} />
          <Route path="/faq" element={<FAQ />} />
          <Route path="/glossary" element={<Glossary />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/consent" element={<Consent />} />
          <Route path="/terms" element={<SiteTerms />} />
          <Route path="/about" element={<Company />} />
          <Route path="/contacts" element={<Company />} />
          <Route path="/blog" element={<Blog />} />
          {pages
            .filter((page) => page.path.startsWith("/blog/"))
            .map((page) => (
              <Route key={page.path} path={page.path} element={<Blog />} />
            ))}
          <Route path="/cases/axiom-technical-audit" element={<ResearchCase />} />
          <Route
            path="/research"
            element={<ResearchHub />}
          />
          <Route
            path="/research/ai-visibility-pilot"
            element={<VisibilityStudy />}
          />
          {pages
            .filter((page) => page.serviceId)
            .map((page) => (
              <Route
                key={page.path}
                path={page.path}
                element={<ServiceDetail />}
              />
            ))}
          {pages
            .filter((page) => page.lang === "en" && !page.serviceId)
            .map((page) => (
              <Route key={page.path} path={page.path} element={<EnglishPage />} />
            ))}
          <Route path="*" element={<NotFound />} />
        </Routes>
      <ConsentBanner />
    </MotionProvider>
    </Suspense>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
