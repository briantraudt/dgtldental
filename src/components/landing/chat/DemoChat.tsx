import { useState } from 'react';
import toothIcon from '@/assets/tooth-icon.png';
import { officeDemoExamples } from './office-demo-examples';

interface DemoChatProps {
  onComplete: () => void;
  isCompleted?: boolean;
}

const DemoChat = ({ onComplete, isCompleted = false }: DemoChatProps) => {
  const [selected, setSelected] = useState<(typeof officeDemoExamples)[number] | null>(null);
  const [finished, setFinished] = useState(false);
  const complete = finished || isCompleted;

  return (
    <section aria-label="Example website assistant" className="space-y-4 animate-fade-in">
      <p className="text-sm text-muted-foreground">Scripted example for a fictional dental office. No patient information is collected, and no requests are sent.</p>
      {!complete && (
        <div className="grid gap-2">
          {officeDemoExamples.map((example) => (
            <button key={example.key} type="button" aria-pressed={selected?.key === example.key}
              className="text-left rounded-xl border border-primary/30 px-4 py-3 text-sm hover:bg-secondary focus-visible:ring-2 focus-visible:ring-primary aria-pressed:bg-secondary"
              onClick={() => setSelected(example)}>{example.question}</button>
          ))}
        </div>
      )}
      {selected && (
        <div className="space-y-3" aria-live="polite">
          <div className="flex justify-end"><p className="bg-primary text-primary-foreground px-4 py-3 rounded-2xl max-w-[85%]">{selected.question}</p></div>
          <div className="flex items-start gap-3">
            <img src={toothIcon} alt="" className="h-6 w-6 object-contain" />
            <p className="rounded-2xl border border-primary/30 p-4 text-[15px] leading-relaxed max-w-[85%]">{selected.answer}</p>
          </div>
        </div>
      )}
      {selected && !complete && (
        <div className="flex justify-end"><button type="button" className="px-5 py-3 rounded-xl bg-secondary text-secondary-foreground text-sm font-medium" onClick={() => { setFinished(true); onComplete(); }}>Continue →</button></div>
      )}
    </section>
  );
};

export default DemoChat;
