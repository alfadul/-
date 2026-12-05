import React from 'react';
import { BookOpen, Download, ExternalLink, Mail, Phone, ShieldCheck } from 'lucide-react';
import { BOOK_RIGHTS } from '../data';

interface RightsAndSourceViewProps {
  onListenRightsTrack: () => void;
}

export const RightsAndSourceView: React.FC<RightsAndSourceViewProps> = ({
  onListenRightsTrack,
}) => {
  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="border-b border-[#D6CEBE] pb-6 mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs tracking-wider text-stone-500 mb-2">
            التوثيق القانوني والأدبي · المرجع المطبوع
          </p>
          <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#1C1917]">
            حفظ حقوق المؤلف والناشر والمصدر الأصلي
          </h2>
        </div>

        <button
          type="button"
          onClick={onListenRightsTrack}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1C1917] text-[#FBF9F5] text-sm font-medium hover:bg-[#9A3412] transition-colors cursor-pointer self-start"
        >
          <BookOpen className="w-4 h-4" />
          <span>استمع للمقدمة المختصرة وحفظ الحقوق</span>
        </button>
      </div>

      {/* Literary & Intellectual Property Notice */}
      <div className="border border-[#9A3412]/30 bg-[#F3EFE6]/70 p-6 mb-8">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-6 h-6 text-[#9A3412] shrink-0 mt-0.5" />
          <div>
            <h3 className="font-serif text-xl font-bold text-[#1C1917] mb-2">
              بيان حفظ الحقوق الأدبية والفكرية والملكية
            </h3>
            <p className="text-stone-700 leading-loose text-base">
              {BOOK_RIGHTS.copyrightStatement}
            </p>
          </div>
        </div>
      </div>

      {/* Archival Metadata Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-10">
        <div className="lg:col-span-6 border border-[#D6CEBE] bg-[#FBF9F5] p-6">
          <h3 className="font-serif text-2xl font-bold text-[#1C1917] pb-3 border-b border-[#EBE6DF] mb-4">
            بطاقة الكتاب والملكية الفكرية
          </h3>

          <dl className="divide-y divide-[#EBE6DF] text-sm">
            <div className="py-3 grid grid-cols-3 gap-3">
              <dt className="text-stone-500 font-medium">عنوان الكتاب</dt>
              <dd className="col-span-2 font-serif text-base font-bold text-[#1C1917]">
                {BOOK_RIGHTS.title} ({BOOK_RIGHTS.subtitle})
              </dd>
            </div>
            <div className="py-3 grid grid-cols-3 gap-3">
              <dt className="text-stone-500 font-medium">المؤلف</dt>
              <dd className="col-span-2 text-[#1C1917] font-semibold">
                {BOOK_RIGHTS.author}
                <span className="block text-xs text-stone-500 font-normal mt-0.5">
                  {BOOK_RIGHTS.authorRole}
                </span>
              </dd>
            </div>
            <div className="py-3 grid grid-cols-3 gap-3">
              <dt className="text-stone-500 font-medium">التحرير</dt>
              <dd className="col-span-2 text-[#1C1917]">{BOOK_RIGHTS.editor}</dd>
            </div>
            <div className="py-3 grid grid-cols-3 gap-3">
              <dt className="text-stone-500 font-medium">الناشر</dt>
              <dd className="col-span-2 text-[#1C1917]">
                <span className="font-semibold block">{BOOK_RIGHTS.publisher}</span>
                <span className="inline-flex items-center gap-3 text-xs text-stone-600 mt-1">
                  <span className="inline-flex items-center gap-1" dir="ltr">
                    <Phone className="w-3 h-3" /> {BOOK_RIGHTS.publisherPhone}
                  </span>
                  <span className="inline-flex items-center gap-1" dir="ltr">
                    <Mail className="w-3 h-3" /> {BOOK_RIGHTS.publisherEmail}
                  </span>
                </span>
              </dd>
            </div>
            <div className="py-3 grid grid-cols-3 gap-3">
              <dt className="text-stone-500 font-medium">الطبعة والترقيم</dt>
              <dd className="col-span-2 text-[#1C1917]">
                {BOOK_RIGHTS.edition} · رقم الإيداع: {BOOK_RIGHTS.depositNumber} · ISBN:{' '}
                <span dir="ltr" className="font-mono text-xs">
                  {BOOK_RIGHTS.isbn}
                </span>
              </dd>
            </div>
            <div className="py-3 grid grid-cols-3 gap-3">
              <dt className="text-stone-500 font-medium">الخط والغلاف</dt>
              <dd className="col-span-2 text-[#1C1917]">
                خط العنوان: {BOOK_RIGHTS.calligrapher} · التنسيق والغلاف:{' '}
                {BOOK_RIGHTS.coverAndLayout}
              </dd>
            </div>
            <div className="py-3 grid grid-cols-3 gap-3">
              <dt className="text-stone-500 font-medium">كُتَّاب المقدمات</dt>
              <dd className="col-span-2 text-stone-700 space-y-1">
                {BOOK_RIGHTS.prefaceContributors.map((name) => (
                  <div key={name}>{name}</div>
                ))}
              </dd>
            </div>
          </dl>
        </div>

        {/* Single Shaigiya Voice & Adaptation Methodology */}
        <div className="lg:col-span-6 border border-[#D6CEBE] bg-[#FBF9F5] p-6 flex flex-col justify-between gap-6">
          <div>
            <h3 className="font-serif text-2xl font-bold text-[#1C1917] pb-3 border-b border-[#EBE6DF] mb-4">
              منهجية التحويل الصوتي واللغوي
            </h3>
            <ul className="space-y-4 text-sm text-stone-700 leading-relaxed">
              <li>
                <strong className="text-[#1C1917] block mb-0.5">
                  ١. صوت راوٍ شايقي واحد ومستقر
                </strong>
                التزام صارم باستخدام صوت ذكوري شايقي وقور واحد في كل الفصول والمقاطع، ليحفظ
                وحدة الأداء ويحاكي جلسة المؤانسة الأصيلة مع العم أحمد الفضل.
              </li>
              <li>
                <strong className="text-[#1C1917] block mb-0.5">
                  ٢. التصحيح اللغوي الموافق للهجة السودانية الشايقية
                </strong>
                مراجعة وتنقية النصوص من الأخطاء الطباعية وضبط الكلمات التراثية (مثل القيردون،
                الجبادة، الأروتي، القراع، الشيل، النوريق، البرازي، التقاة) مع الإبقاء التام على
                الأشعار والأنساب والتواريخ كما وردت في الكتاب.
              </li>
              <li>
                <strong className="text-[#1C1917] block mb-0.5">
                  ٣. اختصار المقدمة دون إخلال بالحقوق
                </strong>
                تلخيص التمهيدات الطويلة في مسار استهلالي رشيق يختصر ٢٧ صفحة في بضع دقائق،
                مع قراءة نصية مسموعة ومكتوبة لجميع الحقوق الفكرية والأدبية.
              </li>
            </ul>
          </div>

          <div className="pt-4 border-t border-[#EBE6DF] flex flex-wrap items-center justify-between gap-3">
            <a
              href={BOOK_RIGHTS.sourcePdfPath}
              download="شذرات-من-تاريخ-وتراث-المقل-والحجير.pdf"
              className="inline-flex items-center gap-2 px-4 py-2 border border-[#1C1917] text-[#1C1917] text-xs font-medium hover:bg-[#1C1917] hover:text-[#FBF9F5] transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تحميل النسخة المطبوعة الأصلية (PDF)</span>
            </a>

            <a
              href={BOOK_RIGHTS.sourcePdfPath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-[#9A3412] hover:underline underline-offset-4"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>فتح الكتاب في تبويب مستقل</span>
            </a>
          </div>
        </div>
      </div>

      {/* Embedded Source PDF */}
      <div className="border border-[#D6CEBE] bg-[#F3EFE6]/40">
        <div className="px-5 py-3 border-b border-[#D6CEBE] flex items-center justify-between">
          <span className="font-serif text-lg font-bold text-[#1C1917]">
            معاينة الكتاب الأصلي (٢٠٥ صفحات)
          </span>
          <span className="text-xs text-stone-500">المصدر المرجعي المعتمد</span>
        </div>
        <iframe
          src={BOOK_RIGHTS.sourcePdfPath}
          title="الكتاب الأصلي شذرات من تاريخ وتراث المقل والحجير"
          className="w-full h-[540px] bg-white"
        />
      </div>
    </section>
  );
};
