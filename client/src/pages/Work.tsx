import { useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Images, Loader2 } from "lucide-react";
import { Link } from "wouter";
import { PageIntro, PublicLayout, usePageMeta } from "@/components/PublicLayout";
import { trpc } from "@/lib/trpc";
import { getProjectCover, getProjectGallery } from "@/lib/projectMedia";

export default function Work() {
  usePageMeta("Our work", "Explore EFEN projects across youth empowerment, inclusive communities, livelihoods and resilience.");
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState("All");
  const pageSize = 9;

  const projects = trpc.projects.list.useQuery({
    page,
    pageSize,
    category: category === "All" ? undefined : category,
  });

  const items = projects.data?.items ?? [];
  const categories = ["All", ...(projects.data?.categories ?? [])];
  const totalPages = Math.max(1, Math.ceil((projects.data?.total ?? 0) / pageSize));
  const showFeatured = page === 1 && category === "All" && items.length >= 2;
  const featured = showFeatured ? items[0] : null;
  const gridItems = showFeatured ? items.slice(1) : items;

  const selectCategory = (next: string) => {
    setCategory(next);
    setPage(1);
  };

  return (
    <PublicLayout>
      <main>
        <PageIntro
          eyebrow=""
          title={<>Practical pathways from <em>connection</em> to change.</>}
          copy="EFEN works across youth empowerment, sustainable livelihoods, inclusion, learning, climate resilience and partnership."
        />

        <section className="projects-section">
          <div className="container">
            <div className="projects-intro">
              <div>
                <h2>Work that meets people where they are.</h2>
              </div>
              <p>Each project starts with people, then builds the connections, skills and action needed to move forward.</p>
            </div>

            {categories.length > 1 && (
              <div className="work-filter-bar" role="tablist" aria-label="Filter projects by category">
                <div className="work-filter-tabs">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={category === cat}
                      className={category === cat ? "active" : ""}
                      onClick={() => selectCategory(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <span className="work-result-count">
                  {projects.data?.total ?? 0} {projects.data?.total === 1 ? "project" : "projects"}
                </span>
              </div>
            )}

            {projects.isLoading ? (
              <div className="loading-state"><Loader2 className="spin" /> Loading projects</div>
            ) : (
              <>
                {featured && (() => {
                  const gallery = getProjectGallery(featured);
                  const cover = gallery[0];
                  return (
                    <article className="project-featured-card">
                      <Link href={`/work/${featured.slug}`} className="project-featured-media">
                        <img
                          src={cover.url}
                          alt={cover.alt}
                          style={{ objectPosition: cover.focal || "center 25%" }}
                          loading="eager"
                          decoding="async"
                        />
                        <div className="project-media-scrim" />
                        <span className="project-media-tag">Featured · {featured.category}</span>
                        {gallery.length > 1 && (
                          <span className="project-photo-count">
                            <Images size={13} /> {gallery.length} photos
                          </span>
                        )}
                      </Link>
                      <div className="project-featured-body">
                        <span className="eyebrow">
                          <i className="eyebrow-line" /> EFEN / {String(featured.id).padStart(2, "0")}
                        </span>
                        <h3>{featured.title}</h3>
                        <p className="lead-copy">{featured.summary}</p>
                        <p className="project-featured-excerpt">{featured.detail}</p>
                        <div className="project-featured-actions">
                          <Link className="button button-dark" href={`/work/${featured.slug}`}>
                            Explore project <ArrowUpRight size={16} />
                          </Link>
                          <Link className="text-button" href={`/involved?type=opportunity&project=${encodeURIComponent(featured.title)}`}>
                            Get involved
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })()}

                <div className="projects-showcase-grid">
                  {gridItems.map((project) => {
                    const gallery = getProjectGallery(project);
                    const cover = getProjectCover(project);
                    return (
                      <article className="project-showcase-card" key={project.slug}>
                        <Link href={`/work/${project.slug}`} className="project-showcase-visual">
                          <img
                            src={cover.url}
                            alt={cover.alt}
                            style={{ objectPosition: cover.focal || "center 22%" }}
                            loading="lazy"
                            decoding="async"
                          />
                          <div className="project-media-scrim" />
                          <span className="project-media-tag">{project.category}</span>
                          {gallery.length > 1 && (
                            <span className="project-photo-count">
                              <Images size={13} /> {gallery.length}
                            </span>
                          )}
                          <b className="project-media-index">EFEN / {String(project.id).padStart(2, "0")}</b>
                        </Link>
                        <div className="project-showcase-body">
                          <h3>{project.title}</h3>
                          <p>{project.summary}</p>
                          <Link className="text-button" href={`/work/${project.slug}`}>
                            Read project <ArrowUpRight size={16} />
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}

            {!projects.isLoading && !items.length && (
              <div className="empty-state">
                {category === "All"
                  ? "No published projects yet. The admin can add the first project from the private workspace."
                  : `No published projects in "${category}" yet.`}
              </div>
            )}

            {totalPages > 1 && (
              <div className="pagination">
                <span>Page {page} of {totalPages}</span>
                <div>
                  <button type="button" disabled={page === 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>
                    <ArrowLeft size={16} /> Previous
                  </button>
                  <button type="button" disabled={!projects.data?.hasNext} onClick={() => setPage((value) => value + 1)}>
                    Next <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="work-approach">
          <div className="container">
            <span className="eyebrow light"><i className="eyebrow-line" /> How we learn</span>
            <h2>Reach → Connect → Empower → Act → Measure → Learn → Scale.</h2>
            <p>We keep the work grounded in community feedback, responsible learning and partnerships that can carry useful solutions further.</p>
          </div>
        </section>
      </main>
    </PublicLayout>
  );
}
