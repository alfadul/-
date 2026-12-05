import React, { useMemo, useState } from 'react';
import { Loader2, Search, Volume2 } from 'lucide-react';
import { SHAIGIYA_GLOSSARY, type GlossaryTerm } from '../data';

interface GlossaryViewProps {
  onSpeakSample: (text: string, key: string) => void;
  activeSpeakingKey: string | null;
}

const CATEGORIES: Array<'الكل' | GlossaryTerm['category']> = [
  'الكل',
  'زراعة ونخيل',
  'عمارة وأدوات',
  'مجتمع وتقاليد',
  'صيد وطبيعة',
  'معتقدات وتراث',
];

export const GlossaryView: React.FC<GlossaryViewProps> = ({
  onSpeakSample,
  activeSpeakingKey,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'الكل' | GlossaryTerm['category']>('الكل');
  const [query, setQuery] = useState('');

  const filteredTerms = useMemo(() => {
    return SHAIGIYA_GLOSSARY.filter((item) => {
      const matchesCat = selectedCategory === 'الكل' || item.category === selectedCategory;
      const q = query.trim();
      const matchesQuery =
        !q || item.term.includes(q) || item.meaning.includes(q) || item.category.includes(q);
      return matchesCat && matchesQuery;
    });
  }, [selectedCategory, query]);

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="border-b border-[#D6CEBE] pb-6 mb-8">
        <p className="text-xs tracking-wider text-stone-500 mb-2">
          المعجم التراثي · من حواشي الكتاب وهوامشه
        </p>
        <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#1C1917]">
          قاموس المصطلحات الشايقية والتراثية
        </h2>
        <p className="mt-3 max-w-3xl text-stone-600 leading-relaxed">
          مفردات أصيلة من حياة المَقَل والحِجِير وكافوتة؛ في الزراعة والسواقي، والبناء بالجالوص،
          والألعاب والصيد، والعادات الاجتماعية. اضغط على «اسمع النطق» لسماع الكلمة وشرحها
          بصوت الراوي الشايقي الواحد.
        </p>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-8">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b lg:border-b-0 border-[#E5DEC9] pb-3 lg:pb-0">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`text-sm pb-1 border-b-2 transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'border-[#9A3412] text-[#9A3412] font-semibold'
                  : 'border-transparent text-stone-600 hover:text-[#1C1917]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن مفردة أو معنى..."
            className="w-full pr-9 pl-3 py-2 bg-[#F3EFE6]/70 border border-[#D6CEBE] text-sm text-[#1C1917] placeholder:text-stone-400 focus:outline-none focus:border-[#9A3412]"
          />
        </div>
      </div>

      {filteredTerms.length === 0 ? (
        <div className="border border-[#D6CEBE] bg-[#F3EFE6]/40 p-10 text-center text-stone-600">
          لا توجد مفردات مطابقة لبحثك حالياً.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredTerms.map((item) => {
            const key = `glossary-${item.term}`;
            const isSpeaking = activeSpeakingKey === key;
            const spokenLine = `${item.term}. ${item.meaning}`;

            return (
              <article
                key={item.term}
                className="border border-[#D6CEBE] bg-[#FBF9F5] p-5 flex flex-col justify-between gap-4 hover:border-[#9A3412]/60 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <h3 className="font-serif text-xl font-bold text-[#1C1917]">{item.term}</h3>
                    <span className="text-xs text-stone-500 shrink-0">{item.category}</span>
                  </div>
                  <p className="text-sm sm:text-base text-stone-700 leading-relaxed">
                    {item.meaning}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#EBE6DF] flex items-center justify-between gap-2">
                  <span className="text-xs text-stone-500">
                    {item.pronunciation || 'نطق مضبوط باللهجة الشايقية'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSpeakSample(spokenLine, key)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9A3412] hover:text-[#7C2D12] transition-colors cursor-pointer"
                  >
                    {isSpeaking ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>جاري التحضير...</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>اسمع النطق</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
