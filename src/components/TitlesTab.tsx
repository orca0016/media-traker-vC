"use client";
import { LayoutGrid, List, Plus, Radio, Search, Star, Heart, Clapperboard } from "lucide-react";
import { useMemo, useState } from "react";
import { STATUS_LABEL, TYPE_LABEL, type Status, type Title, type TitleType } from "@/lib/db";
import { nav } from "@/lib/nav";
import { useProgress, useTitles, type Prog } from "@/lib/hooks";
import { cn, fa } from "@/lib/utils";
import { Chip, Cover, Empty, IconBtn, Progress, RatingBadge, ScreenHeader } from "./ui";

export const STATUS_COLOR: Record<Status, string> = {
  planned: "#8b8ba3",
  watching: "#38bdf8",
  completed: "#22c55e",
  paused: "#f59e0b",
  dropped: "#ef4444",
};

export function StatusPill({ s }: { s: Status }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: STATUS_COLOR[s] + "26", color: STATUS_COLOR[s] }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: STATUS_COLOR[s] }} />
      {STATUS_LABEL[s]}
    </span>
  );
}

export function TitleGridCard({ t, p, i }: { t: Title; p?: Prog; i: number }) {
  const pct = p && p.total ? (p.done / p.total) * 100 : t.status === "completed" ? 100 : 0;
  return (
    <button onClick={() => nav.push({ name: "title", id: t.id! })} className="press anim-up block text-start" style={{ "--i": i } as React.CSSProperties}>
      <div className="relative overflow-hidden rounded-2xl shadow-md">
        <Cover src={t.cover} name={t.name} className="w-full" />
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/75 to-transparent" />
        <div className="absolute start-2 top-2 flex flex-col gap-1.5">
          <RatingBadge value={t.rating} size={32} />
        </div>
        <div className="absolute end-2 top-2 flex flex-col items-end gap-1.5">
          {t.favorite && <Heart size={16} fill="#f43f5e" color="#f43f5e" />}
          {t.airing && (
            <span className="grad grid h-6 w-6 place-items-center rounded-full text-white">
              <Radio size={13} />
            </span>
          )}
        </div>
        <div className="absolute inset-x-2 bottom-2">
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-white/80">
            <span>{TYPE_LABEL[t.type]}</span>
            {p && p.total > 0 && (
              <span>
                • {fa(p.done)}/{fa(p.total)}
              </span>
            )}
          </div>
          <Progress value={pct} className="h-1 bg-white/25" />
        </div>
      </div>
      <h3 className="mt-2 line-clamp-1 px-0.5 text-[14px] font-bold">{t.name}</h3>
      <div className="mt-0.5 px-0.5">
        <StatusPill s={t.status} />
      </div>
    </button>
  );
}

export function TitleListCard({ t, p, i }: { t: Title; p?: Prog; i: number }) {
  const pct = p && p.total ? (p.done / p.total) * 100 : t.status === "completed" ? 100 : 0;
  return (
    <button onClick={() => nav.push({ name: "title", id: t.id! })} className="press anim-up card cv flex w-full items-center gap-3 p-2.5 text-start" style={{ "--i": i } as React.CSSProperties}>
      <Cover src={t.cover} name={t.name} className="w-16 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <h3 className="truncate text-[15px] font-bold">{t.name}</h3>
          {t.favorite && <Heart size={13} fill="#f43f5e" color="#f43f5e" />}
          {t.airing && <Radio size={13} className="text-accent" />}
        </div>
        <p className="mt-0.5 text-xs text-muted">
          {TYPE_LABEL[t.type]}
          {t.year ? ` • ${fa(t.year).replace(/٬/g, "")}` : ""}
          {p && p.total > 0 ? ` • ${fa(p.done)}/${fa(p.total)} قسمت` : ""}
        </p>
        <div className="mt-2 flex items-center gap-2">
          <StatusPill s={t.status} />
          <Progress value={pct} className="flex-1" />
        </div>
      </div>
      <RatingBadge value={t.rating} size={38} />
    </button>
  );
}

type Sort = "recent" | "name" | "rating" | "year";

export default function TitlesTab() {
  const titles = useTitles();
  const prog = useProgress();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<Status | "all" | "fav">("all");
  const [type, setType] = useState<TitleType | "all">("all");
  const [sort, setSort] = useState<Sort>("recent");
  const [grid, setGrid] = useState(true);

  const list = useMemo(() => {
    if (!titles) return [];
    const s = q.trim().toLowerCase();
    let r = titles.filter((t) => {
      if (status === "fav" ? !t.favorite : status !== "all" && t.status !== status) return false;
      if (type !== "all" && t.type !== type) return false;
      if (s && !(t.name + " " + (t.originalName ?? "") + " " + t.genres.join(" ")).toLowerCase().includes(s)) return false;
      return true;
    });
    r = [...r].sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name, "fa");
      if (sort === "rating") return (b.rating ?? -1) - (a.rating ?? -1);
      if (sort === "year") return (b.year ?? 0) - (a.year ?? 0);
      return b.updatedAt - a.updatedAt;
    });
    return r;
  }, [titles, q, status, type, sort]);

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader
        title="فیلم و سریال"
        sub={titles ? `${fa(titles.length)} عنوان` : ""}
        right={
          <>
            <IconBtn onClick={() => setGrid(!grid)} label="نمایش">
              {grid ? <List size={19} /> : <LayoutGrid size={19} />}
            </IconBtn>
            <IconBtn active onClick={() => nav.push({ name: "titleForm" })} label="افزودن">
              <Plus size={21} />
            </IconBtn>
          </>
        }
      />
      <div className="space-y-2.5 px-4 pb-2">
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input className="input ps-10" placeholder="جستجو در نام، ژانر…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="scroll -mx-4 flex gap-2 px-4 pb-0.5">
          <Chip active={status === "all"} onClick={() => setStatus("all")}>همه</Chip>
          <Chip active={status === "fav"} onClick={() => setStatus("fav")}>♥ علاقه‌مندی</Chip>
          {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
            <Chip key={s} active={status === s} onClick={() => setStatus(s)}>{STATUS_LABEL[s]}</Chip>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <div className="scroll flex flex-1 gap-2">
            {(["all", "series", "anime", "movie"] as const).map((t) => (
              <Chip key={t} active={type === t} onClick={() => setType(t)} className="!py-1 !text-xs">
                {t === "all" ? "همه نوع‌ها" : TYPE_LABEL[t]}
              </Chip>
            ))}
          </div>
          <select className="rounded-xl bg-surface2 px-2.5 py-1.5 text-xs font-semibold text-fg outline-none" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="recent">جدیدترین</option>
            <option value="name">نام</option>
            <option value="rating">نمره</option>
            <option value="year">سال</option>
          </select>
        </div>
      </div>

      <div className="scroll min-h-0 flex-1 px-4 pb-6 pt-1">
        {titles && list.length === 0 ? (
          <Empty
            icon={<Clapperboard size={34} />}
            title={titles.length === 0 ? "هنوز چیزی اضافه نکرده‌اید" : "نتیجه‌ای پیدا نشد"}
            desc={titles.length === 0 ? "اولین فیلم یا سریالت رو بساز تا پیشرفت، نمره و یادداشت‌هات یک‌جا بمونه." : "فیلتر یا عبارت جستجو را تغییر بدهید."}
            action={titles.length === 0 ? <button className="btn btn-primary" onClick={() => nav.push({ name: "titleForm" })}><Plus size={18} /> افزودن عنوان</button> : undefined}
          />
        ) : grid ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-4">
            {list.map((t, i) => (
              <TitleGridCard key={t.id} t={t} p={prog.get(t.id!)} i={i} />
            ))}
          </div>
        ) : (
          <div className={cn("space-y-2.5")}>
            {list.map((t, i) => (
              <TitleListCard key={t.id} t={t} p={prog.get(t.id!)} i={i} />
            ))}
          </div>
        )}
        <div className="h-4" />
      </div>
    </div>
  );
}

export { Star };
