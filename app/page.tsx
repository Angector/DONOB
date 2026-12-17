"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import {
  Activity, ArrowDownToLine, ArrowLeft, ArrowUpRight, BookMarked, BookOpen,
  Check, ChevronDown, CircleHelp, Clipboard, FileSearch, Filter, FlaskConical,
  FolderKanban, GraduationCap, Layers3, Library, LoaderCircle, LogIn, LogOut,
  Menu, MessageSquareText, Microscope, Plus, Search, Settings2, ShieldCheck,
  Sparkles, Star, X
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { apa7, downloadText, toRis } from "@/lib/citations";
import type { AcademicSearchResponse, AcademicSource, ResearchPaper, ResearchProject } from "@/types/research";

const sourceLabels: Record<AcademicSource, string> = {
  openalex: "OpenAlex",
  crossref: "Crossref",
  pubmed: "PubMed",
  semantic_scholar: "Semantic Scholar"
};

const navItems = [
  { id: "overview", label: "نمای کلی", icon: Layers3 },
  { id: "search", label: "جست‌وجوی علمی", icon: Search },
  { id: "library", label: "کتابخانه من", icon: Library },
  { id: "projects", label: "پروژه‌های پژوهشی", icon: FolderKanban }
] as const;

type View = typeof navItems[number]["id"];

export default function Home() {
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [view, setView] = useState<View>("overview");
  const [mobileNav, setMobileNav] = useState(false);
  const [query, setQuery] = useState("");
  const [yearFrom, setYearFrom] = useState("2018");
  const [yearTo, setYearTo] = useState(String(new Date().getFullYear()));
  const [selectedSources, setSelectedSources] = useState<AcademicSource[]>(["openalex", "crossref", "pubmed", "semantic_scholar"]);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchResult, setSearchResult] = useState<AcademicSearchResponse | null>(null);
  const [projects, setProjects] = useState<ResearchProject[]>([]);
  const [savedPapers, setSavedPapers] = useState<ResearchPaper[]>([]);
  const [workspaceBusy, setWorkspaceBusy] = useState(false);
  const [savingKeys, setSavingKeys] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [assistantPrompt, setAssistantPrompt] = useState("");
  const [assistantAnswer, setAssistantAnswer] = useState("");
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [newProjectTitle, setNewProjectTitle] = useState("");
  const [showNewProject, setShowNewProject] = useState(false);
  const [expandedPaper, setExpandedPaper] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setAuthReady(true);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, [supabase]);

  const loadWorkspace = useCallback(async () => {
    if (!supabase || !user) return;
    setWorkspaceBusy(true);
    const [projectResult, paperResult] = await Promise.all([
      supabase.from("research_projects").select("id,title,description,field,created_at").order("created_at", { ascending: false }),
      supabase.from("saved_papers").select("paper_key,title,authors,year,venue,doi,abstract,url,pdf_url,citation_count,sources,metadata").order("created_at", { ascending: false })
    ]);
    if (!projectResult.error) setProjects((projectResult.data ?? []) as ResearchProject[]);
    if (!paperResult.error) {
      setSavedPapers((paperResult.data ?? []).map((row: Record<string, unknown>) => ({
        paperKey: String(row.paper_key), title: String(row.title), authors: (row.authors as string[]) ?? [],
        year: row.year ? Number(row.year) : null, venue: row.venue ? String(row.venue) : null,
        doi: row.doi ? String(row.doi) : null, abstract: row.abstract ? String(row.abstract) : null,
        url: row.url ? String(row.url) : null, pdfUrl: row.pdf_url ? String(row.pdf_url) : null,
        citationCount: row.citation_count ? Number(row.citation_count) : null,
        sources: (row.sources as AcademicSource[]) ?? [], publicationType: null
      })));
    }
    setWorkspaceBusy(false);
  }, [supabase, user]);

  useEffect(() => { void loadWorkspace(); }, [loadWorkspace]);

  const sendMagicLink = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || !email.trim()) return;
    setAuthBusy(true); setAuthError("");
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.href }
    });
    setAuthBusy(false);
    if (error) setAuthError(error.message);
    else setOtpSent(true);
  };

  const signOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setProjects([]); setSavedPapers([]); setSearchResult(null);
    setNotice("از حساب خارج شدی.");
  };

  const runSearch = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!supabase) { setSearchError("ابتدا اطلاعات اتصال Supabase را در تنظیمات پروژه وارد کن."); return; }
    if (!user) { setSearchError("برای جست‌وجو و ذخیره پژوهش، ابتدا با ایمیل وارد شو."); return; }
    if (query.trim().length < 3) { setSearchError("عبارت جست‌وجو باید حداقل ۳ نویسه داشته باشد."); return; }
    if (!selectedSources.length) { setSearchError("حداقل یک پایگاه علمی را انتخاب کن."); return; }
    setSearchBusy(true); setSearchError(""); setNotice("");
    const { data, error } = await supabase.functions.invoke("academic-search", {
      body: {
        query: query.trim(), yearFrom: yearFrom ? Number(yearFrom) : null,
        yearTo: yearTo ? Number(yearTo) : null, sources: selectedSources, limit: 12
      }
    });
    setSearchBusy(false);
    if (error) { setSearchError(`ارتباط با موتور جست‌وجوی علمی برقرار نشد: ${error.message}`); return; }
    if (!data || !Array.isArray(data.papers)) { setSearchError("پاسخ موتور جست‌وجو معتبر نبود. تنظیمات Edge Function را بررسی کن."); return; }
    setSearchResult(data as AcademicSearchResponse);
    setView("search");
  };

  const createProject = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || !user || !newProjectTitle.trim()) return;
    const { data, error } = await supabase.from("research_projects").insert({
      user_id: user.id, title: newProjectTitle.trim(), description: null, field: null
    }).select("id,title,description,field,created_at").single();
    if (error) { setNotice(`خطا در ساخت پروژه: ${error.message}`); return; }
    setProjects((old) => [data as ResearchProject, ...old]);
    setNewProjectTitle(""); setShowNewProject(false); setNotice("پروژه پژوهشی ساخته شد.");
  };

  const savePaper = async (paper: ResearchPaper) => {
    if (!supabase || !user) { setNotice("برای ذخیره مقاله ابتدا وارد حساب شو."); return; }
    setSavingKeys((old) => [...old, paper.paperKey]);
    let projectId = projects[0]?.id;
    if (!projectId) {
      const created = await supabase.from("research_projects").insert({ user_id: user.id, title: "پروژه پژوهشی من" }).select("id,title,description,field,created_at").single();
      if (created.error || !created.data) { setSavingKeys((old) => old.filter((k) => k !== paper.paperKey)); setNotice("ساخت پروژه پیش‌فرض ناموفق بود. ابتدا یک پروژه ایجاد کن."); return; }
      projectId = created.data.id;
      setProjects((old) => [created.data as ResearchProject, ...old]);
    }
    const { error } = await supabase.from("saved_papers").upsert({
      user_id: user.id, project_id: projectId, paper_key: paper.paperKey,
      title: paper.title, authors: paper.authors, year: paper.year, venue: paper.venue,
      doi: paper.doi, abstract: paper.abstract, url: paper.url, pdf_url: paper.pdfUrl,
      citation_count: paper.citationCount, sources: paper.sources, metadata: { publicationType: paper.publicationType }
    }, { onConflict: "user_id,paper_key" });
    setSavingKeys((old) => old.filter((k) => k !== paper.paperKey));
    if (error) { setNotice(`ذخیره مقاله ناموفق بود: ${error.message}`); return; }
    setSavedPapers((old) => old.some((p) => p.paperKey === paper.paperKey) ? old : [paper, ...old]);
    setNotice("مقاله به کتابخانه پژوهشی اضافه شد.");
  };

  const removePaper = async (paperKey: string) => {
    if (!supabase || !user) return;
    const { error } = await supabase.from("saved_papers").delete().eq("paper_key", paperKey);
    if (error) { setNotice(`حذف مقاله انجام نشد: ${error.message}`); return; }
    setSavedPapers((old) => old.filter((p) => p.paperKey !== paperKey));
    setNotice("مقاله از کتابخانه حذف شد.");
  };

  const askAssistant = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || !user || !assistantPrompt.trim()) return;
    setAssistantBusy(true); setAssistantAnswer("");
    const context = (searchResult?.papers ?? savedPapers).slice(0, 8).map((paper) => ({
      title: paper.title, authors: paper.authors, year: paper.year, doi: paper.doi,
      abstract: paper.abstract, url: paper.url, source: paper.sources
    }));
    const { data, error } = await supabase.functions.invoke("research-assistant", {
      body: { prompt: assistantPrompt.trim(), context }
    });
    setAssistantBusy(false);
    if (error) { setAssistantAnswer(`دستیار پژوهش در دسترس نیست: ${error.message}`); return; }
    setAssistantAnswer(data?.answer ?? "پاسخ معتبری دریافت نشد.");
  };

  const copyCitation = async (paper: ResearchPaper) => {
    try { await navigator.clipboard.writeText(apa7(paper)); setNotice("ارجاع در قالب اولیه APA کپی شد؛ پیش از تحویل نهایی بررسی‌اش کن."); }
    catch { setNotice("مرورگر اجازه کپی نداد. از خروجی RIS استفاده کن."); }
  };

  const toggleSource = (source: AcademicSource) => {
    setSelectedSources((old) => old.includes(source) ? old.filter((s) => s !== source) : [...old, source]);
  };

  const currentTitle = navItems.find((item) => item.id === view)?.label ?? "نمای کلی";
  const availablePapers = searchResult?.papers ?? [];
  const savedSet = useMemo(() => new Set(savedPapers.map((p) => p.paperKey)), [savedPapers]);

  if (!authReady) return <div className="boot-screen"><div className="brand-mark"><GraduationCap size={27}/></div><LoaderCircle className="spin" size={22}/><span>در حال آماده‌سازی فضای پژوهش...</span></div>;

  return (
    <main className="app-shell">
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand-lockup">
          <div className="brand-mark"><GraduationCap size={25}/></div>
          <div><div className="brand-name">ACADEMIA<span> AI</span></div><div className="brand-caption">RESEARCH WORKSPACE</div></div>
          <button className="icon-button mobile-close" onClick={() => setMobileNav(false)} aria-label="بستن منو"><X size={18}/></button>
        </div>
        <div className="workspace-chip"><div className="workspace-avatar">A</div><div className="workspace-copy"><b>فضای پژوهشی من</b><span>نسخه آزمایشی · ۰.۱</span></div><ChevronDown size={15}/></div>
        <div className="nav-caption">محیط کار</div>
        <nav className="side-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            return <button key={item.id} className={`nav-item ${view === item.id ? "active" : ""}`} onClick={() => { setView(item.id); setMobileNav(false); }}><Icon size={18}/><span>{item.label}</span>{item.id === "library" && savedPapers.length > 0 && <small>{savedPapers.length}</small>}</button>;
          })}
        </nav>
        <div className="sidebar-divider"/>
        <div className="nav-caption">پژوهش‌های اخیر</div>
        <div className="recent-projects">
          {projects.slice(0, 4).map((project) => <button key={project.id} onClick={() => { setView("projects"); setMobileNav(false); }} className="recent-project"><span className="project-dot"/><span>{project.title}</span></button>)}
          {!projects.length && <span className="muted-small">هنوز پروژه‌ای نساخته‌ای.</span>}
        </div>
        <div className="sidebar-bottom">
          <div className="privacy-note"><ShieldCheck size={17}/><div><b>حریم خصوصی پژوهش</b><span>اطلاعات هر کاربر با سیاست‌های دسترسی جدا نگهداری می‌شود.</span></div></div>
          {user ? <div className="user-card"><div className="user-avatar">{user.email?.slice(0, 1).toUpperCase() ?? "U"}</div><div className="user-meta"><b>{user.email}</b><span>حساب پژوهشگر</span></div><button className="icon-button" onClick={signOut} title="خروج"><LogOut size={16}/></button></div> : <div className="user-card"><div className="user-avatar muted-avatar"><LogIn size={16}/></div><div className="user-meta"><b>وارد نشده‌ای</b><span>ورود با ایمیل در پنل اصلی</span></div></div>}
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <div className="topbar-right"><button className="icon-button mobile-menu" onClick={() => setMobileNav(true)} aria-label="باز کردن منو"><Menu size={19}/></button><div className="breadcrumbs">ACADEMIA AI <span>/</span> <b>{currentTitle}</b></div></div>
          <div className="topbar-actions"><div className="system-status"><span className="status-dot"/> موتور پژوهش آماده</div><button className="topbar-help" onClick={() => setNotice("نسخه ۰.۱: جست‌وجوی علمی، ذخیره مقاله و دستیار متصل به API. راهنمای نصب در README پروژه قرار دارد.")}><CircleHelp size={17}/><span>راهنما</span></button></div>
        </header>

        <div className="content-area">
          {notice && <div className="notice-bar"><Check size={16}/><span>{notice}</span><button onClick={() => setNotice("")} aria-label="بستن"><X size={15}/></button></div>}

          {!supabase && <div className="setup-alert"><div className="alert-icon"><Settings2 size={20}/></div><div><b>اتصال Supabase هنوز تنظیم نشده است</b><p>برای فعال‌شدن ورود، ذخیره مقالات و جست‌وجوی چندپایگاهی، متغیرهای محیطی و Edge Functionها را طبق راهنمای پروژه تنظیم کن. رابط کاربری در حالت آماده‌سازی نمایش داده می‌شود.</p></div><span className="alert-tag">SETUP REQUIRED</span></div>}

          {view === "overview" && <>
            <section className="welcome-row"><div><div className="eyebrow"><Sparkles size={14}/> فضای هوشمند پژوهش</div><h1>پژوهش عمیق، <span>مستند و قابل پیگیری.</span></h1><p>از کشف ادبیات علمی تا تحلیل شواهد و تدوین ایده پژوهشی؛ مسیر تحقیق را در یک محیط یکپارچه مدیریت کن.</p></div><div className="welcome-orb"><div className="orb-ring ring-one"/><div className="orb-ring ring-two"/><Microscope size={40}/><span>ACADEMIC<br/>INTELLIGENCE</span></div></section>

            <section className="search-hero">
              <div className="search-hero-head"><div><div className="section-kicker">RESEARCH DISCOVERY</div><h2>از چه موضوعی می‌خواهی شروع کنی؟</h2></div><div className="multi-source"><span className="multi-source-dot"/><span>جست‌وجوی چندمنبعی</span></div></div>
              <form className="main-search-form" onSubmit={runSearch}><Search size={21}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="موضوع، سؤال پژوهشی یا کلیدواژه را بنویس..."/><button type="submit" disabled={searchBusy}>{searchBusy ? <LoaderCircle className="spin" size={18}/> : <>شروع جست‌وجو <ArrowLeft size={17}/></>}</button></form>
              <div className="search-options"><div className="source-select-label"><Filter size={14}/> پایگاه‌های جست‌وجو</div>{(Object.keys(sourceLabels) as AcademicSource[]).map((source) => <label key={source} className="source-check"><input type="checkbox" checked={selectedSources.includes(source)} onChange={() => toggleSource(source)}/><span>{sourceLabels[source]}</span></label>)}<div className="year-range"><span>از</span><input aria-label="سال شروع" value={yearFrom} onChange={(e) => setYearFrom(e.target.value.replace(/\D/g, "").slice(0, 4))}/><span>تا</span><input aria-label="سال پایان" value={yearTo} onChange={(e) => setYearTo(e.target.value.replace(/\D/g, "").slice(0, 4))}/></div></div>
              {searchError && <p className="inline-error">{searchError}</p>}
            </section>

            <section className="stats-grid">
              <div className="stat-card"><div className="stat-icon indigo"><BookOpen size={19}/></div><div className="stat-label">مقاله‌های ذخیره‌شده</div><div className="stat-value">{savedPapers.length.toLocaleString("fa-IR")}</div><span>در کتابخانه شخصی</span></div>
              <div className="stat-card"><div className="stat-icon teal"><FolderKanban size={19}/></div><div className="stat-label">پروژه‌های پژوهشی</div><div className="stat-value">{projects.length.toLocaleString("fa-IR")}</div><span>پروژه فعال و آرشیوشده</span></div>
              <div className="stat-card"><div className="stat-icon amber"><FlaskConical size={19}/></div><div className="stat-label">پایگاه‌های متصل</div><div className="stat-value">۴</div><span>منابع کتاب‌شناختی هدف</span></div>
            </section>

            <section className="lower-grid">
              <div className="panel-card assistant-card"><div className="card-heading"><div className="heading-icon violet"><MessageSquareText size={18}/></div><div><h3>دستیار پژوهش</h3><p>برای تدوین سؤال، طراحی راهبرد یا تحلیل شواهد</p></div><span className="beta-tag">BETA</span></div><form onSubmit={askAssistant}><textarea value={assistantPrompt} onChange={(e) => setAssistantPrompt(e.target.value)} placeholder="مثلاً: برای موضوع من، یک سؤال پژوهشی دقیق و قابل آزمون پیشنهاد بده و متغیرها را تعریف کن..." rows={3}/><div className="assistant-footer"><span><ShieldCheck size={14}/> پاسخ باید با منابع واقعی راستی‌آزمایی شود.</span><button disabled={assistantBusy || !assistantPrompt.trim()}>{assistantBusy ? <LoaderCircle className="spin" size={16}/> : <>ارسال درخواست <ArrowLeft size={15}/></>}</button></div></form>{assistantAnswer && <div className="assistant-answer"><b>پاسخ دستیار</b><p>{assistantAnswer}</p></div>}</div>
              <div className="panel-card quickstart-card"><div className="card-heading"><div className="heading-icon blue"><Activity size={18}/></div><div><h3>مسیر پیشنهادی پژوهش</h3><p>گام‌های اصلی یک تحقیق مستند</p></div></div><div className="workflow-list"><div className="workflow-step"><span>۰۱</span><div><b>تعریف پرسش پژوهش</b><small>موضوع، جامعه و متغیرها را دقیق کن.</small></div><Check size={16}/></div><div className="workflow-step"><span>۰۲</span><div><b>کشف و غربال منابع</b><small>مقالات مرتبط را از چند پایگاه بیاب.</small></div><ArrowLeft size={15}/></div><div className="workflow-step"><span>۰۳</span><div><b>استخراج و سنتز شواهد</b><small>روش‌ها و یافته‌ها را مقایسه کن.</small></div><ArrowLeft size={15}/></div><div className="workflow-step"><span>۰۴</span><div><b>نگارش و ارجاع‌دهی</b><small>هر ادعا را به منبع قابل بررسی وصل کن.</small></div><ArrowLeft size={15}/></div></div></div>
            </section>
          </>}

          {view === "search" && <section className="page-section"><div className="page-heading"><div><div className="eyebrow"><Search size={14}/> DISCOVERY ENGINE</div><h1>جست‌وجوی <span>منابع علمی</span></h1><p>نتایج تجمیع‌شده از پایگاه‌های علمی؛ داده‌ها از منبع اصلی قابل پیگیری‌اند.</p></div><button className="secondary-button" onClick={() => { setView("overview"); setSearchResult(null); }}><Plus size={16}/> جست‌وجوی تازه</button></div><form className="compact-search" onSubmit={runSearch}><Search size={19}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="عبارت جست‌وجو..."/><button disabled={searchBusy}>{searchBusy ? <LoaderCircle className="spin" size={17}/> : "جست‌وجو"}</button></form>{searchError && <p className="inline-error">{searchError}</p>}{searchResult ? <><div className="result-toolbar"><div><b>{searchResult.papers.length.toLocaleString("fa-IR")} نتیجه</b><span>برای «{searchResult.query}»</span></div><button className="secondary-button small" onClick={() => downloadText("academia-research-results.ris", toRis(searchResult.papers), "application/x-research-info-systems;charset=utf-8")}><ArrowDownToLine size={15}/> خروجی RIS</button></div><div className="source-status-row">{searchResult.sourceStatus.map((status) => <span key={status.source} className={`source-status ${status.ok ? "ok" : "failed"}`}><i/>{sourceLabels[status.source]} · {status.ok ? `${status.count} نتیجه` : (status.message ?? "خطا")}</span>)}</div>{searchResult.partial && <div className="partial-note">برخی منابع پاسخ نداده‌اند؛ نتایج موجود ناقص اما قابل استفاده‌اند. بعداً دوباره جست‌وجو کن.</div>}<div className="paper-list">{searchResult.papers.map((paper) => <PaperCard key={paper.paperKey} paper={paper} saved={savedSet.has(paper.paperKey)} saving={savingKeys.includes(paper.paperKey)} expanded={expandedPaper === paper.paperKey} onSave={() => savePaper(paper)} onCopy={() => copyCitation(paper)} onExpand={() => setExpandedPaper(expandedPaper === paper.paperKey ? null : paper.paperKey)}/>)}</div></> : <div className="empty-state"><div className="empty-illustration"><FileSearch size={34}/></div><h3>هنوز جست‌وجویی انجام نشده</h3><p>یک عبارت پژوهشی وارد کن تا منابع علمی از پایگاه‌های انتخاب‌شده بازیابی شوند.</p><button className="primary-button" onClick={() => setView("overview")}>رفتن به جست‌وجوی اصلی <ArrowLeft size={16}/></button></div>}</section>}

          {view === "library" && <section className="page-section"><div className="page-heading"><div><div className="eyebrow"><BookMarked size={14}/> PERSONAL LIBRARY</div><h1>کتابخانه <span>پژوهشی من</span></h1><p>مقاله‌هایی که برای پروژه‌ها ذخیره کرده‌ای.</p></div>{savedPapers.length > 0 && <button className="secondary-button" onClick={() => downloadText("academia-library.ris", toRis(savedPapers), "application/x-research-info-systems;charset=utf-8")}><ArrowDownToLine size={16}/> خروجی کتابخانه</button>}</div>{workspaceBusy ? <div className="loading-line"><LoaderCircle className="spin"/> در حال بارگذاری کتابخانه...</div> : savedPapers.length ? <div className="paper-list">{savedPapers.map((paper) => <PaperCard key={paper.paperKey} paper={paper} saved saving={false} expanded={expandedPaper === paper.paperKey} onSave={() => removePaper(paper.paperKey)} onCopy={() => copyCitation(paper)} onExpand={() => setExpandedPaper(expandedPaper === paper.paperKey ? null : paper.paperKey)} removeMode/>)}</div> : <div className="empty-state"><div className="empty-illustration"><Library size={34}/></div><h3>کتابخانه‌ات هنوز خالی است</h3><p>از بخش جست‌وجوی علمی مقاله‌های مرتبط را ذخیره کن تا اینجا در دسترس باشند.</p><button className="primary-button" onClick={() => setView("overview")}>کشف مقاله‌ها <ArrowLeft size={16}/></button></div>}</section>}

          {view === "projects" && <section className="page-section"><div className="page-heading"><div><div className="eyebrow"><FolderKanban size={14}/> RESEARCH MANAGEMENT</div><h1>پروژه‌های <span>پژوهشی</span></h1><p>برای هر موضوع، یک فضای جداگانه جهت مدیریت منابع و شواهد بساز.</p></div><button className="primary-button" onClick={() => setShowNewProject(true)}><Plus size={17}/> پروژه جدید</button></div>{showNewProject && <form className="new-project-form" onSubmit={createProject}><input autoFocus value={newProjectTitle} onChange={(e) => setNewProjectTitle(e.target.value)} placeholder="عنوان پروژه پژوهشی..."/><button className="primary-button" type="submit">ایجاد پروژه</button><button className="icon-button" type="button" onClick={() => setShowNewProject(false)}><X size={17}/></button></form>}{workspaceBusy ? <div className="loading-line"><LoaderCircle className="spin"/> در حال بارگذاری پروژه‌ها...</div> : projects.length ? <div className="projects-grid">{projects.map((project) => <div className="project-card" key={project.id}><div className="project-card-icon"><FolderKanban size={21}/></div><div className="project-date">{new Date(project.created_at).toLocaleDateString("fa-IR")}</div><h3>{project.title}</h3><p>{project.description || "فضای پژوهشی برای سازمان‌دهی پرسش، منابع، یادداشت‌ها و شواهد."}</p><div className="project-card-foot"><span>{savedPapers.length.toLocaleString("fa-IR")} مقاله در کتابخانه</span><ArrowUpRight size={17}/></div></div>)}</div> : <div className="empty-state"><div className="empty-illustration"><FolderKanban size={34}/></div><h3>اولین پروژه‌ات را بساز</h3><p>یک پروژه برای موضوع تحقیق، پایان‌نامه یا مقاله‌ات ایجاد کن.</p><button className="primary-button" onClick={() => setShowNewProject(true)}><Plus size={16}/> ساخت پروژه</button></div>}</section>}

          <footer className="app-footer"><span>ACADEMIA AI <b>0.1.0</b></span><span>پژوهش مسئولانه · شواهد قابل ردیابی · ارجاع قابل بررسی</span></footer>
        </div>
      </section>

      {!user && supabase && <div className="auth-panel"><div className="auth-card"><button className="auth-close" onClick={() => setAuthError("برای استفاده شخصی، با ایمیل خودت وارد شو.")} aria-label="راهنما"><X size={16}/></button><div className="brand-mark auth-brand"><GraduationCap size={24}/></div><h2>ورود به فضای پژوهش</h2><p>برای ذخیره پروژه‌ها و استفاده از موتور جست‌وجو، لینک ورود یک‌بارمصرف دریافت کن.</p>{otpSent ? <div className="success-message"><Check size={19}/> لینک ورود به {email} ارسال شد. صندوق ورودی و پوشه هرزنامه را بررسی کن.</div> : <form onSubmit={sendMagicLink}><label htmlFor="email">ایمیل</label><input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com"/><button className="primary-button auth-submit" disabled={authBusy}>{authBusy ? <LoaderCircle className="spin" size={17}/> : <>ارسال لینک ورود <ArrowLeft size={16}/></>}</button></form>}{authError && <p className="inline-error">{authError}</p>}<small>ورود از طریق Supabase Auth انجام می‌شود.</small></div></div>}
    </main>
  );
}

function PaperCard({ paper, saved, saving, expanded, onSave, onCopy, onExpand, removeMode = false }: {
  paper: ResearchPaper; saved: boolean; saving: boolean; expanded: boolean;
  onSave: () => void; onCopy: () => void; onExpand: () => void; removeMode?: boolean;
}) {
  return <article className="paper-card"><div className="paper-main"><div className="paper-type-icon"><BookOpen size={20}/></div><div className="paper-content"><div className="paper-meta"><span>{paper.year ?? "سال نامشخص"}</span>{paper.venue && <><i/> <span>{paper.venue}</span></>}{paper.citationCount !== null && <><i/> <span>{paper.citationCount.toLocaleString("fa-IR")} استناد ثبت‌شده</span></>}</div><h3>{paper.title}</h3><p className="paper-authors">{paper.authors.length ? paper.authors.slice(0, 5).join("، ") : "اطلاعات نویسندگان در رکورد منبع موجود نیست"}{paper.authors.length > 5 ? " و همکاران" : ""}</p><div className="paper-sources">{paper.sources.map((source) => <span key={source}>{sourceLabels[source]}</span>)}{paper.doi && <span className="doi-chip">DOI</span>}</div>{expanded && <div className="paper-expanded"><b>چکیده</b><p>{paper.abstract || "چکیده در اطلاعات دریافتی از پایگاه در دسترس نبود."}</p><div className="paper-links">{paper.url && <a href={paper.url} target="_blank" rel="noreferrer">مشاهده رکورد اصلی <ArrowUpRight size={13}/></a>}{paper.pdfUrl && <a href={paper.pdfUrl} target="_blank" rel="noreferrer">نسخه PDF قابل دسترس <ArrowUpRight size={13}/></a>}</div>{paper.doi && <small>DOI: {paper.doi}</small>}</div>}</div><div className="paper-actions"><button className={`icon-button ${saved && !removeMode ? "is-saved" : ""}`} onClick={onSave} disabled={saving} title={removeMode ? "حذف از کتابخانه" : saved ? "ذخیره شده" : "ذخیره مقاله"}>{saving ? <LoaderCircle className="spin" size={17}/> : removeMode ? <X size={17}/> : saved ? <Check size={17}/> : <Star size={17}/>}</button><button className="icon-button" onClick={onCopy} title="کپی ارجاع"><Clipboard size={17}/></button><button className="icon-button" onClick={onExpand} title="جزئیات"><ChevronDown size={17} className={expanded ? "rotate" : ""}/></button></div></div></article>;
}
