import React, { useState } from 'react';
import { Check, Loader2, Sparkles, Volume2 } from 'lucide-react';

interface DialectStudioViewProps {
  onSpeakSample: (text: string, key: string) => void;
  activeSpeakingKey: string | null;
}

const SAMPLE_EXCERPTS = [
  {
    label: 'نموذج ١: القيردون والطفولة',
    text: 'وكان يجمع الصبية ويأخذون يرددون الأغنية المشهورة: القيردون يا الحاجي، يا الطايرة فوق الساجي، القيردون يا حاجة عيشك في اللباجة، وهو طائر صغير أملح اللون يظهر في الشتاء.',
  },
  {
    label: 'نموذج ٢: المَغَر والسُّخرة',
    text: 'كان أهل القرية يعانون من المغر والسخرة في العهد التركي المصري، ووقف جدي أحمد أمام الجباة بشجاعة حتى يحمي زرع الأسرة وتمر الساقية.',
  },
  {
    label: 'نموذج ٣: كافوتة وأولاد ود مسوّد',
    text: 'لما هاجمت القوة المعادية المنطقة تصدى لها أولاد ود مسوّد عبد الرحيم وعبد الرحمن وهزموهم، ثم قالوا بلهجتهم: كوفتناهم، فسميت القرية كافوتة.',
  },
];

export const DialectStudioView: React.FC<DialectStudioViewProps> = ({
  onSpeakSample,
  activeSpeakingKey,
}) => {
  const [inputText, setInputText] = useState(SAMPLE_EXCERPTS[0].text);
  const [correctedText, setCorrectedText] = useState('');
  const [notes, setNotes] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePolish = async () => {
    const trimmed = inputText.trim();
    if (!trimmed) {
      setError('الرجاء كتابة أو لصق فقرة من الكتاب أولاً.');
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/dialect-polish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر التدقيق اللغوي للنص.');
      }
      setCorrectedText(data.correctedText || trimmed);
      setNotes(Array.isArray(data.linguisticNotes) ? data.linguisticNotes : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء المعالجة اللغوية.');
    } finally {
      setIsLoading(false);
    }
  };

  const speakTarget = correctedText || inputText;
  const isSpeaking = activeSpeakingKey === 'studio-custom';

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <div className="border-b border-[#D6CEBE] pb-6 mb-8">
        <p className="text-xs tracking-wider text-stone-500 mb-2">
          مختبر الضبط اللغوي · اللهجة السودانية الشايقية
        </p>
        <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#1C1917]">
          التدقيق اللغوي والقراءة الشايقية لنصوص الكتاب
        </h2>
        <p className="mt-3 max-w-3xl text-stone-600 leading-relaxed">
          الصق أي فقرة من صفحات الكتاب أو جرِّب أحد النماذج الجاهزة لضبطها لغوياً باللهجة
          السودانية الشايقية الأصيلة مع إصلاح أي أخطاء طباعية، ثم استمع إليها فوراً بنفس صوت
          الراوي الشايقي الواحد.
        </p>
      </div>

      {/* Preset examples */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <span className="text-xs text-stone-500">نماذج سريعة:</span>
        {SAMPLE_EXCERPTS.map((sample) => (
          <button
            key={sample.label}
            type="button"
            onClick={() => {
              setInputText(sample.text);
              setCorrectedText('');
              setNotes([]);
              setError(null);
            }}
            className="text-xs px-3 py-1.5 border border-[#D6CEBE] bg-[#F3EFE6]/70 text-stone-700 hover:border-[#9A3412] hover:text-[#9A3412] transition-colors cursor-pointer"
          >
            {sample.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Input Box */}
        <div className="border border-[#D6CEBE] bg-[#FBF9F5] p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <label htmlFor="dialect-source" className="font-serif text-lg font-bold text-[#1C1917]">
              النص الأصلي أو المراد ضبطه
            </label>
            <span className="text-xs text-stone-500">{inputText.length} حرف</span>
          </div>

          <textarea
            id="dialect-source"
            rows={7}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="اكتب أو الصق فقرة من الكتاب هنا..."
            className="w-full p-3.5 bg-[#F5F1E9]/60 border border-[#D6CEBE] text-stone-800 leading-loose focus:outline-none focus:border-[#9A3412] resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handlePolish}
              disabled={isLoading || !inputText.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1C1917] text-[#FBF9F5] text-sm font-medium hover:bg-[#9A3412] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>جاري التصحيح الشايقي...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>تصحيح وضبط باللهجة الشايقية</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => speakTarget.trim() && onSpeakSample(speakTarget, 'studio-custom')}
              disabled={!speakTarget.trim() || isSpeaking}
              className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#9A3412] text-[#9A3412] text-sm font-medium hover:bg-[#9A3412]/5 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {isSpeaking ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>جاري التوليد...</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4" />
                  <span>استمع بالصوت الشايقي</span>
                </>
              )}
            </button>
          </div>

          {error && (
            <p className="text-xs text-[#9A3412] border border-[#9A3412]/30 bg-[#9A3412]/5 p-2.5">
              {error}
            </p>
          )}
        </div>

        {/* Output Box */}
        <div className="border border-[#D6CEBE] bg-[#F3EFE6]/50 p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-lg font-bold text-[#1C1917]">
              النص المُصحَّح والمضبوط للنطق الشايقي
            </h3>
            {correctedText && (
              <span className="inline-flex items-center gap-1 text-xs text-[#14532D]">
                <Check className="w-3.5 h-3.5" />
                تم الضبط اللغوي
              </span>
            )}
          </div>

          {correctedText ? (
            <>
              <div className="p-4 bg-[#FBF9F5] border border-[#DED6C6] font-serif text-lg leading-loose text-[#1C1917]">
                {correctedText}
              </div>

              {notes.length > 0 && (
                <div className="border-t border-[#D6CEBE] pt-3">
                  <p className="text-xs font-semibold text-stone-600 mb-2">
                    ملاحظات التصحيح اللغوي الشايقي:
                  </p>
                  <ul className="space-y-1.5 text-sm text-stone-700 list-disc list-inside">
                    {notes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center border border-dashed border-[#D6CEBE] p-8 text-center text-sm text-stone-500 leading-relaxed">
              اضغط على «تصحيح وضبط باللهجة الشايقية» لعرض النسخة المضبوطة إملائياً وصوتياً
              مع شرح التعديلات اللغوية الشايقية.
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
