import comm1 from "@/assets/efen-comm1.jpeg";
import comm2 from "@/assets/efen-comm2.jpeg";
import comm3 from "@/assets/efen-comm3.jpeg";
import comm4 from "@/assets/efen-comm4.jpeg";
import comm5 from "@/assets/efen-comm5.jpeg";

export type ProjectImageItem = {
  url: string;
  caption: string;
  alt: string;
  focal?: string;
};

type ProjectLike = {
  id?: number;
  slug: string;
  title: string;
  category?: string;
  imageUrl?: string | null;
  imageUrls?: string | null;
  imageMeta?: string | null;
};

const bundledGalleryBySlug: Record<string, ProjectImageItem[]> = {
  connect4change: [
    {
      url: comm5,
      caption: "Hands joined in unity — turning friendship and social ties into pathways for change.",
      alt: "EFEN members joining hands together in a circle",
      focal: "center 50%",
    },
    {
      url: comm4,
      caption: "Community members gathered with the EFEN banner during the launch in Soroti City.",
      alt: "EFEN members standing together behind the organization banner",
      focal: "center 22%",
    },
  ],
  "inclusive-community-development": [
    {
      url: comm1,
      caption: "EFEN members standing together in community fellowship and shared purpose.",
      alt: "Group portrait of EFEN community members outside together",
      focal: "center 18%",
    },
    {
      url: comm4,
      caption: "Bringing together youth, women, leaders and community allies across Soroti.",
      alt: "Wide group photo of EFEN members and community partners",
      focal: "center 22%",
    },
  ],
  "sustainable-livelihoods": [
    {
      url: comm3,
      caption: "Formalizing shared commitments to community-led enterprise and opportunity.",
      alt: "Leader signing the EFEN launch charter at the ceremony",
      focal: "center 28%",
    },
    {
      url: comm2,
      caption: "Stakeholders celebrating milestones that strengthen local resilience and collaboration.",
      alt: "EFEN launch ceremony with community members applauding",
      focal: "center 25%",
    },
  ],
};

const defaultFallbacks: ProjectImageItem[] = [
  { url: comm4, caption: "EFEN community gathering in Soroti City, Eastern Uganda.", alt: "EFEN community gathering", focal: "center 22%" },
  { url: comm1, caption: "Members building connections and shared local action.", alt: "EFEN community members", focal: "center 18%" },
  { url: comm5, caption: "Unity and mentorship at the center of our network.", alt: "Hands joined in unity", focal: "center 50%" },
  { url: comm2, caption: "Celebrating progress with partners and friends.", alt: "EFEN celebration ceremony", focal: "center 25%" },
  { url: comm3, caption: "Commitment to dignity, inclusion and transformation.", alt: "EFEN charter signing", focal: "center 28%" },
];

export function parseProjectImages(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

export function parseProjectImageMeta(value: string | null | undefined): Array<{ url: string; caption: string; alt: string }> {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed
          .filter((item): item is { url: string; caption?: string; alt?: string } => Boolean(item && typeof item.url === "string"))
          .map((item) => ({
            url: item.url,
            caption: typeof item.caption === "string" ? item.caption : "",
            alt: typeof item.alt === "string" ? item.alt : "",
          }))
          .slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

export function getProjectGallery(project: ProjectLike): ProjectImageItem[] {
  const urls = parseProjectImages(project.imageUrls);
  const meta = parseProjectImageMeta(project.imageMeta);

  const orderedUrls: string[] = [];
  if (project.imageUrl && project.imageUrl.trim()) {
    orderedUrls.push(project.imageUrl.trim());
  }
  for (const url of urls) {
    if (!orderedUrls.includes(url)) orderedUrls.push(url);
  }

  if (orderedUrls.length > 0) {
    return orderedUrls.slice(0, 5).map((url, index) => {
      const matched = meta.find((m) => m.url === url) ?? meta[index];
      return {
        url,
        caption: matched?.caption || "",
        alt: matched?.alt || `${project.title} image ${index + 1}`,
        focal: "center 25%",
      };
    });
  }

  const slugMatch = bundledGalleryBySlug[project.slug.toLowerCase()];
  if (slugMatch) return slugMatch;

  const fallbackIndex = Math.abs((project.id ?? 0) + project.slug.length) % defaultFallbacks.length;
  return [defaultFallbacks[fallbackIndex]];
}

export function getProjectCover(project: ProjectLike): ProjectImageItem {
  return getProjectGallery(project)[0];
}
