"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { Copy, ExternalLink, Globe, Pencil, Plus, Search, Star, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { db, type LinkItem } from "@/lib/db";
import { confirmDialog, nav, toast } from "@/lib/nav";
import { Empty, Field, IconBtn, ScreenHeader, Segmented, Sheet } from "./ui";

export function normalizeUrl(u: string) {
  u = u.trim();
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(u) ? u : "https://" + u;
}

export async function openUrl(url: string) {
  const u = normalizeUrl(url);
  if (Capacitor.isNativePlatform()) {
    const { Browser } = await import("@capacitor/browser");
    await Browser.open({ url: u });
  } else window.open(u, "_blank", "noopener");
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const t = document.createElement("textarea");
    t.value = text;
    document.body.appendChild(t);
    t.select();
    document.execCommand("copy");
    t.remove();
  }
  toast("کپی شد");
}

const host = (u: string) => {
  try {
    return new URL(normalizeUrl(u)).host.replace(/^www\./, "");
  } catch {
    return u;
  }
};

export function LinkRow({ l, query, onEdit }: { l: LinkItem; query?: string; onEdit?: (l: LinkItem) => void }) {
  const [edit, setEdit] = useState(false);
  const hasQ = l.url.includes("{q}");
  const target = () => (query && hasQ ? l.url.replace("{q}", encodeURIComponent(query)) : l.url.replace("{q}", ""));
  return (
    <div className="card anim-up cv p-3.5">
      <div className="flex items-start gap-3">
        <div className="grad grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white">
          <Globe size={19} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h4 className="truncate text-[15px] font-bold">{l.name}</h4>
            {l.favorite && <Star size={13} fill="#f59e0b" color="#f59e0b" />}
          </div>
          <p dir="ltr" className="truncate text-start text-xs text-muted">{host(l.url)}</p>
          {l.note && <p className="mt-1 text-xs leading-5 text-muted">{l.note}</p>}
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button className="btn btn-primary flex-1 !py-2 text-[13px]" onClick={() => openUrl(target())}>
          {query && hasQ ? <><Search size={15} /> جستجوی «{query}»</> : <><ExternalLink size={15} /> باز کردن</>}
        </button>
        <IconBtn className="!bg-surface2" onClick={() => copy(target())} label="کپی"><Copy size={16} /></IconBtn>
        <IconBtn className="!bg-surface2" onClick={() => (onEdit ? onEdit(l) : setEdit(true))} label="ویرایش"><Pencil size={16} /></IconBtn>
        <IconBtn
          className="!bg-surface2 !text-red-400"
          onClick={async () => {
            if (await confirmDialog({ title: "حذف لینک؟", body: l.name, ok: "حذف", danger: true })) db.links.delete(l.id!);
          }}
          label="حذف"
        >
          <Trash2 size={16} />
        </IconBtn>
      </div>
      {!onEdit && <AddLinkSheet open={edit} onClose={() => setEdit(false)} titleId={l.titleId ?? null} edit={l} />}
    </div>
  );
}

export function AddLinkSheet({ open, onClose, titleId, edit }: { open: boolean; onClose: () => void; titleId: number | null; edit?: LinkItem }) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [fav, setFav] = useState(false);
  useEffect(() => {
    if (open) {
      setName(edit?.name ?? "");
      setUrl(edit?.url ?? "");
      setNote(edit?.note ?? "");
      setFav(edit?.favorite ?? false);
    }
  }, [open, edit]);
  const save = async () => {
    if (!url.trim()) return toast("آدرس را وارد کنید");
    const row: LinkItem = { ...(edit ?? { createdAt: Date.now() }), titleId, name: name.trim() || host(url), url: url.trim(), note: note.trim() || undefined, favorite: fav };
    if (edit?.id) await db.links.put(row);
    else await db.links.add(row);
    onClose();
    toast("ذخیره شد");
  };
  return (
    <Sheet open={open} onClose={onClose} title={edit ? "ویرایش لینک" : "لینک جدید"}>
      <Field label="نام سایت / لینک">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً سایت X" />
      </Field>
      <Field label="آدرس" hint={titleId === null ? "برای جستجوی خودکار نام فیلم، {q} را در آدرس بگذارید. مثال: site.com/?s={q}" : undefined}>
        <input className="input" dir="ltr" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
      </Field>
      <Field label="توضیح">
        <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <button className={"press mb-4 flex items-center gap-2 text-sm font-semibold " + (fav ? "text-amber-400" : "text-muted")} onClick={() => setFav(!fav)}>
        <Star size={17} fill={fav ? "#f59e0b" : "none"} /> نشان‌دار
      </button>
      <button className="btn btn-primary w-full" onClick={save}>ذخیره</button>
    </Sheet>
  );
}

export default function Downloads({ titleId }: { titleId?: number }) {
  const links = useLiveQuery(() => db.links.toArray(), []);
  const titles = useLiveQuery(() => db.titles.toArray(), []);
  const title = titles?.find((t) => t.id === titleId);
  const [tab, setTab] = useState<"lib" | "titles">(titleId ? "titles" : "lib");
  const [q, setQ] = useState("");
  const [sheet, setSheet] = useState(false);

  const lib = useMemo(() => (links ?? []).filter((l) => !l.titleId).filter((l) => !q || (l.name + l.url).toLowerCase().includes(q.toLowerCase())).sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || b.createdAt - a.createdAt), [links, q]);
  const mine = useMemo(() => (links ?? []).filter((l) => l.titleId === titleId), [links, titleId]);
  const grouped = useMemo(() => {
    const m = new Map<number, LinkItem[]>();
    for (const l of links ?? []) if (l.titleId) m.set(l.titleId, [...(m.get(l.titleId) ?? []), l]);
    return [...m.entries()];
  }, [links]);

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader
        title={title ? `دانلود: ${title.name}` : "دانلود و مرجع‌ها"}
        onBack={() => nav.pop()}
        right={<IconBtn active onClick={() => setSheet(true)} label="افزودن"><Plus size={21} /></IconBtn>}
      />
      <div className="scroll min-h-0 flex-1 space-y-3 px-4 pb-10">
        {!titleId && (
          <>
            <Segmented value={tab} onChange={setTab} options={[{ id: "lib", label: "کتابخانه سایت‌ها" }, { id: "titles", label: "لینک هر عنوان" }]} />
            {tab === "lib" && <input className="input" placeholder="جستجو…" value={q} onChange={(e) => setQ(e.target.value)} />}
          </>
        )}

        {titleId ? (
          <>
            <h3 className="px-1 pt-1 text-sm font-extrabold">لینک‌های این عنوان</h3>
            {mine.length === 0 && <p className="px-1 text-sm text-muted">هنوز لینکی ثبت نشده.</p>}
            {mine.map((l) => <LinkRow key={l.id} l={l} />)}
            <h3 className="px-1 pt-4 text-sm font-extrabold">کتابخانه سایت‌ها</h3>
            {lib.length === 0 && <p className="px-1 text-sm text-muted">سایتی در کتابخانه نیست. از صفحه دانلود، سایت‌های پرکاربرد را اضافه کنید.</p>}
            {lib.map((l) => <LinkRow key={l.id} l={l} query={title?.originalName || title?.name} />)}
          </>
        ) : tab === "lib" ? (
          lib.length ? lib.map((l) => <LinkRow key={l.id} l={l} />) : <Empty icon={<Globe size={32} />} title="کتابخانه خالی است" desc="سایت‌هایی که از آن‌ها دانلود می‌کنید را اینجا ذخیره کنید تا همیشه دم دست باشند." action={<button className="btn btn-primary" onClick={() => setSheet(true)}>افزودن سایت</button>} />
        ) : grouped.length ? (
          grouped.map(([tid, ls]) => (
            <div key={tid}>
              <button className="press mb-2 mt-2 px-1 text-sm font-extrabold text-accent" onClick={() => nav.push({ name: "title", id: tid })}>
                {titles?.find((t) => t.id === tid)?.name ?? "؟"}
              </button>
              <div className="space-y-2.5">{ls.map((l) => <LinkRow key={l.id} l={l} />)}</div>
            </div>
          ))
        ) : (
          <Empty icon={<Globe size={32} />} title="لینکی برای عنوان‌ها ثبت نشده" desc="از صفحه هر فیلم یا سریال، لینک اختصاصی آن را اضافه کنید." />
        )}
      </div>
      <AddLinkSheet open={sheet} onClose={() => setSheet(false)} titleId={titleId ?? null} />
    </div>
  );
}
