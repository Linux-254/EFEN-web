import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Copy, Expand, Loader2, X } from "lucide-react";
import { Link, useRoute } from "wouter";
import { PageIntro, PublicLayout, usePageMeta } from "@/components/PublicLayout";
import { trpc } from "@/lib/trpc";
import { getProjectGallery } from "@/lib/projectMedia";

export default function ProjectDetail() {
  const [, params] = useRoute<{ slug: string }>("/work/:slug");
  const project = trpc.projects.bySlug.useQuery(
    { slug: params?.slug ?? "" },
    { enabled: Boolean(params?.slug) }
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  usePageMeta(
    project.data?.title ?? "Project",
    project.data?.summary ?? "A project from EFEN's community-powered work."
  );

  useEffect(() => {
    setActiveIndex(0);
    setLightboxOpen(false);
  }, [params?.slug]);

  const gallery = project.data ? getProjectGallery(project.data) : [];
  const safeIndex = gallery.length ? Math.min(activeIndex, gallery.length - 1) : 0;
  const activeImage = gallery[safeIndex];

  useEffect(() => {
    if (!lightboxOpen || gallery.length === 0) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightboxOpen(false);
      if (event.key === "ArrowRight") setActiveIndex((prev) => (prev + 1) % gallery.length);
      if (event.key === "ArrowLeft") setActiveIndex((prev) => (prev - 1 + gallery.length) % gallery.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxOpen, gallery.length]);

  const copyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  if (project.isLoading) {
    return (
      <PublicLayout>
        <div className="detail-loading"><Loader2 className="spin" /> Loading project</div>
      </PublicLayout>
    );
  }

  if (!project.data) {
    return (
      <PublicLayout>
        <div className="detail-loading">
          <h1>Project not found</h1>
          <Link className="text-button" href="/work"><ArrowLeft size={16} /> Back to our work</Link>
        </div>
      </PublicLayout>
    );
  }

  const nextImage = () => setActiveIndex((prev) => (prev + 1) % gallery.length);
  const prevImage = () => setActiveIndex((prev) => (prev - 1 + gallery.length) % gallery.length);

  return (
    <PublicLayout>
      <main>
        <PageIntro
          eyebrow={project.data.category}
          title={<>{project.data.title}</>}
          copy={project.data.summary}
        />

        <section className="project-detail-section">
          <div className="container">
            <div className="project-detail-backbar">
              <Link className="text-button" href="/work">
                <ArrowLeft size={16} /> Back to our work
              </Link>
              <button type="button" className="project-share-button" onClick={copyShareLink}>
                {copied ? <><Check size={14} /> Link copied</> : <><Copy size={14} /> Share project</>}
              </button>
            </div>

            <div className="project-detail-showcase">
              <div className="project-gallery-stage">
                {activeImage && (
                  <>
                    <div className="project-gallery-main">
                      <img
                        src={activeImage.url}
                        alt={activeImage.alt}
                        style={{ objectPosition: activeImage.focal || "center 25%" }}
                        loading="eager"
                        decoding="async"
                        onClick={() => setLightboxOpen(true)}
                      />
                      <button
                        type="button"
                        className="gallery-expand-button"
                        onClick={() => setLightboxOpen(true)}
                        aria-label="Open full screen image"
                      >
                        <Expand size={16} />
                      </button>
                      {gallery.length > 1 && (
                        <>
                          <button type="button" className="gallery-nav prev" onClick={prevImage} aria-label="Previous image">
                            <ArrowLeft size={18} />
                          </button>
                          <button type="button" className="gallery-nav next" onClick={nextImage} aria-label="Next image">
                            <ArrowRight size={18} />
                          </button>
                          <span className="gallery-counter">
                            {safeIndex + 1} / {gallery.length}
                          </span>
                        </>
                      )}
                    </div>
                    {activeImage.caption && (
                      <p className="project-gallery-caption">{activeImage.caption}</p>
                    )}
                    {gallery.length > 1 && (
                      <div className="project-gallery-thumbs" role="tablist" aria-label="Project gallery thumbnails">
                        {gallery.map((item, idx) => (
                          <button
                            key={`${item.url}-${idx}`}
                            type="button"
                            role="tab"
                            aria-selected={idx === safeIndex}
                            className={idx === safeIndex ? "active" : ""}
                            onClick={() => setActiveIndex(idx)}
                          >
                            <img
                              src={item.url}
                              alt={item.alt}
                              style={{ objectPosition: item.focal || "center 25%" }}
                              loading="lazy"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="project-detail-content">
                <div className="project-meta-strip">
                  <div>
                    <span>Category</span>
                    <strong>{project.data.category}</strong>
                  </div>
                  <div>
                    <span>Project ID</span>
                    <strong>EFEN / {String(project.data.id).padStart(2, "0")}</strong>
                  </div>
                  <div>
                    <span>Gallery</span>
                    <strong>{gallery.length} {gallery.length === 1 ? "photo" : "photos"}</strong>
                  </div>
                </div>

                <h2>Building a practical pathway from connection to change.</h2>
                <p className="lead-copy">{project.data.detail}</p>
                <p>
                  EFEN&apos;s approach is grounded in listening, relationship-building and action alongside the people and communities closest to the opportunity.
                </p>

                <div className="project-detail-actions">
                  <Link
                    className="button button-dark"
                    href={`/involved?type=opportunity&project=${encodeURIComponent(project.data.title)}`}
                  >
                    Connect around this work <ArrowUpRight size={16} />
                  </Link>
                  <Link className="text-button" href="/work">
                    Browse more projects
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {lightboxOpen && activeImage && (
          <div
            className="project-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label={`${project.data.title} full screen gallery`}
            onClick={() => setLightboxOpen(false)}
          >
            <button
              type="button"
              className="lightbox-close"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close gallery"
            >
              <X size={20} />
            </button>
            <div className="lightbox-inner" onClick={(e) => e.stopPropagation()}>
              <img src={activeImage.url} alt={activeImage.alt} />
              {activeImage.caption && <p>{activeImage.caption}</p>}
              {gallery.length > 1 && (
                <div className="lightbox-controls">
                  <button type="button" onClick={prevImage} aria-label="Previous photo">
                    <ArrowLeft size={18} /> Previous
                  </button>
                  <span>{safeIndex + 1} / {gallery.length}</span>
                  <button type="button" onClick={nextImage} aria-label="Next photo">
                    Next <ArrowRight size={18} />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </PublicLayout>
  );
}
