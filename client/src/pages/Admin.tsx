import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  Edit3,
  ExternalLink,
  Eye,
  FolderPlus,
  Globe,
  HelpCircle,
  Images,
  Inbox,
  Loader2,
  LockKeyhole,
  LogOut,
  Mail,
  Save,
  Search,
  Settings2,
  Star,
  Trash2,
  Upload,
  UsersRound,
  X,
} from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { getProjectCover, parseProjectImageMeta, parseProjectImages } from "@/lib/projectMedia";
import defaultTeamImage from "@/assets/efen-comm5.jpeg";
import {
  professionalRoleLabels,
  type AboutContent,
  type ContactSettings,
  type FaqItem,
  type ProfessionalEmail,
  type SocialLink,
} from "../../../shared/siteContent";

type ProjectImage = { url: string; caption: string; alt: string };
type ProjectDraft = {
  slug: string;
  title: string;
  summary: string;
  detail: string;
  category: string;
  status: "draft" | "published";
  imageUrl: string;
  imageUrls: string[];
  imageMeta: ProjectImage[];
};
type SettingsDraft = {
  faqs: FaqItem[];
  socialLinks: SocialLink[];
  contact: ContactSettings;
  about: AboutContent;
};

const blankProject: ProjectDraft = {
  slug: "",
  title: "",
  summary: "",
  detail: "",
  category: "Youth empowerment",
  status: "published",
  imageUrl: "",
  imageUrls: [],
  imageMeta: [],
};

const suggestedCategories = [
  "Youth empowerment",
  "Inclusion",
  "Livelihoods",
  "Leadership",
  "Education & skills",
  "Climate resilience",
  "Community service",
  "Partnerships",
];

const fieldLabels: Record<string, string> = {
  about: "About EFEN",
  purposeBody: "Purpose detail",
  purposeTitle: "Purpose title",
  purposeLead: "Purpose lead",
  valuesTitle: "Values title",
  beliefsTitle: "Beliefs title",
  teamIntroImageUrl: "Team intro image URL",
  teamIntroTitle: "Header label",
  teamIntroCaption: "Badge caption",
  coreValues: "Core values",
  focusAreas: "Focus areas",
  contact: "Contact details",
  professionalEmails: "Professional emails",
  safeguardingEmail: "Safeguarding email",
  socialLinks: "Social links",
  faqs: "FAQs",
  imageUrl: "Cover image",
  imageUrls: "Project images",
  imageMeta: "Image captions",
};

function formatApiError(error: { message?: string } | null | undefined): string {
  const raw = error?.message?.trim();
  if (!raw) return "Please check the highlighted fields and try again.";
  if (raw.startsWith("[")) {
    try {
      const issues = JSON.parse(raw) as Array<{ path?: Array<string | number>; message?: string }>;
      if (Array.isArray(issues) && issues.length > 0) {
        return issues
          .slice(0, 3)
          .map((issue) => {
            const pathText = (issue.path ?? [])
              .map((part) => (typeof part === "number" ? `#${part + 1}` : fieldLabels[part] ?? part))
              .join(" → ");
            return pathText ? `${pathText}: ${issue.message}` : issue.message || "Invalid value";
          })
          .join(" • ");
      }
    } catch {
      // fall through to raw message
    }
  }
  return raw;
}

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]+/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function normalizeSocialUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return trimmed;
  if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}([/?#].*)?$/.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

function useBeforeUnloadGuard(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [active]);
}

async function prepareImageUpload(file: File): Promise<{ data: string; contentType: "image/webp"; filename: string }> {
  const source = await new Promise<HTMLImageElement>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Could not read image"));
      image.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.readAsDataURL(file);
  });
  const maxDimension = 1280;
  const scale = Math.min(1, maxDimension / Math.max(source.naturalWidth, source.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
  canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((value) => (value ? resolve(value) : reject(new Error("Could not compress image"))), "image/webp", 0.8)
  );
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(new Error("Could not encode image"));
    reader.readAsDataURL(blob);
  });
  return { data, contentType: "image/webp", filename: `${file.name.replace(/\.[^.]+$/, "")}.webp` };
}

function PinGate() {
  const [pin, setPin] = useState("");
  const utils = trpc.useUtils();
  const status = trpc.admin.status.useQuery();
  const login = trpc.admin.login.useMutation({
    onSuccess: async (data) => {
      if (data.success) {
        if (data.token) {
          try {
            sessionStorage.setItem("efen_admin_token", data.token);
          } catch {
            // sessionStorage unavailable
          }
        }
        await utils.admin.status.invalidate();
        await utils.admin.status.refetch();
      }
    },
  });

  return (
    <div className="admin-gate">
      <div className="admin-gate-pattern" />
      <div className="admin-gate-card">
        <div className="admin-lock"><LockKeyhole size={22} /></div>
        <span className="eyebrow"><i className="eyebrow-line" /> Private workspace</span>
        <h1>EFEN content studio</h1>
        <p>This area is for authorized EFEN administration and requires the secure master password.</p>
        <form onSubmit={(event) => { event.preventDefault(); login.mutate({ pin }); }}>
          <label htmlFor="admin-pin">Admin Password</label>
          <input
            id="admin-pin"
            type="password"
            autoComplete="current-password"
            value={pin}
            onChange={(event) => setPin(event.target.value)}
            placeholder="Enter password"
          />
          <button className="button button-dark" type="submit" disabled={login.isPending}>
            {login.isPending ? "Verifying…" : "Unlock workspace"} <ArrowUpRight size={16} />
          </button>
          {login.data && !login.data.success && (
            <span className="admin-error">{login.data.message || "Incorrect password or access locked."}</span>
          )}
        </form>
        {status.data && !status.data.pinConfigured && !status.data.previewMode && (
          <p className="admin-error">Admin access is not configured. Add <code>EFEN_ADMIN_PIN</code> to the deployment environment.</p>
        )}
      </div>
    </div>
  );
}

function DeleteConfirmModal({
  title,
  pending,
  onCancel,
  onConfirm,
}: {
  title: string;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="admin-editor-overlay" role="dialog" aria-modal="true" aria-label="Confirm deletion">
      <div className="admin-confirm-card">
        <span className="eyebrow"><i className="eyebrow-line" /> Confirm delete</span>
        <h3>Delete “{title}”?</h3>
        <p>This removes the project and its gallery settings from the library immediately. This action cannot be undone.</p>
        <div className="admin-confirm-actions">
          <button type="button" className="text-button" onClick={onCancel} disabled={pending}>
            Cancel
          </button>
          <button type="button" className="button admin-danger-button" onClick={onConfirm} disabled={pending}>
            {pending ? <><Loader2 size={15} className="spin" /> Deleting…</> : <><Trash2 size={15} /> Delete project</>}
          </button>
        </div>
      </div>
    </div>
  );
}

function ProjectEditor({
  project,
  onClose,
  onSaved,
}: {
  project: ProjectDraft & { id?: number };
  onClose: () => void;
  onSaved: (savedSlug?: string) => void;
}) {
  const utils = trpc.useUtils();
  const [draft, setDraft] = useState<ProjectDraft>(() => {
    const initialUrls = project.imageUrls.length
      ? project.imageUrls
      : project.imageUrl
        ? [project.imageUrl]
        : [];
    const initialMeta = initialUrls.map((url, index) => {
      const matched = project.imageMeta.find((m) => m.url === url) ?? project.imageMeta[index];
      return matched ?? { url, caption: "", alt: "" };
    });
    return { ...project, imageUrls: initialUrls, imageMeta: initialMeta };
  });
  const [dirty, setDirty] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(Boolean(project.id));
  const [previewOpen, setPreviewOpen] = useState(false);
  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);

  useBeforeUnloadGuard(dirty);

  const create = trpc.admin.createProject.useMutation({
    onSuccess: (created) => {
      setDirty(false);
      setSaveError(null);
      toast.success(draft.status === "published" ? "Project published" : "Draft saved");
      onSaved(created?.slug);
      onClose();
    },
    onError: (err) => {
      const msg = formatApiError(err);
      setSaveError(msg);
      utils.admin.status.invalidate();
      toast.error("Could not create project", { description: msg });
    },
  });

  const update = trpc.admin.updateProject.useMutation({
    onSuccess: (updated) => {
      setDirty(false);
      setSaveError(null);
      toast.success("Project updated");
      onSaved(updated?.slug);
      onClose();
    },
    onError: (err) => {
      const msg = formatApiError(err);
      setSaveError(msg);
      utils.admin.status.invalidate();
      toast.error("Could not update project", { description: msg });
    },
  });

  const upload = trpc.admin.uploadProjectImage.useMutation();
  const isEdit = Boolean(project.id);

  const mutateDraft = (updater: (current: ProjectDraft) => ProjectDraft) => {
    setDirty(true);
    setSaveError(null);
    setDraft(updater);
  };

  const setField = <K extends keyof ProjectDraft>(key: K, value: ProjectDraft[K]) =>
    mutateDraft((current) => ({ ...current, [key]: value }));

  const handleTitleChange = (value: string) => {
    mutateDraft((current) => ({
      ...current,
      title: value,
      slug: !slugTouched ? toSlug(value) : current.slug,
    }));
  };

  const setImageUrlAt = (index: number, value: string) =>
    mutateDraft((current) => {
      const nextUrls = current.imageUrls.map((img, i) => (i === index ? value : img));
      const nextMeta = current.imageMeta.map((m, i) => (i === index ? { ...m, url: value } : m));
      return { ...current, imageUrls: nextUrls, imageMeta: nextMeta, imageUrl: nextUrls.find(Boolean) ?? "" };
    });

  const setImageMetaAt = (index: number, key: "caption" | "alt", value: string) =>
    mutateDraft((current) => ({
      ...current,
      imageMeta: current.imageMeta.map((m, i) => (i === index ? { ...m, [key]: value } : m)),
    }));

  const addImageSlot = () =>
    mutateDraft((current) =>
      current.imageUrls.length < 5
        ? {
            ...current,
            imageUrls: [...current.imageUrls, ""],
            imageMeta: [...current.imageMeta, { url: "", caption: "", alt: "" }],
          }
        : current
    );

  const removeImageSlot = (index: number) =>
    mutateDraft((current) => {
      const nextUrls = current.imageUrls.filter((_, i) => i !== index);
      const nextMeta = current.imageMeta.filter((_, i) => i !== index);
      return { ...current, imageUrls: nextUrls, imageMeta: nextMeta, imageUrl: nextUrls.find(Boolean) ?? "" };
    });

  const moveImageSlot = (index: number, direction: -1 | 1) => {
    mutateDraft((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.imageUrls.length) return current;
      const nextUrls = [...current.imageUrls];
      const nextMeta = [...current.imageMeta];
      [nextUrls[index], nextUrls[target]] = [nextUrls[target], nextUrls[index]];
      [nextMeta[index], nextMeta[target]] = [nextMeta[target], nextMeta[index]];
      return { ...current, imageUrls: nextUrls, imageMeta: nextMeta, imageUrl: nextUrls.find(Boolean) ?? "" };
    });
  };

  const makeCover = (index: number) => {
    if (index === 0) return;
    mutateDraft((current) => {
      const nextUrls = [...current.imageUrls];
      const nextMeta = [...current.imageMeta];
      const [movedUrl] = nextUrls.splice(index, 1);
      const [movedMeta] = nextMeta.splice(index, 1);
      nextUrls.unshift(movedUrl);
      nextMeta.unshift(movedMeta);
      return { ...current, imageUrls: nextUrls, imageMeta: nextMeta, imageUrl: nextUrls.find(Boolean) ?? "" };
    });
  };

  const handleUpload = async (index: number, file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Choose an image file", { description: "Use JPG, PNG, WebP or GIF." });
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error("Image is too large", { description: "Choose an image smaller than 8 MB." });
      return;
    }
    setUploadingIndex(index);
    try {
      const prepared = await prepareImageUpload(file);
      upload.mutate(prepared, {
        onSuccess: (result) => {
          mutateDraft((current) => {
            const nextUrls = current.imageUrls.map((img, i) => (i === index ? result.url : img));
            const nextMeta = current.imageMeta.map((m, i) =>
              i === index ? { ...m, url: result.url, alt: m.alt || current.title } : m
            );
            return { ...current, imageUrls: nextUrls, imageMeta: nextMeta, imageUrl: nextUrls.find(Boolean) ?? "" };
          });
          setUploadingIndex(null);
          toast.success("Image ready", { description: "Resized and compressed to WebP for fast loading." });
        },
        onError: (err) => {
          setUploadingIndex(null);
          toast.error("Upload failed", { description: formatApiError(err) });
        },
      });
    } catch {
      setUploadingIndex(null);
      toast.error("Image preparation failed", { description: "Try another JPG, PNG or WebP image." });
    }
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    const pairs = draft.imageUrls
      .map((url, index) => ({
        url: url.trim(),
        meta: {
          url: url.trim(),
          caption: (draft.imageMeta[index]?.caption ?? "").trim(),
          alt: (draft.imageMeta[index]?.alt ?? "").trim(),
        },
      }))
      .filter((pair) => pair.url.length > 0);

    const cleanedUrls = pairs.map((p) => p.url);
    const cleanedMeta = pairs.map((p) => p.meta);

    const payload = {
      title: draft.title.trim(),
      slug: toSlug(draft.slug || draft.title),
      category: draft.category.trim(),
      status: draft.status,
      summary: draft.summary.trim(),
      detail: draft.detail.trim(),
      imageUrl: cleanedUrls[0] || "",
      imageUrls: cleanedUrls,
      imageMeta: cleanedMeta,
    };

    if (isEdit) update.mutate({ id: project.id as number, ...payload });
    else create.mutate(payload);
  };

  const filledImages = draft.imageUrls
    .map((url, idx) => ({ url: url.trim(), meta: draft.imageMeta[idx] }))
    .filter((entry) => entry.url);

  return (
    <div className="admin-editor-overlay">
      <form className="admin-editor" onSubmit={save}>
        <div className="admin-editor-head">
          <div>
            <span className="eyebrow"><i className="eyebrow-line" /> {isEdit ? "Edit project" : "New project"}</span>
            <h2>{isEdit ? "Shape the project story." : "Add a project to the library."}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close editor"><X size={18} /></button>
        </div>

        {saveError && (
          <div className="admin-inline-alert error" role="alert">
            <AlertTriangle size={16} />
            <div>
              <strong>Project could not be saved</strong>
              <p>{saveError}</p>
            </div>
            <button type="button" className="icon-button" onClick={() => setSaveError(null)} aria-label="Dismiss error">
              <X size={15} />
            </button>
          </div>
        )}

        <div className="admin-form-grid">
          <label>
            Title
            <input value={draft.title} onChange={(e) => handleTitleChange(e.target.value)} placeholder="e.g. Youth Innovation Lab" required />
          </label>
          <label>
            URL slug
            <input
              value={draft.slug}
              onChange={(e) => { setSlugTouched(true); setField("slug", e.target.value.toLowerCase().replace(/\s+/g, "-")); }}
              placeholder="youth-innovation-lab"
              required
            />
          </label>
          <label>
            Category
            <input
              list="efen-category-list"
              value={draft.category}
              onChange={(e) => setField("category", e.target.value)}
              placeholder="Youth empowerment"
              required
            />
            <datalist id="efen-category-list">
              {suggestedCategories.map((cat) => <option key={cat} value={cat} />)}
            </datalist>
          </label>
          <label>
            Visibility
            <select value={draft.status} onChange={(e) => setField("status", e.target.value as ProjectDraft["status"])}>
              <option value="published">Published (visible on Our Work)</option>
              <option value="draft">Draft (hidden from public)</option>
            </select>
          </label>
          <label className="field-wide">
            <span className="admin-label-row">
              <span>Summary</span>
              <small>{draft.summary.length} / 1,200</small>
            </span>
            <textarea
              value={draft.summary}
              onChange={(e) => setField("summary", e.target.value)}
              rows={2}
              maxLength={1200}
              placeholder="A crisp 1–2 sentence overview shown on project cards."
              required
            />
          </label>
          <label className="field-wide">
            <span className="admin-label-row">
              <span>Full project story</span>
              <small>{draft.detail.length} / 15,000</small>
            </span>
            <textarea
              value={draft.detail}
              onChange={(e) => setField("detail", e.target.value)}
              rows={6}
              maxLength={15000}
              placeholder="Share the context, community collaboration, outcomes and how others can participate."
              required
            />
          </label>

          <div className="field-wide admin-image-editor">
            <div className="admin-image-editor-head">
              <div>
                <strong>Project showcase gallery <span>(up to 5 photos)</span></strong>
                <small>The first photo is used as the cover on Our Work. Uploads are automatically resized and optimized to WebP.</small>
              </div>
              {draft.imageUrls.length < 5 && (
                <button type="button" className="small-admin-button" onClick={addImageSlot}>
                  <Upload size={14} /> Add image
                </button>
              )}
            </div>

            {draft.imageUrls.map((image, index) => (
              <div className="admin-image-slot" key={`slot-${index}`}>
                <div className="admin-image-thumb">
                  {image.trim() ? (
                    <img src={image} alt={draft.imageMeta[index]?.alt || `Preview ${index + 1}`} />
                  ) : (
                    <Images size={18} />
                  )}
                  {index === 0 && image.trim() && <span className="admin-cover-badge">Cover</span>}
                </div>
                <div className="admin-image-fields">
                  <div className="admin-image-toolbar">
                    <div className="admin-upload-controls">
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUpload(index, file);
                          e.currentTarget.value = "";
                        }}
                      />
                      <span>
                        {uploadingIndex === index ? (
                          <><Loader2 size={14} className="spin" /> Optimizing…</>
                        ) : (
                          <><Upload size={13} /> Upload photo</>
                        )}
                      </span>
                    </div>
                    <div className="admin-slot-order">
                      {index > 0 && (
                        <button type="button" className="admin-mini-btn" onClick={() => makeCover(index)} title="Set as cover">
                          <Star size={12} /> Cover
                        </button>
                      )}
                      <button type="button" className="admin-mini-btn icon" onClick={() => moveImageSlot(index, -1)} disabled={index === 0} aria-label="Move image up">
                        <ArrowUp size={13} />
                      </button>
                      <button type="button" className="admin-mini-btn icon" onClick={() => moveImageSlot(index, 1)} disabled={index === draft.imageUrls.length - 1} aria-label="Move image down">
                        <ArrowDown size={13} />
                      </button>
                      <button type="button" className="remove-setting" onClick={() => removeImageSlot(index)} aria-label={`Remove image ${index + 1}`}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={image}
                    onChange={(e) => setImageUrlAt(index, e.target.value)}
                    placeholder="Or paste an image URL (https://...)"
                  />
                  <div className="admin-image-meta-row">
                    <input
                      value={draft.imageMeta[index]?.caption ?? ""}
                      onChange={(e) => setImageMetaAt(index, "caption", e.target.value)}
                      placeholder="Caption shown beneath gallery photo"
                    />
                    <input
                      value={draft.imageMeta[index]?.alt ?? ""}
                      onChange={(e) => setImageMetaAt(index, "alt", e.target.value)}
                      placeholder="Alt text for accessibility"
                    />
                  </div>
                </div>
              </div>
            ))}

            {draft.imageUrls.length === 0 && (
              <p className="admin-image-empty">
                No custom photos added yet — EFEN will display curated community imagery automatically on Our Work.
              </p>
            )}
          </div>
        </div>

        <div className="admin-editor-actions">
          <button type="button" className="text-button" onClick={onClose}>Cancel</button>
          <button type="button" className="button button-light" onClick={() => setPreviewOpen(true)}>
            <Eye size={16} /> Preview
          </button>
          <button className="button button-dark" type="submit" disabled={create.isPending || update.isPending || uploadingIndex !== null}>
            {create.isPending || update.isPending ? (
              <><Loader2 size={16} className="spin" /> Saving…</>
            ) : (
              <><Save size={16} /> {isEdit ? "Save changes" : "Publish project"}</>
            )}
          </button>
        </div>
      </form>

      {previewOpen && (
        <div className="admin-project-preview" role="dialog" aria-modal="true" aria-label="Project preview">
          <div className="admin-project-preview-card">
            <button type="button" className="icon-button admin-preview-close" onClick={() => setPreviewOpen(false)} aria-label="Close preview">
              <X size={18} />
            </button>
            <div className="admin-preview-image">
              {filledImages[0] ? (
                <img src={filledImages[0].url} alt={filledImages[0].meta?.alt || draft.title || "Project preview"} />
              ) : (
                <FolderPlus size={34} />
              )}
            </div>
            {filledImages.length > 1 && (
              <div className="admin-preview-strip">
                {filledImages.slice(1).map((item, idx) => (
                  <img key={idx} src={item.url} alt={item.meta?.alt || `Gallery ${idx + 2}`} />
                ))}
              </div>
            )}
            <span className={`project-status ${draft.status}`}>{draft.status}</span>
            <h2>{draft.title || "Untitled project"}</h2>
            <p className="admin-preview-category">{draft.category || "Project category"}</p>
            <p className="lead-copy">{draft.summary || "Your project summary will appear here."}</p>
            <p>{draft.detail || "Your project detail will appear here."}</p>
            <button type="button" className="button button-dark" onClick={() => setPreviewOpen(false)}>Back to editor</button>
          </div>
        </div>
      )}
    </div>
  );
}

function ProfessionalEmailsEditor({
  emails,
  onChange,
}: {
  emails: ProfessionalEmail[];
  onChange: (emails: ProfessionalEmail[]) => void;
}) {
  return (
    <div className="admin-settings-block">
      <div className="admin-settings-title">
        <Mail size={18} />
        <div>
          <h3>Professional email routing</h3>
          <p>Add up to five official addresses. Each pathway uses its dedicated address when available, then falls back to the general email.</p>
        </div>
      </div>
      <div className="admin-form-grid">
        {emails.map((item) => (
          <label key={item.role}>
            {professionalRoleLabels[item.role]}
            <input
              type="email"
              value={item.email}
              onChange={(event) => onChange(emails.map((entry) => (entry.role === item.role ? { ...entry, email: event.target.value } : entry)))}
              placeholder={`${item.role}@efen.org`}
            />
          </label>
        ))}
      </div>
    </div>
  );
}

function SettingsEditor({
  data,
  onDirtyChange,
}: {
  data: SettingsDraft;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const utils = trpc.useUtils();
  const [draft, setDraft] = useState<SettingsDraft>(data);
  const [dirty, setDirty] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [uploadingTeam, setUploadingTeam] = useState(false);
  const alertRef = useRef<HTMLDivElement | null>(null);
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;

  useBeforeUnloadGuard(dirty);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  // Only sync from server data when there are no unsaved edits, so background refetches never wipe the user's draft.
  useEffect(() => {
    if (!dirtyRef.current) {
      setDraft(data);
    }
  }, [data]);

  const upload = trpc.admin.uploadProjectImage.useMutation();

  const updateSettings = trpc.admin.updateSettings.useMutation({
    onSuccess: (saved) => {
      setDraft(saved);
      setDirty(false);
      setSaveError(null);
      setLastSavedAt(new Date());
      utils.admin.settings.setData(undefined, saved);
      utils.site.settings.setData(undefined, saved);
      utils.admin.settings.invalidate();
      utils.site.settings.invalidate();
      toast.success("Site settings saved", { description: "Public content, FAQs, social links and contacts are now updated." });
    },
    onError: (err) => {
      const msg = formatApiError(err);
      setSaveError(msg);
      utils.admin.status.invalidate();
      toast.error("Settings could not be saved", { description: msg });
      requestAnimationFrame(() => alertRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    },
  });

  const mutateDraft = (updater: (current: SettingsDraft) => SettingsDraft) => {
    setDirty(true);
    setSaveError(null);
    setDraft(updater);
  };

  const updateFaq = (index: number, key: keyof FaqItem, value: string) =>
    mutateDraft((current) => ({ ...current, faqs: current.faqs.map((faq, i) => (i === index ? { ...faq, [key]: value } : faq)) }));
  const updateSocial = (index: number, key: keyof SocialLink, value: string) =>
    mutateDraft((current) => ({ ...current, socialLinks: current.socialLinks.map((link, i) => (i === index ? { ...link, [key]: value } : link)) }));
  const updateContact = (key: keyof ContactSettings, value: string) =>
    mutateDraft((current) => ({ ...current, contact: { ...current.contact, [key]: value } }));
  const updateProfessionalEmails = (professionalEmails: ProfessionalEmail[]) =>
    mutateDraft((current) => ({ ...current, contact: { ...current.contact, professionalEmails } }));
  const updateAbout = <K extends keyof AboutContent>(key: K, value: AboutContent[K]) =>
    mutateDraft((current) => ({ ...current, about: { ...current.about, [key]: value } }));

  const handleTeamUpload = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Choose an image file", { description: "Use JPG, PNG, WebP or GIF." });
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error("Image is too large", { description: "Choose an image smaller than 8 MB." });
      return;
    }
    setUploadingTeam(true);
    try {
      const prepared = await prepareImageUpload(file);
      upload.mutate(prepared, {
        onSuccess: (result) => {
          updateAbout("teamIntroImageUrl", result.url);
          setUploadingTeam(false);
          toast.success("Team photo ready", { description: "Click Save site settings to publish it." });
        },
        onError: (err) => {
          setUploadingTeam(false);
          toast.error("Upload failed", { description: formatApiError(err) });
        },
      });
    } catch {
      setUploadingTeam(false);
      toast.error("Image preparation failed");
    }
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    const cleanedFaqs = draft.faqs
      .map((f) => ({ question: f.question.trim(), answer: f.answer.trim() }))
      .filter((f) => f.question || f.answer);
    const cleanedSocials = draft.socialLinks
      .map((s) => ({ platform: s.platform.trim(), url: normalizeSocialUrl(s.url) }))
      .filter((s) => s.platform);
    updateSettings.mutate({
      faqs: cleanedFaqs,
      socialLinks: cleanedSocials,
      contact: {
        ...draft.contact,
        email: draft.contact.email.trim(),
        phone: draft.contact.phone.trim(),
        whatsapp: draft.contact.whatsapp.trim(),
        address: draft.contact.address.trim(),
        safeguardingEmail: draft.contact.safeguardingEmail.trim(),
        safeguardingPhone: draft.contact.safeguardingPhone.trim(),
        professionalEmails: draft.contact.professionalEmails.map((entry) => ({
          ...entry,
          email: entry.email.trim(),
        })),
      },
      about: {
        ...draft.about,
        teamIntroImageUrl: (draft.about.teamIntroImageUrl ?? "").trim(),
        teamIntroTitle: (draft.about.teamIntroTitle ?? "A network in motion").trim(),
        teamIntroCaption: (draft.about.teamIntroCaption ?? "Connect. Empower. Transform.").trim(),
        coreValues: (draft.about.coreValues ?? []).map((v) => v.trim()).filter(Boolean),
        focusAreas: (draft.about.focusAreas ?? []).map((v) => v.trim()).filter(Boolean),
      },
    });
  };

  const teamPreview = draft.about.teamIntroImageUrl?.trim() || defaultTeamImage;

  return (
    <form className="admin-settings-panel" onSubmit={save}>
      <div className="admin-panel-heading">
        <div>
          <span className="eyebrow"><i className="eyebrow-line" /> Site content</span>
          <h2>Keep the public information current.</h2>
          <p>These settings update the FAQs page, footer social links, homepage team intro, About page, and official contact details.</p>
          {lastSavedAt && !dirty && (
            <p className="admin-saved-note">
              <Check size={14} /> Last saved at {lastSavedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </p>
          )}
        </div>
        <button className="button button-dark whitespace-nowrap shrink-0" type="submit" disabled={updateSettings.isPending || uploadingTeam}>
          {updateSettings.isPending ? <><Loader2 size={16} className="spin" /> Saving…</> : <><Save size={16} /> Save site settings</>}
        </button>
      </div>

      {saveError && (
        <div ref={alertRef} className="admin-inline-alert error" role="alert">
          <AlertTriangle size={16} />
          <div>
            <strong>Settings could not be saved</strong>
            <p>{saveError}</p>
          </div>
          <button type="button" className="icon-button" onClick={() => setSaveError(null)} aria-label="Dismiss error">
            <X size={15} />
          </button>
        </div>
      )}

      <div className="admin-settings-block">
        <div className="admin-settings-title">
          <UsersRound size={18} />
          <div>
            <h3>Homepage Team Intro</h3>
            <p>Configure the team photo or community image displayed on the homepage hero.</p>
          </div>
        </div>
        <div className="admin-team-editor">
          <div className="admin-team-preview">
            <img src={teamPreview} alt="Homepage team preview" />
          </div>
          <div className="admin-form-grid">
            <div className="field-wide admin-team-url-row">
              <label>
                Team Intro Image URL
                <input
                  type="text"
                  placeholder="https://… (or upload a photo)"
                  value={draft.about.teamIntroImageUrl ?? ""}
                  onChange={(e) => updateAbout("teamIntroImageUrl", e.target.value)}
                />
              </label>
              <div className="admin-upload-controls">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleTeamUpload(file);
                    e.currentTarget.value = "";
                  }}
                />
                <span>{uploadingTeam ? <><Loader2 size={14} className="spin" /> Optimizing…</> : <><Upload size={13} /> Upload photo</>}</span>
              </div>
            </div>
            <label>
              Header Label
              <input placeholder="A network in motion" value={draft.about.teamIntroTitle ?? ""} onChange={(e) => updateAbout("teamIntroTitle", e.target.value)} />
            </label>
            <label>
              Badge Caption
              <input placeholder="Connect. Empower. Transform." value={draft.about.teamIntroCaption ?? ""} onChange={(e) => updateAbout("teamIntroCaption", e.target.value)} />
            </label>
          </div>
        </div>
      </div>

      <div className="admin-settings-block">
        <div className="admin-settings-title">
          <HelpCircle size={18} />
          <div>
            <h3>FAQs</h3>
            <p>Questions and answers shown on the public FAQ page.</p>
          </div>
          <button
            type="button"
            className="small-admin-button"
            onClick={() => mutateDraft((current) => ({ ...current, faqs: [...current.faqs, { question: "", answer: "" }] }))}
          >
            Add FAQ
          </button>
        </div>
        <div className="admin-settings-list">
          {draft.faqs.map((faq, index) => (
            <div className="admin-faq-row" key={index}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <div>
                <input placeholder="Question" value={faq.question} onChange={(e) => updateFaq(index, "question", e.target.value)} />
                <textarea placeholder="Answer" rows={2} value={faq.answer} onChange={(e) => updateFaq(index, "answer", e.target.value)} />
              </div>
              <button
                type="button"
                className="remove-setting"
                onClick={() => mutateDraft((current) => ({ ...current, faqs: current.faqs.filter((_, i) => i !== index) }))}
                aria-label="Remove FAQ"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="admin-settings-block">
        <div className="admin-settings-title">
          <Settings2 size={18} />
          <div>
            <h3>Social media links</h3>
            <p>Empty URLs remain visible as intentional placeholders on the footer.</p>
          </div>
          <button
            type="button"
            className="small-admin-button"
            onClick={() => mutateDraft((current) => ({ ...current, socialLinks: [...current.socialLinks, { platform: "", url: "" }] }))}
          >
            Add link
          </button>
        </div>
        <div className="admin-social-editor">
          {draft.socialLinks.map((link, index) => (
            <div className="admin-social-row" key={index}>
              <input placeholder="Platform" value={link.platform} onChange={(e) => updateSocial(index, "platform", e.target.value)} />
              <input placeholder="https://…" value={link.url} onChange={(e) => updateSocial(index, "url", e.target.value)} />
              <button
                type="button"
                className="remove-setting"
                onClick={() => mutateDraft((current) => ({ ...current, socialLinks: current.socialLinks.filter((_, i) => i !== index) }))}
                aria-label="Remove social link"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="admin-settings-block">
        <div className="admin-settings-title">
          <Globe size={18} />
          <div>
            <h3>About EFEN</h3>
            <p>Edit the public About page introduction, purpose, mission, vision, values and focus areas.</p>
          </div>
        </div>
        <div className="admin-form-grid">
          <label className="field-wide">
            <span className="admin-label-row"><span>Introduction</span><small>{draft.about.intro.length} / 5,000</small></span>
            <textarea rows={3} value={draft.about.intro} onChange={(e) => updateAbout("intro", e.target.value)} />
          </label>
          <label>
            <span className="admin-label-row"><span>Purpose title</span><small>{draft.about.purposeTitle.length} / 500</small></span>
            <input value={draft.about.purposeTitle} onChange={(e) => updateAbout("purposeTitle", e.target.value)} />
          </label>
          <label>
            <span className="admin-label-row"><span>Values title</span><small>{draft.about.valuesTitle.length} / 1,000</small></span>
            <input value={draft.about.valuesTitle} onChange={(e) => updateAbout("valuesTitle", e.target.value)} />
          </label>
          <label className="field-wide">
            <span className="admin-label-row"><span>Purpose lead</span><small>{draft.about.purposeLead.length} / 3,000</small></span>
            <textarea rows={3} value={draft.about.purposeLead} onChange={(e) => updateAbout("purposeLead", e.target.value)} />
          </label>
          <label className="field-wide">
            <span className="admin-label-row"><span>Purpose detail</span><small>{draft.about.purposeBody.length} / 10,000</small></span>
            <textarea rows={5} value={draft.about.purposeBody} onChange={(e) => updateAbout("purposeBody", e.target.value)} />
          </label>
          <label className="field-wide">
            <span className="admin-label-row"><span>Vision</span><small>{draft.about.vision.length} / 3,000</small></span>
            <textarea rows={3} value={draft.about.vision} onChange={(e) => updateAbout("vision", e.target.value)} />
          </label>
          <label className="field-wide">
            <span className="admin-label-row"><span>Mission</span><small>{draft.about.mission.length} / 5,000</small></span>
            <textarea rows={4} value={draft.about.mission} onChange={(e) => updateAbout("mission", e.target.value)} />
          </label>
          <label className="field-wide">
            <span className="admin-label-row"><span>Beliefs title</span><small>{draft.about.beliefsTitle.length} / 1,000</small></span>
            <input value={draft.about.beliefsTitle} onChange={(e) => updateAbout("beliefsTitle", e.target.value)} />
          </label>
          <label>
            <span className="admin-label-row"><span>Core values</span><small>One per line (or Title: Description)</small></span>
            <textarea
              rows={5}
              value={(draft.about.coreValues ?? []).join("\n")}
              onChange={(e) => updateAbout("coreValues", e.target.value.split("\n"))}
              placeholder={"Unity: Friendship, solidarity and meaningful relationships.\nEmpowerment: Skills, confidence, knowledge and opportunity."}
            />
          </label>
          <label>
            <span className="admin-label-row"><span>Focus areas</span><small>One per line</small></span>
            <textarea
              rows={5}
              value={(draft.about.focusAreas ?? []).join("\n")}
              onChange={(e) => updateAbout("focusAreas", e.target.value.split("\n"))}
              placeholder={"Lifelong friendships & social support\nEconomic empowerment & financial literacy"}
            />
          </label>
        </div>
      </div>

      <div className="admin-settings-block">
        <div className="admin-settings-title">
          <Inbox size={18} />
          <div>
            <h3>Official contact details</h3>
            <p>Shown in the public footer and the Get Involved form.</p>
          </div>
        </div>
        <div className="admin-form-grid">
          <label>General email<input type="email" value={draft.contact.email} onChange={(e) => updateContact("email", e.target.value)} placeholder="official@organization.org" /></label>
          <label>Phone<input value={draft.contact.phone} onChange={(e) => updateContact("phone", e.target.value)} placeholder="+256 …" /></label>
          <label>WhatsApp<input value={draft.contact.whatsapp} onChange={(e) => updateContact("whatsapp", e.target.value)} placeholder="+256 …" /></label>
          <label className="field-wide">Address<input value={draft.contact.address} onChange={(e) => updateContact("address", e.target.value)} /></label>
          <label>Safeguarding email<input type="email" value={draft.contact.safeguardingEmail} onChange={(e) => updateContact("safeguardingEmail", e.target.value)} /></label>
          <label>Safeguarding phone<input value={draft.contact.safeguardingPhone} onChange={(e) => updateContact("safeguardingPhone", e.target.value)} /></label>
        </div>
      </div>

      <ProfessionalEmailsEditor emails={draft.contact.professionalEmails} onChange={updateProfessionalEmails} />

      {dirty && (
        <div className="admin-sticky-savebar">
          <span>
            {saveError
              ? "Save failed — fix the error above and try again."
              : "You have unsaved changes to site settings."}
          </span>
          <div className="admin-sticky-actions">
            <button type="button" className="text-button" onClick={() => { setDraft(data); setDirty(false); setSaveError(null); }}>
              Discard
            </button>
            <button className="button button-dark whitespace-nowrap shrink-0" type="submit" disabled={updateSettings.isPending || uploadingTeam}>
              {updateSettings.isPending ? <><Loader2 size={15} className="spin" /> Saving…</> : <><Save size={15} /> Save changes</>}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

function SubmissionsPanel() {
  const utils = trpc.useUtils();
  const [filter, setFilter] = useState<"all" | "new" | "read" | "archived">("all");
  const submissions = trpc.admin.submissions.useQuery();
  const update = trpc.admin.updateSubmissionStatus.useMutation({
    onSuccess: () => {
      toast.success("Message status updated");
      utils.admin.submissions.invalidate();
    },
    onError: (err) => toast.error("Could not update status", { description: formatApiError(err) }),
  });

  const filtered = useMemo(() => {
    const list = submissions.data ?? [];
    if (filter === "all") return list;
    return list.filter((item) => item.status === filter);
  }, [submissions.data, filter]);

  return (
    <div className="admin-submissions-panel">
      <div className="admin-panel-heading">
        <div>
          <span className="eyebrow"><i className="eyebrow-line" /> Inbox</span>
          <h2>Contact and opportunity messages.</h2>
          <p>Review inbound connections and move them through the simple workflow.</p>
        </div>
        <div className="admin-filter-pills">
          {(["all", "new", "read", "archived"] as const).map((key) => (
            <button key={key} type="button" className={filter === key ? "active" : ""} onClick={() => setFilter(key)}>
              {key === "all" ? "All" : key.charAt(0).toUpperCase() + key.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {filtered.length ? (
        <div className="admin-submissions-list">
          {filtered.map((item) => (
            <article className="admin-submission-row" key={item.id}>
              <div className="submission-meta">
                <span className={`project-status ${item.status}`}>{item.status}</span>
                <span>{item.pathway}</span>
                <time>{new Date(item.createdAt).toLocaleString()}</time>
              </div>
              <h3>{item.name} <a href={`mailto:${item.email}`}>{item.email}</a></h3>
              {item.organization && <p className="submission-org">{item.organization}{item.phone ? ` · ${item.phone}` : ""}</p>}
              <p className="submission-message">{item.message}</p>
              <select
                value={item.status}
                onChange={(e) => update.mutate({ id: item.id, status: e.target.value as "new" | "read" | "archived" })}
              >
                <option value="new">New</option>
                <option value="read">Read</option>
                <option value="archived">Archived</option>
              </select>
            </article>
          ))}
        </div>
      ) : (
        <div className="admin-empty-inbox">
          <Inbox size={24} />
          <h3>No {filter === "all" ? "submissions" : `${filter} messages`} yet.</h3>
          <p>New contact and opportunity forms will appear here.</p>
        </div>
      )}
    </div>
  );
}

function AdminStudio() {
  const status = trpc.admin.status.useQuery();
  const utils = trpc.useUtils();
  const projects = trpc.admin.projects.useQuery(undefined, { enabled: Boolean(status.data?.authenticated) });
  const settings = trpc.admin.settings.useQuery(undefined, { enabled: Boolean(status.data?.authenticated) });
  const submissions = trpc.admin.submissions.useQuery(undefined, { enabled: Boolean(status.data?.authenticated) });

  const [editing, setEditing] = useState<(ProjectDraft & { id?: number }) | null>(null);
  const [deleting, setDeleting] = useState<{ id: number; title: string } | null>(null);
  const [section, setSection] = useState<"projects" | "content" | "inbox">("projects");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "draft">("all");
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const remove = trpc.admin.deleteProject.useMutation({
    onSuccess: () => {
      toast.success("Project deleted");
      setDeleting(null);
      utils.admin.projects.invalidate();
      utils.projects.list.invalidate();
    },
    onError: (err) => {
      utils.admin.status.invalidate();
      toast.error("Could not delete project", { description: formatApiError(err) });
    },
  });

  const toggleStatus = trpc.admin.updateProject.useMutation({
    onMutate: (variables) => setTogglingId(variables.id),
    onSuccess: (updated) => {
      toast.success(updated.status === "published" ? "Project published" : "Moved to draft");
      utils.admin.projects.invalidate();
      utils.projects.list.invalidate();
      utils.projects.bySlug.invalidate({ slug: updated.slug });
    },
    onError: (err) => {
      utils.admin.status.invalidate();
      toast.error("Could not change status", { description: formatApiError(err) });
    },
    onSettled: () => setTogglingId(null),
  });

  const logout = trpc.admin.logout.useMutation({
    onSuccess: () => {
      try {
        sessionStorage.removeItem("efen_admin_token");
      } catch {
        // sessionStorage unavailable
      }
      status.refetch();
    },
  });

  const filteredProjects = useMemo(() => {
    const all = projects.data ?? [];
    const q = searchQuery.trim().toLowerCase();
    return all.filter((project) => {
      if (statusFilter !== "all" && project.status !== statusFilter) return false;
      if (!q) return true;
      return (
        project.title.toLowerCase().includes(q) ||
        project.category.toLowerCase().includes(q) ||
        project.slug.toLowerCase().includes(q) ||
        project.summary.toLowerCase().includes(q)
      );
    });
  }, [projects.data, searchQuery, statusFilter]);

  const publishedCount = (projects.data ?? []).filter((p) => p.status === "published").length;
  const newMessageCount = (submissions.data ?? []).filter((item) => item.status === "new").length;

  if (status.isLoading) {
    return (
      <div className="admin-gate">
        <div className="admin-gate-card">
          <Loader2 className="spin" size={24} />
          <h1>Opening EFEN content studio…</h1>
          <p>Checking the protected workspace session.</p>
        </div>
      </div>
    );
  }

  if (status.error) {
    return (
      <div className="admin-gate">
        <div className="admin-gate-card">
          <LockKeyhole size={24} />
          <h1>Admin workspace unavailable</h1>
          <p>The admin API could not be reached. Confirm the deployment has the API route and environment variables configured.</p>
          <button className="button button-dark" onClick={() => status.refetch()}>Try again</button>
        </div>
      </div>
    );
  }

  if (!status.data?.authenticated) return <PinGate />;

  return (
    <div className="admin-shell">
      <div className="admin-dashboard">
        <div className="admin-dashboard-top">
          <div>
            <span className="eyebrow"><i className="eyebrow-line" /> Private workspace</span>
            <h1>Content studio</h1>
            <p>Manage EFEN projects, showcase photography, FAQs, About content and incoming messages.</p>
          </div>
          <div className="admin-dashboard-actions">
            <Link className="text-button" href="/work">Our Work <ArrowUpRight size={15} /></Link>
            <Link className="text-button" href="/">Public site <ArrowUpRight size={15} /></Link>
            <button className="admin-logout" onClick={() => logout.mutate()}>
              <LogOut size={15} /> Lock workspace
            </button>
          </div>
        </div>

        {status.data?.storage?.mode === "error" && (
          <div className="admin-inline-alert error" role="alert">
            <AlertTriangle size={18} />
            <div>
              <strong>Database connection unavailable</strong>
              <p>
                {status.data.storage.error || "Could not reach the configured PostgreSQL database."}{" "}
                Saves are paused so your changes are not lost. Check that your database is active and <code>DATABASE_URL</code> uses the transaction pooler.
              </p>
            </div>
            <button type="button" className="small-admin-button" onClick={() => status.refetch()}>
              Retry connection
            </button>
          </div>
        )}

        {status.data?.storage?.mode === "memory" && (
          <div className="admin-inline-alert info" role="status">
            <Settings2 size={16} />
            <div>
              <strong>Preview storage active</strong>
              <p>No database URL is configured in this preview environment. Edits work right away but reset when the server restarts.</p>
            </div>
          </div>
        )}

        <div className="admin-stats">
          <div>
            <span>Projects in library</span>
            <strong>{projects.data?.length ?? 0}</strong>
            <small>{publishedCount} published</small>
          </div>
          <div>
            <span>New messages</span>
            <strong>{newMessageCount}</strong>
            <small>{submissions.data?.length ?? 0} total received</small>
          </div>
          <div>
            <span>Workspace protection</span>
            <strong>{status.data?.pinConfigured ? <><Check size={18} /> PIN</> : <>Open demo</>}</strong>
            <small>Authorized editors only</small>
          </div>
        </div>

        <div className="admin-section-tabs">
          <button className={section === "projects" ? "active" : ""} onClick={() => setSection("projects")}>
            <FolderPlus size={16} /> Projects
          </button>
          <button className={section === "content" ? "active" : ""} onClick={() => setSection("content")}>
            <HelpCircle size={16} /> FAQs &amp; contacts {settingsDirty && <i className="admin-unsaved-dot" title="Unsaved changes" />}
          </button>
          <button className={section === "inbox" ? "active" : ""} onClick={() => setSection("inbox")}>
            <Inbox size={16} /> Inbox {newMessageCount ? <b>{newMessageCount}</b> : null}
          </button>
        </div>

        {section === "projects" && (
          <>
            <div className="admin-project-head">
              <div>
                <span className="eyebrow"><i className="eyebrow-line" /> Projects</span>
                <h2>Project library</h2>
              </div>
              <button className="button button-dark whitespace-nowrap shrink-0" onClick={() => setEditing(blankProject)}>
                <FolderPlus size={16} /> Add project
              </button>
            </div>

            <div className="admin-project-toolbar">
              <div className="admin-search-box">
                <Search size={15} />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by title, category or slug…"
                />
              </div>
              <div className="admin-filter-pills">
                {(["all", "published", "draft"] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    className={statusFilter === key ? "active" : ""}
                    onClick={() => setStatusFilter(key)}
                  >
                    {key === "all" ? "All" : key.charAt(0).toUpperCase() + key.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {projects.isLoading && !projects.data ? (
              <div className="admin-empty-inbox">
                <Loader2 className="spin" size={24} />
                <h3>Loading projects…</h3>
              </div>
            ) : projects.isError && !projects.data ? (
              <div className="admin-empty-inbox">
                <AlertTriangle size={24} />
                <h3>Could not load projects.</h3>
                <p>{formatApiError(projects.error)}</p>
                <button type="button" className="button button-dark" onClick={() => projects.refetch()}>
                  Try again
                </button>
              </div>
            ) : filteredProjects.length ? (
              <div className="admin-project-list">
                {filteredProjects.map((project) => {
                  const cover = getProjectCover(project);
                  const photoCount = parseProjectImages(project.imageUrls).length || (project.imageUrl ? 1 : 0);
                  return (
                    <article className="admin-project-row" key={project.id}>
                      <div className="admin-project-thumb">
                        <img src={cover.url} alt={cover.alt} style={{ objectPosition: cover.focal || "center 22%" }} />
                        {photoCount > 0 && (
                          <span className="admin-thumb-count" title={`${photoCount} custom photos`}>
                            <Images size={10} /> {photoCount}
                          </span>
                        )}
                      </div>
                      <div className="admin-project-copy">
                        <div>
                          <span className={`project-status ${project.status}`}>{project.status}</span>
                          <span className="admin-project-category">{project.category}</span>
                          <span className="admin-project-slug">/{project.slug}</span>
                        </div>
                        <h3>{project.title}</h3>
                        <p>{project.summary}</p>
                      </div>
                      <div className="admin-row-actions">
                        <button
                          type="button"
                          className="admin-status-toggle"
                          disabled={togglingId === project.id}
                          onClick={() =>
                            toggleStatus.mutate({
                              id: project.id,
                              status: project.status === "published" ? "draft" : "published",
                            })
                          }
                          title={project.status === "published" ? "Move to draft" : "Publish project"}
                        >
                          {togglingId === project.id ? (
                            <><Loader2 size={13} className="spin" /> Updating…</>
                          ) : project.status === "published" ? (
                            "Unpublish"
                          ) : (
                            "Publish"
                          )}
                        </button>
                        {project.status === "published" && (
                          <Link href={`/work/${project.slug}`} className="admin-icon-link" title="View on Our Work" aria-label={`View ${project.title}`}>
                            <ExternalLink size={15} />
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setEditing({
                              id: project.id,
                              slug: project.slug,
                              title: project.title,
                              summary: project.summary,
                              detail: project.detail,
                              category: project.category,
                              status: project.status,
                              imageUrl: project.imageUrl ?? "",
                              imageUrls: parseProjectImages(project.imageUrls),
                              imageMeta: parseProjectImageMeta(project.imageMeta),
                            })
                          }
                          aria-label={`Edit ${project.title}`}
                        >
                          <Edit3 size={15} /><span>Edit</span>
                        </button>
                        <button
                          type="button"
                          className="danger"
                          onClick={() => setDeleting({ id: project.id, title: project.title })}
                          aria-label={`Delete ${project.title}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="admin-empty-inbox">
                <FolderPlus size={24} />
                <h3>No matching projects found.</h3>
                <p>Try clearing your filters or add a new project to showcase on Our Work.</p>
              </div>
            )}
          </>
        )}

        {/* Keep SettingsEditor mounted once loaded so switching tabs never discards unsaved edits. */}
        <div hidden={section !== "content"}>
          {settings.isLoading && !settings.data && (
            <div className="admin-empty-inbox">
              <Loader2 className="spin" size={24} />
              <h3>Loading site settings…</h3>
            </div>
          )}
          {settings.isError && !settings.data && (
            <div className="admin-empty-inbox">
              <AlertTriangle size={24} />
              <h3>Could not load site settings.</h3>
              <p>{formatApiError(settings.error)}</p>
              <button type="button" className="button button-dark" onClick={() => settings.refetch()}>
                Try again
              </button>
            </div>
          )}
          {settings.data && (
            <SettingsEditor data={settings.data} onDirtyChange={setSettingsDirty} />
          )}
        </div>

        {section === "inbox" && <SubmissionsPanel />}

        {editing && (
          <ProjectEditor
            project={editing}
            onClose={() => setEditing(null)}
            onSaved={(savedSlug) => {
              utils.admin.projects.invalidate();
              utils.projects.list.invalidate();
              if (editing.slug) utils.projects.bySlug.invalidate({ slug: editing.slug });
              if (savedSlug && savedSlug !== editing.slug) utils.projects.bySlug.invalidate({ slug: savedSlug });
            }}
          />
        )}

        {deleting && (
          <DeleteConfirmModal
            title={deleting.title}
            pending={remove.isPending}
            onCancel={() => setDeleting(null)}
            onConfirm={() => remove.mutate({ id: deleting.id })}
          />
        )}
      </div>
    </div>
  );
}

export default function Admin() {
  return <AdminStudio />;
}
