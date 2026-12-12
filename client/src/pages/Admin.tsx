import { useEffect, useState, type FormEvent } from "react";
import { ArrowUpRight, Check, Edit3, Eye, FolderPlus, HelpCircle, Inbox, Loader2, LockKeyhole, LogOut, Mail, Save, Settings2, Trash2, Upload, UsersRound, X } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import { professionalRoleLabels, type AboutContent, type ContactRole, type ContactSettings, type FaqItem, type ProfessionalEmail, type SocialLink } from "../../../shared/siteContent";

type ProjectImage = { url: string; caption: string; alt: string };
type ProjectDraft = { slug: string; title: string; summary: string; detail: string; category: string; status: "draft" | "published"; imageUrl: string; imageUrls: string[]; imageMeta: ProjectImage[] };
type SettingsDraft = { faqs: FaqItem[]; socialLinks: SocialLink[]; contact: ContactSettings; about: AboutContent };
const blank: ProjectDraft = { slug: "", title: "", summary: "", detail: "", category: "Youth empowerment", status: "published", imageUrl: "", imageUrls: [], imageMeta: [] };
const parseImages = (value: string | null | undefined) => { try { const parsed = value ? JSON.parse(value) : []; return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string").slice(0, 5) : []; } catch { return []; } };
const parseImageMeta = (value: string | null | undefined) => { try { const parsed = value ? JSON.parse(value) : []; return Array.isArray(parsed) ? parsed.filter((item): item is ProjectImage => item && typeof item.url === "string").slice(0, 5) : []; } catch { return []; } };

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
  const maxDimension = 1600;
  const scale = Math.min(1, maxDimension / Math.max(source.naturalWidth, source.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
  canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Could not compress image")), "image/webp", 0.82));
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
        // Invalidate and immediately refetch the status query so AdminStudio re-renders
        await utils.admin.status.invalidate();
        await utils.admin.status.refetch();
      }
    },
  });
  return <div className="admin-gate"><div className="admin-gate-pattern" /><div className="admin-gate-card"><div className="admin-lock"><LockKeyhole size={22} /></div><span className="eyebrow"><i className="eyebrow-line" /> Private workspace</span><h1>EFEN content studio</h1><p>This area is for authorized EFEN administration and requires the secure master password.</p><form onSubmit={(event) => { event.preventDefault(); login.mutate({ pin }); }}><label htmlFor="admin-pin">Admin Password</label><input id="admin-pin" type="password" autoComplete="current-password" value={pin} onChange={(event) => setPin(event.target.value)} placeholder="Enter password" /><button className="button button-dark" type="submit" disabled={login.isPending}>{login.isPending ? "Verifying…" : "Unlock workspace"} <ArrowUpRight size={16} /></button>{login.data && !login.data.success && <span className="admin-error">{login.data.message || "Incorrect password or access locked."}</span>}</form>{status.data?.previewMode && <p className="admin-preview-hint">Preview demo PIN: <strong>2468</strong>. Set <code>EFEN_ADMIN_PIN</code> in Vercel before production use.</p>}{status.data && !status.data.pinConfigured && !status.data.previewMode && <p className="admin-error">Admin access is not configured. Add <code>EFEN_ADMIN_PIN</code> to the deployment environment.</p>}</div></div>;
}


function ProjectEditor({ project, onClose, onSaved }: { project: ProjectDraft & { id?: number }; onClose: () => void; onSaved: () => void }) {
  const [draft, setDraft] = useState<ProjectDraft>(() => ({ ...project, imageMeta: project.imageUrls.map((url, index) => project.imageMeta[index] ?? { url, caption: "", alt: "" }) }));
  const [previewOpen, setPreviewOpen] = useState(false);
  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);
  const create = trpc.admin.createProject.useMutation({
    onSuccess: () => { toast.success("Project published"); onSaved(); onClose(); },
    onError: (err) => toast.error("Could not create project", { description: err.message }),
  });
  const update = trpc.admin.updateProject.useMutation({
    onSuccess: () => { toast.success("Project updated"); onSaved(); onClose(); },
    onError: (err) => toast.error("Could not update project", { description: err.message }),
  });
  const upload = trpc.admin.uploadProjectImage.useMutation();
  const isEdit = Boolean(project.id);
  const set = (key: keyof ProjectDraft, value: string) => setDraft((current) => ({ ...current, [key]: value }));
  const setImage = (index: number, value: string) => setDraft((current) => ({ ...current, imageUrls: current.imageUrls.map((image, imageIndex) => imageIndex === index ? value : image) }));
  const setImageMeta = (index: number, key: "caption" | "alt", value: string) => setDraft((current) => ({ ...current, imageMeta: current.imageMeta.map((meta, metaIndex) => metaIndex === index ? { ...meta, [key]: value } : meta) }));
  const addImage = () => setDraft((current) => current.imageUrls.length < 5 ? ({ ...current, imageUrls: [...current.imageUrls, ""], imageMeta: [...current.imageMeta, { url: "", caption: "", alt: "" }] }) : current);
  const removeImage = (index: number) => setDraft((current) => ({ ...current, imageUrls: current.imageUrls.filter((_, imageIndex) => imageIndex !== index), imageMeta: current.imageMeta.filter((_, imageIndex) => imageIndex !== index) }));
  const handleUpload = async (index: number, file: File) => {
    if (!file.type.startsWith("image/")) { toast.error("Choose an image file", { description: "Use JPG, PNG, WebP or GIF." }); return; }
    if (file.size > 8 * 1024 * 1024) { toast.error("Image is too large", { description: "Choose an image smaller than 8 MB." }); return; }
    setUploadingIndex(index);
    try {
      const prepared = await prepareImageUpload(file);
      upload.mutate(prepared, {
        onSuccess: (result) => {
          setDraft((current) => ({ ...current, imageUrls: current.imageUrls.map((image, imageIndex) => imageIndex === index ? result.url : image), imageMeta: current.imageMeta.map((meta, metaIndex) => metaIndex === index ? { ...meta, url: result.url, alt: meta.alt || current.title } : meta) }));
          setUploadingIndex(null);
          toast.success("Image uploaded", { description: "Optimized for faster project loading." });
        },
        onError: () => { setUploadingIndex(null); toast.error("Upload failed", { description: "Check the image and try again." }); },
      });
    } catch {
      setUploadingIndex(null);
      toast.error("Image preparation failed", { description: "Try another JPG, PNG or WebP image." });
    }
  };
  const save = (event: FormEvent) => { event.preventDefault(); const cleaned = { ...draft, imageUrls: draft.imageUrls.filter(Boolean), imageMeta: draft.imageMeta.filter((meta) => meta.url) }; if (isEdit) update.mutate({ id: project.id as number, ...cleaned }); else create.mutate(cleaned); };
  const firstImage = draft.imageUrls.find(Boolean);
  return <div className="admin-editor-overlay"><form className="admin-editor" onSubmit={save}><div className="admin-editor-head"><div><span className="eyebrow"><i className="eyebrow-line" /> {isEdit ? "Edit project" : "New project"}</span><h2>{isEdit ? "Shape the project story." : "Add a project to the library."}</h2></div><button type="button" className="icon-button" onClick={onClose} aria-label="Close editor"><X size={18} /></button></div><div className="admin-form-grid"><label>Title<input value={draft.title} onChange={(e) => set("title", e.target.value)} required /></label><label>Slug<input value={draft.slug} onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/\s+/g, "-"))} required /></label><label>Category<input value={draft.category} onChange={(e) => set("category", e.target.value)} required /></label><label>Status<select value={draft.status} onChange={(e) => set("status", e.target.value as ProjectDraft["status"])}><option value="published">Published</option><option value="draft">Draft</option></select></label><label className="field-wide">Summary<textarea value={draft.summary} onChange={(e) => set("summary", e.target.value)} rows={3} required /></label><label className="field-wide">Detail<textarea value={draft.detail} onChange={(e) => set("detail", e.target.value)} rows={6} required /></label><div className="field-wide admin-image-editor"><div className="admin-image-editor-head"><div><strong>Project images <span>(optional, up to 5)</span></strong><small>Images are resized to 1600px and compressed to WebP for faster loading. Up to 8 MB before optimization.</small></div>{draft.imageUrls.length < 5 && <button type="button" className="small-admin-button" onClick={addImage}><Upload size={14} /> Add image slot</button>}</div>{draft.imageUrls.map((image, index) => <div className="admin-image-row" key={`${index}-${image}`}><span>0{index + 1}</span><div className="admin-image-fields"><div className="admin-upload-controls"><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => { const file = e.target.files?.[0]; if (file) handleUpload(index, file); e.currentTarget.value = ""; }} /><span>{uploadingIndex === index ? <><Loader2 size={14} className="spin" /> Uploading…</> : "Choose file"}</span></div><input type="url" value={image} onChange={(e) => { setImage(index, e.target.value); setDraft((current) => ({ ...current, imageMeta: current.imageMeta.map((meta, metaIndex) => metaIndex === index ? { ...meta, url: e.target.value } : meta) })); }} placeholder="Or paste an image URL" /><input value={draft.imageMeta[index]?.caption ?? ""} onChange={(e) => setImageMeta(index, "caption", e.target.value)} placeholder="Descriptive caption (optional)" /><input value={draft.imageMeta[index]?.alt ?? ""} onChange={(e) => setImageMeta(index, "alt", e.target.value)} placeholder="Accessible alt text (recommended)" /></div><button type="button" className="remove-setting" onClick={() => removeImage(index)} aria-label={`Remove image ${index + 1}`}><Trash2 size={15} /></button></div>)}{upload.error && <p className="admin-error">Upload failed. Check the file type and size, then try again.</p>}{draft.imageUrls.length === 0 && <p className="admin-image-empty">No images added. The project will use the visual fallback.</p>}</div></div><div className="admin-editor-actions"><button type="button" className="text-button" onClick={onClose}>Cancel</button><button type="button" className="button button-light" onClick={() => setPreviewOpen(true)}><Eye size={16} /> Preview project</button><button className="button button-dark" type="submit" disabled={create.isPending || update.isPending || uploadingIndex !== null}><Save size={16} /> {isEdit ? "Save changes" : "Publish project"}</button></div></form>{previewOpen && <div className="admin-project-preview" role="dialog" aria-modal="true" aria-label="Project preview"><div className="admin-project-preview-card"><button type="button" className="icon-button admin-preview-close" onClick={() => setPreviewOpen(false)} aria-label="Close preview"><X size={18} /></button><div className="admin-preview-image">{firstImage ? <img src={firstImage} alt={draft.imageMeta.find((meta) => meta.url === firstImage)?.alt || draft.title || "Project preview"} /> : <FolderPlus size={34} />}</div><span className="project-status">{draft.status}</span><h2>{draft.title || "Untitled project"}</h2><p className="admin-preview-category">{draft.category || "Project category"}</p><p className="lead-copy">{draft.summary || "Your project summary will appear here."}</p><p>{draft.detail || "Your project detail will appear here."}</p><button type="button" className="button button-dark" onClick={() => setPreviewOpen(false)}>Back to editor</button></div></div>}</div>;
}
function ProfessionalEmailsEditor({ emails, onChange }: { emails: ProfessionalEmail[]; onChange: (emails: ProfessionalEmail[]) => void }) {
  return <div className="admin-settings-block"><div className="admin-settings-title"><Mail size={18} /><div><h3>Professional email routing</h3><p>Add up to five official addresses. Each pathway uses its dedicated address when available, then falls back to the general email.</p></div></div><div className="admin-form-grid">{emails.map((item) => <label key={item.role}>{professionalRoleLabels[item.role]}<input type="email" value={item.email} onChange={(event) => onChange(emails.map((entry) => entry.role === item.role ? { ...entry, email: event.target.value } : entry))} placeholder={`${item.role}@efen.org`} /></label>)}</div></div>;
}

function SettingsEditor({ data, onSaved }: { data: SettingsDraft; onSaved: () => void }) {
  const [draft, setDraft] = useState<SettingsDraft>(data);
  const updateSettings = trpc.admin.updateSettings.useMutation({
    onSuccess: () => {
      toast.success("Site settings saved", { description: "Professional email routing is now updated." });
      onSaved();
    },
    onError: (err) => toast.error("Settings could not be saved", { description: err.message || "Check the fields and try again." }),
  });
  useEffect(() => setDraft(data), [data]);
  const updateFaq = (index: number, key: keyof FaqItem, value: string) => setDraft((current) => ({ ...current, faqs: current.faqs.map((faq, itemIndex) => itemIndex === index ? { ...faq, [key]: value } : faq) }));
  const updateSocial = (index: number, key: keyof SocialLink, value: string) => setDraft((current) => ({ ...current, socialLinks: current.socialLinks.map((link, itemIndex) => itemIndex === index ? { ...link, [key]: value } : link) }));
  const updateContact = (key: keyof ContactSettings, value: string) => setDraft((current) => ({ ...current, contact: { ...current.contact, [key]: value } }));
  const updateProfessionalEmails = (professionalEmails: ProfessionalEmail[]) => setDraft((current) => ({ ...current, contact: { ...current.contact, professionalEmails } }));
  const save = (event: FormEvent) => { event.preventDefault(); updateSettings.mutate({ ...draft, about: { ...draft.about, teamIntroImageUrl: draft.about.teamIntroImageUrl ?? "", teamIntroTitle: draft.about.teamIntroTitle ?? "A network in motion", teamIntroCaption: draft.about.teamIntroCaption ?? "Connect. Empower. Transform.", coreValues: draft.about.coreValues ?? [], focusAreas: draft.about.focusAreas ?? [] } }); };
  return <form className="admin-settings-panel" onSubmit={save}><div className="admin-panel-heading"><div><span className="eyebrow"><i className="eyebrow-line" /> Site content</span><h2>Keep the public information current.</h2><p>These settings update the FAQs page, footer social links, homepage team intro, and official contact details.</p></div><button className="button button-dark" type="submit" disabled={updateSettings.isPending}><Save size={16} /> {updateSettings.isPending ? "Saving…" : "Save site settings"}</button></div><div className="admin-settings-block"><div className="admin-settings-title"><UsersRound size={18} /><div><h3>Homepage Team Intro</h3><p>Configure the team photo or community image displayed on the homepage hero.</p></div></div><div className="admin-form-grid"><label className="field-wide">Team Intro Image URL<input type="url" placeholder="https://… (direct link to image)" value={draft.about.teamIntroImageUrl ?? ""} onChange={(e) => setDraft((current) => ({ ...current, about: { ...current.about, teamIntroImageUrl: e.target.value } }))} /></label><label>Header Label<input placeholder="A network in motion" value={draft.about.teamIntroTitle ?? ""} onChange={(e) => setDraft((current) => ({ ...current, about: { ...current.about, teamIntroTitle: e.target.value } }))} /></label><label>Badge Caption<input placeholder="Connect. Empower. Transform." value={draft.about.teamIntroCaption ?? ""} onChange={(e) => setDraft((current) => ({ ...current, about: { ...current.about, teamIntroCaption: e.target.value } }))} /></label></div></div><div className="admin-settings-block"><div className="admin-settings-title"><HelpCircle size={18} /><div><h3>FAQs</h3><p>Questions and answers shown on the public FAQ page.</p></div><button type="button" className="small-admin-button" onClick={() => setDraft((current) => ({ ...current, faqs: [...current.faqs, { question: "", answer: "" }] }))}>Add FAQ</button></div><div className="admin-settings-list">{draft.faqs.map((faq, index) => <div className="admin-faq-row" key={index}><span>0{index + 1}</span><div><input placeholder="Question" value={faq.question} onChange={(e) => updateFaq(index, "question", e.target.value)} /><textarea placeholder="Answer" rows={2} value={faq.answer} onChange={(e) => updateFaq(index, "answer", e.target.value)} /></div><button type="button" className="remove-setting" onClick={() => setDraft((current) => ({ ...current, faqs: current.faqs.filter((_, itemIndex) => itemIndex !== index) }))} aria-label="Remove FAQ"><Trash2 size={15} /></button></div>)}</div></div><div className="admin-settings-block"><div className="admin-settings-title"><Settings2 size={18} /><div><h3>Social media links</h3><p>Empty URLs remain visible as intentional placeholders on the footer.</p></div><button type="button" className="small-admin-button" onClick={() => setDraft((current) => ({ ...current, socialLinks: [...current.socialLinks, { platform: "", url: "" }] }))}>Add link</button></div><div className="admin-social-editor">{draft.socialLinks.map((link, index) => <div className="admin-social-row" key={index}><input placeholder="Platform" value={link.platform} onChange={(e) => updateSocial(index, "platform", e.target.value)} /><input placeholder="https://…" value={link.url} onChange={(e) => updateSocial(index, "url", e.target.value)} /><button type="button" className="remove-setting" onClick={() => setDraft((current) => ({ ...current, socialLinks: current.socialLinks.filter((_, itemIndex) => itemIndex !== index) }))} aria-label="Remove social link"><Trash2 size={15} /></button></div>)}</div></div><div className="admin-settings-block"><div className="admin-settings-title"><HelpCircle size={18} /><div><h3>About EFEN</h3><p>Edit the public About page introduction, purpose, mission, vision and belief heading.</p></div></div><div className="admin-form-grid"><label className="field-wide">Introduction<textarea rows={3} value={draft.about.intro} onChange={(e) => setDraft((current) => ({ ...current, about: { ...current.about, intro: e.target.value } }))} /></label><label>Purpose title<input value={draft.about.purposeTitle} onChange={(e) => setDraft((current) => ({ ...current, about: { ...current.about, purposeTitle: e.target.value } }))} /></label><label>Values title<input value={draft.about.valuesTitle} onChange={(e) => setDraft((current) => ({ ...current, about: { ...current.about, valuesTitle: e.target.value } }))} /></label><label className="field-wide">Purpose lead<textarea rows={3} value={draft.about.purposeLead} onChange={(e) => setDraft((current) => ({ ...current, about: { ...current.about, purposeLead: e.target.value } }))} /></label><label className="field-wide">Purpose detail<textarea rows={4} value={draft.about.purposeBody} onChange={(e) => setDraft((current) => ({ ...current, about: { ...current.about, purposeBody: e.target.value } }))} /></label><label className="field-wide">Vision<textarea rows={3} value={draft.about.vision} onChange={(e) => setDraft((current) => ({ ...current, about: { ...current.about, vision: e.target.value } }))} /></label><label className="field-wide">Mission<textarea rows={4} value={draft.about.mission} onChange={(e) => setDraft((current) => ({ ...current, about: { ...current.about, mission: e.target.value } }))} /></label><label className="field-wide">Beliefs title<input value={draft.about.beliefsTitle} onChange={(e) => setDraft((current) => ({ ...current, about: { ...current.about, beliefsTitle: e.target.value } }))} /></label></div></div><div className="admin-settings-block"><div className="admin-settings-title"><Inbox size={18} /><div><h3>Official contact details</h3><p>Shown in the public footer and the Get Involved form.</p></div></div><div className="admin-form-grid"><label>General email<input type="email" value={draft.contact.email} onChange={(e) => updateContact("email", e.target.value)} placeholder="official@organization.org" /></label><label>Phone<input value={draft.contact.phone} onChange={(e) => updateContact("phone", e.target.value)} placeholder="+256 …" /></label><label>WhatsApp<input value={draft.contact.whatsapp} onChange={(e) => updateContact("whatsapp", e.target.value)} placeholder="+256 …" /></label><label className="field-wide">Address<input value={draft.contact.address} onChange={(e) => updateContact("address", e.target.value)} /></label><label>Safeguarding email<input type="email" value={draft.contact.safeguardingEmail} onChange={(e) => updateContact("safeguardingEmail", e.target.value)} /></label><label>Safeguarding phone<input value={draft.contact.safeguardingPhone} onChange={(e) => updateContact("safeguardingPhone", e.target.value)} /></label></div><ProfessionalEmailsEditor emails={draft.contact.professionalEmails} onChange={updateProfessionalEmails} /></div></form>;
}

function SubmissionsPanel() {
  const utils = trpc.useUtils();
  const submissions = trpc.admin.submissions.useQuery();
  const update = trpc.admin.updateSubmissionStatus.useMutation({ onSuccess: () => utils.admin.submissions.invalidate() });
  return <div className="admin-submissions-panel"><div className="admin-panel-heading"><div><span className="eyebrow"><i className="eyebrow-line" /> Inbox</span><h2>Contact and opportunity messages.</h2><p>Review inbound connections and move them through the simple workflow.</p></div></div>{submissions.data?.length ? <div className="admin-submissions-list">{submissions.data.map((item) => <article className="admin-submission-row" key={item.id}><div className="submission-meta"><span className={`project-status ${item.status}`}>{item.status}</span><span>{item.pathway}</span><time>{new Date(item.createdAt).toLocaleString()}</time></div><h3>{item.name} <a href={`mailto:${item.email}`}>{item.email}</a></h3>{item.organization && <p className="submission-org">{item.organization}{item.phone ? ` · ${item.phone}` : ""}</p>}<p className="submission-message">{item.message}</p><select value={item.status} onChange={(e) => update.mutate({ id: item.id, status: e.target.value as "new" | "read" | "archived" })}><option value="new">New</option><option value="read">Read</option><option value="archived">Archived</option></select></article>)}</div> : <div className="admin-empty-inbox"><Inbox size={24} /><h3>No submissions yet.</h3><p>New contact and opportunity forms will appear here.</p></div>}</div>;
}

function AdminStudio() {
  const status = trpc.admin.status.useQuery();
  const utils = trpc.useUtils();
  const projects = trpc.admin.projects.useQuery(undefined, { enabled: Boolean(status.data?.authenticated) });
  const settings = trpc.admin.settings.useQuery(undefined, { enabled: Boolean(status.data?.authenticated) });
  const submissions = trpc.admin.submissions.useQuery(undefined, { enabled: Boolean(status.data?.authenticated) });
  const remove = trpc.admin.deleteProject.useMutation({
    onSuccess: () => { toast.success("Project deleted"); utils.admin.projects.invalidate(); },
    onError: (err) => toast.error("Could not delete project", { description: err.message }),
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
  const [editing, setEditing] = useState<(ProjectDraft & { id?: number }) | null>(null);
  const [section, setSection] = useState<"projects" | "content" | "inbox">("projects");
  if (status.isLoading) return <div className="admin-gate"><div className="admin-gate-card"><Loader2 className="spin" size={24} /><h1>Opening EFEN content studio…</h1><p>Checking the protected workspace session.</p></div></div>;
  if (status.error) return <div className="admin-gate"><div className="admin-gate-card"><LockKeyhole size={24} /><h1>Admin workspace unavailable</h1><p>The admin API could not be reached. Confirm the Vercel deployment has the API route and database environment variables configured.</p><button className="button button-dark" onClick={() => status.refetch()}>Try again</button></div></div>;
  if (!status.data?.authenticated) return <PinGate />;
  return <DashboardLayout requireUser={false}><div className="admin-dashboard"><div className="admin-dashboard-top"><div><span className="eyebrow"><i className="eyebrow-line" /> Private workspace</span><h1>Content studio</h1><p>Manage what EFEN shares, receives and keeps current.</p></div><div className="admin-dashboard-actions"><Link className="text-button" href="/">View public site <ArrowUpRight size={16} /></Link><button className="admin-logout" onClick={() => logout.mutate()}><LogOut size={15} /> Lock workspace</button></div></div><div className="admin-stats"><div><span>Projects in library</span><strong>{projects.data?.length ?? 0}</strong></div><div><span>New messages</span><strong>{submissions.data?.filter((item) => item.status === "new").length ?? 0}</strong></div><div><span>Workspace protection</span><strong>{status.data?.pinConfigured ? <><Check size={18} /> PIN</> : <>Open demo</>}</strong></div></div><div className="admin-section-tabs"><button className={section === "projects" ? "active" : ""} onClick={() => setSection("projects")}><FolderPlus size={16} /> Projects</button><button className={section === "content" ? "active" : ""} onClick={() => setSection("content")}><HelpCircle size={16} /> FAQs &amp; contacts</button><button className={section === "inbox" ? "active" : ""} onClick={() => setSection("inbox")}><Inbox size={16} /> Inbox {submissions.data?.filter((item) => item.status === "new").length ? <b>{submissions.data.filter((item) => item.status === "new").length}</b> : null}</button></div>{section === "projects" && <><div className="admin-project-head"><div><span className="eyebrow"><i className="eyebrow-line" /> Projects</span><h2>Project library</h2></div><button className="button button-dark" onClick={() => setEditing(blank)}><FolderPlus size={16} /> Add project</button></div><div className="admin-project-list">{projects.data?.map((project) => <article className="admin-project-row" key={project.id}><div className="admin-project-index">{String(project.id).padStart(2, "0")}</div><div className="admin-project-copy"><div><span className={`project-status ${project.status}`}>{project.status}</span><span className="admin-project-category">{project.category}</span></div><h3>{project.title}</h3><p>{project.summary}</p></div><div className="admin-row-actions"><button onClick={() => setEditing({ id: project.id, slug: project.slug, title: project.title, summary: project.summary, detail: project.detail, category: project.category, status: project.status, imageUrl: project.imageUrl ?? "", imageUrls: parseImages(project.imageUrls), imageMeta: parseImageMeta(project.imageMeta) })} aria-label={`Edit ${project.title}`}><Edit3 size={16} /><span>Edit project</span></button><button onClick={() => window.confirm(`Delete ${project.title}?`) && remove.mutate({ id: project.id })} aria-label={`Delete ${project.title}`}><Trash2 size={16} /></button></div></article>)}</div></>}{section === "content" && settings.data && <SettingsEditor data={settings.data} onSaved={() => utils.admin.settings.invalidate()} />}{section === "inbox" && <SubmissionsPanel />}{editing && <ProjectEditor project={editing} onClose={() => setEditing(null)} onSaved={() => utils.admin.projects.invalidate()} />}</div></DashboardLayout>;
}

export default function Admin() { return <AdminStudio />; }
