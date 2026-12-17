"use client";
import { Captions, ChevronLeft, Download, HardDriveDownload, Settings, TrendingUp } from "lucide-react";
import { nav } from "@/lib/nav";
import { Row, ScreenHeader } from "./ui";

export default function MoreTab() {
  const items = [
    { icon: <TrendingUp size={19} />, title: "تحلیل و آمار", sub: "زمان تماشا، نمره‌ها، آنچه باید ببینم", go: () => nav.push({ name: "analytics" }) },
    { icon: <Download size={19} />, title: "دانلود و مرجع‌ها", sub: "کتابخانه سایت‌ها و لینک هر عنوان", go: () => nav.push({ name: "downloads" }) },
    { icon: <Captions size={19} />, title: "استایل زیرنویس", sub: "فونت، اندازه، رنگ و موقعیت", go: () => nav.push({ name: "subStyle" }) },
    { icon: <HardDriveDownload size={19} />, title: "پشتیبان‌گیری", sub: "خروجی گرفتن و بازیابی اطلاعات", go: () => nav.push({ name: "backup" }) },
    { icon: <Settings size={19} />, title: "تنظیمات", sub: "تم، پلیر، اعلان‌ها، پلیر پیش‌فرض", go: () => nav.push({ name: "settings" }) },
  ];
  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="بیشتر" />
      <div className="scroll min-h-0 flex-1 px-4 pb-8">
        <div className="card divide-y divide-line overflow-hidden">
          {items.map((it, i) => (
            <div key={it.title} className="anim-up" style={{ "--i": i } as React.CSSProperties}>
              <Row icon={it.icon} title={it.title} sub={it.sub} onClick={it.go} right={<ChevronLeft size={18} className="text-muted" />} />
            </div>
          ))}
        </div>
        <div className="mt-8 flex flex-col items-center gap-2 text-center text-xs text-muted">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="h-14 w-14 rounded-2xl opacity-90" />
          <p className="font-bold">WatchBox • نسخه ۱٫۰</p>
          <p>کاملاً آفلاین — اطلاعات فقط روی دستگاه شما ذخیره می‌شود</p>
        </div>
      </div>
    </div>
  );
}
