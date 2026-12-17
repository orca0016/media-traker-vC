"use client";
import { Bell, Captions, CheckCircle2, ChevronLeft, Film, Palette, Smartphone, Vibrate } from "lucide-react";
import { ML, isNative } from "@/lib/native";
import { nav, toast } from "@/lib/nav";
import { notifPermission, rescheduleAll, testNotification } from "@/lib/notify";
import { ORIENTATION_OPTIONS } from "@/lib/orientation";
import { ACCENTS, updateSettings, useSettings } from "@/lib/settings";
import { cn, fa } from "@/lib/utils";
import { Row, ScreenHeader, Segmented, SectionTitle, Slider, Stepper, Toggle } from "./ui";

export default function SettingsScreen() {
  const s = useSettings();
  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="تنظیمات" onBack={() => nav.pop()} />
      <div className="scroll min-h-0 flex-1 px-4 pb-12">
        <SectionTitle>ظاهر</SectionTitle>
        <div className="card space-y-4 p-4">
          <div>
            <p className="mb-2 flex items-center gap-2 text-sm font-bold"><Palette size={16} /> تم برنامه و پلیر</p>
            <Segmented value={s.theme} onChange={(v) => updateSettings({ theme: v })} options={[{ id: "dark", label: "تیره" }, { id: "light", label: "روشن" }, { id: "system", label: "سیستم" }]} />
          </div>
          <div>
            <p className="mb-2 text-sm font-bold">رنگ تأکیدی</p>
            <div className="flex gap-3">
              {Object.entries(ACCENTS).map(([id, [a, b]]) => (
                <button key={id} onClick={() => updateSettings({ accent: id })} className={cn("press grid h-11 w-11 place-items-center rounded-full border-2", s.accent === id ? "border-fg" : "border-transparent")} style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}>
                  {s.accent === id && <CheckCircle2 size={18} className="text-white" />}
                </button>
              ))}
            </div>
          </div>
        </div>

        <SectionTitle>پلیر پیش‌فرض اندروید</SectionTitle>
        <div className="card divide-y divide-line">
          <Row
            icon={<Smartphone size={18} />}
            title="تنظیم WatchBox به‌عنوان پلیر پیش‌فرض"
            sub="تنظیمات اندروید باز می‌شود؛ در «برنامه‌های پیش‌فرض / باز کردن به‌صورت پیش‌فرض» WatchBox را برای ویدیو انتخاب کنید. یا هنگام باز کردن یک ویدیو، WatchBox را انتخاب و «همیشه» را بزنید."
            onClick={() => (isNative() ? ML.openDefaultSettings() : toast("این گزینه فقط روی اندروید کار می‌کند"))}
            right={<ChevronLeft size={18} className="text-muted" />}
          />
          <Row
            icon={<Film size={18} />}
            title="پخش فایل‌های برنامه‌های دیگر با پلیر خودم"
            sub={s.externalUsesInternal ? "روشن: ویدیویی که از فایل‌منیجر یا برنامه دیگر باز شود، داخل WatchBox پخش می‌شود." : "خاموش: ویدیوهای ورودی از برنامه‌های دیگر به یک پلیر دیگر هدایت می‌شوند (انتخاب پلیر)."}
            right={<Toggle value={s.externalUsesInternal} onChange={(v) => updateSettings({ externalUsesInternal: v })} />}
          />
        </div>

        <SectionTitle>پلیر</SectionTitle>
        <div className="card divide-y divide-line">
          <div className="flex items-center justify-between px-4 py-3.5">
            <div><p className="text-[15px] font-semibold">مدت دابل‌تپ (جلو/عقب)</p><p className="text-xs text-muted">دابل‌تپ راست = جلو، چپ = عقب</p></div>
            <Stepper value={s.seekSeconds} onChange={(v) => updateSettings({ seekSeconds: v })} min={1} max={120} step={1} suffix="ث" />
          </div>
          <div className="px-4 py-3.5">
            <p className="mb-2 text-[15px] font-semibold">جهت صفحه هنگام شروع پخش</p>
            <div className="grid grid-cols-2 gap-2">{ORIENTATION_OPTIONS.map(({ id, label }) => <button key={id} onClick={() => updateSettings({ orientationMode: id })} className={cn("rounded-xl p-2 text-sm", s.orientationMode === id ? "grad text-white" : "bg-surface2")}>{label}</button>)}</div>
          </div>
          <div className="px-4 py-3.5">
            <p className="mb-1 text-[15px] font-semibold">سرعت پیش‌فرض: {fa(s.defaultSpeed)}x</p>
            <Slider value={s.defaultSpeed} min={0.5} max={2} step={0.25} onChange={(v) => updateSettings({ defaultSpeed: v })} />
          </div>
          <div className="px-4 py-3.5">
            <p className="mb-1 text-[15px] font-semibold">«دیده‌شده» از چند درصد: {fa(s.finishThreshold)}٪</p>
            <Slider value={s.finishThreshold} min={70} max={100} onChange={(v) => updateSettings({ finishThreshold: v })} />
          </div>
          <Row title="ادامه از آخرین نقطه" sub="هنگام باز کردن دوباره فایل" right={<Toggle value={s.autoResume} onChange={(v) => updateSettings({ autoResume: v })} />} />
          <Row title="ژست‌های کشیدن" sub="کشیدن افقی = جلو/عقب • عمودی چپ = روشنایی • راست = صدا" right={<Toggle value={s.gestures} onChange={(v) => updateSettings({ gestures: v })} />} />
          <Row title="روشن ماندن صفحه هنگام پخش" right={<Toggle value={s.keepAwake} onChange={(v) => updateSettings({ keepAwake: v })} />} />
          <Row title="ثبت خودکار قسمت دیده‌شده" sub="اگر ویدیو به یک قسمت سریال پیوند خورده باشد" right={<Toggle value={s.autoMarkEpisode} onChange={(v) => updateSettings({ autoMarkEpisode: v })} />} />
          <Row icon={<Captions size={18} />} title="استایل زیرنویس" sub="فونت، اندازه، رنگ، موقعیت" onClick={() => nav.push({ name: "subStyle" })} right={<ChevronLeft size={18} className="text-muted" />} />
        </div>

        <SectionTitle>اعلان‌ها</SectionTitle>
        <div className="card divide-y divide-line">
          <Row
            icon={<Bell size={18} />}
            title="اعلان قسمت جدید"
            sub="در روز و ساعت پخش هر سریال یادآوری می‌شوید"
            right={
              <Toggle
                value={s.notifications}
                onChange={async (v) => {
                  updateSettings({ notifications: v });
                  if (v && isNative() && !(await notifPermission(true))) toast("اجازه اعلان داده نشد؛ از تنظیمات اندروید فعالش کنید");
                  await rescheduleAll();
                }}
              />
            }
          />
          <Row
            title="ارسال اعلان آزمایشی"
            sub="ظرف چند ثانیه نمایش داده می‌شود"
            onClick={async () => {
              const ok = await testNotification();
              toast(ok ? "اعلان تا ۴ ثانیه دیگر می‌آید" : isNative() ? "اجازه اعلان لازم است" : "فقط روی اندروید");
            }}
          />
          <Row icon={<Vibrate size={18} />} title="لرزش لمسی" right={<Toggle value={s.haptics} onChange={(v) => updateSettings({ haptics: v })} />} />
        </div>
      </div>
    </div>
  );
}
