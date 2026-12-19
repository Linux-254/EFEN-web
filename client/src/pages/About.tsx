import { ArrowUpRight, HeartHandshake, ShieldCheck, Sparkles, UsersRound } from "lucide-react";
import { Link } from "wouter";
import { PageIntro, PublicLayout, usePageMeta } from "@/components/PublicLayout";
import { trpc } from "@/lib/trpc";
import { defaultAboutContent } from "@shared/siteContent";
import communityImage from "@/assets/efen-comm4.jpeg";

const defaultValueDescriptions: Record<string, string> = {
  unity: "Friendship, solidarity and meaningful relationships.",
  empowerment: "Skills, confidence, knowledge and opportunity.",
  service: "Compassion, friendship, teamwork and responsible leadership.",
  inclusivity: "Equality, dignity, diversity and meaningful participation for all.",
  resilience: "Practical support for people and communities to thrive.",
  innovation: "Creativity, learning, research and practical solutions.",
  integrity: "Honesty, transparency, accountability and professionalism.",
};

function parseCoreValue(entry: string): { title: string; copy: string } {
  const trimmed = entry.trim();
  const separatorMatch = trimmed.match(/^([^:—–]+?)\s*(?::|—|–|\s-\s)\s*(.+)$/);
  if (separatorMatch) {
    return { title: separatorMatch[1].trim(), copy: separatorMatch[2].trim() };
  }
  const fallback = defaultValueDescriptions[trimmed.toLowerCase()] ?? "";
  return { title: trimmed, copy: fallback };
}

export default function About() {
  usePageMeta(
    "About EFEN",
    "Learn about EFEN's mission, vision, values and friendship-led approach to inclusive community development."
  );
  const settings = trpc.site.settings.useQuery();
  const about = settings.data?.about;

  const rawCoreValues =
    about?.coreValues && about.coreValues.length > 0
      ? about.coreValues
      : defaultAboutContent.coreValues ?? [];
  const coreValues = rawCoreValues.map(parseCoreValue).filter((item) => item.title.length > 0);

  const rawFocusAreas =
    about?.focusAreas && about.focusAreas.length > 0
      ? about.focusAreas
      : defaultAboutContent.focusAreas ?? [];
  const focusAreas = rawFocusAreas.map((item) => item.trim()).filter(Boolean);

  return (
    <PublicLayout>
      <main>
        <PageIntro
          eyebrow="About EFEN"
          title={<>A network built around <em>possibility.</em></>}
          copy={about?.intro || defaultAboutContent.intro}
        />

        <section className="about-opening-image">
          <div className="container">
            <img src={communityImage} alt="EFEN community members gathered together" />
            <p>EFEN is built through friendship, participation and shared action.</p>
          </div>
        </section>

        <section className="content-section">
          <div className="container two-column-copy">
            <div>
              <h2>{about?.purposeTitle || defaultAboutContent.purposeTitle}</h2>
            </div>
            <div>
              <p className="lead-copy">{about?.purposeLead || defaultAboutContent.purposeLead}</p>
              <p>{about?.purposeBody || defaultAboutContent.purposeBody}</p>
            </div>
          </div>
        </section>

        <section className="mission-band">
          <div className="container mission-grid">
            <div>
              <span>Our vision</span>
              <h2>{about?.vision || defaultAboutContent.vision}</h2>
            </div>
            <div>
              <span>Our mission</span>
              <p>{about?.mission || defaultAboutContent.mission}</p>
              <Link className="button button-light" href="/work">
                Explore our work <ArrowUpRight size={16} />
              </Link>
            </div>
          </div>
        </section>

        <section className="values-section">
          <div className="container">
            <div className="section-heading-simple">
              <span className="eyebrow"><i className="eyebrow-line" /> Core values</span>
              <h2>{about?.valuesTitle || defaultAboutContent.valuesTitle}</h2>
            </div>
            <div className="values-grid">
              {coreValues.map((value, index) => (
                <article key={`${value.title}-${index}`}>
                  <b>{String(index + 1).padStart(2, "0")}</b>
                  <h3>{value.title}</h3>
                  {value.copy && <p>{value.copy}</p>}
                </article>
              ))}
            </div>
          </div>
        </section>

        {focusAreas.length > 0 && (
          <section className="about-focus-section">
            <div className="container">
              <div className="section-heading-simple">
                <span className="eyebrow"><i className="eyebrow-line" /> Focus areas</span>
                <h2>Where we put our energy together.</h2>
              </div>
              <div className="about-focus-grid">
                {focusAreas.map((area, index) => (
                  <article className="about-focus-item" key={`${area}-${index}`}>
                    <b>{String(index + 1).padStart(2, "0")}</b>
                    <h3>{area}</h3>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        <section className="beliefs-section">
          <div className="container beliefs-layout">
            <div>
              <h2>{about?.beliefsTitle || defaultAboutContent.beliefsTitle}</h2>
            </div>
            <div className="beliefs-list">
              <p>
                <UsersRound size={17} />
                <span><strong>Connect</strong> People need meaningful relationships and networks.</span>
              </p>
              <p>
                <Sparkles size={17} />
                <span><strong>Empower</strong> People need skills, knowledge, confidence and opportunities.</span>
              </p>
              <p>
                <HeartHandshake size={17} />
                <span><strong>Act</strong> Communities become stronger when people act together.</span>
              </p>
              <p>
                <ShieldCheck size={17} />
                <span><strong>Transform</strong> Sustainable action creates lasting positive change.</span>
              </p>
            </div>
          </div>
        </section>

        <section className="page-next">
          <div className="container page-next-inner">
            <span />
            <Link href="/work">See how EFEN works <ArrowUpRight size={17} /></Link>
          </div>
        </section>
      </main>
    </PublicLayout>
  );
}
