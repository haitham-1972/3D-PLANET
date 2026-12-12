"use client";
import { useState } from "react";
import { useLang } from "@/lib/i18n";
import { decorIdeas, carIdeas } from "@/lib/data";
import { whatsappLink } from "@/lib/config";
import { PageHero, Section } from "@/components/Section";
import { NameConfigurator } from "@/components/NameConfigurator";
import { Icon } from "@/components/Icon";

export default function CustomPage() {
  const { t } = useLang();
  return (
    <>
      <PageHero title={t("انت بتخترع - ونحنا بنطبع", "You Invent It - We Print It")} sub={t("منتجات باسمك بلونين، أو أي فكرة ببالك: ديكور، قطع سيارات، هدايا.", "Name products in two colours, or any idea you have: decor, car parts, gifts.")} />
      <Section title={t("منتجات باسمك", "Products with your name")} sub={t("ميدالية، عصا قير، مصباح، لوحة جدارية", "Keychain, gear knob, lamp, wall art")}>
        <NameConfigurator />
      </Section>
      <Section id="idea" title={t("ديكور: عندي فكرة", "Decor: I Have An Idea")}>
        <IdeaForm ideas={decorIdeas.map((i) => t(i.ar, i.en))} kind={t("ديكور", "Decor")} cta={t("عندي فكرة", "I Have An Idea")} />
      </Section>
      <Section id="car" title={t("تعديلات السيارات", "Car Mods")}>
        <IdeaForm ideas={carIdeas.map((i) => t(i.ar, i.en))} kind={t("قطعة سيارة", "Car part")} cta={t("صمّم قطعة سيارتك", "Design Your Car Part")} car />
      </Section>
    </>
  );
}

function IdeaForm({ ideas, kind, cta, car }: { ideas: string[]; kind: string; cta: string; car?: boolean }) {
  const { t } = useLang();
  const [pick, setPick] = useState(ideas[0]);
  const [desc, setDesc] = useState("");
  const [carModel, setCarModel] = useState("");
  const msg = [`${kind}: ${pick}`, car && carModel ? `${t("السيارة", "Car")}: ${carModel}` : "", desc].filter(Boolean).join("\n");
  return (
    <form className="grid gap-5 rounded-3xl border border-line bg-card p-5 sm:p-7 lg:grid-cols-2" onSubmit={(e) => { e.preventDefault(); window.open(whatsappLink(msg), "_blank"); }}>
      <div className="flex flex-wrap content-start gap-2">
        {ideas.map((i) => (
          <button type="button" key={i} onClick={() => setPick(i)} className={`rounded-full border px-4 py-2 font-semibold ${pick === i ? "border-violet bg-violet/20" : "border-line bg-white/5 text-muted"}`}>{i}</button>
        ))}
      </div>
      <div className="space-y-3">
        {car && <input className="input" value={carModel} onChange={(e) => setCarModel(e.target.value)} placeholder={t("نوع وموديل السيارة (مثال: لاندكروزر 2022)", "Car make & model (e.g. Land Cruiser 2022)")} />}
        <textarea className="input min-h-28" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t("احكيلنا عن فكرتك: القياس، الألوان، الاسم…", "Tell us your idea: size, colours, name…")} />
        <p className="text-sm text-muted">{t("بعد الإرسال ابعتلنا صورة أو رسمة بنفس المحادثة. التصميم ملكك 100%.", "After sending, share a photo or sketch in the same chat. Your design is 100% yours.")}</p>
        <button className="btn btn-primary w-full"><Icon name="whatsapp" />{cta}</button>
      </div>
    </form>
  );
}
